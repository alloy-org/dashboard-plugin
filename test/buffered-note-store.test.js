// Exercise BufferedNoteStore: writing at once by default, batching deferred changes into one write per interval,
// replaying them onto the note as it stands when written, showing them to readers, and retrying failed writes. Also
// checks that project results and ledger entries made while the Dashboard defers writes reach their notes in batches.
import { jest } from "@jest/globals";
import { readCompletedTaskLedger } from "dashboard/projects/completed-task-project-ledger";
import { initialProjectTaskStoreMarkdown } from "dashboard/project-tasks/project-task-store-markdown";
import BufferedNoteStore, { BUFFERED_NOTE_WRITE_INTERVAL_MILLISECONDS } from "dashboard/work-queue/buffered-note-store";
import DashboardNoteWriter from "dashboard/work-queue/dashboard-note-writer";
import { recordLedgerEntries } from "dashboard/work-queue/jobs/completed-task-job-steps";
import { guideHeadingRanges } from "plan-wizard/vision-guide-markdown";
import QuarterProjectRepository from "quarter-project-repository";

const scope = { domainName: "Work", domainUuid: "work-domain", quarter: 4, quarterKey: "2026-Q4", year: 2026 };

// ----------------------------------------------------------------------------------------------
// @desc A note holding a list of words, with an adapter whose loads and saves are counted.
// @param {Array<string>} [words] - The note's words at first.
// @returns {object} { adapter, note }: note.words is what the note holds; note.loads and note.saves count calls, and
//   note.failNextSave makes the next save throw.
function wordNote(words = []) {
  const note = { failNextSave: false, loads: 0, saves: 0, words: [...words] };
  const adapter = {
    load: async () => {
      note.loads += 1;
      return { words: [...note.words] };
    },
    save: async (app, { state }) => {
      if (note.failNextSave) {
        note.failNextSave = false;
        throw new Error("Write refused");
      }
      note.saves += 1;
      note.words = [...state.words];
    },
  };
  return { adapter, note };
}

// ----------------------------------------------------------------------------------------------
// @desc A change adding a word when the note lacks it, whose result is the word count after it.
// @param {string} word - The word.
// @returns {function} A change for BufferedNoteStore#change.
function addedWord(word) {
  return state => {
    if (state.words.includes(word)) return { result: state.words.length, state };
    const words = [...state.words, word];
    return { result: words.length, state: { ...state, words } };
  };
}

// ----------------------------------------------------------------------------------------------
// @desc A store over a stub app with fake timers it records, so a test decides when background writes run.
// @param {object} [options] - { now = 0 }: the clock's starting time.
// @returns {object} { clock, runTimers, store, timers }: clock.now may be moved; runTimers runs the timers due.
function storeWithTimers({ now = 0 } = {}) {
  const clock = { now };
  const timers = [];
  const store = new BufferedNoteStore({ app: {}, clearTimer: timer => { timer.cancelled = true; }, clock: () => clock.now,
    noteWriter: new DashboardNoteWriter(), setTimer: (callback, milliseconds) => {
      const timer = { callback, cancelled: false, dueAt: clock.now + milliseconds };
      timers.push(timer);
      return timer;
    } });
  const runTimers = async () => {
    const dueTimers = timers.filter(timer => !timer.cancelled && timer.dueAt <= clock.now);
    for (const timer of dueTimers) {
      timer.cancelled = true;
      timer.callback();
    }
    await new Promise(resolve => setTimeout(resolve, 0));
  };
  return { clock, runTimers, store, timers };
}

