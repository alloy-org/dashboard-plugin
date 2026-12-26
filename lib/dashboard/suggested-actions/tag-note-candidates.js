// Find the notes Suggested Actions offers tags for. Three kinds of note qualify:
//   - untagged: created in the past 30 days, holding a task or at least 200 characters the reader can see, and carrying
//     no tag, or only daily-jots
//   - outside a task domain: holding open tasks, changed in the past 90 days, listed by no task domain, and not
//     carrying the todo tag that the dashboard's task-domain fallback applies on its own
//   - frequently opened: opened at least 50 times in the past quarter while carrying no tag. A note never ages out of
//     this kind, so one that has a tag is left alone: otherwise a note the user tagged could come back once its
//     decision ages out of the decision log
// A note may qualify more than one way; it is listed once, with every reason. Whatever the kind, a note created more
// than NOTE_CREATED_WINDOW_DAYS ago is never offered tags, and neither is the most recently created daily-jots note,
// which the user is likely still writing in. A caller may also ask only for notes changed since a given time.
import { DASHBOARD_NOTE_TAG, DEFAULT_PLANNING_TAG } from "constants/settings";
import { logIfEnabled } from "util/log";
import { arrayFromFilterNotesResult } from "util/note-handles";
import { visibleCharacterCount } from "util/visible-note-text";

export const AUTO_APPLIED_DOMAIN_TAG = "todo";
export const CANDIDATE_REASON = Object.freeze({ frequentlyOpened: "frequently-opened", outsideTaskDomain: "outside-task-domain",
  untagged: "untagged" });
