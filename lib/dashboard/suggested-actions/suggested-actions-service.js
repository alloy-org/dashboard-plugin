// Gather Suggested Actions' tag suggestions, and apply or dismiss them. A load uses the cached tag catalog, rebuilding
// it once a day; finds the notes that qualify; rates up to MAXIMUM_NOTES_RATED_PER_LOAD of those not rated before; and
// returns the suggestions still waiting on the user. Each rating is stored as soon as it is made, together with what
// what its score needs about its note, so a later dashboard load can decide whether to show the widget from the stored
// suggestions alone. The dashboard and the widget share one load at a time. Decisions are also appended to the
// decision log, which holds across devices: a note that had a tag applied is not offered tags again, and the tags
// offered on a dismissed row are never suggested for that note again. Once CONFIDENT_SUGGESTION_LIMIT Confident
// suggestions are waiting, no more notes are rated until the user has acted on some of them. A note that already has a
// tag is offered only Confident tags it does not have to create, and no note created more than three months ago is
// offered tags. While CHANGED_NOTES_ONLY_SUGGESTION_COUNT suggestions are waiting, a load considers only the notes
// changed since the last completed analysis. A note's size is measured as the text a reader sees in it, so a note
// whose content is all hidden (an omitted "Completed tasks" section, comments, footnote definitions) counts as empty.
import { isSuggestionSettled, isTagCatalogFresh, readSuggestedActionsState, SUGGESTION_STATUS,
  updateSuggestedActionsState } from "dashboard/suggested-actions/suggested-actions-store";
import { appendSuggestionDecisions, readSuggestionDecisions, SUGGESTION_DECISION } from "dashboard/suggested-actions/suggestion-decision-log";
import { catalogTagsWithRecommendedTags } from "dashboard/suggested-actions/recommended-tags";
import { lineageFromTag, readTagCatalog } from "dashboard/suggested-actions/tag-catalog";
import { generativeTagFitPrompt, isConfidentSuggestion, NOTE_EXCERPT_LENGTH, rateNoteTags, recommendationsForTaggedState,
  recommendedTagsFromRatings } from "dashboard/suggested-actions/tag-fit-rating";
import { CANDIDATE_REASON, carriesFilingTag, findTagNoteCandidates, isRecentlyCreated,
  MINIMUM_CONTENT_CHARACTERS } from "dashboard/suggested-actions/tag-note-candidates";
import { decisionsEndpointForApp } from "providers/decisions-endpoint-for-app";
import { logIfEnabled } from "util/log";
import { markdownWithoutHiddenSections, visibleCharacterCount } from "util/visible-note-text";

// Waiting suggestions, Confident or not, at which a load considers only the notes changed since the last analysis.
export const CHANGED_NOTES_ONLY_SUGGESTION_COUNT = 10;
// Waiting Confident suggestions at which a load stops looking for more notes to rate.
export const CONFIDENT_SUGGESTION_LIMIT = 10;
// The opening shown under a note's name in the widget, as stored with its suggestion.
export const DISPLAY_EXCERPT_LENGTH = 160;
// Characters of markdown kept for the opening the widget renders, rounded up to the end of the line that reaches it.
export const OPENING_MARKDOWN_LENGTH = 400;
// Lines of markdown kept for the opening at most, however short they are.
const OPENING_MARKDOWN_MAXIMUM_LINES = 12;
export const MAXIMUM_NOTES_RATED_PER_LOAD = 4;
// Waiting suggestions whose notes are looked up again when the stored suggestions are read.
export const MAXIMUM_STORED_SUGGESTIONS_READ = 24;
const SERVICE_LOG_LABEL = "[suggested-actions-service]";
// Best-rated tags logged for each rated note.
const TOP_RATINGS_LOGGED = 8;

let sharedLoad = null; // {Promise|null} The load in flight in this bundle, which later callers join.

// ----------------------------------------------------------------------------------------------
// @desc Add the chosen tags to a note and record the suggestion as applied. A tag the host declines is reported
//   rather than thrown, unless every tag was declined.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { noteUuid, tags }.
// @returns {Promise<object>} { appliedTags, failedTags }.
export async function applySuggestedTags(app, { noteUuid, tags }) {
  const outcomes = await applySuggestedTagsToNotes(app, new Map([[noteUuid, tags]]));
  const outcome = outcomes[noteUuid];
  if (outcome.error) throw new Error(outcome.error);
  return outcome;
}

