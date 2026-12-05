// Keep durable work jobs in an archived "Dashboard Work Queue" note per domain and quarter, so work a closed
// Dashboard left unfinished resumes at the next opportunity. Each scope's jobs are read from the note once and then
// managed in memory: claims, checkpoints, and completions change the in-memory jobs at once, and the note is written
// in the background at most once every QUEUE_NOTE_WRITE_INTERVAL_MILLISECONDS, so a burst of job transitions costs
// one note write rather than one per transition. flush writes a scope at once, for an operator's "save now", for a
// Dashboard that is being hidden or closed, and for tests.
// Each write, and each readAll, first reads the note fresh and takes in other devices' changes to jobs this session
// has not changed since it last synchronized; a job changed on both sides keeps this session's version. Sixteen stable
// bucket sections contain multiline records, and a write replaces only the affected sections. The note API has no
// compare-and-swap, and claims reach the note only when it is next written, so a claim is best-effort coordination and
// a job may run more than once. Results must therefore be applied idempotently.
import DashboardNoteWriter from "dashboard/work-queue/dashboard-note-writer";
import DashboardWorkJob, { TERMINAL_WORK_JOB_STATUSES } from "dashboard/work-queue/dashboard-work-job";
import { readWorkQueueNote, WORK_QUEUE_SCHEMA_VERSION, writeWorkQueueChanges } from "dashboard/work-queue/dashboard-work-note";
import { cancelWorkTimer, startWorkTimer } from "dashboard/work-queue/work-timers";
import { measuredCall } from "util/call-timing-meter";
import { logIfEnabled } from "util/log";

// The queue note layout this code writes. A note with a later version is read but never written.
export { WORK_QUEUE_SCHEMA_VERSION };
// How long a completed, failed, or superseded job stays in the note for an operator to inspect.
export const TERMINAL_RECORD_RETENTION_MILLISECONDS = 24 * 60 * 60 * 1000;
// Most finished jobs kept in one note, newest first, however recent.
export const TERMINAL_RECORD_LIMIT = 50;
// The shortest time between the starts of two background writes of one queue note.
export const QUEUE_NOTE_WRITE_INTERVAL_MILLISECONDS = 3 * 1000;
// The longest a background write waits after repeated failures, which double the wait from the write interval.
const QUEUE_NOTE_RETRY_LIMIT_MILLISECONDS = 60 * 1000;
// Shown above the JSON in the queue note.
const QUEUE_NOTE_DESCRIPTION = "This archived note is maintained by the dashboard plugin. It records background work the "
  + "Dashboard has yet to finish for this domain and quarter, so the work can resume the next time the Dashboard opens.";

// ----------------------------------------------------------------------------------------------
// @desc Name a scope's queue note.
// @param {string|null} scopeKey - The domain and quarter, such as "<domainUuid>:Q4 2026".
// @returns {string} Note name.
export function workQueueNoteName(scopeKey) {
  return `Dashboard Work Queue ${ scopeKey || "unscoped" }`;
}

// ----------------------------------------------------------------------------------------------
// @desc Reads and changes the durable jobs of each scope.
export default class DashboardWorkRepository {
  app; // {object} Host-compatible Amplenote API.
  callTimingMeter; // {CallTimingMeter|null} Times each read and write of the queue note by the change that caused it.
  clearTimer; // {function} Cancels a timer from setTimer.
  clock; // {function} Returns epoch milliseconds; injected for tests.
  memoryByName = new Map(); // {Map<string, object>} Each scope's in-memory jobs and write state, by queue note name.
  noteWriter; // {DashboardNoteWriter} Serializes each queue note's reads and writes.
  setTimer; // {function} (callback, milliseconds) => timer.
  writeIntervalMilliseconds; // {number} Shortest time between the starts of two background writes of one note.

