// Batch the writes the Dashboard's background work makes to its plugin-maintained data notes, such as the project task
// store, the completed task ledger, and the user terms dictionary. A change is a pure, replayable function of a note's
// state. By default each change is written as soon as it is made, which is what host-side callers and one-off actions
// need. While the Dashboard defers writes, a change is applied to a fresh read of the note, its result returned at
// once, and the change kept; each note is then written at most once per write interval, by reading it fresh again,
// replaying every kept change in order, and saving the difference. Replaying onto a fresh read keeps what other
// devices and the user wrote meanwhile, and a change that no longer applies, such as a definition the user has since
// rewritten, decides again what to do. Readers of a note see its kept changes replayed onto what they read, so work
// that follows a change never repeats it while the change waits to be written.
import DashboardNoteWriter from "dashboard/work-queue/dashboard-note-writer";
import { cancelWorkTimer, startWorkTimer } from "dashboard/work-queue/work-timers";
import { logIfEnabled } from "util/log";

// The least time between two writes of one note while writes are deferred.
export const BUFFERED_NOTE_WRITE_INTERVAL_MILLISECONDS = 10 * 1000;
// The longest wait before retrying a note whose writes keep failing.
const BUFFERED_NOTE_RETRY_LIMIT_MILLISECONDS = 60 * 1000;
const LOG_LABEL = "[buffered-note-store]";

// One store per app interface, so every caller holding the app shares its kept changes.
const storesByApp = new WeakMap();

// ----------------------------------------------------------------------------------------------
// @desc Keeps each data note's unwritten changes and writes them in batches.
//
// An adapter describes one kind of note:
//   - {function} load - (app) => Promise<state>: reads the note fresh, and may create it
//   - {function} save - (app, { loaded, state }) => Promise<void>: writes what differs between the state as loaded and
//     the state after the changes
// A change is (state) => { result, state }: it must not alter the state it is given, and returns that same state
// object when it changes nothing.
export default class BufferedNoteStore {
  app; // {object} Host-compatible Amplenote API.
  clearTimer; // {function} Cancels a timer from setTimer.
  clock; // {function} Returns epoch milliseconds; injected for tests.
  deferralCount = 0; // {number} How many owners currently ask for deferred writes; writes are deferred while above 0.
  memoryByNoteKey = new Map(); // {Map<string, object>} Per note: its adapter, kept changes, and write bookkeeping.
  noteWriter; // {DashboardNoteWriter} Serializes each note's reads and writes with every other update to it.
  setTimer; // {function} (callback, milliseconds) => timer.
  writeIntervalMilliseconds; // {number} The least time between two writes of one note.