// ----------------------------------------------------------------------------------------------
// @desc Add the chosen tags to each note, one note after another, then record every note that took a tag as applied
//   in a single write and in the decision log. A note whose every tag the host declined is reported with an error and
//   left unapplied.
// @param {object} app - Amplenote app bridge.
// @param {Map<string, Array<string>>} tagsByNoteUuid - The tags to add to each note.
// @returns {Promise<object>} Each note UUID mapped to { appliedTags, failedTags }, or to { error } when no tag was added.
export async function applySuggestedTagsToNotes(app, tagsByNoteUuid) {
  const outcomes = {};
  const changesByNoteUuid = {};
  for (const [noteUuid, tags] of tagsByNoteUuid) {
    const { appliedTags, failedTags } = await _addNoteTags(app, noteUuid, tags);
    if (appliedTags.length) {
      outcomes[noteUuid] = { appliedTags, failedTags };
      changesByNoteUuid[noteUuid] = { appliedTags, status: SUGGESTION_STATUS.applied };
    } else {
      outcomes[noteUuid] = { error: `Amplenote declined to add ${ failedTags.join(", ") }` };
    }
  }
  const appliedEntries = Object.entries(changesByNoteUuid);
  if (!appliedEntries.length) return outcomes;
  await _recordSuggestionStatuses(app, changesByNoteUuid);
  const appliedDecisions = appliedEntries.map(([noteUuid, { appliedTags }]) => ({ kind: SUGGESTION_DECISION.applied, noteUuid, tags: appliedTags }));
  await appendSuggestionDecisions(app, appliedDecisions);
  return outcomes;
}

// ----------------------------------------------------------------------------------------------
// @desc Record that the user does not want a note's suggestion, so it is not offered again, nor are its tags.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { noteUuid, tags }: the note, and the tags its suggestion offered.
// @returns {Promise<void>} Resolves once the state is written.
export async function dismissTagSuggestion(app, { noteUuid, tags }) {
  await dismissTagSuggestions(app, new Map([[noteUuid, tags]]));
}

// ----------------------------------------------------------------------------------------------
// @desc Record that the user does not want any of these notes' suggestions, in a single write, and append the tags
//   each offered to the decision log as rejected, so they are never suggested for that note again.
// @param {object} app - Amplenote app bridge.
// @param {Map<string, Array<string>>} offeredTagsByNoteUuid - Each dismissed note mapped to the tags its row offered.
// @returns {Promise<void>} Resolves once the state is written and the decisions appended.
export async function dismissTagSuggestions(app, offeredTagsByNoteUuid) {
  const noteUuids = [...offeredTagsByNoteUuid.keys()];
  const dismissedEntries = noteUuids.map(noteUuid => [noteUuid, { status: SUGGESTION_STATUS.dismissed }]);
  await _recordSuggestionStatuses(app, Object.fromEntries(dismissedEntries));
  const rejectedDecisions = noteUuids.map(noteUuid => ({ kind: SUGGESTION_DECISION.rejected, noteUuid, tags: offeredTagsByNoteUuid.get(noteUuid) }));
  await appendSuggestionDecisions(app, rejectedDecisions);
}

// ----------------------------------------------------------------------------------------------
// @desc The opening of a note to show under its name: the plain-text excerpt of what the reader sees (hidden sections
//   left out), without a leading heading that only repeats the note's name.
// @param {string|null} content - Note markdown.
// @param {string} noteName - The note's name.
// @returns {string} At most DISPLAY_EXCERPT_LENGTH characters.
export function displayExcerptFromContent(content, noteName) {
  const excerpt = noteExcerptFromContent(markdownWithoutHiddenSections(content));
  const trimmedName = String(noteName || "").trim();
  const withoutName = trimmedName && excerpt.startsWith(trimmedName) ? excerpt.slice(trimmedName.length).trim() : excerpt;
  return withoutName.slice(0, DISPLAY_EXCERPT_LENGTH);
}