  // ----------------------------------------------------------------------------------------------
  // @desc Construct a repository, sharing the app's note writer unless given another.
  // @param {object} options - { app, callTimingMeter = null, clearTimer = cancelWorkTimer, clock = Date.now, noteWriter,
  //   setTimer = startWorkTimer, writeIntervalMilliseconds = QUEUE_NOTE_WRITE_INTERVAL_MILLISECONDS }.
  constructor({ app, callTimingMeter = null, clearTimer = cancelWorkTimer, clock = Date.now, noteWriter = DashboardNoteWriter.forApp(app),
      setTimer = startWorkTimer, writeIntervalMilliseconds = QUEUE_NOTE_WRITE_INTERVAL_MILLISECONDS }) {
    Object.assign(this, { app, callTimingMeter, clearTimer, clock, noteWriter, setTimer, writeIntervalMilliseconds });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Save a running attempt's progress and renew its claim.
  // @param {string|null} scopeKey - The job's scope.
  // @param {string} key - Job key.
  // @param {string} token - Attempt token.
  // @param {*} cursor - Plain JSON progress.
  // @returns {Promise<DashboardWorkJob|null>} The job, or null when the attempt is stale.
  checkpoint(scopeKey, key, token, cursor) {
    return this._changeJob(scopeKey, key, (job, now) => job.checkpoint(token, cursor, now), "checkpoint");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Claim an eligible job for a session's attempt.
  // @param {string|null} scopeKey - The job's scope.
  // @param {string} key - Job key.
  // @param {object} options - { ownerId, token }.
  // @returns {Promise<DashboardWorkJob|null>} The claimed job, or null when it is missing, running, or not yet due. The
  //   note is read fresh first, so a claim another device has written is respected.
  claim(scopeKey, key, { ownerId, token }) {
    return this._changeJob(scopeKey, key, (job, now) => job.claim({ now, ownerId, token }), "claim", { synchronize: true });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Acknowledge an attempt whose output has already been written.
  // @param {string|null} scopeKey - The job's scope.
  // @param {string} key - Job key.
  // @param {string} token - Attempt token.
  // @param {object} options - { revision }: the revision the output now reflects.
  // @returns {Promise<DashboardWorkJob|null>} The job, pending again if newer inputs arrived, or null when stale.
  complete(scopeKey, key, token, { revision }) {
    return this._changeJob(scopeKey, key, (job, now) => job.complete(token, { now, revision }), "complete");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Record a failed attempt.
  // @param {string|null} scopeKey - The job's scope.
  // @param {string} key - Job key.
  // @param {string} token - Attempt token.
  // @param {object} failure - { classification, message, retryAt }.
  // @returns {Promise<DashboardWorkJob|null>} The job, or null when the attempt is stale.
  fail(scopeKey, key, token, failure) {
    return this._changeJob(scopeKey, key, (job, now) => job.fail(token, { ...failure, now }), "fail");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Read every job of a scope without writing the note: the note is read fresh, other devices' changes are taken
  //   in, and the in-memory jobs are returned, including changes this session has yet to write.
  // @param {string|null} scopeKey - The scope.
  // @returns {Promise<object>} { jobs, unreadableRecords, writable }: the readable jobs, how many records this version
  //   cannot read, such as those a later version wrote, and whether this version may write the note.
  async readAll(scopeKey) {
    const memory = await this._synchronizedMemory(scopeKey, "readAll");
    const jobs = [...memory.jobsByKey.values()].map(_jobCopy);
    return { jobs, unreadableRecords: memory.preservedRecords.length, writable: memory.writable };
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Stop the background write timers and write every scope's unsaved changes, as when the Dashboard closes.
  // @returns {Promise<void>} Settles once every write has finished or failed.
  dispose() {
    return this.flushAll();
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Write a scope's unsaved changes to its queue note now, without waiting for the write interval. A write
  //   already running finishes first, and any change made while it ran is written next.
  // @param {string|null} scopeKey - The scope.
  // @returns {Promise<object>} From persistenceSnapshot, once the note holds every change made before the call.
  // @throws When the note cannot be read or written.
  async flush(scopeKey) {
    const memory = this.memoryByName.get(workQueueNoteName(scopeKey));
    if (!memory) return this.persistenceSnapshot(scopeKey);
    this._cancelWriteTimer(memory);
    if (memory.writing) await memory.writing;
    if (memory.loaded && this._unsavedKeys(memory).length) {
      this._cancelWriteTimer(memory);
      const { error } = await this._startWrite(memory);
      if (error) throw error;
    }
    return this.persistenceSnapshot(scopeKey);
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Write every scope's unsaved changes now.
  // @returns {Promise<void>} Never rejects; a failed write stays unsaved and is retried in the background.
  async flushAll() {
    const scopeKeys = [...this.memoryByName.values()].map(memory => memory.scopeKey);
    await Promise.all(scopeKeys.map(scopeKey => this.flush(scopeKey).catch(error => {
      logIfEnabled("[dashboard-work-repository] could not save the work queue", error?.message);
    })));
  }

  // ----------------------------------------------------------------------------------------------
  // @desc How much of a scope's in-memory queue is not yet in its note, and how writing it has gone.
  // @param {string|null} scopeKey - The scope.
  // @returns {object} { failures, lastFailure, lastWrittenAt, unsavedJobs, writes, writing }: unsavedJobs counts the jobs
  //   added, changed, or removed since the note was last written or read; lastFailure is { at, message } or null.
  persistenceSnapshot(scopeKey) {
    const memory = this.memoryByName.get(workQueueNoteName(scopeKey));
    if (!memory) return { failures: 0, lastFailure: null, lastWrittenAt: null, unsavedJobs: 0, writes: 0, writing: false };
    const { failures, lastFailure, lastWrittenAt, writes } = memory;
    const unsavedJobs = memory.loaded ? this._unsavedKeys(memory).length : 0;
    return { failures, lastFailure, lastWrittenAt, unsavedJobs, writes, writing: Boolean(memory.writing) };
  }

  // ----------------------------------------------------------------------------------------------
  // @desc The jobs of a scope that may start an attempt now.
  // @param {string|null} scopeKey - The scope.
  // @returns {Promise<Array<DashboardWorkJob>>} Eligible jobs, oldest first.
  async readPending(scopeKey) {
    const { jobs } = await this.readAll(scopeKey);
    const now = this.clock();
    const eligibleJobs = jobs.filter(job => job.isEligible(now));
    eligibleJobs.sort((first, second) => first.enqueuedAt - second.enqueuedAt);
    return eligibleJobs;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Return jobs whose claims have lapsed to pending, keeping their cursors, so this session can resume them.
  // @param {string|null} scopeKey - The scope.
  // @returns {Promise<Array<DashboardWorkJob>>} The recovered jobs.
  recoverExpired(scopeKey) {
    return this._update(scopeKey, (state, now) => {
      const expiredJobs = [...state.jobsByKey.values()].filter(job => job.claimExpired(now));
      for (const job of expiredJobs) job.release({ expired: true, now });
      return expiredJobs.map(_jobCopy);
    }, "recoverExpired");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Let go of a running attempt without counting a failure, as when its session is closing.
  // @param {string|null} scopeKey - The job's scope.
  // @param {string} key - Job key.
  // @param {string} token - Attempt token.
  // @returns {Promise<DashboardWorkJob|null>} The pending job, or null when the attempt is stale.
  release(scopeKey, key, token) {
    return this._changeJob(scopeKey, key, (job, now) => job.release({ now, token }), "release");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Confirm an attempt still holds its job before it resumes from a checkpoint or writes its output, reading the
  //   note fresh so another device's takeover of a lapsed claim is seen. The claim is extended, and the note later
  //   written, only once the lease runs low; a young claim is confirmed without a change and counted as unchanged.
  // @param {string|null} scopeKey - The job's scope.
  // @param {string} key - Job key.
  // @param {string} token - Attempt token.
  // @returns {Promise<DashboardWorkJob|null>} The job, or null when another attempt has replaced this one.
  renew(scopeKey, key, token) {
    return this._changeJob(scopeKey, key, (job, now) => job.renewClaim(token, now), "renew", { synchronize: true });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Let every job of a scope that waits for configuration try again, after a settings change.
  // @param {string|null} scopeKey - The scope.
  // @returns {Promise<number>} How many jobs resumed.
  resumeAfterConfiguration(scopeKey) {
    return this._update(scopeKey, (state, now) => {
      const resumedJobs = [...state.jobsByKey.values()].filter(job => job.resumeAfterConfiguration(now));
      return resumedJobs.length;
    }, "resumeAfterConfiguration");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Save a request for work, coalescing it into the scope's job with the same key: its desired revision and
  //   input replace the older ones, and a running job runs once more after its current attempt.
  // @param {string|null} scopeKey - The scope.
  // @param {object} request - { category, desiredRevision, entityId, input, key, type }.
  // @returns {Promise<object>} { job, runnable }: the saved job and whether it needs to run.
  async saveJob(scopeKey, request) {
    const [saved] = await this.saveJobs(scopeKey, [request]);
    return saved;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Save several requests, coalescing each by key and writing only their affected queue buckets.
  // @param {string|null} scopeKey - The scope.
  // @param {Array<object>} requests - { category, desiredRevision, entityId, input, key, type } each.
  // @returns {Promise<Array<object>>} { job, runnable } for each request, in order.
  saveJobs(scopeKey, requests) {
    return this._update(scopeKey, (state, now) => requests.map(request => {
      const existing = state.jobsByKey.get(request.key);
      if (existing) return { job: _jobCopy(existing), runnable: existing.request(request, now) };
      const job = DashboardWorkJob.create({ ...request, scopeKey }, now);
      state.jobsByKey.set(job.key, job);
      return { job: _jobCopy(job), runnable: true };
    }), "save");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Retire an attempt whose inputs no longer apply.
  // @param {string|null} scopeKey - The job's scope.
  // @param {string} key - Job key.
  // @param {string} token - Attempt token.
  // @returns {Promise<DashboardWorkJob|null>} The job, or null when the attempt is stale.
  supersede(scopeKey, key, token) {
    return this._changeJob(scopeKey, key, (job, now) => job.supersede(token, now), "supersede");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Change one job through a transition that reports whether it applied.
  // @param {string|null} scopeKey - The job's scope.
  // @param {string} key - Job key.
  // @param {function} transition - (job, now) => boolean.
  // @param {string} operation - Names the transition, such as "claim", in the queue note's call timings.
  // @param {object} [options] - { synchronize = false }: whether to read the note fresh first.
  // @returns {Promise<DashboardWorkJob|null>} A copy of the changed job, or null when it is missing or the transition refused.
  _changeJob(scopeKey, key, transition, operation, { synchronize = false } = {}) {
    return this._update(scopeKey, (state, now) => {
      const job = state.jobsByKey.get(key);
      if (!job || !transition(job, now)) return null;
      return _jobCopy(job);
    }, operation, { synchronize });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Drop finished jobs older than the retention period, and all but the newest TERMINAL_RECORD_LIMIT of them.
  // @param {object} state - A scope's memory, whose jobsByKey is changed in place.
  // @param {number} now - Epoch milliseconds.
  _prune(state, now) {
    const finishedJobs = [...state.jobsByKey.values()].filter(job => TERMINAL_WORK_JOB_STATUSES.includes(job.status));
    finishedJobs.sort((first, second) => second.updatedAt - first.updatedAt);
    finishedJobs.forEach((job, index) => {
      if (index >= TERMINAL_RECORD_LIMIT || now - job.updatedAt > TERMINAL_RECORD_RETENTION_MILLISECONDS) state.jobsByKey.delete(job.key);
    });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Read a scope's queue note. Records this version cannot read, because a later version wrote them or they are
  //   damaged, are kept aside untouched to be written back, so this version never discards work it does not understand.
  // @param {string} name - The queue note's name.
  // @param {string} operation - Names the read, such as "load" or "flush", in the call timings.
  // @returns {Promise<object>} { jobsByKey, noteHandle, preservedRecords, storage, writable }.
  async _readNote(name, operation) {
    const storage = await measuredCall(this.callTimingMeter, `queueNote.${ operation }.read`, () => readWorkQueueNote(this.app, name));
    const { noteHandle, payload } = storage;
    const jobsByKey = new Map();
    const preservedRecords = [];
    for (const record of payload?.jobs || []) {
      try {
        const job = DashboardWorkJob.fromRecord(record);
        jobsByKey.set(job.key, job);
      } catch (error) {
        logIfEnabled("[dashboard-work-repository] kept a record this version cannot read", error?.message);
        preservedRecords.push(record);
      }
    }
    const writable = (payload?.schemaVersion || 0) <= WORK_QUEUE_SCHEMA_VERSION;
    return { jobsByKey, noteHandle, preservedRecords, storage, writable };
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Cancel a scope's pending background write, if any.
  // @param {object} memory - From _memory.
  _cancelWriteTimer(memory) {
    if (memory.writeTimer === null) return;
    this.clearTimer(memory.writeTimer);
    memory.writeTimer = null;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc A scope's memory once its jobs have been read from the note at least once.
  // @param {string|null} scopeKey - The scope.
  // @returns {Promise<object>} From _memory, loaded.
  // @throws When the note cannot be read; the next call reads again.
  async _loadedMemory(scopeKey) {
    const memory = this._memory(scopeKey);
    if (memory.loaded) return memory;
    return this._synchronizedMemory(scopeKey, "load");
  }

  // ----------------------------------------------------------------------------------------------
  // @desc A scope's memory just brought up to date with a fresh read of its note. Callers arriving before the read
  //   starts share it, so jobs that start together, such as one ranking per project, claim through one read.
  // @param {string|null} scopeKey - The scope.
  // @param {string} operation - Names the read in the call timings; the first read of a scope is named "load".
  // @returns {Promise<object>} From _memory, loaded.
  // @throws When the note cannot be read.
  async _synchronizedMemory(scopeKey, operation) {
    const memory = this._memory(scopeKey);
    if (!memory.synchronizing) {
      memory.synchronizing = this.noteWriter.update(memory.name, () => {
        memory.synchronizing = null;
        return this._synchronize(memory, memory.loaded ? operation : "load");
      });
    }
    await memory.synchronizing;
    return memory;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc A scope's in-memory jobs and write state, created empty and unloaded on first use.
  // @param {string|null} scopeKey - The scope.
  // @returns {object} An object with the following properties:
  //   - {number} consecutiveFailures - Background writes that have failed since the last one succeeded
  //   - {number} failures - Writes that have failed this session
  //   - {Map<string, DashboardWorkJob>} jobsByKey - The current jobs, including changes not yet written
  //   - {object|null} lastFailure - { at, message } of the latest failed write
  //   - {number} lastWriteStartedAt - Epoch milliseconds the latest write started, or -Infinity
  //   - {number|null} lastWrittenAt - Epoch milliseconds the latest write finished
  //   - {boolean} loaded - Whether the note has been read
  //   - {string} name - The queue note's name
  //   - {Map<string, string>} persistedByKey - Each job's record text as the note held it when last read or written
  //   - {Array<*>} preservedRecords - Records this version cannot read, written back untouched
  //   - {string|null} scopeKey - The scope
  //   - {object|null} storage - The latest readWorkQueueNote result, which a write merges into
  //   - {Promise|null} synchronizing - A fresh read waiting to start, which later callers join
  //   - {boolean} writable - Whether this version may write the note
  //   - {*} writeTimer - The pending background write's timer, or null
  //   - {number} writes - Writes that have succeeded this session
  //   - {Promise<object>|null} writing - The write in progress, resolving to { error }
  _memory(scopeKey) {
    const name = workQueueNoteName(scopeKey);
    if (!this.memoryByName.has(name)) {
      this.memoryByName.set(name, { consecutiveFailures: 0, failures: 0, jobsByKey: new Map(), lastFailure: null,
        lastWriteStartedAt: -Infinity, lastWrittenAt: null, loaded: false, name, persistedByKey: new Map(),
        preservedRecords: [], scopeKey, storage: null, synchronizing: null, writable: true, writeTimer: null, writes: 0, writing: null });
    }
    return this.memoryByName.get(name);
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Arrange a background write of a scope's unsaved changes, starting no sooner than the write interval after
  //   the previous write started. After failures the wait doubles per failure, up to a minute. Does nothing while a
  //   write is pending or running; a running write arranges the next one itself if changes arrived meanwhile.
  // @param {object} memory - From _memory.
  _scheduleWrite(memory) {
    if (memory.writeTimer !== null || memory.writing) return;
    const interval = Math.min(QUEUE_NOTE_RETRY_LIMIT_MILLISECONDS, this.writeIntervalMilliseconds * 2 ** memory.consecutiveFailures);
    const delay = Math.max(0, memory.lastWriteStartedAt + interval - this.clock());
    memory.writeTimer = this.setTimer(() => {
      memory.writeTimer = null;
      this._startWrite(memory);
    }, delay);
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Start writing a scope's unsaved changes, or join the write already running. A failure is recorded and
  //   logged rather than thrown, and once the write settles any changes still unsaved get another background write.
  // @param {object} memory - From _memory.
  // @returns {Promise<object>} { error }: null once the note holds the changes, or why it does not.
  _startWrite(memory) {
    if (memory.writing) return memory.writing;
    memory.lastWriteStartedAt = this.clock();
    const succeeded = () => {
      memory.consecutiveFailures = 0;
      return { error: null };
    };
    const failed = error => {
      memory.failures += 1;
      memory.consecutiveFailures += 1;
      memory.lastFailure = { at: this.clock(), message: String(error?.message || error).slice(0, 160) };
      logIfEnabled("[dashboard-work-repository] could not save the work queue", error?.message);
      return { error };
    };
    memory.writing = this._write(memory).then(succeeded, failed).then(outcome => {
      memory.writing = null;
      if (this._unsavedKeys(memory).length) this._scheduleWrite(memory);
      return outcome;
    });
    return memory.writing;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Read the note fresh and bring a scope's memory up to date with it. On the first read the note's jobs become
  //   the memory's. Afterwards a job this session has changed since it last read or wrote the note keeps this
  //   session's version, and every other job takes the note's, so other devices' additions, changes, and removals
  //   arrive without undoing this session's unsaved work. Run it inside the note writer's update for the note.
  // @param {object} memory - From _memory, changed in place.
  // @param {string} operation - Names the read in the call timings, such as "load", "readAll", or "flush".
  // @returns {Promise<void>} Rejects when the note cannot be read.
  async _synchronize(memory, operation) {
    const note = await this._readNote(memory.name, operation);
    if (!memory.loaded) {
      memory.jobsByKey = note.jobsByKey;
    } else {
      const keys = new Set([...note.jobsByKey.keys(), ...memory.jobsByKey.keys(), ...memory.persistedByKey.keys()]);
      for (const key of keys) {
        const persisted = memory.persistedByKey.get(key);
        const remote = note.jobsByKey.get(key);
        if (_recordText(memory.jobsByKey.get(key)) !== persisted || _recordText(remote) === persisted) continue;
        if (remote) memory.jobsByKey.set(key, remote);
        else memory.jobsByKey.delete(key);
      }
    }
    const persistedByKey = _recordTextsByKey(note.jobsByKey);
    Object.assign(memory, { loaded: true, persistedByKey, preservedRecords: note.preservedRecords, storage: note.storage,
      writable: note.writable });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc The keys of jobs added, changed, or removed in memory since the note was last read or written.
  // @param {object} memory - From _memory.
  // @returns {Array<string>} Job keys.
  _unsavedKeys(memory) {
    const keys = new Set([...memory.jobsByKey.keys(), ...memory.persistedByKey.keys()]);
    const unsavedKeys = [...keys].filter(key => _recordText(memory.jobsByKey.get(key)) !== memory.persistedByKey.get(key));
    return unsavedKeys;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Transform a scope's in-memory jobs, prune finished ones, and arrange a background write when anything
  //   changed. The note is read the first time a scope is used, and before a transition that asks to synchronize.
  //   With a call timing meter, each transition is counted as changed or unchanged under the operation's name.
  // @param {string|null} scopeKey - The scope.
  // @param {function} transform - (state, now) => result; changes state.jobsByKey in place. Return copies of jobs,
  //   never the in-memory instances, which later transitions change.
  // @param {string} operation - Names the change, such as "claim" or "complete", in the call timings.
  // @param {object} [options] - { synchronize = false }: whether to read the note fresh first.
  // @returns {Promise<*>} The transform's result, once memory holds it.
  // @throws When the transform throws, when the note cannot be read, or when a later version wrote the note, so this
  //   version must not change it.
  async _update(scopeKey, transform, operation, { synchronize = false } = {}) {
    const memory = synchronize ? await this._synchronizedMemory(scopeKey, operation) : await this._loadedMemory(scopeKey);
    if (!memory.writable) throw new Error(`"${ memory.name }" was written by a newer version of the plugin`);
    const before = _serializedJobs(memory);
    const now = this.clock();
    try {
      return transform(memory, now);
    } finally {
      this._prune(memory, now);
      const changed = _serializedJobs(memory) !== before;
      this.callTimingMeter?.count(`queueNote.${ operation }.${ changed ? "changed" : "unchanged" }`);
      if (changed) this._scheduleWrite(memory);
    }
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Write a scope's unsaved changes: read the note fresh and take in other devices' changes, then replace only
  //   the buckets whose records differ from what the note held. Changes made in memory while the write runs stay
  //   unsaved for the next write. With a call timing meter, the read and write are timed under "flush".
  // @param {object} memory - From _memory, loaded.
  // @returns {Promise<void>} Rejects when the note cannot be read or written, or a later version wrote it.
  _write(memory) {
    return this.noteWriter.update(memory.name, async () => {
      await this._synchronize(memory, "flush");
      if (!memory.writable) throw new Error(`"${ memory.name }" was written by a newer version of the plugin`);
      this._prune(memory, this.clock());
      if (!this._unsavedKeys(memory).length) {
        this.callTimingMeter?.count("queueNote.flush.unchanged");
        return;
      }
      const writtenByKey = _recordTextsByKey(memory.jobsByKey);
      const records = JSON.parse(_serializedJobs(memory));
      const beforeRecords = _persistedRecords(memory);
      await measuredCall(this.callTimingMeter, "queueNote.flush.write", () => writeWorkQueueChanges(this.app, { beforeRecords,
        description: QUEUE_NOTE_DESCRIPTION, name: memory.name, records, scopeKey: memory.scopeKey, state: memory.storage }));
      memory.persistedByKey = writtenByKey;
      memory.writes += 1;
      memory.lastWrittenAt = this.clock();
    });
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Serialize a state's records, readable ones first in key order, then the preserved ones as they were read.
// @param {object} state - A scope's memory, or any { jobsByKey, preservedRecords }.
// @returns {string} JSON array text.
function _serializedJobs(state) {
  const jobs = [...state.jobsByKey.values()].sort((first, second) => first.key.localeCompare(second.key));
  const records = jobs.map(job => job.toRecord());
  return JSON.stringify([...records, ...state.preservedRecords]);
}

// ----------------------------------------------------------------------------------------------
// @desc The records the note held when a scope last read or wrote it, readable ones in key order, then preserved ones.
// @param {object} memory - From DashboardWorkRepository#_memory.
// @returns {Array<object>} Plain records.
function _persistedRecords(memory) {
  const keys = [...memory.persistedByKey.keys()].sort((first, second) => first.localeCompare(second));
  const records = keys.map(key => JSON.parse(memory.persistedByKey.get(key)));
  return [...records, ...memory.preservedRecords];
}

// ----------------------------------------------------------------------------------------------
// @desc A job's record as comparable text.
// @param {DashboardWorkJob|undefined} job - The job, if any.
// @returns {string|undefined} JSON text, or undefined without a job.
function _recordText(job) {
  return job ? JSON.stringify(job.toRecord()) : undefined;
}

// ----------------------------------------------------------------------------------------------
// @desc Each job's record text, by key.
// @param {Map<string, DashboardWorkJob>} jobsByKey - Jobs by key.
// @returns {Map<string, string>} Record text by key.
function _recordTextsByKey(jobsByKey) {
  const entries = [...jobsByKey.entries()].map(([key, job]) => [key, _recordText(job)]);
  return new Map(entries);
}

// ----------------------------------------------------------------------------------------------
// @desc A detached copy of a job, so a caller's view does not change as later transitions change the in-memory job.
// @param {DashboardWorkJob} job - An in-memory job.
// @returns {DashboardWorkJob} The copy.
function _jobCopy(job) {
  return DashboardWorkJob.fromRecord(job.toRecord());
}
