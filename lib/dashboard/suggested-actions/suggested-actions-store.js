// Keep Suggested Actions' state in one archived note, as a fenced JSON block: the tag catalog, rebuilt once it is a
// day old, and each note's tag suggestion, so a note is rated once and a suggestion the user applied or dismissed is
// not offered again. It also keeps when notes were last searched for and rated (lastAnalyzedAt), so a load with plenty
// of suggestions already waiting can consider only the notes changed since then. Updates are applied one at a time in this bundle, each reading the note fresh, so two quick
// clicks cannot overwrite each other.
import { DASHBOARD_NOTE_TAG } from "constants/settings";
import { jsonFenceContent } from "util/json-utility";
import { logIfEnabled } from "util/log";

export const SUGGESTED_ACTIONS_NOTE_NAME = "Dashboard Suggested Actions Data";
export const SUGGESTION_STATUS = Object.freeze({ applied: "applied", dismissed: "dismissed", pending: "pending" });
export const TAG_CATALOG_MAXIMUM_AGE_MILLISECONDS = 24 * 60 * 60 * 1000;
// A note rated with nothing to recommend is rated again after this long, since the catalog may have grown a fit.
export const UNMATCHED_RERATE_MILLISECONDS = 14 * 24 * 60 * 60 * 1000;
const DAY_MILLISECONDS = 86400000;
const STORE_LOG_LABEL = "[suggested-actions-store]";
// Suggestions older than this are dropped when the note is written, keeping it well under the host's write limit.
const SUGGESTION_RETENTION_DAYS = 120;
const STATE_VERSION = 1;

let pendingUpdate = Promise.resolve(); // {Promise} The last queued update; the next one waits for it.

// ----------------------------------------------------------------------------------------------
// @desc An empty state.
// @returns {object} { lastAnalyzedAt: null, tagCatalog: null, tagSuggestions: {}, version }: lastAnalyzedAt becomes the
//   ISO time the last completed search for notes to rate began.
export function emptySuggestedActionsState() {
  return { lastAnalyzedAt: null, tagCatalog: null, tagSuggestions: {}, version: STATE_VERSION };
}

// ----------------------------------------------------------------------------------------------
// @desc Whether the stored catalog is present and younger than TAG_CATALOG_MAXIMUM_AGE_MILLISECONDS.
// @param {object|null} tagCatalog - The stored catalog.
// @param {Date} [now=new Date()] - The time compared against.
// @returns {boolean} True when the catalog can be used without rebuilding it.
export function isTagCatalogFresh(tagCatalog, now = new Date()) {
  const builtAt = Date.parse(tagCatalog?.builtAt);
  return Array.isArray(tagCatalog?.tags) && Number.isFinite(builtAt) && now.getTime() - builtAt < TAG_CATALOG_MAXIMUM_AGE_MILLISECONDS;
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a note's stored suggestion is settled, so the note is not rated again: it was applied or dismissed,
//   it has recommendations waiting, or it was rated recently and nothing fit.
// @param {object|undefined} suggestion - The stored suggestion.
// @param {Date} [now=new Date()] - The time compared against.
// @returns {boolean} True when the note needs no new rating.
export function isSuggestionSettled(suggestion, now = new Date()) {
  if (!suggestion) return false;
  if (suggestion.status !== SUGGESTION_STATUS.pending || suggestion.recommendations?.length) return true;
  return now.getTime() - Date.parse(suggestion.ratedAt) < UNMATCHED_RERATE_MILLISECONDS;
}

// ----------------------------------------------------------------------------------------------
// @desc Parse the state from the note's markdown, falling back to an empty state for a missing or corrupt block.
// @param {string|null} content - Note markdown.
// @returns {object} The state.
export function suggestedActionsStateFromContent(content) {
  const jsonText = jsonFenceContent(content);
  if (!jsonText) return emptySuggestedActionsState();
  try {
    const parsed = JSON.parse(jsonText);
    const tagSuggestions = parsed?.tagSuggestions && typeof parsed.tagSuggestions === "object" ? parsed.tagSuggestions : {};
    const lastAnalyzedAt = typeof parsed?.lastAnalyzedAt === "string" ? parsed.lastAnalyzedAt : null;
    return { lastAnalyzedAt, tagCatalog: parsed?.tagCatalog ?? null, tagSuggestions, version: STATE_VERSION };
  } catch (error) {
    logIfEnabled(`${ STORE_LOG_LABEL } could not parse the stored state`, error?.message);
    return emptySuggestedActionsState();
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Render the state as the note's markdown, dropping suggestions older than SUGGESTION_RETENTION_DAYS.
// @param {object} state - The state.
// @param {Date} [now=new Date()] - The time retention is measured from.
// @returns {string} Note markdown.
export function noteContentFromSuggestedActionsState(state, now = new Date()) {
  const retentionStart = now.getTime() - SUGGESTION_RETENTION_DAYS * DAY_MILLISECONDS;
  const suggestionEntries = Object.entries(state.tagSuggestions || {});
  const keptEntries = suggestionEntries.filter(([, suggestion]) => Date.parse(suggestion?.ratedAt) >= retentionStart);
  const keptState = { ...state, tagSuggestions: Object.fromEntries(keptEntries), version: STATE_VERSION };
  return ["# Suggested Actions data", "",
    "This archived note is maintained by the dashboard plugin's Suggested Actions widget. It caches the tags used on "
      + "recently updated notes, and remembers which tag suggestions were applied or dismissed.",
    "", "```json", JSON.stringify(keptState), "```", ""].join("\n");
}

// ----------------------------------------------------------------------------------------------
// @desc Read the stored state, or an empty state when the note does not exist yet or cannot be read.
// @param {object} app - Amplenote app bridge.
// @returns {Promise<object>} The state.
export async function readSuggestedActionsState(app) {
  const noteUuid = await _storeNoteUuid(app, { create: false });
  if (!noteUuid) return emptySuggestedActionsState();
  const content = await app.getNoteContent({ uuid: noteUuid });
  return suggestedActionsStateFromContent(typeof content === "string" ? content : "");
}

// ----------------------------------------------------------------------------------------------
// @desc Apply a change to the stored state and write it, creating the note on first use. Updates run one at a time.
// @param {object} app - Amplenote app bridge.
// @param {function} applyChange - (state) => void, changing the state in place.
// @returns {Promise<object>} The state as written.
export function updateSuggestedActionsState(app, applyChange) {
  const update = pendingUpdate.then(async () => {
    const state = await readSuggestedActionsState(app);
    applyChange(state);
    const noteUuid = await _storeNoteUuid(app, { create: true });
    await app.replaceNoteContent({ uuid: noteUuid }, noteContentFromSuggestedActionsState(state));
    return state;
  });
  pendingUpdate = update.catch(() => null);
  return update;
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc The store note's UUID, created archived when asked to and missing.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { create }.
// @returns {Promise<string|null>} The UUID, or null when the note is missing and was not created.
async function _storeNoteUuid(app, { create }) {
  const found = await app.findNote({ name: SUGGESTED_ACTIONS_NOTE_NAME, tags: [DASHBOARD_NOTE_TAG] });
  if (found?.uuid) return found.uuid;
  if (!create) return null;
  const created = await app.createNote(SUGGESTED_ACTIONS_NOTE_NAME, [DASHBOARD_NOTE_TAG], { archive: true });
  const noteUuid = typeof created === "object" ? created?.uuid : created;
  if (!noteUuid) throw new Error("Could not create the Suggested Actions data note");
  logIfEnabled(`${ STORE_LOG_LABEL } created the data note`, { noteUuid });
  return noteUuid;
}