// ----------------------------------------------------------------------------------------------
// @desc The opening of a note as markdown, for the widget to render under the note's name: whole lines up to about
//   OPENING_MARKDOWN_LENGTH characters, without sections the editor hides, lone "\" blank-paragraph lines, task
//   metadata comments, images (which would fill the preview), or a leading heading that only repeats the note's name.
// @param {string|null} content - Note markdown.
// @param {string} noteName - The note's name.
// @returns {string} The opening's markdown; "" when the note has no text.
export function openingMarkdownFromContent(content, noteName) {
  if (typeof content !== "string") return "";
  const withoutComments = markdownWithoutHiddenSections(content).replace(/<!--[\s\S]*?-->/g, "");
  const withoutImages = withoutComments.replace(/!\[[^\]]*\]\([^)]*\)(?:\{[^}]*\})?/g, "");
  const lines = withoutImages.split("\n");
  const firstTextIndex = lines.findIndex(line => line.trim());
  if (firstTextIndex === -1) return "";
  const trimmedName = String(noteName || "").trim();
  const headingText = lines[firstTextIndex].replace(/^\s*#{1,6}\s+/, "").trim();
  const isNameHeading = trimmedName && /^\s*#{1,6}\s/.test(lines[firstTextIndex]) && headingText === trimmedName;
  const bodyLines = lines.slice(isNameHeading ? firstTextIndex + 1 : firstTextIndex);
  const keptLines = [];
  let keptLength = 0;
  for (const line of bodyLines) {
    if (keptLength >= OPENING_MARKDOWN_LENGTH || keptLines.length >= OPENING_MARKDOWN_MAXIMUM_LINES) break;
    keptLines.push(line);
    keptLength += line.length + 1;
  }
  const openingMarkdown = keptLines.join("\n").trim();
  return openingMarkdown;
}

// ----------------------------------------------------------------------------------------------
// @desc Rate new notes, then read the suggestions waiting on the user. A small catalog is rated together with the
//   generally recommended tags the user does not have yet. A note the decision log says had a tag applied is not
//   rated, and the tags it says were rejected for a note are left out of that note's recommendations. When
//   CONFIDENT_SUGGESTION_LIMIT Confident suggestions are already waiting, no candidates are sought or rated, and rating
//   stops as soon as the newly rated notes bring the count to the limit. While CHANGED_NOTES_ONLY_SUGGESTION_COUNT
//   suggestions of any rating are waiting, only notes changed since the last completed analysis are considered. An
//   analysis is complete when candidates were sought and rating neither failed, lacked a provider, nor was stopped;
//   its start time is then stored as lastAnalyzedAt.
// @param {object} app - Amplenote app bridge.
// @param {object} [options] - An object with the following properties:
//   - {function} [candidateFinder=findTagNoteCandidates] - (app, { changedSince, now }) => candidates; injected for tests
//   - {function} [catalogReader=readTagCatalog] - (app, { now }) => catalog; injected for tests
//   - {function} [endpointFactory] - (app) => DecisionsEndpoint or null
//   - {number} [maximumNotesRated=MAXIMUM_NOTES_RATED_PER_LOAD] - New notes rated in this load
//   - {Date} [now=new Date()] - The load's time
//   - {function} [onProgress] - ({ ratedCount, totalCount }) => void, called before each note is rated
//   - {AbortSignal|null} [signal] - Stops rating before the next note
// @returns {Promise<object>} { providerMissing, ratingError, suggestions, unratedCount }: providerMissing is true
//   when notes await rating and nothing can rate them; ratingError is the message of a failed rating, or null;
//   unratedCount is 0 while the Confident limit is reached, since no more notes are being looked for.
export async function loadTagSuggestions(app, { candidateFinder = findTagNoteCandidates, catalogReader = readTagCatalog,
    endpointFactory = _defaultEndpoint, maximumNotesRated = MAXIMUM_NOTES_RATED_PER_LOAD, now = new Date(), onProgress,
    signal = null } = {}) {
  let state = await readSuggestedActionsState(app);
  if (!isTagCatalogFresh(state.tagCatalog, now)) {
    const tagCatalog = await catalogReader(app, { now });
    state = await updateSuggestedActionsState(app, currentState => { currentState.tagCatalog = tagCatalog; });
  }
  const catalogTags = catalogTagsWithRecommendedTags(state.tagCatalog?.tags || []);
  const decisions = await readSuggestionDecisions(app);
  const storedSuggestions = await readStoredTagSuggestions(app, { decisions, now, state });
  const confidentCount = storedSuggestions.filter(isConfidentSuggestion).length;
  const confidentNeeded = CONFIDENT_SUGGESTION_LIMIT - confidentCount;
  if (confidentNeeded <= 0) {
    logIfEnabled(`${ SERVICE_LOG_LABEL } Confident limit reached; not rating`, { confidentCount });
    return { providerMissing: false, ratingError: null, suggestions: storedSuggestions, unratedCount: 0 };
  }
  const changedSince = storedSuggestions.length >= CHANGED_NOTES_ONLY_SUGGESTION_COUNT ? state.lastAnalyzedAt : null;
  if (changedSince) logIfEnabled(`${ SERVICE_LOG_LABEL } many suggestions waiting; considering changed notes only`, { changedSince });
  const candidates = catalogTags.length ? await candidateFinder(app, { changedSince, now }) : [];
  const undecidedCandidates = candidates.filter(candidate => !decisions.appliedNoteUuids.has(candidate.noteHandle.uuid));
  const unratedCandidates = undecidedCandidates.filter(candidate => !isSuggestionSettled(state.tagSuggestions[candidate.noteHandle.uuid], now));
  const rating = await _rateCandidates(app, { candidates: unratedCandidates.slice(0, maximumNotesRated), catalogTags,
    confidentNeeded, endpointFactory, now, onProgress, rejectedTagsByNoteUuid: decisions.rejectedTagsByNoteUuid, signal });
  const suggestions = rating.state ? await readStoredTagSuggestions(app, { decisions, now, state: rating.state }) : storedSuggestions;
  const isAnalysisComplete = catalogTags.length > 0 && !rating.providerMissing && !rating.ratingError && !signal?.aborted;
  if (isAnalysisComplete) await updateSuggestedActionsState(app, currentState => { currentState.lastAnalyzedAt = now.toISOString(); });
  const isLimitReached = rating.confidentRatedCount >= confidentNeeded;
  const unratedCount = isLimitReached ? 0 : unratedCandidates.length - rating.ratedCount;
  return { providerMissing: rating.providerMissing, ratingError: rating.ratingError, suggestions, unratedCount };
}

