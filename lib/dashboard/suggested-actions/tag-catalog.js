// The tags a note may be recommended, gathered from the notes the user updated in the past 90 days. Each tag carries
// how many of those notes hold it and the names of the five most recently updated, so a decisions model judging
// whether a tag fits a note sees what the user actually files under it. A child tag also counts toward each of its
// ancestors, so "work" is a candidate when only "work/acme" is applied, which lets the hierarchy adjustment compare a
// parent with its children.
import { DASHBOARD_NOTE_TAG, DEFAULT_PLANNING_TAG } from "constants/settings";
import { logIfEnabled } from "util/log";

export const EXAMPLE_NOTES_PER_TAG = 5;
export const MAXIMUM_CATALOG_TAGS = 200;
export const TAG_CATALOG_WINDOW_DAYS = 90;
const CATALOG_LOG_LABEL = "[suggested-actions-tag-catalog]";
const DAY_MILLISECONDS = 86400000;
// Example note names are clipped so the catalog, which is cached in a note, stays small.
const EXAMPLE_NOTE_NAME_LENGTH = 60;
// Tags the host or the dashboard applies on its own, which say nothing about a note's subject.
const EXCLUDED_CATALOG_TAGS = ["daily-jots", "starter-notes", DASHBOARD_NOTE_TAG, DEFAULT_PLANNING_TAG];
// Cap on notes read while building the catalog, protecting mobile clients in a very large notebook.
const MAXIMUM_CATALOG_NOTES_SCANNED = 3000;

// ----------------------------------------------------------------------------------------------
// @desc A tag and each of its ancestors, broadest first: "work/acme/launch" gives "work", "work/acme", and itself.
// @param {string} tag - Tag text.
// @returns {Array<string>} The tag's lineage.
export function lineageFromTag(tag) {
  const segments = String(tag).split("/").filter(Boolean);
  const lineage = segments.map((_segment, index) => segments.slice(0, index + 1).join("/"));
  return lineage;
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a tag is one the catalog leaves out, or a child of one.
// @param {string} tag - Tag text.
// @returns {boolean} True when the tag never describes a note's subject.
export function isExcludedCatalogTag(tag) {
  return EXCLUDED_CATALOG_TAGS.some(excludedTag => tag === excludedTag || String(tag).startsWith(`${ excludedTag }/`));
}

// ----------------------------------------------------------------------------------------------
// @desc Build the catalog from note handles. Handles are read most recently updated first, so the first five names
//   a tag collects are its five most recently updated notes. Archived notes, notes the dashboard writes, and notes
//   updated before the window are skipped.
// @param {Array<object>} noteHandles - Note handles carrying name, tags, and updated or changed.
// @param {object} options - An object with the following properties:
//   - {Date} [now=new Date()] - End of the window
//   - {number} [maximumTags=MAXIMUM_CATALOG_TAGS] - How many tags to keep, most widely applied first
// @returns {Array<object>} { exampleNoteNames, latestUpdatedAt, noteCount, text } for each kept tag.
export function tagCatalogFromNoteHandles(noteHandles, { maximumTags = MAXIMUM_CATALOG_TAGS, now = new Date() } = {}) {
  const windowStart = now.getTime() - TAG_CATALOG_WINDOW_DAYS * DAY_MILLISECONDS;
  const datedHandles = noteHandles.map(handle => ({ handle, updatedAt: _updatedMilliseconds(handle) }));
  const windowHandles = datedHandles.filter(({ handle, updatedAt }) => updatedAt >= windowStart && !handle?.archived);
  const newestFirstHandles = windowHandles.sort((first, second) => second.updatedAt - first.updatedAt);
  const entriesByTag = new Map();
  for (const { handle, updatedAt } of newestFirstHandles) {
    const tags = Array.isArray(handle.tags) ? handle.tags.map(String) : [];
    if (tags.some(tag => tag === DASHBOARD_NOTE_TAG || tag.startsWith(`${ DASHBOARD_NOTE_TAG }/`))) continue;
    const noteTags = new Set(tags.filter(tag => !isExcludedCatalogTag(tag)).flatMap(lineageFromTag));
    for (const tag of noteTags) _recordTagNote(entriesByTag, tag, { handle, updatedAt });
  }
  const entries = [...entriesByTag.values()];
  const rankedEntries = entries.sort((first, second) => second.noteCount - first.noteCount
    || second.latestUpdatedAt - first.latestUpdatedAt || first.text.localeCompare(second.text));
  const keptEntries = rankedEntries.slice(0, maximumTags);
  return keptEntries;
}

// ----------------------------------------------------------------------------------------------
// @desc Read the notes updated in the past 90 days and build the catalog from them, timing the read so the cache's
//   value can be judged from the Debug Console. Notes arrive most recently updated first, so the read stops at the
//   first note older than the window.
// @param {object} app - Amplenote app bridge.
// @param {object} [options] - { now = new Date() }.
// @returns {Promise<object>} { buildMilliseconds, builtAt, scannedNoteCount, tags }.
export async function readTagCatalog(app, { now = new Date() } = {}) {
  const startedAt = Date.now();
  const windowStart = now.getTime() - TAG_CATALOG_WINDOW_DAYS * DAY_MILLISECONDS;
  const noteHandles = [];
  for await (const handle of (await app.filterNotes({}, "updated"))) {
    if (!handle?.uuid) continue;
    if (_updatedMilliseconds(handle) < windowStart) break;
    noteHandles.push(handle);
    if (noteHandles.length >= MAXIMUM_CATALOG_NOTES_SCANNED) break;
  }
  const tags = tagCatalogFromNoteHandles(noteHandles, { now });
  const buildMilliseconds = Date.now() - startedAt;
  logIfEnabled(`${ CATALOG_LOG_LABEL } built`, { buildMilliseconds, scannedNoteCount: noteHandles.length, tagCount: tags.length });
  return { buildMilliseconds, builtAt: now.toISOString(), scannedNoteCount: noteHandles.length, tags };
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc Count one note toward a tag, keeping its name while the tag holds fewer than EXAMPLE_NOTES_PER_TAG.
// @param {Map<string, object>} entriesByTag - Catalog entries keyed by tag text, updated in place.
// @param {string} tag - Tag text.
// @param {object} note - { handle, updatedAt }.
function _recordTagNote(entriesByTag, tag, { handle, updatedAt }) {
  if (!entriesByTag.has(tag)) entriesByTag.set(tag, { exampleNoteNames: [], latestUpdatedAt: updatedAt, noteCount: 0, text: tag });
  const entry = entriesByTag.get(tag);
  entry.noteCount += 1;
  const noteName = String(handle.name || "").trim().slice(0, EXAMPLE_NOTE_NAME_LENGTH);
  if (noteName && entry.exampleNoteNames.length < EXAMPLE_NOTES_PER_TAG) entry.exampleNoteNames.push(noteName);
}

// ----------------------------------------------------------------------------------------------
// @desc When a note was last updated, by anyone, falling back to the current user's last change.
// @param {object} handle - Note handle.
// @returns {number} Epoch milliseconds, or 0 when the handle carries no readable date.
function _updatedMilliseconds(handle) {
  const updatedAt = Date.parse(handle?.updated ?? handle?.changed);
  return Number.isFinite(updatedAt) ? updatedAt : 0;
}
