// Exercise the startup preview separately from the validated, interactive Proposed Agenda.
import { jest } from "@jest/globals";
import { SETTING_KEYS } from "constants/settings";
import { DASHBOARD_WIDGET_LOADED_EVENT } from "dashboard/dashboard-load-tracking";
import ProposedAgendaWidget from "dashboard/proposed-agenda/proposed-agenda";
import { previewProposedAgenda, PROPOSED_AGENDA_RECORD_VERSION, proposedAgendaNoteNameFromDate } from "dashboard/proposed-agenda/proposed-agenda-archive";
import { DEFAULT_PRIORITY_KEY } from "dashboard/proposed-agenda/proposed-agenda-priority";
import { setPluginData } from "plugin-data";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { recommendationContextCacheKey } from "recommendation-context/day-recommendation-context";
import { dateKeyFromDateInput } from "util/date-utility";
import { stableJson } from "util/json-utility";

const monday = new Date(2026, 11, 28);
const dateKey = dateKeyFromDateInput(monday);
const domain = { hasConnectedCalendar: true, name: "Work", uuid: "work" };
const options = { date: monday, domainName: domain.name, domainUuid: domain.uuid, priorityKey: DEFAULT_PRIORITY_KEY, providerEm: "default" };
const pending = { durationMinutes: 30, scheduledEm: "pending", startMinutes: 660, targetMidnightSeconds: monday.getTime() / 1000,
  time: "11:00", title: "Outline release notes" };
const record = { contextFingerprint: stableJson(recommendationContextCacheKey({ targetDateKey: dateKey })), dateKey, domainUuid: domain.uuid,
  priorityKey: DEFAULT_PRIORITY_KEY, proposedTasks: [pending], providerEm: "default", recordVersion: PROPOSED_AGENDA_RECORD_VERSION };
let container, root;
const loaded = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 28, 9));
  const cache = { domains: [domain], lastRetrieved: Date.now(), selectedDomainUuid: domain.uuid };
  setPluginData({ context: {}, settings: { [SETTING_KEYS.TASK_DOMAINS]: JSON.stringify(cache) } });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  loaded.mockClear();
  window.addEventListener(DASHBOARD_WIDGET_LOADED_EVENT, loaded);
});

afterEach(async () => {
  window.removeEventListener(DASHBOARD_WIDGET_LOADED_EVENT, loaded);
  await act(async () => root.unmount());
  container.remove();
  setPluginData({ context: {}, settings: {} });
  jest.useRealTimers();
});

// ----------------------------------------------------------------------------------------------
// @desc Return a monthly archive without a real calendar or AI provider.
function archiveHost(records = [record]) {
  const name = proposedAgendaNoteNameFromDate(monday, domain.name);
  return { createNote: jest.fn(), filterNotes: jest.fn(async () => []), findNote: jest.fn(async query => query.name === name ? { uuid: "archive" } : null),
    getCompletedTasks: jest.fn(async () => []), getNoteContent: jest.fn(async () => JSON.stringify({ records })),
    getTaskDomainTasks: jest.fn(async () => []), getTaskDomains: jest.fn(async () => [domain]), replaceNoteContent: jest.fn(), updateTask: jest.fn() };
}

// ----------------------------------------------------------------------------------------------
// @desc Keep the widget mounted while its calendar request and domain selection change.
async function show(app, calendarEvents, taskDomain = domain, currentDate = monday) {
  const props = { app, calendarEvents, currentDate, taskDomainName: taskDomain.name, taskDomainUUID: taskDomain.uuid, timeFormat: "meridian" };
  await act(async () => root.render(createElement(ProposedAgendaWidget, props)));
}

// ----------------------------------------------------------------------------------------------
// @desc A fully removed title must never fall back to the original markup.
it.each([ [ "**Review** <img onerror=\"\">", "<strong>Review</strong> <img>" ], [ "<iframe></iframe>", "" ] ])(
  "cleans a validated Proposed Agenda title %s",
  async (title, expectedHtml) => {
    const app = archiveHost([ { ...record, proposedTasks: [ { ...pending, title } ] } ]);
    await show(app, []);
    expect(container.querySelector(".proposed-agenda-text").innerHTML).toBe(expectedHtml);
  },
);