// ----------------------------------------------------------------------------------------------
// @desc Join the load already in flight in this bundle, or start one. A reload always starts a new load, once the
//   one in flight has finished, so two loads never rate the same notes at once.
// @param {object} app - Amplenote app bridge.
// @param {object} [options] - { onProgress, reload = false }; onProgress is passed to a load this call starts.
// @returns {Promise<object>} What loadTagSuggestions returns.
export function loadTagSuggestionsOnce(app, { onProgress, reload = false } = {}) {
  if (sharedLoad && !reload) return sharedLoad;
  const previousLoad = sharedLoad ? sharedLoad.catch(() => null) : Promise.resolve();
  const load = previousLoad.then(() => loadTagSuggestions(app, { onProgress }));
  sharedLoad = load;
  load.catch(() => { if (sharedLoad === load) sharedLoad = null; });
  return load;
}

// ----------------------------------------------------------------------------------------------
// @desc The opening of a note as plain text, for the rating: task metadata comments, link targets, images, and
//   markdown markers are removed and whitespace is collapsed.
// @param {string|null} content - Note markdown.
// @returns {string} At most NOTE_EXCERPT_LENGTH characters.
export function noteExcerptFromContent(content) {
  if (typeof content !== "string") return "";
  const withoutComments = content.replace(/<!--[\s\S]*?-->/g, " ");
  const withoutImages = withoutComments.replace(/!\[[^\]]*\]\([^)]*\)/g, " ");
  const withLinkText = withoutImages.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  const withoutMarkers = withLinkText.replace(/^\s*(?:[-*+]\s+\[[ xX]?\]|[-*+]|#{1,6}|>|\d+\.)\s*/gm, "");
  const plainText = withoutMarkers.replace(/[*_`~]+/g, "").replace(/\s+/g, " ").trim();
  return plainText.slice(0, NOTE_EXCERPT_LENGTH);
}

// ----------------------------------------------------------------------------------------------
// @desc The open tasks in a note's markdown.
// @param {string|null} content - Note markdown.
// @returns {number} The count of unchecked task lines.
export function openTaskCountFromContent(content) {
  if (typeof content !== "string") return 0;
  const taskLines = content.match(/^\s*[-*+]\s+\[ \]/gm) || [];
  return taskLines.length;
}

// ----------------------------------------------------------------------------------------------
// @desc The suggestions waiting on the user, from the stored state, each note looked up again so its tags and update
//   time are current. A note that was deleted or archived, or created more than NOTE_CREATED_WINDOW_DAYS ago, is left
//   out, as is a recommendation the note now carries. A note that has a tag other than daily-jots keeps only its
//   Confident recommendations of tags the user already has, and is left out without one; every note's
//   recommendations are ordered most relevant first (see recommendationsForTaggedState).
//   The decision log is honored here too, since another device may have decided after this state was written: a note
//   that had a tag applied is left out, as is a tag rejected for its note.
//   Each recommendation gains the count of recently updated notes carrying its tag, from the cached tag catalog, when
//   the catalog holds the tag.
//   A suggestion stored without its note's visible size or opening has its note read once: whichever is missing is
//   measured and written back, and a note that qualified only as untagged, without tasks, and shows
//   fewer than MINIMUM_CONTENT_CHARACTERS is left out from then on.
// @param {object} app - Amplenote app bridge.
// @param {object} [options] - { decisions, now = new Date(), state }: the recorded decisions and the stored state, each
//   read from its note when not given.
// @returns {Promise<Array<object>>} { contentLength, excerpt, hasTasks, noteName, noteTags, noteUpdatedAt, noteUuid,
//   openCount, openingMarkdown, reasons, recommendations, seenCount, taskCount }, best-rated first; each recommendation is
//   { isNewTag, modelRating, noteCount, rating, tag }, noteCount being absent when unknown; taskCount is null for a suggestion
//   stored before tasks were counted, and seenCount is how many loads it stayed on screen long enough to count as seen.
export async function readStoredTagSuggestions(app, { decisions = null, now = new Date(), state = null } = {}) {
  const storedState = state || await readSuggestedActionsState(app);
  const { appliedNoteUuids, rejectedTagsByNoteUuid } = decisions || await readSuggestionDecisions(app);
  const suggestionEntries = Object.entries(storedState.tagSuggestions || {});
  const pendingEntries = suggestionEntries.filter(([noteUuid, suggestion]) => suggestion?.status === SUGGESTION_STATUS.pending
    && !appliedNoteUuids.has(noteUuid));
  const unrejectedEntries = pendingEntries.map(([noteUuid, suggestion]) => [noteUuid,
    { ...suggestion, recommendations: _unrejectedRecommendations(suggestion.recommendations, rejectedTagsByNoteUuid.get(noteUuid)) }]);
  const waitingEntries = unrejectedEntries.filter(([, suggestion]) => suggestion.recommendations.length);
  const rankedEntries = waitingEntries.sort(([, first], [, second]) => second.recommendations[0].rating - first.recommendations[0].rating);
  const readEntries = rankedEntries.slice(0, MAXIMUM_STORED_SUGGESTIONS_READ);
  // Pair each settled result with its entry by index: the app bridge's thenable does not chain .then() reliably.
  const settled = await Promise.allSettled(readEntries.map(([noteUuid]) => app.findNote({ uuid: noteUuid })));
  // A suggestion stored before its opening or its visible size was kept has its note's content read for it here.
  const settledContents = await Promise.allSettled(readEntries.map(([noteUuid, stored]) => (_isStoredMeasurementCurrent(stored)
    ? Promise.resolve(null) : app.getNoteContent({ uuid: noteUuid }))));
  const remeasuredByNoteUuid = new Map();
  readEntries.forEach(([noteUuid, stored], index) => {
    const content = settledContents[index].status === "fulfilled" ? settledContents[index].value : null;
    if (_isStoredMeasurementCurrent(stored) || typeof content !== "string") return;
    const openingMarkdown = typeof stored.openingMarkdown === "string" ? stored.openingMarkdown : openingMarkdownFromContent(content, stored.noteName);
    const visibleContentLength = typeof stored.visibleContentLength === "number" ? stored.visibleContentLength : visibleCharacterCount(content);
    remeasuredByNoteUuid.set(noteUuid, { openingMarkdown, visibleContentLength });
  });
  if (remeasuredByNoteUuid.size) await _storeRemeasuredSuggestions(app, remeasuredByNoteUuid);
  const noteCountByTag = _noteCountByTag(storedState.tagCatalog);
  const suggestions = [];
  readEntries.forEach(([noteUuid, storedEntry], index) => {
    const stored = { ...storedEntry, ...remeasuredByNoteUuid.get(noteUuid) };
    const handle = settled[index].status === "fulfilled" ? settled[index].value : null;
    if (!handle?.uuid || handle.archived || !isRecentlyCreated(handle, now)) return;
    if (_isVisiblyEmptyUntaggedSuggestion(stored)) return;
    const noteTags = Array.isArray(handle.tags) ? handle.tags.map(String) : [];
    const carriedTags = new Set(noteTags.flatMap(lineageFromTag));
    const uncarriedRecommendations = stored.recommendations.filter(({ tag }) => !carriedTags.has(tag));
    const shownRecommendations = recommendationsForTaggedState(uncarriedRecommendations, carriesFilingTag(noteTags));
    if (!shownRecommendations.length) return;
    const recommendations = shownRecommendations.map(recommendation => (noteCountByTag.has(recommendation.tag)
      ? { ...recommendation, noteCount: noteCountByTag.get(recommendation.tag) } : recommendation));
    suggestions.push({ contentLength: stored.visibleContentLength ?? stored.contentLength ?? 0, excerpt: stored.excerpt || "", hasTasks: !!stored.hasTasks,
      noteName: handle.name || stored.noteName || "Untitled", noteTags, noteUpdatedAt: handle.updated ?? handle.changed ?? stored.noteUpdatedAt ?? null,
      noteUuid, openCount: stored.openCount ?? null, openingMarkdown: _storedOpeningMarkdown(stored, settledContents[index], handle),
      reasons: stored.reasons || [], recommendations, seenCount: Number(stored.seenCount) || 0, taskCount: stored.taskCount ?? null });
  });
  return suggestions;
}

// ----------------------------------------------------------------------------------------------
// @desc Count one more showing of each note's suggestion, in one write, lowering its score on later loads. A note with
//   no stored suggestion is skipped.
// @param {object} app - Amplenote app bridge.
// @param {Array<string>} noteUuids - The notes whose suggestions stayed on screen long enough to count as seen.
// @returns {Promise<object>} The state as written.
export function recordSuggestionsSeen(app, noteUuids) {
  const seenAt = new Date().toISOString();
  return updateSuggestedActionsState(app, state => {
    noteUuids.forEach(noteUuid => {
      const suggestion = state.tagSuggestions[noteUuid];
      if (!suggestion) return;
      state.tagSuggestions[noteUuid] = { ...suggestion, lastSeenAt: seenAt, seenCount: (Number(suggestion.seenCount) || 0) + 1 };
    });
  });
}

// ----------------------------------------------------------------------------------------------
// @desc Take back an applied suggestion: remove the tags it added, offer it again, and record in the decision log that
//   it was undone, so the note may be offered tags again on every device.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { noteUuid, tags }: the tags the suggestion applied.
// @returns {Promise<void>} Resolves once the tags are removed and the state is written.
export async function undoAppliedTags(app, { noteUuid, tags }) {
  for (const tag of tags) await app.removeNoteTag({ uuid: noteUuid }, tag);
  await _recordSuggestionStatuses(app, { [noteUuid]: { appliedTags: [], status: SUGGESTION_STATUS.pending } });
  await appendSuggestionDecisions(app, [{ kind: SUGGESTION_DECISION.undone, noteUuid }]);
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc Add tags to a note one at a time, noting each the host declines or fails on rather than throwing.
// @param {object} app - Amplenote app bridge.
// @param {string} noteUuid - The note.
// @param {Array<string>} tags - The tags to add.
// @returns {Promise<object>} { appliedTags, failedTags }.
async function _addNoteTags(app, noteUuid, tags) {
  const appliedTags = [];
  const failedTags = [];
  for (const tag of tags) {
    let isAdded = false;
    try {
      isAdded = (await app.addNoteTag({ uuid: noteUuid }, tag)) === true;
    } catch (error) {
      logIfEnabled(`${ SERVICE_LOG_LABEL } could not add a tag`, { message: error?.message, noteUuid, tag });
    }
    (isAdded ? appliedTags : failedTags).push(tag);
  }
  return { appliedTags, failedTags };
}

// ----------------------------------------------------------------------------------------------
// @desc The endpoint ratings go through: a decision model when one is configured, otherwise the fast model asked
//   with the tag-fit prompt.
// @param {object} app - Amplenote app bridge.
// @returns {Promise<object|null>} The endpoint, or null when nothing can rate.
function _defaultEndpoint(app) {
  return decisionsEndpointForApp(app, { fastScorePromptBuilder: generativeTagFitPrompt });
}

// ----------------------------------------------------------------------------------------------
// @desc Log a note's best-rated tags, so a tag recommended for note after note can be traced to its ratings.
// @param {object} noteHandle - { name, uuid }.
// @param {Array<object>} ratedTags - { rating, tag }, as rateNoteTags returns them.
function _logTopRatings(noteHandle, ratedTags) {
  const rankedTags = [...ratedTags].sort((first, second) => second.rating - first.rating);
  const topRatings = rankedTags.slice(0, TOP_RATINGS_LOGGED).map(({ rating, tag }) => `${ tag }=${ rating }`);
  logIfEnabled(`${ SERVICE_LOG_LABEL } rated a note`, { noteName: noteHandle.name, ratedCount: ratedTags.length, topRatings });
}

// ----------------------------------------------------------------------------------------------
// @desc How many recently updated notes carry each tag in the catalog.
// @param {object|null} tagCatalog - The cached catalog: { tags }, each { noteCount, text }.
// @returns {Map<string, number>} Note counts keyed by tag; empty when there is no catalog.
function _noteCountByTag(tagCatalog) {
  const catalogTags = Array.isArray(tagCatalog?.tags) ? tagCatalog.tags : [];
  const countedTags = catalogTags.filter(entry => entry?.text && Number.isFinite(entry.noteCount));
  const noteCountByTag = new Map(countedTags.map(entry => [entry.text, entry.noteCount]));
  return noteCountByTag;
}

// ----------------------------------------------------------------------------------------------
// @desc Rate each candidate and store its recommendations as it is rated, less the tags rejected for its note. The
//   first failed rating stops the run, so an unreachable provider is not asked once per note, as does rating
//   confidentNeeded notes whose best tag shown is Confident (after recommendationsForTaggedState).
// @param {object} app - Amplenote app bridge.
// @param {object} options - { candidates, catalogTags, confidentNeeded, endpointFactory, now, onProgress,
//   rejectedTagsByNoteUuid, signal }: confidentNeeded is how many more Confident suggestions reach the limit;
//   rejectedTagsByNoteUuid maps a note UUID to the Set of tags the decision log says were rejected for it.
// @returns {Promise<object>} { confidentRatedCount, providerMissing, ratedCount, ratingError, state }: state is the last
//   state written, or null when nothing was rated.
async function _rateCandidates(app, { candidates, catalogTags, confidentNeeded = Infinity, endpointFactory, now, onProgress,
    rejectedTagsByNoteUuid = new Map(), signal }) {
  const result = { confidentRatedCount: 0, providerMissing: false, ratedCount: 0, ratingError: null, state: null };
  if (!candidates.length) return result;
  const endpoint = await endpointFactory(app);
  if (!endpoint) return { ...result, providerMissing: true };
  for (const candidate of candidates) {
    if (signal?.aborted || result.confidentRatedCount >= confidentNeeded) break;
    onProgress?.({ ratedCount: result.ratedCount, totalCount: candidates.length });
    try {
      const { noteHandle } = candidate;
      const content = candidate.content ?? await app.getNoteContent({ uuid: noteHandle.uuid });
      const note = { excerpt: noteExcerptFromContent(content), name: noteHandle.name, tags: noteHandle.tags };
      const ratedTags = await rateNoteTags({ catalogTags, endpoint, note, signal });
      if (signal?.aborted) break;
      _logTopRatings(noteHandle, ratedTags);
      const recommendations = _unrejectedRecommendations(recommendedTagsFromRatings(ratedTags), rejectedTagsByNoteUuid.get(noteHandle.uuid));
      const storedSuggestion = { excerpt: displayExcerptFromContent(content, noteHandle.name), hasTasks: !!candidate.hasTasks, noteName: noteHandle.name,
        noteUpdatedAt: noteHandle.updated ?? null, openCount: candidate.openCount ?? null,
        openingMarkdown: openingMarkdownFromContent(content, noteHandle.name), ratedAt: now.toISOString(),
        reasons: candidate.reasons, recommendations, status: SUGGESTION_STATUS.pending,
        taskCount: openTaskCountFromContent(content), visibleContentLength: visibleCharacterCount(content) };
      result.state = await updateSuggestedActionsState(app, state => { state.tagSuggestions[noteHandle.uuid] = storedSuggestion; });
      result.ratedCount += 1;
      const shownRecommendations = recommendationsForTaggedState(recommendations, carriesFilingTag(noteHandle.tags));
      if (isConfidentSuggestion({ recommendations: shownRecommendations })) result.confidentRatedCount += 1;
    } catch (error) {
      logIfEnabled(`${ SERVICE_LOG_LABEL } could not rate a note`, { message: error?.message, noteUuid: candidate.noteHandle.uuid });
      result.ratingError = error?.message || String(error);
      break;
    }
  }
  return result;
}

// ----------------------------------------------------------------------------------------------
// @desc Store a new status for each note's suggestion, keeping what was stored about it, in one write. A finished
//   shared load no longer describes the waiting suggestions, so it is forgotten and the next caller loads afresh.
// @param {object} app - Amplenote app bridge.
// @param {object} changesByNoteUuid - Each note UUID mapped to the fields to set, including status.
// @returns {Promise<object>} The state as written.
function _recordSuggestionStatuses(app, changesByNoteUuid) {
  sharedLoad = null;
  return updateSuggestedActionsState(app, state => {
    Object.entries(changesByNoteUuid).forEach(([noteUuid, changes]) => {
      const suggestion = state.tagSuggestions[noteUuid] || { ratedAt: new Date().toISOString(), recommendations: [] };
      state.tagSuggestions[noteUuid] = { ...suggestion, ...changes };
    });
  });
}

// ----------------------------------------------------------------------------------------------
// @desc A note's recommendations without the tags rejected for it.
// @param {Array<object>|undefined} recommendations - { tag, ... }, best first.
// @param {Set<string>|undefined} rejectedTags - The tags rejected for the note.
// @returns {Array<object>} The recommendations left, in order.
function _unrejectedRecommendations(recommendations, rejectedTags) {
  const allRecommendations = Array.isArray(recommendations) ? recommendations : [];
  if (!rejectedTags?.size) return allRecommendations;
  const unrejectedRecommendations = allRecommendations.filter(({ tag }) => !rejectedTags.has(tag));
  return unrejectedRecommendations;
}

// ----------------------------------------------------------------------------------------------
// @desc The opening's markdown for a stored suggestion: as stored, or else made from the note content read for it.
// @param {object} stored - The stored suggestion.
// @param {object} settledContent - The settled read of the note's content, whose value is null when none was read.
// @param {object} handle - The note's handle, for its name.
// @returns {string} The opening's markdown; "" when there is none.
function _storedOpeningMarkdown(stored, settledContent, handle) {
  if (typeof stored.openingMarkdown === "string") return stored.openingMarkdown;
  const content = settledContent?.status === "fulfilled" ? settledContent.value : null;
  return openingMarkdownFromContent(content, handle.name || stored.noteName);
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a stored suggestion already holds its opening's markdown and its note's visible size, so its note
//   need not be read when the suggestions are shown.
// @param {object} stored - A stored suggestion.
// @returns {boolean} True when both were stored.
function _isStoredMeasurementCurrent(stored) {
  return typeof stored.openingMarkdown === "string" && typeof stored.visibleContentLength === "number";
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a suggestion is for a note that qualified only as untagged, holds no tasks, and shows the reader fewer
//   than MINIMUM_CONTENT_CHARACTERS: a note that would not be found as a candidate today. A suggestion whose visible
//   size is unknown is kept.
// @param {object} stored - A stored suggestion, with visibleContentLength when it was measured.
// @returns {boolean} True when the suggestion should be left out.
function _isVisiblyEmptyUntaggedSuggestion(stored) {
  if (typeof stored.visibleContentLength !== "number" || stored.visibleContentLength >= MINIMUM_CONTENT_CHARACTERS) return false;
  const reasons = Array.isArray(stored.reasons) ? stored.reasons : [];
  const isUntaggedOnly = reasons.length === 1 && reasons[0] === CANDIDATE_REASON.untagged;
  return isUntaggedOnly && !stored.hasTasks && !stored.taskCount;
}

// ----------------------------------------------------------------------------------------------
// @desc Write back the opening and visible size measured for suggestions stored without them, in one write, so their
//   notes are not read again on later loads. A failed write is logged and the suggestions are still shown.
// @param {object} app - Amplenote app bridge.
// @param {Map<string, object>} remeasuredByNoteUuid - Note UUID to { openingMarkdown, visibleContentLength }.
// @returns {Promise<void>} Resolves once the write is done or has failed.
async function _storeRemeasuredSuggestions(app, remeasuredByNoteUuid) {
  try {
    await updateSuggestedActionsState(app, state => {
      remeasuredByNoteUuid.forEach((measurement, noteUuid) => {
        const suggestion = state.tagSuggestions[noteUuid];
        if (suggestion) state.tagSuggestions[noteUuid] = { ...suggestion, ...measurement };
      });
    });
  } catch (error) {
    logIfEnabled(`${ SERVICE_LOG_LABEL } could not store remeasured suggestions`, { message: error?.message });
  }
}
