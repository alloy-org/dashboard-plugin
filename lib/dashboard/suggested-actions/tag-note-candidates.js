// Find the notes Suggested Actions offers tags for. Three kinds of note qualify:
//   - untagged: created in the past 30 days, holding a task or at least 200 characters, and carrying no tag, or only
//     daily-jots when the note is not today's jot
//   - outside a task domain: holding open tasks, changed in the past 90 days, listed by no task domain, and not
//     carrying the todo tag that the dashboard's task-domain fallback applies on its own
//   - frequently opened: opened at least 50 times in the past quarter while carrying no tag. A note never ages out of
//     this kind, so one that has a tag is left alone: otherwise a note the user tagged could come back once its
//     decision ages out of the decision log
// A note may qualify more than one way; it is listed once, with every reason.
import { DASHBOARD_NOTE_TAG, DEFAULT_PLANNING_TAG } from "constants/settings";
import { logIfEnabled } from "util/log";
import { arrayFromFilterNotesResult } from "util/note-handles";
import { todayDailyJotNoteName } from "util/task-util";

export const AUTO_APPLIED_DOMAIN_TAG = "todo";
export const CANDIDATE_REASON = Object.freeze({ frequentlyOpened: "frequently-opened", outsideTaskDomain: "outside-task-domain",
  untagged: "untagged" });
export const FREQUENT_OPEN_MINIMUM = 50;
export const MINIMUM_CONTENT_CHARACTERS = 200;
export const TASK_NOTE_WINDOW_DAYS = 90;
export const UNTAGGED_NOTE_WINDOW_DAYS = 30;
const CANDIDATES_LOG_LABEL = "[suggested-actions-candidates]";
const DAILY_JOTS_TAG = "daily-jots";
const DAY_MILLISECONDS = 86400000;
// Tags marking notes the dashboard writes or plans in, never offered tags of their own.
const EXCLUDED_NOTE_TAGS = [DASHBOARD_NOTE_TAG, DEFAULT_PLANNING_TAG, "starter-notes"];
// How many recently opened notes are asked for their open counts, and how many are read past to find them.
const MAXIMUM_OPEN_COUNT_LOOKUPS = 40;
const MAXIMUM_OPENED_NOTES_SCANNED = 150;
// Caps on notes kept per kind, protecting mobile clients from long runs of bridge calls.
const MAXIMUM_CANDIDATES_PER_REASON = 40;

