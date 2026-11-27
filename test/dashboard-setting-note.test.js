// Verify the dashboard settings note degrades to locale defaults when the host can't read it, as when offline on mobile.
import { jest } from "@jest/globals";
import DashboardSettingNote from "dashboard/dashboard-setting-note";

const FAILED_CALL = { embedCallFailed: true, error: "Note content is not available offline" };

// ------------------------------------------------------------------------------------------
// @desc Build an app double whose bridge calls resolve the given values.
// @param {Object} results - findNote resolutions (one value, or one per call), getNoteContent resolution, and whether
//   the notes list refresh succeeds
// @returns {Object} App with jest mocks for each note call
function appWith({ findNote, getNoteContent, notesListRefreshed = true }) {
  const findNoteResults = Array.isArray(findNote) ? [...findNote] : null;
  return {
    context: { refreshNotesList: jest.fn().mockResolvedValue(notesListRefreshed) },
    createNote: jest.fn().mockResolvedValue("new-note-uuid"),
    findNote: jest.fn(async () => (findNoteResults ? findNoteResults.shift() ?? null : findNote)),
    getNoteContent: jest.fn().mockResolvedValue(getNoteContent),
    replaceNoteContent: jest.fn().mockResolvedValue(true),
  };
}

// ------------------------------------------------------------------------------------------
// @desc A content read that resolves a failure envelope used to throw "e.split is not a function" and blank the dashboard.
// @returns {Promise<void>}
test("load falls back to locale defaults when the note content can't be read", async () => {
  const app = appWith({ findNote: { uuid: "settings-uuid" }, getNoteContent: FAILED_CALL });
  const settings = await new DashboardSettingNote(app).load();
  expect(["24h", "meridian"]).toContain(settings.timeFormat);
  expect(["monday", "sunday"]).toContain(settings.weekFormat);
  expect(app.replaceNoteContent).not.toHaveBeenCalled();
});

// ------------------------------------------------------------------------------------------
// @desc A failed lookup must not be mistaken for a missing note, which would create a duplicate settings note.
// @returns {Promise<void>}
test("load creates no note when the settings note lookup fails", async () => {
  const app = appWith({ findNote: FAILED_CALL });
  const settingNote = new DashboardSettingNote(app);
  const settings = await settingNote.load();
  expect(settings.timeFormat).toBeTruthy();
  expect(app.createNote).not.toHaveBeenCalled();
  await settingNote.save({ timeFormat: "24h" });
  expect(app.replaceNoteContent).not.toHaveBeenCalled();
});

// ------------------------------------------------------------------------------------------
// @desc Readable content still parses as before.
// @returns {Promise<void>}
test("load reads saved settings from the note", async () => {
  const app = appWith({ findNote: { uuid: "settings-uuid" }, getNoteContent: "Time format: 24h\nWeek format: sunday" });
  expect(await new DashboardSettingNote(app).load()).toEqual({ timeFormat: "24h", weekFormat: "sunday" });
});

// ------------------------------------------------------------------------------------------
// @desc A device that hasn't synced the settings note yet finds it once the notes list is refreshed, instead of
//   creating a duplicate.
// @returns {Promise<void>}
test("load refreshes the notes list and finds a note it couldn't see before", async () => {
  const app = appWith({ findNote: [null, { uuid: "settings-uuid" }], getNoteContent: "Time format: 24h" });
  const settings = await new DashboardSettingNote(app).load();
  expect(app.context.refreshNotesList).toHaveBeenCalledTimes(1);
  expect(settings.timeFormat).toEqual("24h");
  expect(app.createNote).not.toHaveBeenCalled();
});

// ------------------------------------------------------------------------------------------
// @desc The note is created once the refreshed notes list confirms it doesn't exist.
// @returns {Promise<void>}
test("load creates the note when the refreshed notes list still lacks it", async () => {
  const app = appWith({ findNote: null });
  await new DashboardSettingNote(app).load();
  expect(app.createNote).toHaveBeenCalledTimes(1);
  expect(app.replaceNoteContent).toHaveBeenCalledWith({ uuid: "new-note-uuid" }, expect.stringContaining("Time format"));
});

// ------------------------------------------------------------------------------------------
// @desc Without a current notes list, load doesn't create the note; a later save, made by the user's choice, does.
// @returns {Promise<void>}
test("load defers creating the note until a save when the notes list can't be refreshed", async () => {
  const app = appWith({ findNote: null, notesListRefreshed: false });
  const settingNote = new DashboardSettingNote(app);
  await settingNote.load();
  expect(app.createNote).not.toHaveBeenCalled();
  await settingNote.save({ weekFormat: "sunday" });
  expect(app.createNote).toHaveBeenCalledTimes(1);
  expect(app.replaceNoteContent).toHaveBeenCalledWith({ uuid: "new-note-uuid" }, expect.stringContaining("Week format: sunday"));
});