export const FREQUENT_OPEN_MINIMUM = 50;
export const MINIMUM_CONTENT_CHARACTERS = 200;
// Days since a note's creation after which it is never offered tags; a note whose creation time is unknown still is.
export const NOTE_CREATED_WINDOW_DAYS = 90;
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
//   untagged notes, leaving out the most recently created daily-jots note. A host call that fails leaves out the notes
//   it would have found.
// @param {object} app - Amplenote app bridge.
// @param {object} [options] - { changedSince = null, now = new Date() }: changedSince, an ISO time, leaves out every note
//   last changed at or before it, before any note is read or its open counts asked for; null considers every note.
// @returns {Promise<Array<object>>} { content, hasTasks, noteHandle, openCount, reasons }: noteHandle is { name, tags,
//   updated, uuid }; content is the note's markdown when it was read to measure it, otherwise null; hasTasks is true
//   for a note with open tasks; openCount is the quarter's open count when it was read, otherwise null.
export async function findTagNoteCandidates(app, { changedSince = null, now = new Date() } = {}) {
  const taskNoteHandles = await _settledNoteHandles(app.filterNotes({ group: "taskLists" }, "changed"));
  const taskNoteUuids = new Set(taskNoteHandles.map(handle => handle?.uuid).filter(Boolean));
  const jotHandles = await _settledNoteHandles(app.filterNotes({ tag: DAILY_JOTS_TAG }, "created"));
  const latestJotUuid = latestCreatedNoteUuid(jotHandles);
  const offerableOptions = { changedSinceTime: changedSince ? Date.parse(changedSince) : NaN, now };
  const frequentCandidates = await _frequentlyOpenedCandidates(app, offerableOptions);
  const outsideCandidates = await _outsideTaskDomainCandidates(app, { ...offerableOptions, taskNoteHandles });
  const untaggedCandidates = await _untaggedCandidates(app, { ...offerableOptions, jotHandles, latestJotUuid, taskNoteUuids });
  const mergedList = mergedCandidates([...frequentCandidates, ...outsideCandidates, ...untaggedCandidates]);
  const listWithoutLatestJot = mergedList.filter(candidate => candidate.noteHandle.uuid !== latestJotUuid);
  const candidates = listWithoutLatestJot.map(candidate => ({ ...candidate, hasTasks: taskNoteUuids.has(candidate.noteHandle.uuid) }));
  logIfEnabled(`${ CANDIDATES_LOG_LABEL } found`, { candidateCount: candidates.length, changedSince, frequentCount: frequentCandidates.length,
    outsideCount: outsideCandidates.length, untaggedCount: untaggedCandidates.length });
  return candidates;
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a note counts as untagged: it carries no tag, or only daily-jots while not being the most recently
//   created daily-jots note.
// @param {object} handle - Note handle with uuid and tags.
// @param {string|null} latestJotUuid - UUID of the most recently created daily-jots note, or null when there is none.
// @returns {boolean} True when the note is offered tags as untagged.
export function isEffectivelyUntagged(handle, latestJotUuid) {
  const tags = _tagsOf(handle);
  if (!tags.length) return true;
  return !carriesFilingTag(tags) && handle.uuid !== latestJotUuid;
}

// ----------------------------------------------------------------------------------------------
// @desc The UUID of the most recently created note among the handles. When no handle gives a readable creation time,
//   the first handle is taken, since filterNotes was asked to sort by creation.
// @param {Array<object>} handles - Note handles, with created as an ISO string or epoch milliseconds.
// @returns {string|null} The newest note's UUID, or null when there are no handles.
export function latestCreatedNoteUuid(handles) {
  let latestHandle = null;
  let latestTime = -Infinity;
  for (const handle of handles) {
    const createdAt = handle?.created;
    const createdTime = typeof createdAt === "number" ? createdAt : Date.parse(createdAt);
    if (Number.isFinite(createdTime) && createdTime > latestTime) {
      latestHandle = handle;
      latestTime = createdTime;
    }
  }
  return (latestHandle ?? handles[0])?.uuid ?? null;
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a note's tags file it somewhere: it carries a tag other than daily-jots or one of its sub-tags.
// @param {Array<string>|undefined} tags - The note's tags.
// @returns {boolean} True when at least one tag is not a daily-jots tag.
export function carriesFilingTag(tags) {
  const noteTags = Array.isArray(tags) ? tags.map(String) : [];
  const filingTags = noteTags.filter(tag => tag !== DAILY_JOTS_TAG && !tag.startsWith(`${ DAILY_JOTS_TAG }/`));
  return filingTags.length > 0;
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a note was created within the past NOTE_CREATED_WINDOW_DAYS. A note whose creation time the handle
//   does not give, or gives unreadably, counts as recent, so a host that leaves it out does not hide every note.
// @param {object} handle - Note handle, with created as an ISO string or epoch milliseconds.
// @param {Date} [now=new Date()] - The time the window is measured back from.
// @returns {boolean} True unless the note is known to be older than the window.
export function isRecentlyCreated(handle, now = new Date()) {
  const createdAt = handle?.created;
  const createdTime = typeof createdAt === "number" ? createdAt : Date.parse(createdAt);
  if (!Number.isFinite(createdTime)) return true;
  return createdTime >= now.getTime() - NOTE_CREATED_WINDOW_DAYS * DAY_MILLISECONDS;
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
// @param {object} options - { changedSinceTime, now }, as _isOfferable takes them.
// @returns {Promise<Array<object>>} Candidates.
async function _frequentlyOpenedCandidates(app, { changedSinceTime, now }) {
  if (typeof app.getNoteOpenCounts !== "function") return [];
  const openedHandles = await _settledNoteHandles(app.filterNotes({}, "opened"));
  const scannedHandles = openedHandles.slice(0, MAXIMUM_OPENED_NOTES_SCANNED);
  const eligibleHandles = scannedHandles.filter(handle => _isOfferable(handle, { changedSinceTime, now }) && !_tagsOf(handle).length);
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
// @desc Whether a note may be offered tags in this search: it is unarchived, was not created more than
//   NOTE_CREATED_WINDOW_DAYS ago, is not a note the dashboard writes, and, when the search asks only for changed notes,
//   was changed after changedSinceTime. A note whose change time the handle does not give counts as changed.
// @param {object} handle - Note handle.
// @param {object} options - { changedSinceTime, now }: changedSinceTime is epoch milliseconds, or NaN to consider every
//   note; now is the time the creation window is measured back from.
// @returns {boolean} True when the note may be offered tags.
function _isOfferable(handle, { changedSinceTime = NaN, now }) {
  if (!handle?.uuid || handle.archived) return false;
  if (!isRecentlyCreated(handle, now)) return false;
  const changedTime = Date.parse(handle.updated ?? handle.changed);
  if (Number.isFinite(changedSinceTime) && Number.isFinite(changedTime) && changedTime <= changedSinceTime) return false;
  return !_tagsOf(handle).some(tag => EXCLUDED_NOTE_TAGS.some(excluded => tag === excluded || tag.startsWith(`${ excluded }/`)));
}

// ----------------------------------------------------------------------------------------------
// @desc Notes with open tasks that no task domain lists. A notebook without task domains has none, since every note
//   would otherwise qualify.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { changedSinceTime, now, taskNoteHandles }.
// @returns {Promise<Array<object>>} Candidates.
async function _outsideTaskDomainCandidates(app, { changedSinceTime, now, taskNoteHandles }) {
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
  const outsideHandles = taskNoteHandles.filter(handle => _isOfferable(handle, { changedSinceTime, now }) && !domainNoteUuids.has(handle.uuid)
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
// @desc Recently created notes that count as untagged and hold a task or MINIMUM_CONTENT_CHARACTERS of text the reader
//   can see (see visibleCharacterCount): a note whose only content is hidden, such as a daily jot holding nothing but
//   its omitted "Completed tasks" section, does not qualify. A note without open tasks is read to measure it, and its
//   content is kept for the excerpt.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { changedSinceTime, jotHandles, latestJotUuid, now, taskNoteUuids }: jotHandles are the
//   daily-jots notes, and latestJotUuid names the newest of them, which is left out.
// @returns {Promise<Array<object>>} Candidates.
async function _untaggedCandidates(app, { changedSinceTime, jotHandles, latestJotUuid, now, taskNoteUuids }) {
  const untaggedHandles = await _settledNoteHandles(app.filterNotes({ group: "untagged" }, "created"));
  const windowStart = now.getTime() - UNTAGGED_NOTE_WINDOW_DAYS * DAY_MILLISECONDS;
  const recentHandles = [...untaggedHandles, ...jotHandles].filter(handle => _isOfferable(handle, { changedSinceTime, now })
    && Date.parse(handle.created) >= windowStart && isEffectivelyUntagged(handle, latestJotUuid));
  const taskHandles = recentHandles.filter(handle => taskNoteUuids.has(handle.uuid));
  const candidates = taskHandles.map(handle => _candidate(handle, CANDIDATE_REASON.untagged));
  const measuredHandles = recentHandles.filter(handle => !taskNoteUuids.has(handle.uuid)).slice(0, MAXIMUM_CANDIDATES_PER_REASON);
  const settled = await Promise.allSettled(measuredHandles.map(handle => app.getNoteContent({ uuid: handle.uuid })));
  measuredHandles.forEach((handle, index) => {
    const content = settled[index].status === "fulfilled" && typeof settled[index].value === "string" ? settled[index].value : "";
    if (visibleCharacterCount(content) >= MINIMUM_CONTENT_CHARACTERS) candidates.push(_candidate(handle, CANDIDATE_REASON.untagged, { content }));
  });
  return mergedCandidates(candidates).slice(0, MAXIMUM_CANDIDATES_PER_REASON);
}