// ----------------------------------------------------------------------------------------------
// @desc Find every note that qualifies, frequently opened notes first, then notes outside a task domain, then
//   untagged notes. A host call that fails leaves out the notes it would have found.
// @param {object} app - Amplenote app bridge.
// @param {object} [options] - { now = new Date() }.
// @returns {Promise<Array<object>>} { content, hasTasks, noteHandle, openCount, reasons }: noteHandle is { name, tags,
//   updated, uuid }; content is the note's markdown when it was read to measure it, otherwise null; hasTasks is true
//   for a note with open tasks; openCount is the quarter's open count when it was read, otherwise null.
export async function findTagNoteCandidates(app, { now = new Date() } = {}) {
  const taskNoteHandles = await _settledNoteHandles(app.filterNotes({ group: "taskLists" }, "changed"));
  const taskNoteUuids = new Set(taskNoteHandles.map(handle => handle?.uuid).filter(Boolean));
  const frequentCandidates = await _frequentlyOpenedCandidates(app);
  const outsideCandidates = await _outsideTaskDomainCandidates(app, { now, taskNoteHandles });
  const untaggedCandidates = await _untaggedCandidates(app, { now, taskNoteUuids });
  const mergedList = mergedCandidates([...frequentCandidates, ...outsideCandidates, ...untaggedCandidates]);
  const candidates = mergedList.map(candidate => ({ ...candidate, hasTasks: taskNoteUuids.has(candidate.noteHandle.uuid) }));
  logIfEnabled(`${ CANDIDATES_LOG_LABEL } found`, { candidateCount: candidates.length, frequentCount: frequentCandidates.length,
    outsideCount: outsideCandidates.length, untaggedCount: untaggedCandidates.length });
  return candidates;
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a note counts as untagged: it carries no tag, or only daily-jots while not being today's jot.
// @param {object} handle - Note handle with name and tags.
// @param {string} todayJotName - Today's daily jot name.
// @returns {boolean} True when the note is offered tags as untagged.
export function isEffectivelyUntagged(handle, todayJotName) {
  const tags = _tagsOf(handle);
  if (!tags.length) return true;
  const onlyDailyJots = tags.every(tag => tag === DAILY_JOTS_TAG || tag.startsWith(`${ DAILY_JOTS_TAG }/`));
  return onlyDailyJots && handle.name !== todayJotName;
}

// ----------------------------------------------------------------------------------------------
// @desc Combine candidates naming the same note, keeping the first one's position and every reason.
// @param {Array<object>} candidates - Candidates, possibly repeating a note.
// @returns {Array<object>} One candidate per note.
export function mergedCandidates(candidates) {
  const candidatesByUuid = new Map();
  for (const candidate of candidates) {
    const existing = candidatesByUuid.get(candidate.noteHandle.uuid);
    if (!existing) {
      candidatesByUuid.set(candidate.noteHandle.uuid, { ...candidate, reasons: [...candidate.reasons] });
      continue;
    }
    for (const reason of candidate.reasons) if (!existing.reasons.includes(reason)) existing.reasons.push(reason);
    existing.content = existing.content ?? candidate.content;
    existing.openCount = existing.openCount ?? candidate.openCount;
  }
  return [...candidatesByUuid.values()];
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc A candidate in the shape findTagNoteCandidates returns, its handle rebuilt so it is never written through.
// @param {object} handle - Note handle from the host.
// @param {string} reason - A CANDIDATE_REASON value.
// @param {object} [details] - { content = null, openCount = null }.
// @returns {object} The candidate.
function _candidate(handle, reason, { content = null, openCount = null } = {}) {
  const noteHandle = { name: handle.name || "", tags: _tagsOf(handle), updated: handle.updated ?? handle.changed ?? null,
    uuid: handle.uuid };
  return { content, noteHandle, openCount, reasons: [reason] };
}

// ----------------------------------------------------------------------------------------------
// @desc Recently opened notes carrying no tag, opened FREQUENT_OPEN_MINIMUM times or more this quarter.
// @param {object} app - Amplenote app bridge.
// @returns {Promise<Array<object>>} Candidates.
async function _frequentlyOpenedCandidates(app) {
  if (typeof app.getNoteOpenCounts !== "function") return [];
  const openedHandles = await _settledNoteHandles(app.filterNotes({}, "opened"));
  const scannedHandles = openedHandles.slice(0, MAXIMUM_OPENED_NOTES_SCANNED);
  const eligibleHandles = scannedHandles.filter(handle => _isOfferable(handle) && !_tagsOf(handle).length);
  const lookedUpHandles = eligibleHandles.slice(0, MAXIMUM_OPEN_COUNT_LOOKUPS);
  // Pair each settled result with its handle by index: the app bridge's thenable does not chain .then() reliably.
  const settled = await Promise.allSettled(lookedUpHandles.map(handle => app.getNoteOpenCounts({ uuid: handle.uuid })));
  const candidates = [];
  lookedUpHandles.forEach((handle, index) => {
    const quarterCount = Number(settled[index].status === "fulfilled" ? settled[index].value?.quarter : NaN);
    if (quarterCount >= FREQUENT_OPEN_MINIMUM) {
      candidates.push(_candidate(handle, CANDIDATE_REASON.frequentlyOpened, { openCount: quarterCount }));
    }
  });
  return candidates.slice(0, MAXIMUM_CANDIDATES_PER_REASON);
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a note may be offered tags at all: it is unarchived and is not a note the dashboard writes.
// @param {object} handle - Note handle.
// @returns {boolean} True when the note may be offered tags.
function _isOfferable(handle) {
  if (!handle?.uuid || handle.archived) return false;
  return !_tagsOf(handle).some(tag => EXCLUDED_NOTE_TAGS.some(excluded => tag === excluded || tag.startsWith(`${ excluded }/`)));
}

// ----------------------------------------------------------------------------------------------
// @desc Notes with open tasks that no task domain lists. A notebook without task domains has none, since every note
//   would otherwise qualify.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { now, taskNoteHandles }.
// @returns {Promise<Array<object>>} Candidates.
async function _outsideTaskDomainCandidates(app, { now, taskNoteHandles }) {
  if (typeof app.getTaskDomains !== "function") return [];
  let taskDomains = [];
  try {
    const result = await app.getTaskDomains();
    taskDomains = Array.isArray(result) ? result : [];
  } catch (error) {
    logIfEnabled(`${ CANDIDATES_LOG_LABEL } could not read task domains`, error?.message);
  }
  if (!taskDomains.length) return [];
  const domainNoteUuids = new Set(taskDomains.flatMap(domain => (Array.isArray(domain?.notes) ? domain.notes : []).map(note => note?.uuid)));
  const windowStart = now.getTime() - TASK_NOTE_WINDOW_DAYS * DAY_MILLISECONDS;
  const outsideHandles = taskNoteHandles.filter(handle => _isOfferable(handle) && !domainNoteUuids.has(handle.uuid)
    && !_tagsOf(handle).includes(AUTO_APPLIED_DOMAIN_TAG) && Date.parse(handle.changed ?? handle.updated) >= windowStart);
  const candidates = outsideHandles.map(handle => _candidate(handle, CANDIDATE_REASON.outsideTaskDomain));
  return candidates.slice(0, MAXIMUM_CANDIDATES_PER_REASON);
}

// ----------------------------------------------------------------------------------------------
// @desc Await a filterNotes call as an array, treating a failure as no notes.
// @param {*} filterNotesResult - The filterNotes call's return value.
// @returns {Promise<Array<object>>} Note handles.
async function _settledNoteHandles(filterNotesResult) {
  try {
    return await arrayFromFilterNotesResult(filterNotesResult);
  } catch (error) {
    logIfEnabled(`${ CANDIDATES_LOG_LABEL } filterNotes failed`, error?.message);
    return [];
  }
}

// ----------------------------------------------------------------------------------------------
// @desc The tags on a note handle as text.
// @param {object} handle - Note handle.
// @returns {Array<string>} Tag names.
function _tagsOf(handle) {
  return Array.isArray(handle?.tags) ? handle.tags.map(String) : [];
}

// ----------------------------------------------------------------------------------------------
// @desc Recently created notes that count as untagged and hold a task or MINIMUM_CONTENT_CHARACTERS of content. A note
//   without open tasks is read to measure it, and its content is kept for the excerpt.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { now, taskNoteUuids }.
// @returns {Promise<Array<object>>} Candidates.
async function _untaggedCandidates(app, { now, taskNoteUuids }) {
  const untaggedHandles = await _settledNoteHandles(app.filterNotes({ group: "untagged" }, "created"));
  const jotHandles = await _settledNoteHandles(app.filterNotes({ tag: DAILY_JOTS_TAG }, "created"));
  const windowStart = now.getTime() - UNTAGGED_NOTE_WINDOW_DAYS * DAY_MILLISECONDS;
  const todayJotName = todayDailyJotNoteName(now);
  const recentHandles = [...untaggedHandles, ...jotHandles].filter(handle => _isOfferable(handle)
    && Date.parse(handle.created) >= windowStart && isEffectivelyUntagged(handle, todayJotName));
  const taskHandles = recentHandles.filter(handle => taskNoteUuids.has(handle.uuid));
  const candidates = taskHandles.map(handle => _candidate(handle, CANDIDATE_REASON.untagged));
  const measuredHandles = recentHandles.filter(handle => !taskNoteUuids.has(handle.uuid)).slice(0, MAXIMUM_CANDIDATES_PER_REASON);
  const settled = await Promise.allSettled(measuredHandles.map(handle => app.getNoteContent({ uuid: handle.uuid })));
  measuredHandles.forEach((handle, index) => {
    const content = settled[index].status === "fulfilled" && typeof settled[index].value === "string" ? settled[index].value : "";
    if (content.trim().length >= MINIMUM_CONTENT_CHARACTERS) candidates.push(_candidate(handle, CANDIDATE_REASON.untagged, { content }));
  });
  return mergedCandidates(candidates).slice(0, MAXIMUM_CANDIDATES_PER_REASON);
}