  // ----------------------------------------------------------------------------------------------
  // @desc Construct a store.
  // @param {object} options - { app, clearTimer = cancelWorkTimer, clock = Date.now, noteWriter, setTimer = startWorkTimer,
  //   writeIntervalMilliseconds = BUFFERED_NOTE_WRITE_INTERVAL_MILLISECONDS }.
  constructor({ app, clearTimer = cancelWorkTimer, clock = Date.now, noteWriter = DashboardNoteWriter.forApp(app), setTimer = startWorkTimer,
      writeIntervalMilliseconds = BUFFERED_NOTE_WRITE_INTERVAL_MILLISECONDS }) {
    Object.assign(this, { app, clearTimer, clock, noteWriter, setTimer, writeIntervalMilliseconds });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc The store every caller holding this app interface shares, created on first use.
  // @param {object} app - Host-compatible Amplenote API.
  // @returns {BufferedNoteStore} The app's store.
  static forApp(app) {
    if (!storesByApp.has(app)) storesByApp.set(app, new BufferedNoteStore({ app }));
    return storesByApp.get(app);
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Make one change to a note. With writes deferred, the change is applied to a fresh read of the note with the
  //   note's kept changes replayed onto it, kept when it changed anything, and a write is arranged; otherwise the note
  //   is read, changed, and written at once. Either way the change runs in the note writer's chain for the note.
  // @param {string} noteKey - The note's name, shared with the note writer.
  // @param {object} adapter - How to load and save the note, as the class describes.
  // @param {function} change - (state) => { result, state }, as the class describes.
  // @returns {Promise<*>} The change's result.
  // @throws When the note cannot be read, the change throws, or, while writing at once, the note cannot be written.
  change(noteKey, adapter, change) {
    const memory = this._memory(noteKey, adapter);
    return this.noteWriter.update(noteKey, async () => {
      const loaded = await adapter.load(this.app);
      const current = this._replayed(memory, loaded);
      const applied = change(current);
      if (applied.state === current) return applied.result;
      if (this.deferralCount > 0) {
        memory.changes.push(change);
        this._scheduleWrite(memory);
      } else {
        await adapter.save(this.app, { loaded, state: applied.state });
        memory.writes += 1;
        memory.lastWrittenAt = this.clock();
      }
      return applied.result;
    });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Defer writes until the returned function is called. Owners nest: writes are deferred while any owner holds
  //   them, and releasing the last one writes everything kept.
  // @returns {function} () => Promise<void>: releases this owner's deferral, settling once the kept changes are written
  //   or have failed; calling it again does nothing.
  deferWrites() {
    this.deferralCount += 1;
    let released = false;
    return () => {
      if (released) return Promise.resolve();
      released = true;
      this.deferralCount -= 1;
      return this.flushAll();
    };
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Write a note's kept changes now, without waiting for the write interval. A write already running finishes
  //   first, and changes kept while it ran are written next.
  // @param {string} noteKey - The note's name.
  // @returns {Promise<void>}
  // @throws When the note cannot be read or written; its changes stay kept for a later write.
  async flush(noteKey) {
    const memory = this.memoryByNoteKey.get(noteKey);
    if (!memory) return;
    this._cancelWriteTimer(memory);
    if (memory.writing) await memory.writing;
    if (!memory.changes.length) return;
    this._cancelWriteTimer(memory);
    const { error } = await this._startWrite(memory);
    if (error) throw error;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Write every note's kept changes now.
  // @returns {Promise<void>} Never rejects; a note that could not be written keeps its changes and is retried later.
  async flushAll() {
    const noteKeys = [...this.memoryByNoteKey.keys()];
    await Promise.all(noteKeys.map(noteKey => this.flush(noteKey).catch(error => {
      logIfEnabled(`${ LOG_LABEL } could not save "${ noteKey }"`, error?.message);
    })));
  }

  // ----------------------------------------------------------------------------------------------
  // @desc A note's state as a reader should see it: the state it read, with the note's kept changes replayed onto it.
  // @param {string} noteKey - The note's name.
  // @param {*} state - The state the reader loaded, in the adapter's shape; never altered.
  // @returns {*} The state with kept changes applied; the given state itself when none are kept.
  pendingState(noteKey, state) {
    const memory = this.memoryByNoteKey.get(noteKey);
    if (!memory?.changes.length) return state;
    return this._replayed(memory, state);
  }

  // ----------------------------------------------------------------------------------------------
  // @desc How many changes wait to be written, and how writing has gone, across every note.
  // @returns {object} { deferred, failures, lastFailure, lastWrittenAt, notes, pendingChanges, writes }: notes lists
  //   { noteKey, pendingChanges } for each note with changes waiting.
  snapshot() {
    const memories = [...this.memoryByNoteKey.values()];
    const waiting = memories.filter(memory => memory.changes.length);
    const notes = waiting.map(memory => ({ noteKey: memory.noteKey, pendingChanges: memory.changes.length }));
    const failures = memories.reduce((total, memory) => total + memory.failures, 0);
    const writes = memories.reduce((total, memory) => total + memory.writes, 0);
    const pendingChanges = notes.reduce((total, note) => total + note.pendingChanges, 0);
    const failed = memories.filter(memory => memory.lastFailure);
    const latestFailure = failed.sort((first, second) => second.lastFailure.at - first.lastFailure.at)[0];
    const writtenTimes = memories.map(memory => memory.lastWrittenAt).filter(time => time !== null);
    const lastWrittenAt = writtenTimes.length ? Math.max(...writtenTimes) : null;
    return { deferred: this.deferralCount > 0, failures, lastFailure: latestFailure?.lastFailure || null, lastWrittenAt, notes,
      pendingChanges, writes };
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Cancel a note's pending background write, if any.
  // @param {object} memory - From _memory.
  _cancelWriteTimer(memory) {
    if (memory.writeTimer === null) return;
    this.clearTimer(memory.writeTimer);
    memory.writeTimer = null;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc A note's bookkeeping, created on first use. The latest adapter given is kept, since every caller of one note
  //   passes an equivalent one.
  // @param {string} noteKey - The note's name.
  // @param {object} adapter - The note's adapter.
  // @returns {object} { adapter, changes, consecutiveFailures, failures, lastFailure, lastWriteStartedAt, lastWrittenAt,
  //   noteKey, writeTimer, writes, writing }.
  _memory(noteKey, adapter) {
    let memory = this.memoryByNoteKey.get(noteKey);
    if (!memory) {
      memory = { adapter, changes: [], consecutiveFailures: 0, failures: 0, lastFailure: null, lastWriteStartedAt: -Infinity,
        lastWrittenAt: null, noteKey, writeTimer: null, writes: 0, writing: null };
      this.memoryByNoteKey.set(noteKey, memory);
    }
    memory.adapter = adapter;
    return memory;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Replay a note's kept changes onto a state. A change that throws is dropped and logged, so one change that
  //   can no longer apply never blocks the others.
  // @param {object} memory - From _memory; its changes may be pruned.
  // @param {*} state - The state to replay onto; never altered.
  // @returns {*} The state after every change that applied.
  _replayed(memory, state) {
    let current = state;
    const keptChanges = [];
    for (const change of memory.changes) {
      try {
        current = change(current).state;
        keptChanges.push(change);
      } catch (error) {
        logIfEnabled(`${ LOG_LABEL } dropped a change that no longer applies to "${ memory.noteKey }"`, error?.message);
      }
    }
    memory.changes = keptChanges;
    return current;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Arrange a background write of a note's kept changes, starting no sooner than the write interval after the
  //   previous write started. After failures the wait doubles per failure, up to a minute. Does nothing while a write
  //   is pending or running; a running write arranges the next one itself if changes arrived meanwhile.
  // @param {object} memory - From _memory.
  _scheduleWrite(memory) {
    if (memory.writeTimer !== null || memory.writing) return;
    const interval = Math.min(BUFFERED_NOTE_RETRY_LIMIT_MILLISECONDS, this.writeIntervalMilliseconds * 2 ** memory.consecutiveFailures);
    const delay = Math.max(0, memory.lastWriteStartedAt + interval - this.clock());
    memory.writeTimer = this.setTimer(() => {
      memory.writeTimer = null;
      this._startWrite(memory);
    }, delay);
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Start writing a note's kept changes, or join the write already running. A failure is recorded and logged
  //   rather than thrown, and once the write settles any changes still kept get another background write.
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
      logIfEnabled(`${ LOG_LABEL } could not save "${ memory.noteKey }"`, error?.message);
      return { error };
    };
    memory.writing = this._write(memory).then(succeeded, failed).then(outcome => {
      memory.writing = null;
      if (memory.changes.length) this._scheduleWrite(memory);
      return outcome;
    });
    return memory.writing;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Read the note fresh, replay its kept changes, and save the difference, in the note writer's chain for the
  //   note. The changes written are released; a change kept while the write ran stays for the next one.
  // @param {object} memory - From _memory.
  // @returns {Promise<void>} Rejects when the note cannot be read or written, keeping every change.
  _write(memory) {
    return this.noteWriter.update(memory.noteKey, async () => {
      const { adapter } = memory;
      const loaded = await adapter.load(this.app);
      const writtenChanges = memory.changes.slice();
      const state = this._replayed({ ...memory, changes: writtenChanges }, loaded);
      if (state !== loaded) await adapter.save(this.app, { loaded, state });
      memory.changes = memory.changes.filter(change => !writtenChanges.includes(change));
      memory.writes += 1;
      memory.lastWrittenAt = this.clock();
    });
  }
}
