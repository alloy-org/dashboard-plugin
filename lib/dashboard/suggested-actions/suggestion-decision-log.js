// Remember the user's decisions on tag suggestions in an archived note of bullets, one per decision, so they hold on
// every device: "- 2026-12-24 rejected <noteUuid> work/acme health" when the user dismisses a row (the tags it offered
// are never suggested for that note again), "- 2026-12-24 applied <noteUuid> work/acme" when a tag is applied (the note
// is offered no further suggestions), and "- 2026-12-24 undone <noteUuid>" when an applied suggestion is taken back.
// Devices only ever append bullets and never rewrite the note, so decisions made on two devices at once both survive
// the host's merge; a decision recorded twice reads the same as once.
import { DASHBOARD_NOTE_TAG } from "constants/settings";
import { logIfEnabled } from "util/log";

export const SUGGESTION_DECISION_LOG_NOTE_NAME = "Dashboard Tag Suggestion Decisions";
export const SUGGESTION_DECISION = Object.freeze({ applied: "applied", rejected: "rejected", undone: "undone" });
const DECISION_LOG_LABEL = "[suggestion-decision-log]";
const DECISION_LINE_PATTERN = /^\s*[-*]\s+(\d{4}-\d{2}-\d{2})\s+(applied|rejected|undone)\s+(\S+)(.*)$/;
const LOG_NOTE_INTRODUCTION = "This archived note is maintained by the dashboard plugin's Suggested Actions widget. Each "
  + "bullet records a decision on a tag suggestion: the tags rejected for a note are not suggested for it again, and a "
  + "note that had a tag applied is offered no more suggestions. Delete a bullet to take its decision back.";

let pendingAppend = Promise.resolve(); // {Promise} The last queued append; the next one waits for it.

// ----------------------------------------------------------------------------------------------
// @desc An empty set of decisions.
// @returns {object} { appliedNoteUuids: Set, rejectedTagsByNoteUuid: Map }.
export function emptySuggestionDecisions() {
  return { appliedNoteUuids: new Set(), rejectedTagsByNoteUuid: new Map() };
}

// ----------------------------------------------------------------------------------------------
// @desc The bullet recording one decision.
// @param {object} decision - { date, kind, noteUuid, tags }: kind is a SUGGESTION_DECISION value; date is a Date.
// @returns {string} Such as "- 2026-12-24 rejected 3f2a… work/acme health".
export function decisionLineFromDecision({ date, kind, noteUuid, tags = [] }) {
  const dayText = date.toISOString().slice(0, 10);
  const parts = [dayText, kind, noteUuid, ...tags];
  return `- ${ parts.join(" ") }`;
}

// ----------------------------------------------------------------------------------------------
// @desc The decisions recorded in the log note's markdown, read in the order they were written, so an undone bullet
//   cancels the applied bullets before it. Lines that are not decision bullets are ignored, as are the backslashes
//   the host may add before markdown characters in a tag.
// @param {string|null} content - The log note's markdown.
// @returns {object} { appliedNoteUuids, rejectedTagsByNoteUuid }: a Set of note UUIDs, and each note's rejected tags.
export function suggestionDecisionsFromContent(content) {
  const decisions = emptySuggestionDecisions();
  if (typeof content !== "string") return decisions;
  for (const line of content.split("\n")) {
    const match = DECISION_LINE_PATTERN.exec(line.replace(/\\(.)/g, "$1"));
    if (!match) continue;
    const [, , kind, noteUuid, tagsText] = match;
    if (kind === SUGGESTION_DECISION.applied) decisions.appliedNoteUuids.add(noteUuid);
    else if (kind === SUGGESTION_DECISION.undone) decisions.appliedNoteUuids.delete(noteUuid);
    else {
      const rejectedTags = decisions.rejectedTagsByNoteUuid.get(noteUuid) || new Set();
      tagsText.trim().split(/\s+/).filter(Boolean).forEach(tag => rejectedTags.add(tag));
      decisions.rejectedTagsByNoteUuid.set(noteUuid, rejectedTags);
    }
  }
  return decisions;
}

// ----------------------------------------------------------------------------------------------
// @desc Read the recorded decisions, or none when the log note does not exist yet or cannot be read.
// @param {object} app - Amplenote app bridge.
// @returns {Promise<object>} What suggestionDecisionsFromContent returns.
export async function readSuggestionDecisions(app) {
  try {
    const noteUuid = await _logNoteUuid(app, { create: false });
    if (!noteUuid) return emptySuggestionDecisions();
    const content = await app.getNoteContent({ uuid: noteUuid });
    return suggestionDecisionsFromContent(content);
  } catch (error) {
    logIfEnabled(`${ DECISION_LOG_LABEL } could not read decisions`, error?.message);
    return emptySuggestionDecisions();
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Append a bullet for each decision to the end of the log note, in one insert, creating the note on first use.
//   Appends run one at a time in this bundle, so two quick clicks cannot create the note twice. A failure is logged
//   rather than thrown: the decision is also kept in the Suggested Actions data note.
// @param {object} app - Amplenote app bridge.
// @param {Array<object>} decisions - { kind, noteUuid, tags }, each as decisionLineFromDecision takes it, less its date.
// @param {Date} [date=new Date()] - The day the decisions are recorded under.
// @returns {Promise<boolean>} True once the bullets are appended.
export function appendSuggestionDecisions(app, decisions, date = new Date()) {
  if (!decisions.length) return Promise.resolve(true);
  const lines = decisions.map(decision => decisionLineFromDecision({ ...decision, date }));
  const append = pendingAppend.then(async () => {
    try {
      const existingNoteUuid = await _logNoteUuid(app, { create: false });
      const noteUuid = existingNoteUuid || await _logNoteUuid(app, { create: true });
      const markdown = existingNoteUuid ? lines.join("\n") : [LOG_NOTE_INTRODUCTION, "", ...lines].join("\n");
      await app.insertNoteContent({ uuid: noteUuid }, markdown, { atEnd: true });
      return true;
    } catch (error) {
      logIfEnabled(`${ DECISION_LOG_LABEL } could not record decisions`, { lineCount: lines.length, message: error?.message });
      return false;
    }
  });
  pendingAppend = append;
  return append;
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc The log note's UUID, created archived when asked to and missing.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { create }.
// @returns {Promise<string|null>} The UUID, or null when the note is missing and was not created.
async function _logNoteUuid(app, { create }) {
  const found = await app.findNote({ name: SUGGESTION_DECISION_LOG_NOTE_NAME, tags: [DASHBOARD_NOTE_TAG] });
  if (found?.uuid) return found.uuid;
  if (!create) return null;
  const created = await app.createNote(SUGGESTION_DECISION_LOG_NOTE_NAME, [DASHBOARD_NOTE_TAG], { archive: true });
  const noteUuid = typeof created === "object" ? created?.uuid : created;
  if (!noteUuid) throw new Error("Could not create the tag suggestion decisions note");
  logIfEnabled(`${ DECISION_LOG_LABEL } created the decisions note`, { noteUuid });
  return noteUuid;
}