// ----------------------------------------------------------------------------------------------
// @desc Show the saved day while both calendar and task reads are stalled. The authoritative read can discover
//   a different draft saved on another device, and only this later result gets actions or reports ready.
it("previews immediately but waits for validation before allowing actions", async () => {
  const app = archiveHost();
  let finishTasks;
  app.getTaskDomainTasks.mockImplementation(() => new Promise(resolve => { finishTasks = resolve; }));
  await show(app, null);
  expect(container.textContent).toContain(pending.title);
  expect(container.getElementsByClassName("proposed-agenda-preview-status")).toHaveLength(1);
  await act(async () => jest.advanceTimersByTimeAsync(10000));
  expect(app.getTaskDomainTasks).not.toHaveBeenCalled();
  expect(app.getCompletedTasks).not.toHaveBeenCalled();
  expect(app.createNote).not.toHaveBeenCalled();
  expect(app.replaceNoteContent).not.toHaveBeenCalled();
  await show(app, []);
  expect(app.getTaskDomainTasks).toHaveBeenCalledTimes(1);
  expect(container.textContent).toContain(pending.title);
  expect(container.querySelector(".proposed-agenda-list button, .proposed-agenda-list a, .proposed-agenda-footer")).toBeNull();
  expect(loaded).not.toHaveBeenCalled();
  const updated = { ...record, proposedTasks: [{ ...pending, title: "Review launch notes" }] };
  app.getNoteContent.mockResolvedValue(JSON.stringify({ records: [updated] }));
  await act(async () => finishTasks([]));
  expect(container.textContent).toContain("Review launch notes");
  expect(container.textContent).not.toContain(pending.title);
  expect(container.querySelector(".proposed-agenda-add")).not.toBeNull();
  expect(container.querySelector(".proposed-agenda-preview-status")).toBeNull();
  expect(loaded).toHaveBeenCalledTimes(1);
  await show(app, null, { name: "Home", uuid: "home" });
  expect(container.textContent).not.toContain("Review launch notes");
  expect(container.querySelector(".proposed-agenda-add")).toBeNull();
});

// ----------------------------------------------------------------------------------------------
// @desc A slow preview for one domain cannot replace the next domain's display.
it("discards a late archive after the domain changes", async () => {
  const app = archiveHost();
  let finishPreview;
  app.getNoteContent.mockImplementationOnce(() => new Promise(resolve => { finishPreview = resolve; }));
  await show(app, null);
  await show(app, null, { name: "Home", uuid: "home" });
  await act(async () => finishPreview(JSON.stringify({ records: [record] })));
  expect(container.textContent).not.toContain(pending.title);
  expect(app.createNote).not.toHaveBeenCalled();
  expect(app.replaceNoteContent).not.toHaveBeenCalled();
});

// ----------------------------------------------------------------------------------------------
// @desc Friday afternoon and weekend startup must preview the Monday that generation would select.
it("uses the working-day cutoff and removes a failed draft", async () => {
  const app = archiveHost();
  jest.setSystemTime(new Date(2026, 11, 25, 17));
  const friday = new Date(2026, 11, 25);
  await show(app, null, domain, friday);
  expect(container.textContent).toContain(pending.title);
  app.getTaskDomainTasks.mockResolvedValue({ embedCallFailed: true, error: "offline" });
  await show(app, [], domain, friday);
  expect(container.textContent).not.toContain(pending.title);
  expect(container.querySelector(".proposed-agenda-retry-link")).not.toBeNull();
  expect(app.updateTask).not.toHaveBeenCalled();
});

// ----------------------------------------------------------------------------------------------
// @desc Do not show another priority, date or domain, malformed rows, or suggestions that have elapsed or been acted on.
it("restricts old records to current, valid, pending time and title pairs", async () => {
  const proposedTasks = [null, { ...pending, scheduledEm: "dismissed" }, { ...pending, scheduledEm: "scheduled" },
    { ...pending, startMinutes: 500 }, { ...pending, startMinutes: 1500 }, { ...pending, targetMidnightSeconds: 1 }, pending];
  const app = archiveHost([null, { ...record, priorityKey: "deep-work" }, { ...record, domainUuid: "other" },
    { ...record, dateKey: "2026-12-29" }, { ...record, proposedTasks }]);
  expect(await previewProposedAgenda(app, options)).toEqual([{ startMinutes: 660, title: pending.title }]);
  const outdated = archiveHost([{ ...record, recordVersion: PROPOSED_AGENDA_RECORD_VERSION - 1 }]);
  expect(await previewProposedAgenda(outdated, options)).toEqual([]);
  app.findNote.mockResolvedValue(null);
  expect(await previewProposedAgenda(app, options)).toEqual([]);
  expect(app.createNote).not.toHaveBeenCalled();
});
