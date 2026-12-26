// Seed the browser dev app's Suggested Actions data note with tag suggestions for the "suggested-actions-samples"
// notes, so the widget always has at least DEV_MINIMUM_TAG_SUGGESTIONS rows to show and page through, whether or not
// a decision model is configured in .env. Seeding runs at init and only tops up: when fewer suggestions are waiting
// than the minimum, each seeded note's suggestion is put back to waiting, including one applied or dismissed earlier.
import { displayExcerptFromContent, openingMarkdownFromContent, openTaskCountFromContent } from "dashboard/suggested-actions/suggested-actions-service";
import { readSuggestedActionsState, SUGGESTION_STATUS,
  updateSuggestedActionsState } from "dashboard/suggested-actions/suggested-actions-store";
import { CANDIDATE_REASON } from "dashboard/suggested-actions/tag-note-candidates";
import { sampleNoteContentFromUUID, SAMPLE_NOTE_HANDLES } from "util/dev-sample-notes";
import { logIfEnabled } from "util/log";
import { visibleCharacterCount } from "util/visible-note-text";

export const DEV_MINIMUM_TAG_SUGGESTIONS = 7;
// What a rating would have recommended for each sample note, best first.
const SEEDED_SUGGESTIONS_BY_UUID = {
  "note-suggest-1": { reasons: [CANDIDATE_REASON.untagged], recommendations: [{ rating: 97, tag: "work/content" },
    { rating: 93, tag: "work/marketing" }, { rating: 91, tag: "work/ipad-demo" }] },
  "note-suggest-2": { reasons: [CANDIDATE_REASON.untagged], recommendations: [{ rating: 95, tag: "work/competition" },
    { rating: 90, tag: "work/content" }] },
  "note-suggest-3": { reasons: [CANDIDATE_REASON.untagged], recommendations: [{ rating: 94, tag: "work/development" }] },
  "note-suggest-4": { reasons: [CANDIDATE_REASON.untagged], recommendations: [{ rating: 96, tag: "work/marketing" },
    { rating: 92, tag: "work/content" }] },
  "note-suggest-5": { reasons: [CANDIDATE_REASON.untagged], recommendations: [{ rating: 98, tag: "personal/home" },
    { rating: 91, tag: "personal/finance" }] },
  "note-suggest-6": { reasons: [CANDIDATE_REASON.outsideTaskDomain], recommendations: [{ rating: 97, tag: "personal/fitness" }] },
  "note-suggest-7": { reasons: [CANDIDATE_REASON.untagged], recommendations: [{ rating: 86, tag: "work/content" }] },
  "note-suggest-8": { reasons: [CANDIDATE_REASON.frequentlyOpened], openCount: 64, recommendations: [{ rating: 93, tag: "personal/reading" }] },
};

// ----------------------------------------------------------------------------------------------
// @desc Top up the waiting tag suggestions to DEV_MINIMUM_TAG_SUGGESTIONS from the seeded sample notes.
// @param {object} app - The browser dev app.
// @param {object} [options] - { now = new Date() }.
// @returns {Promise<number>} How many suggestions were seeded; 0 when enough were already waiting.
export async function seedDevTagSuggestions(app, { now = new Date() } = {}) {
  const state = await readSuggestedActionsState(app);
  const waitingSuggestions = Object.values(state.tagSuggestions).filter(suggestion => suggestion?.status === SUGGESTION_STATUS.pending
    && suggestion.recommendations?.length);
  if (waitingSuggestions.length >= DEV_MINIMUM_TAG_SUGGESTIONS) return 0;
  const sampleHandles = SAMPLE_NOTE_HANDLES["suggested-actions-samples"] || [];
  const seededEntries = sampleHandles.map(handle => [handle.uuid, _seededSuggestionFromHandle(handle, now)]);
  await updateSuggestedActionsState(app, currentState => {
    for (const [noteUuid, suggestion] of seededEntries) currentState.tagSuggestions[noteUuid] = suggestion;
  });
  logIfEnabled("[dev-suggested-actions-seed] seeded tag suggestions", { seededCount: seededEntries.length });
  return seededEntries.length;
}

// ----------------------------------------------------------------------------------------------
// @desc A waiting suggestion for one sample note, shaped as a rating would have stored it.
// @param {object} handle - The sample note handle.
// @param {Date} now - The seeding time, stored as the rating time.
// @returns {object} The stored suggestion.
function _seededSuggestionFromHandle(handle, now) {
  const content = sampleNoteContentFromUUID(handle.uuid) || "";
  const seeded = SEEDED_SUGGESTIONS_BY_UUID[handle.uuid];
  return { excerpt: displayExcerptFromContent(content, handle.name), hasTasks: handle.hasTasks !== false,
    noteName: handle.name, noteUpdatedAt: handle.updated ?? null, openCount: seeded.openCount ?? null,
    openingMarkdown: openingMarkdownFromContent(content, handle.name), ratedAt: now.toISOString(),
    reasons: seeded.reasons, recommendations: seeded.recommendations, status: SUGGESTION_STATUS.pending,
    taskCount: openTaskCountFromContent(content), visibleContentLength: visibleCharacterCount(content) };
}
