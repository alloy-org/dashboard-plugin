// Keep the latest evidence collected for each dictionary term in an archived "User terms dictionary {year} evidence"
// note as a JSON block, so a refinement run in a later job, or a later session, reasons over the passages a lookup
// found without searching the notebook again. One record is kept per term, keyed by the lowercased term, and a new
// collection replaces it. Passages are the bulk of the note, so once the records' passages together pass
// MAXIMUM_STORED_PASSAGE_CHARACTERS the oldest records give theirs up first; a record without passages keeps its
// sources and digests, which is all a later collection needs to tell whether its sources changed. A record also keeps
// how the term's last refinement ended, carried over when a new collection replaces it; a refinement that read the
// passages gives them up, since only new evidence brings the term back to refinement. The weekly audit is the one
// exception, and the time a term was last collected for it (auditedAt) is carried over like its refinement. Every
// record can be collected again, so a note whose JSON cannot be parsed reads as holding none and the next save replaces it, unless it names a
// newer schema. Saves go through the app's buffered note store, which batches the per-term saves of a run of
// collections and refinements into occasional writes while the Dashboard defers writes; reads include saves still
// waiting to be written.
import { readJsonNote, writeJsonNote } from "dashboard/work-queue/dashboard-json-note";
import BufferedNoteStore from "dashboard/work-queue/buffered-note-store";
import { logIfEnabled } from "util/log";

export const TERM_EVIDENCE_SCHEMA_VERSION = 1;
// The most passage text all records keep together, well inside what one note write accepts.
export const MAXIMUM_STORED_PASSAGE_CHARACTERS = 60000;
// Shown above the JSON in the evidence note.
const EVIDENCE_NOTE_DESCRIPTION = "This archived note is maintained by the dashboard plugin. It keeps the passages from "
  + "your notes that mention each term in the user terms dictionary, which the plugin reads when it refines a "
  + "definition. Notes the plugin maintains are never used as evidence.";

// ----------------------------------------------------------------------------------------------
// @desc Save one term's evidence, replacing the record a previous collection kept for it but keeping that record's
//   refinement, and its auditedAt unless the new evidence carries its own. Saves are serialized through the app's
//   buffered note store, so two collections in one session never overwrite each other's record.
// @param {object} app - Host-compatible Amplenote API.
// @param {object} options - An object with the following properties:
//   - {object} evidence - A record from collectTermEvidence
//   - {BufferedNoteStore} [noteStore] - Applies and batches the save; the app's shared store by default
//   - {number} year - The dictionary's year
// @returns {Promise<object>} The record as saved, without its passages when the note had no room for them.
// @throws When the note cannot be read or written, or holds a record this version cannot read.
export function savedTermEvidence(app, { evidence, noteStore = BufferedNoteStore.forApp(app), year }) {
  const name = termEvidenceNoteName(year);
  const termKey = evidence.term.trim().toLowerCase();
  const change = state => {
    const saved = state.payload ? _readableEvidence(state.payload, name) : { schemaVersion: TERM_EVIDENCE_SCHEMA_VERSION, terms: {} };
    const previous = saved.terms[termKey];
    const auditedAt = evidence.auditedAt || previous?.auditedAt || null;
    const auditedEvidence = auditedAt ? { ...evidence, auditedAt } : evidence;
    const record = previous?.refinement ? { ...auditedEvidence, refinement: previous.refinement } : auditedEvidence;
    const terms = _termsWithinPassageBudget({ ...saved.terms, [termKey]: record }, termKey);
    return { result: terms[termKey], state: { ...state, payload: { schemaVersion: TERM_EVIDENCE_SCHEMA_VERSION, terms } } };
  };
  return noteStore.change(name, _evidenceAdapter(name, year), change);
}

// ----------------------------------------------------------------------------------------------
// @desc Record how a term's refinement ended on its evidence record. A refinement that read the passages releases them
//   (passagesConsumed), keeping the sources and digests a later collection compares against.
// @param {object} app - Host-compatible Amplenote API.
// @param {object} options - An object with the following properties:
//   - {boolean} consumedPassages - Whether the refinement read the passages
//   - {BufferedNoteStore} [noteStore] - Applies and batches the save; the app's shared store by default
//   - {object} refinement - { attemptedAt, audit, citedNoteUuids, evidenceQuality, keptReason, outcome, refinedAt,
//     sourceDigest, uncertainty }: audit is true when the audit tier answered; refinedAt is carried from the previous
//     refinement when omitted
//   - {string} term - The term
//   - {number} year - The dictionary's year
// @returns {Promise<object|null>} The record as saved, or null when the term has no evidence record.
// @throws When the note cannot be read or written, or holds a record this version cannot read.
export function recordedTermRefinement(app, { consumedPassages, noteStore = BufferedNoteStore.forApp(app), refinement, term, year }) {
  const name = termEvidenceNoteName(year);
  const termKey = term.trim().toLowerCase();
  const change = state => {
    const saved = state.payload ? _readableEvidence(state.payload, name) : null;
    const record = saved?.terms[termKey];
    if (!record) return { result: null, state };
    const refinedAt = refinement.refinedAt ?? record.refinement?.refinedAt ?? null;
    const passageFields = consumedPassages ? { passages: [], passagesConsumed: true } : {};
    const updated = { ...record, ...passageFields, refinement: { ...refinement, refinedAt } };
    return { result: updated, state: { ...state, payload: { ...saved, terms: { ...saved.terms, [termKey]: updated } } } };
  };
  return noteStore.change(name, _evidenceAdapter(name, year), change);
}

