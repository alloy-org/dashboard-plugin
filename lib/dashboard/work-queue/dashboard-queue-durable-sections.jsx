// The admin Queue inspector's durable sections: the jobs saved in the current scope's queue note, including those
// claimed by other sessions, the outcomes kept in its history note, and each dictionary term's evidence and refinement.
// All are read when the inspector opens or the operator refreshes, and are labelled unavailable rather than empty when
// durable work is off or a note is unreadable.
import { formattedAge, formattedDuration, formattedRevision, savedJobRows } from "dashboard/work-queue/dashboard-queue-inspector-model";
import { OutcomeDurationCell } from "dashboard/work-queue/dashboard-queue-inspector-sections";

// ------------------------------------------------------------------------------------------
// @desc Outcomes of durable jobs from this and earlier sessions, newest first, with how saving history has gone.
// @param {object} props - { history, now, sessionId }: history from DashboardWorkDiagnosticsStore#readHistory, or null.
export function DurableHistorySection({ history, now, sessionId }) {
  if (!history) return null;
  const { records, storage } = history;
  const storageText = `${ storage.writes } saved batches, ${ storage.failures } failed`
    + (storage.lastFailure ? `; last failure ${ formattedAge(storage.lastFailure.at, now) }: ${ storage.lastFailure.message }` : "");
  return (
    <section className="queue-inspector-section">
      <h4>Durable history</h4>
      {!history.available && (
        <p className="queue-inspector-empty">History note unreadable: {history.error}. Showing unsaved outcomes only.</p>
      )}
      <p className="queue-inspector-detail">{storageText}</p>
      {records.length === 0 ? <p className="queue-inspector-empty">No durable job has finished in the last week.</p> : (
        <table className="queue-inspector-table">
          <thead>
            <tr><th>When</th><th>Outcome</th><th>Job</th><th>Attempt</th><th>Ran for</th><th>Revision</th><th>Session</th><th>Detail</th></tr>
          </thead>
          <tbody>
            {records.map((record, index) => (
              <tr key={`${ record.at }:${ record.jobKey }:${ index }`} className={`queue-inspector-outcome--${ record.status }`}>
                <td>{formattedAge(record.at, now)}</td>
                <td>{record.status}{record.recovered ? " (output already written)" : ""}</td>
                <td title={record.jobKey}>{record.jobType}<div className="queue-inspector-detail">{record.jobKey}</div></td>
                <td>{record.attempt ?? "—"}</td>
                <OutcomeDurationCell event={record} />
                <td>{record.outputRevision ?? "—"}</td>
                <td>{record.sessionId === sessionId ? "This session" : record.sessionId || "—"}</td>
                <td>{record.error ? `${ record.failureClassification }: ${ record.error }` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------
// @desc The jobs saved for the current scope, with a refresh button that re-reads the queue and history notes, and a
//   save button that writes the in-memory queue to its note now, beside how many jobs have changed since it was saved.
// @param {object} props - { durable, loading, now, onRefresh, onSaveNow, saveStatus, sessionId }: durable, onSaveNow
//   (saveNow), and saveStatus from useDashboardQueueHistory.
export function SavedWorkSection({ durable, loading, now, onRefresh, onSaveNow, saveStatus, sessionId }) {
  if (!durable) {
    return <section className="queue-inspector-section"><h4>Saved work</h4><p className="queue-inspector-empty">Reading…</p></section>;
  }
  if (!durable.available && !durable.error) {
    return (
      <section className="queue-inspector-section">
        <h4>Saved work</h4>
        <p className="queue-inspector-empty">Unavailable: durable work is switched off, so nothing is saved between sessions.</p>
      </section>
    );
  }
  const rows = savedJobRows(durable.jobs, { now, sessionId });
  return (
    <section className="queue-inspector-section">
      <h4>Saved work for {durable.scopeKey || "—"} ({rows.length})</h4>
      <div className="queue-inspector-toolbar">
        <button type="button" onClick={onRefresh} disabled={loading}>{loading ? "Reading…" : "Refresh saved work"}</button>
        <span className="queue-inspector-status">Read {formattedAge(durable.readAt, now)}</span>
        <button type="button" onClick={onSaveNow} disabled={loading}>Save queue and data notes now</button>
        <span className="queue-inspector-status" role="status">{saveStatus || _persistenceText(durable.persistence, now)}</span>
        {durable.dataNotes && <span className="queue-inspector-status">{_dataNotesText(durable.dataNotes, now)}</span>}
      </div>
      {durable.error && <p className="queue-inspector-empty">Queue note unreadable: {durable.error}</p>}
      {durable.unreadableRecords > 0 && <p className="queue-inspector-empty">{durable.unreadableRecords} records were written by a newer
        version or are damaged; they are kept untouched.</p>}
      {rows.length === 0 ? <p className="queue-inspector-empty">No saved jobs.</p> : (
        <table className="queue-inspector-table">
          <thead>
            <tr><th>Job</th><th>Status</th><th>Attempt</th><th>Wanted</th><th>Done</th><th>Progress</th><th>Updated</th><th>Last failure</th></tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.key}>
                <td title={row.key}>{row.type}<div className="queue-inspector-detail">{row.key}</div></td>
                <td>
                  {row.statusLabel}
                  {row.claimExpiresAt ? <div className="queue-inspector-detail">{_claimText(row.claimExpiresAt, now)}</div> : null}
                </td>
                <td>{row.attempt}</td>
                <td title={row.desiredRevision ?? undefined}>{formattedRevision(row.desiredRevision, now)}</td>
                <td title={row.succeededRevision ?? undefined}>
                  {formattedRevision(row.succeededRevision, now)}
                  {row.succeededAt ? <div className="queue-inspector-detail">{formattedAge(row.succeededAt, now)}</div> : null}
                </td>
                <td>{row.cursor === null ? "—" : "Checkpoint saved"}</td>
                <td>{formattedAge(row.updatedAt, now)}</td>
                <td>{row.lastFailure ? `${ row.lastFailure.classification }: ${ row.lastFailure.message }` : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------
// @desc Each dictionary term's evidence collection and refinement, in dictionary order, with what happens next, so an
//   operator can tell a term whose search found nothing from one not yet looked at.
// @param {object} props - { now, terms }: terms is { error, rows } from useDashboardQueueHistory, or null.
export function DictionaryTermSection({ now, terms }) {
  if (!terms) return null;
  const at = time => (time ? formattedAge(Date.parse(time), now) : "—");
  return (
    <section className="queue-inspector-section">
      <h4>Dictionary terms ({terms.rows.length})</h4>
      {terms.error && <p className="queue-inspector-empty">Dictionary or evidence note unreadable: {terms.error}</p>}
      {terms.rows.length === 0 ? <p className="queue-inspector-empty">This year has no dictionary terms yet.</p> : (
        <table className="queue-inspector-table">
          <thead>
            <tr><th>Term</th><th>Evidence</th><th>Refinement</th><th>Next</th></tr>
          </thead>
          <tbody>
            {terms.rows.map(row => (
              <tr key={row.term}>
                <td>{row.term}<div className="queue-inspector-detail">{row.isBuilderOwned ? "Plugin-owned" : "User-written"}</div></td>
                <td>
                  {row.evidenceOutcome || "—"}
                  {row.collectedAt ? <div className="queue-inspector-detail">{`${ row.passageCount } passages from ${ row.sourceCount } `
                    + `notes, ${ at(row.collectedAt) }`}</div> : null}
                </td>
                <td>
                  {row.refinementOutcome ? `${ row.refinementOutcome }${ row.evidenceQuality ? ` (${ row.evidenceQuality })` : "" }` : "—"}
                  {row.refinementAttemptedAt ? <div className="queue-inspector-detail">{`Tried ${ at(row.refinementAttemptedAt) }; `
                    + `last rewritten ${ at(row.refinedAt) }`}</div> : null}
                  {row.auditedAt ? <div className="queue-inspector-detail">{`Audited ${ at(row.auditedAt) }`}</div> : null}
                  {row.keptReason ? <div className="queue-inspector-detail">{row.keptReason}</div> : null}
                  {row.uncertainty ? <div className="queue-inspector-detail">Uncertain: {row.uncertainty}</div> : null}
                </td>
                <td>{row.nextStep}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// ------------------------------------------------------------------------------------------
// @desc Describe how the in-memory queue stands against its note.
// @param {object|null} persistence - From DashboardWorkRepository#persistenceSnapshot, or null.
// @param {number} now - Epoch milliseconds.
// @returns {string} Such as "2 jobs changed since the note was saved 5 s ago", or "" without a snapshot.
function _persistenceText(persistence, now) {
  if (!persistence) return "";
  const savedText = persistence.lastWrittenAt ? `the note was saved ${ formattedAge(persistence.lastWrittenAt, now) }` : "this session last read the note";
  const changesText = persistence.unsavedJobs ? `${ persistence.unsavedJobs } jobs changed since ${ savedText }` : `Note up to date; ${ savedText }`;
  const failureText = persistence.lastFailure ? `; last save failed ${ formattedAge(persistence.lastFailure.at, now) }: ${ persistence.lastFailure.message }` : "";
  return `${ changesText }${ failureText }`;
}

// ------------------------------------------------------------------------------------------
// @desc Describe the data note changes waiting to be written, such as project results and ledger entries.
// @param {object} dataNotes - From BufferedNoteStore#snapshot.
// @param {number} now - Epoch milliseconds.
// @returns {string} Such as "Data notes: 3 changes to 2 notes waiting; last written 4 s ago".
function _dataNotesText(dataNotes, now) {
  const waitingText = dataNotes.pendingChanges
    ? `${ dataNotes.pendingChanges } changes to ${ dataNotes.notes.length } notes waiting` : "nothing waiting";
  const writtenText = dataNotes.lastWrittenAt ? `; last written ${ formattedAge(dataNotes.lastWrittenAt, now) }` : "";
  const failureText = dataNotes.lastFailure ? `; last write failed ${ formattedAge(dataNotes.lastFailure.at, now) }: ${ dataNotes.lastFailure.message }` : "";
  return `Data notes: ${ waitingText }${ writtenText }${ failureText }`;
}

// ------------------------------------------------------------------------------------------
// @desc When a running job's claim lapses, or that it has.
// @param {number} claimExpiresAt - Epoch milliseconds.
// @param {number} now - Epoch milliseconds.
// @returns {string} Such as "Claim lapses in 1.5 min".
function _claimText(claimExpiresAt, now) {
  return claimExpiresAt > now ? `Claim lapses in ${ formattedDuration(claimExpiresAt - now) }` : "Claim lapsed";
}