describe("BufferedNoteStore", () => {
  // ----------------------------------------------------------------------------------------------
  // @desc Without deferral each change is read, applied, and written before its caller hears back, as host callers need.
  it("writes each change at once unless writes are deferred", async () => {
    const { store } = storeWithTimers();
    const { adapter, note } = wordNote(["alpha"]);
    await expect(store.change("Words", adapter, addedWord("beta"))).resolves.toBe(2);
    await expect(store.change("Words", adapter, addedWord("beta"))).resolves.toBe(2);
    expect(note.words).toEqual(["alpha", "beta"]);
    expect(note.saves).toBe(1);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Deferred changes answer at once, are visible to readers, and reach the note together in one write.
  it("batches deferred changes into one write that readers see before it lands", async () => {
    const { runTimers, store } = storeWithTimers();
    const { adapter, note } = wordNote(["alpha"]);
    store.deferWrites();
    await expect(store.change("Words", adapter, addedWord("beta"))).resolves.toBe(2);
    await expect(store.change("Words", adapter, addedWord("gamma"))).resolves.toBe(3);
    expect(note.saves).toBe(0);
    expect(store.pendingState("Words", { words: ["alpha"] }).words).toEqual(["alpha", "beta", "gamma"]);
    expect(store.snapshot()).toMatchObject({ deferred: true, notes: [{ noteKey: "Words", pendingChanges: 2 }], pendingChanges: 2 });
    await runTimers();
    expect(note.saves).toBe(1);
    expect(note.words).toEqual(["alpha", "beta", "gamma"]);
    expect(store.snapshot()).toMatchObject({ pendingChanges: 0, writes: 1 });
  });

  // ----------------------------------------------------------------------------------------------
  // @desc After one write, the next waits out the write interval however many changes arrive meanwhile.
  it("writes a note at most once per write interval", async () => {
    const { clock, runTimers, store } = storeWithTimers({ now: 1000 });
    const { adapter, note } = wordNote();
    store.deferWrites();
    await store.change("Words", adapter, addedWord("one"));
    await runTimers();
    expect(note.saves).toBe(1);
    for (const word of ["two", "three", "four"]) {
      clock.now += 1000;
      await store.change("Words", adapter, addedWord(word));
      await runTimers();
    }
    expect(note.saves).toBe(1);
    clock.now = 1000 + BUFFERED_NOTE_WRITE_INTERVAL_MILLISECONDS;
    await runTimers();
    expect(note.saves).toBe(2);
    expect(note.words).toEqual(["one", "two", "three", "four"]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A kept change is replayed onto the note as it stands when written, keeping what another writer added, and a
  //   change that has since become a no-op writes nothing.
  it("replays kept changes onto the note as it stands when written", async () => {
    const { runTimers, store } = storeWithTimers();
    const { adapter, note } = wordNote(["alpha"]);
    store.deferWrites();
    await store.change("Words", adapter, addedWord("beta"));
    note.words.push("remote");
    await runTimers();
    expect(note.words).toEqual(["alpha", "remote", "beta"]);
    const savesBefore = note.saves;
    await store.change("Words", adapter, addedWord("gamma"));
    note.words.push("gamma");
    await store.flush("Words");
    expect(note.saves).toBe(savesBefore);
    expect(note.words).toEqual(["alpha", "remote", "beta", "gamma"]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A failed write keeps its changes, reports the failure, and the changes are written by a later attempt;
  //   releasing the deferral writes everything kept.
  it("keeps changes through a failed write and writes them when deferral is released", async () => {
    const { runTimers, store } = storeWithTimers();
    const { adapter, note } = wordNote();
    const release = store.deferWrites();
    await store.change("Words", adapter, addedWord("alpha"));
    note.failNextSave = true;
    await runTimers();
    expect(store.snapshot()).toMatchObject({ failures: 1, lastFailure: { message: "Write refused" }, pendingChanges: 1 });
    await release();
    expect(note.words).toEqual(["alpha"]);
    expect(store.snapshot()).toMatchObject({ deferred: false, pendingChanges: 0 });
  });
});

// ----------------------------------------------------------------------------------------------
// @desc Mock the app bridge with in-memory notes whose section writes are applied to their content, counting writes
//   per note.
// @param {object} [contentByName] - Note markdown by note name.
// @returns {object} App mock carrying `contentByName` and `writesByName`.
function notesApp(contentByName = {}) {
  const contents = new Map(Object.entries(contentByName));
  const writesByName = new Map();
  const nameOf = uuid => uuid.replace(/^uuid:/, "");
  const app = {
    context: { refreshNotesList: jest.fn().mockResolvedValue(true) },
    contentByName: contents,
    createNote: jest.fn(async name => {
      contents.set(name, "");
      return `uuid:${ name }`;
    }),
    findNote: jest.fn(async ({ name }) => (contents.has(name) ? { uuid: `uuid:${ name }` } : null)),
    getNoteContent: jest.fn(async ({ uuid }) => contents.get(nameOf(uuid)) ?? ""),
    replaceNoteContent: jest.fn(async ({ uuid }, body, options) => {
      const name = nameOf(uuid);
      writesByName.set(name, (writesByName.get(name) || 0) + 1);
      if (!options?.section) {
        contents.set(name, body);
        return true;
      }
      const content = contents.get(name);
      const heading = options.section.heading;
      const range = guideHeadingRanges(content).find(candidate => candidate.text === heading.text && candidate.level === heading.level);
      if (!range) throw new Error(`Section not found: ${ heading.text }`);
      contents.set(name, `${ content.slice(0, range.bodyStart) }${ body }${ content.slice(range.end) }`);
      return true;
    }),
    writesByName,
  };
  return app;
}

describe("BufferedNoteStore with the Dashboard's data notes", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Several projects' results, made while writes are deferred, are read back before any write and then reach the
  //   store note in one batch, one section write per project however many results each received.
  it("batches project results into one write per changed project", async () => {
    const storeName = "Project Tasks Q4 2026 Work";
    const app = notesApp({ [storeName]: initialProjectTaskStoreMarkdown() });
    const release = BufferedNoteStore.forApp(app).deferWrites();
    const repository = new QuarterProjectRepository({ app });
    for (const [uuid, summary] of [["first-uuid", "First project"], ["second-uuid", "Second project"]]) {
      await repository.applyResult(scope, { apply: project => project.setActive(true), projectUuid: uuid, summary });
      await repository.applyResult(scope, { apply: project => project.recordUnfinishedRanking("2026-12-05T10:00:00.000Z"),
        projectUuid: uuid, summary });
    }
    expect(app.writesByName.get(storeName) || 0).toBe(0);
    const stored = await repository.readStored(scope);
    expect(stored.map(project => [project.uuid, project.unfinishedRankingAt])).toEqual([
      ["first-uuid", "2026-12-05T10:00:00.000Z"], ["second-uuid", "2026-12-05T10:00:00.000Z"]]);
    await release();
    expect(app.writesByName.get(storeName)).toBe(2);
    const written = await repository.readStored(scope);
    expect(written.map(project => project.summary)).toEqual(["First project", "Second project"]);
    expect(written.every(project => project.unfinishedRankingAt === "2026-12-05T10:00:00.000Z")).toBe(true);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Ledger entries recorded batch by batch are visible to the next read at once, and written one section per day.
  it("batches ledger entries into one write per day", async () => {
    const ledgerName = "Completed Tasks by Project Q4 2026 Work";
    const app = notesApp();
    const release = BufferedNoteStore.forApp(app).deferWrites();
    const entry = (taskUuid, dateKey) => ({ classifiedAt: "2026-12-05T10:00:00.000Z", classifiedBy: "link",
      completedAt: `${ dateKey }T09:00:00.000Z`, confidence: 1, dateKey, projectName: "First project", projectUuid: "first-uuid",
      taskText: `Task ${ taskUuid }`, taskUuid });
    await recordLedgerEntries({ app }, scope, [entry("a", "2026-12-01")]);
    await recordLedgerEntries({ app }, scope, [entry("b", "2026-12-01"), entry("c", "2026-12-02")]);
    await recordLedgerEntries({ app }, scope, [entry("d", "2026-12-02")]);
    const pending = await readCompletedTaskLedger(app, scope);
    expect([...pending.entriesByDate.entries()].map(([dateKey, entries]) => [dateKey, entries.length])).toEqual([
      ["2026-12-01", 2], ["2026-12-02", 2]]);
    const writesBeforeRelease = app.writesByName.get(ledgerName) || 0;
    await release();
    expect(app.writesByName.get(ledgerName) - writesBeforeRelease).toBe(2);
    const written = await readCompletedTaskLedger(app, scope);
    expect(written.entriesByDate.get("2026-12-02").map(ledgerEntry => ledgerEntry.taskUuid)).toEqual(["c", "d"]);
  });
});