// ----------------------------------------------------------------------------------------------
// @desc Read every term's saved evidence.
// @param {object} app - Host-compatible Amplenote API.
// @param {object} options - { year }.
// @returns {Promise<object>} Records keyed by lowercased term; empty when the year has no evidence note.
// @throws When the note cannot be read, or holds a record this version cannot read. Unparseable JSON reads as empty.
export async function storedTermEvidence(app, { year }) {
  const name = termEvidenceNoteName(year);
  const loaded = await _readEvidenceNote(app, name);
  const { payload } = BufferedNoteStore.forApp(app).pendingState(name, loaded);
  return payload ? _readableEvidence(payload, name).terms : {};
}

// ----------------------------------------------------------------------------------------------
// @desc Name the year's evidence note.
// @param {number} year - Calendar year.
// @returns {string} Note name.
export function termEvidenceNoteName(year) {
  return `User terms dictionary ${ year } evidence`;
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc How the buffered note store loads and saves the year's evidence note. The state is { noteHandle, payload }, as
//   _readEvidenceNote reads it; saving writes the payload whole.
// @param {string} name - Note name.
// @param {number} year - The dictionary's year, for the note's title.
// @returns {object} { load, save } for BufferedNoteStore.
function _evidenceAdapter(name, year) {
  const load = app => _readEvidenceNote(app, name);
  const save = (app, { loaded, state }) => writeJsonNote(app, { description: EVIDENCE_NOTE_DESCRIPTION, name,
    noteHandle: loaded.noteHandle, payload: state.payload, title: `User terms dictionary ${ year } evidence` });
  return { load, save };
}

// ----------------------------------------------------------------------------------------------
// @desc Read the evidence note. A note whose JSON block does not parse, such as one cut short by a passage quoting a
//   fenced block before backticks were escaped, holds nothing a collection cannot find again, so it reads as empty and
//   the next save replaces it in place. One naming a newer schema is still refused, so it is never overwritten.
// @param {object} app - Host-compatible Amplenote API.
// @param {string} name - Note name.
// @returns {Promise<object>} { noteHandle, payload } as readJsonNote returns them; payload null when unparseable.
// @throws When an app call fails, or the note was written by a newer version.
async function _readEvidenceNote(app, name) {
  try {
    return await readJsonNote(app, name);
  } catch (error) {
    if (!error?.unreadableJson || Number(error.schemaVersion) > TERM_EVIDENCE_SCHEMA_VERSION) throw error;
    logIfEnabled("[term-evidence] rebuilding unreadable evidence note", { message: error.message, name });
    return { noteHandle: error.noteHandle, payload: null };
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Check a saved payload is a record this version reads.
// @param {object} payload - The parsed JSON.
// @param {string} name - Note name, for the error.
// @returns {object} The payload.
// @throws When a newer version wrote it, or it holds no term records.
function _readableEvidence(payload, name) {
  if (Number(payload.schemaVersion) > TERM_EVIDENCE_SCHEMA_VERSION) throw new Error(`"${ name }" was written by a newer version of the plugin`);
  if (!payload.terms || typeof payload.terms !== "object" || Array.isArray(payload.terms)) {
    throw new Error(`"${ name }" holds no readable term evidence`);
  }
  return payload;
}

// ----------------------------------------------------------------------------------------------
// @desc Drop passages from the oldest records until the passages kept fit MAXIMUM_STORED_PASSAGE_CHARACTERS. The
//   record just collected is given up last, and a record losing its passages is marked passagesDropped.
// @param {object} terms - Records keyed by lowercased term.
// @param {string} newestTermKey - The record just collected.
// @returns {object} Records keyed by lowercased term.
function _termsWithinPassageBudget(terms, newestTermKey) {
  const passageCharacters = record => (record.passages || []).reduce((count, passage) => count + String(passage.text).length, 0);
  let total = Object.values(terms).reduce((count, record) => count + passageCharacters(record), 0);
  if (total <= MAXIMUM_STORED_PASSAGE_CHARACTERS) return terms;
  const olderTermKeys = Object.keys(terms).filter(termKey => termKey !== newestTermKey);
  const oldestFirst = olderTermKeys.sort((first, second) => String(terms[first].collectedAt).localeCompare(String(terms[second].collectedAt)));
  const trimmed = { ...terms };
  for (const termKey of [...oldestFirst, newestTermKey]) {
    if (total <= MAXIMUM_STORED_PASSAGE_CHARACTERS) break;
    const record = trimmed[termKey];
    if (!record.passages?.length) continue;
    total -= passageCharacters(record);
    trimmed[termKey] = { ...record, passages: [], passagesDropped: true };
  }
  return trimmed;
}
