import { jest } from "@jest/globals";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { SETTING_KEYS } from "constants/settings";
import { SAMPLE_TASKS } from "./fixtures/tasks.js";
import { mockFetchAiProvider } from "./mock-fetch-ai-provider.js";

const SECONDS_PER_DAY = 24 * 60 * 60;
const SECONDS_PER_MINUTE = 60;

const llmMock = jest.fn();

await mockFetchAiProvider({ llmPromptWithAmplenoteFallback: (...args) => llmMock(...args) });

const { default: ProposedAgendaWidget } = await import("dashboard/proposed-agenda/proposed-agenda");
const { setPluginData } = await import("plugin-data");

// ----------------------------------------------------------------------------------------------
// @desc Build the Amplenote app stub the widget generates against: fixture tasks, a quarterly plan note, and
//   the archive note surface. No cached record exists (findNote resolves null), so every render generates.
// @returns {object} App stub.
// [Claude claude-opus-5[1m]] Task: stub the embed-side app surface for a Proposed Agenda render
function buildMockApp() {
  const openTasks = SAMPLE_TASKS.filter(task => !task.completedAt && !task.dismissedAt);
  return {
    addTaskDomainNote: jest.fn().mockResolvedValue(true),
    alert: jest.fn().mockResolvedValue(undefined),
    createNote: jest.fn().mockResolvedValue({ uuid: "archive-note" }),
    filterNotes: jest.fn().mockResolvedValue([]),
    findNote: jest.fn().mockResolvedValue(null),
    getExternalCalendarEvents: jest.fn().mockResolvedValue([]),
    getNoteContent: jest.fn().mockResolvedValue(""),
    getNoteTasks: jest.fn().mockResolvedValue([]),
    getTaskDomains: jest.fn().mockResolvedValue([{ name: "Work", uuid: "dom-work" }]),
    getTaskDomainTasks: jest.fn().mockResolvedValue(openTasks),
    insertTask: jest.fn().mockResolvedValue("inserted-task"),
    navigate: jest.fn().mockResolvedValue(undefined),
    replaceNoteContent: jest.fn().mockResolvedValue(true),
    setSetting: jest.fn().mockResolvedValue(undefined),
    updateTask: jest.fn().mockResolvedValue(true),
  };
}

function midnightSeconds(date) {
  return Math.floor(new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0).getTime() / 1000);
}

// A stable reference date, so re-rendering the widget does not look like a changed `currentDate` prop.
const CURRENT_DATE = new Date();

// ----------------------------------------------------------------------------------------------
// @desc Mount the widget with the given props and return its container plus a `rerender` that reuses the same
//   React root (a second createRoot on one container would remount, which would regenerate regardless).
// @param {object} [props={}] - Props merged over the defaults (notably `dateRange`).
// @param {object} [appOverrides={}] - App stub methods replaced before the first render.
// @param {object} [extraSettings={}] - Plugin settings added to the provider key and model.
// @returns {Promise<object>} { app, container, rerender }
// [Claude claude-opus-5[1m]] Task: mount the Proposed Agenda widget for range-rendering assertions
async function renderWidget(props = {}, appOverrides = {}, extraSettings = {}) {
  setPluginData({ context: {}, settings: { [SETTING_KEYS.LLM_API_KEY_OPENAI]: "test-key",
    [SETTING_KEYS.LLM_PROVIDER_MODEL]: "openai", ...extraSettings } });
  const app = { ...buildMockApp(), ...appOverrides };
  const container = document.createElement("div");
  document.body.appendChild(container);
  const baseProps = { app, calendarEvents: [], currentDate: CURRENT_DATE, defaultNoteUuid: null,
    timeFormat: "12h", ...props };
  const root = createRoot(container);
  const rerender = async (extraProps = {}) => {
    await act(async () => { root.render(createElement(ProposedAgendaWidget, { ...baseProps, ...extraProps })); });
  };
  await rerender();
  return { app, container, rerender };
}

// ----------------------------------------------------------------------------------------------
// @desc The Monday three to four weeks after today, at 8 AM, so a window starting there is never filtered as past
//   however far the calendar has moved, and holds none of the fixture tasks, which start within two weeks or after
//   sixty days.
// @returns {Date}
function futureMonday() {
  const monday = new Date();
  monday.setHours(8, 0, 0, 0);
  const daysUntilNextMonday = ((8 - monday.getDay()) % 7) || 7;
  monday.setDate(monday.getDate() + daysUntilNextMonday + 14);
  return monday;
}

// ----------------------------------------------------------------------------------------------
// @desc A local YYYY-MM-DD key, as the dated agenda note names use.
// @param {Date} date
// @returns {string}
function localDateKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${ date.getFullYear() }-${ month }-${ day }`;
}

// A three-weekday window starting on a future Monday, well clear of "today" so nothing is filtered as past.
// The widget clamps only today's rows, so a wholly future window renders every proposal the model returns.
function futureWeekdayWindow() {
  const monday = futureMonday();
  return { endAt: Math.floor(monday.getTime() / 1000) + 2 * SECONDS_PER_DAY,
    startAt: Math.floor(monday.getTime() / 1000) };
}

// The default answer proposes the fixture's one open task with no start time, so it stays a candidate on whichever day
// the widget plans; a scheduled task would be an obligation on its own day, as task-7 is on Mondays reached from Sunday.
beforeEach(() => {
  llmMock.mockReset();
  llmMock.mockResolvedValue({ activities: [{ durationMinutes: 60, reason: "Highest-leverage item of the day.",
    startTime: "09:00", taskUuid: "task-16", title: "Rotate GK azure key" }] });
});

// ----------------------------------------------------------------------------------------------
// @desc Answer each day's prompt with a different open fixture task, since a task one day of the range holds is not
//   offered again on a later day.
function proposeDistinctTaskPerDay() {
  const dayTasks = [["task-16", "Rotate GK azure key"], ["task-14", "Document birthday wisdoms"],
    ["task-15", "Wish mom happy bday"]];
  dayTasks.forEach(([taskUuid, title]) => llmMock.mockResolvedValueOnce({ activities: [{ durationMinutes: 60,
    reason: "Highest-leverage item of the day.", startTime: "09:00", taskUuid, title }] }));
}

describe("ProposedAgendaWidget date range", () => {
  // ----------------------------------------------------------------------------------------------
  // @desc A failed date change preserves the malformed note identity through the widget's error state.
  it("offers the source note after a date change encounters invalid guide JSON", async () => {
    const { app, container } = await renderWidget({ dateRange: futureWeekdayWindow(), taskDomainName: "Work", taskDomainUUID: "dom-work" });
    const nextDay = futureMonday();
    nextDay.setDate(nextDay.getDate() + 1);
    const note = { name: `Work Mission Builder Vision Guide ${ nextDay.getFullYear() }`, uuid: "broken-guide" };
    app.filterNotes.mockResolvedValue([note]);
    app.findNote.mockImplementation(async query => query.uuid === note.uuid ? note : null);
    app.getNoteContent.mockResolvedValue("# Guide metadata\n\n```json\n{broken}\n```");
    await act(async () => container.querySelector('[aria-label="Next agenda day"]').click());
    const sourceLink = container.querySelector(".proposed-agenda-message a");
    expect(sourceLink.textContent).toBe("View source note");
    await act(async () => sourceLink.click());
    expect(app.navigate).toHaveBeenCalledWith("https://www.amplenote.com/notes/broken-guide");
  });

  afterEach(() => {
    document.body.innerHTML = "";
    setPluginData({ context: {}, settings: {} });
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A user-picked Saturday overrides the calendar range and automatic weekday rollover, and shows that
  //   day in the widget rather than writing a dated note and navigating away from the dashboard.
  it("edits the calculation date and shows that exact day without leaving the dashboard", async () => {
    const { app, container } = await renderWidget({ dateRange: futureWeekdayWindow(), taskDomainName: "Work", taskDomainUUID: "dom-work" });
    await act(async () => container.querySelector('[aria-label="Change agenda date"]').click());
    const input = document.querySelector('input[type="date"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(input, "2026-12-12");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => document.querySelector(".agenda-calendar-summary form").dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true })));
    expect(llmMock).toHaveBeenCalledTimes(4);
    expect(llmMock.mock.calls[3][1]).toContain("Saturday, December 12, 2026");
    expect(app.createNote.mock.calls.some(([name]) => name === "Proposed Agenda 2026-12-12 Work")).toBe(false);
    expect(app.insertTask).not.toHaveBeenCalled();
    expect(app.navigate).not.toHaveBeenCalled();
    expect(container.querySelectorAll(".proposed-agenda-day-group")).toHaveLength(1);
    expect(container.querySelector(".proposed-agenda-date-edit").textContent).toContain("December 12");
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A slow response for the old calendar range cannot replace an explicitly selected date's results.
  it("ignores an older generation that finishes after the date changes", async () => {
    let finishEarlierGeneration;
    llmMock.mockImplementationOnce(() => new Promise(resolve => { finishEarlierGeneration = resolve; }));
    const { container } = await renderWidget();
    await act(async () => container.querySelector('[aria-label="Change agenda date"]').click());
    const input = document.querySelector('input[type="date"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(input, "2026-12-12");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => document.querySelector(".agenda-calendar-summary form").dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true })));
    await act(async () => finishEarlierGeneration({ activities: [{ durationMinutes: 30, startTime: "10:00",
      taskUuid: "task-7", title: "Stale generation" }] }));
    expect(container.textContent).toContain("Saturday, December 12");
    expect(container.textContent).not.toContain("Stale generation");
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Accepting saves each displayed day to its own note and leaves scheduling to Schedule all.
  it("accepts a range into dated notes without scheduling its tasks", async () => {
    proposeDistinctTaskPerDay();
    const { app, container } = await renderWidget({ dateRange: futureWeekdayWindow(), taskDomainName: "Work", taskDomainUUID: "dom-work" });
    app.createNote.mockClear();
    app.insertTask.mockClear();
    await act(async () => container.querySelector(".proposed-agenda-approve").click());
    const names = app.createNote.mock.calls.map(([name]) => name);
    const monday = futureMonday();
    const windowDays = [0, 1, 2].map(offset => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offset));
    const expectedNames = windowDays.map(day => `Proposed Agenda ${ localDateKey(day) } Work`);
    expect(names).toEqual(expectedNames);
    expect(app.insertTask).toHaveBeenCalledTimes(3);
    expect(app.updateTask).not.toHaveBeenCalled();
    expect(app.navigate).toHaveBeenCalledWith("https://www.amplenote.com/notes/archive-note");
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A changed popout priority persists the existing setting and reaches the actual generation prompt.
  it("regenerates with the priority selected from the new popout", async () => {
    const { app, container } = await renderWidget({ dateRange: futureWeekdayWindow() });
    await act(async () => container.querySelector('[aria-label="Change agenda priority"]').click());
    const button = [...document.querySelectorAll(".agenda-priority-option")].find(option => option.textContent.includes("Deep work"));
    await act(async () => button.click());
    expect(app.setSetting).toHaveBeenCalledWith(SETTING_KEYS.PROPOSED_AGENDA_PRIORITY, "deep-work");
    expect(llmMock.mock.calls.at(-1)[1]).toContain("Protect a sustained block");
  });

  // Without a range the widget plans its single auto-resolved day, so there is nothing to head — the list
  // looks exactly as it did before the range support landed.
  it("renders one un-headed day block when no range is supplied", async () => {
    const { container } = await renderWidget();
    expect(container.querySelectorAll(".proposed-agenda-day-group")).toHaveLength(1);
    expect(container.querySelector(".proposed-agenda-day-heading")).toBeNull();
    expect(llmMock).toHaveBeenCalledTimes(1);
  });

  // Each day's suggestion keeps its own row (rather than collapsing into a single shared key), and the
  // duration the API spec requires is what the row offers to schedule.
  it("renders one duration-bearing row per planned day", async () => {
    proposeDistinctTaskPerDay();
    const { container } = await renderWidget({ dateRange: futureWeekdayWindow() });
    const rows = container.querySelectorAll(".proposed-agenda-item");
    expect(rows).toHaveLength(3);
    const durations = [...container.querySelectorAll(".proposed-agenda-add-duration")].map(node => node.textContent);
    expect(durations).toEqual(["60m duration", "60m duration", "60m duration"]);
    expect(container.querySelector(".proposed-agenda-pending").textContent).toBe("3 suggestions unscheduled · 3 on the agenda");
  });

  // ----------------------------------------------------------------------------------------------
  // @desc With no suggestion left on screen, the footer stops offering to schedule or dismiss suggestions the user cannot
  //   see, and instead offers to generate new ones, which plans the agenda afresh.
  it("offers to generate suggestions in place of Schedule all once no suggestion is visible", async () => {
    proposeDistinctTaskPerDay();
    const monday = futureMonday();
    const meetingStart = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate(), 15, 45);
    const meeting = { end: new Date(meetingStart.getTime() + 30 * 60 * 1000), start: meetingStart, title: "FDAT" };
    const { container } = await renderWidget({ calendarEvents: [meeting], dateRange: futureWeekdayWindow() });
    expect(container.querySelector(".proposed-agenda-schedule-all")).not.toBeNull();
    await act(async () => container.querySelector(".proposed-agenda-dismiss-all").click());
    expect(container.querySelector(".proposed-agenda-pending").textContent).toBe("1 on the day");
    expect(container.querySelector(".proposed-agenda-schedule-all")).toBeNull();
    expect(container.querySelector(".proposed-agenda-dismiss-all")).toBeNull();
    const callsBeforeGenerating = llmMock.mock.calls.length;
    await act(async () => container.querySelector(".proposed-agenda-generate-suggestions").click());
    expect(llmMock.mock.calls.length).toBeGreaterThan(callsBeforeGenerating);
    expect(container.querySelector(".proposed-agenda-schedule-all")).not.toBeNull();
  });

  // The window's bounds may arrive as a fresh object literal on every render; an unchanged window must not
  // re-trigger the range's LLM calls.
  it("does not regenerate when an equivalent range object is passed again", async () => {
    const { rerender } = await renderWidget({ dateRange: futureWeekdayWindow() });
    expect(llmMock).toHaveBeenCalledTimes(3);
    await rerender({ dateRange: futureWeekdayWindow() });
    expect(llmMock).toHaveBeenCalledTimes(3);
  });
});

describe("ProposedAgendaWidget calendar connection prompt", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    setPluginData({ context: {}, settings: {} });
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Render the widget for the Work domain with getTaskDomains() reporting the given calendar flag.
  // @param {boolean|undefined} hasConnectedCalendar - The flag Amplenote gives the domain; undefined omits it
  // @returns {Promise<object>} { app, container, rerender }
  function renderForWorkDomain(hasConnectedCalendar) {
    const workDomain = hasConnectedCalendar === undefined ? { name: "Work", uuid: "dom-work" }
      : { hasConnectedCalendar, name: "Work", uuid: "dom-work" };
    return renderWidget({ taskDomainName: "Work", taskDomainUUID: "dom-work" },
      { getTaskDomains: jest.fn().mockResolvedValue([workDomain]) });
  }

  it("links a working agenda to its domain's calendar settings when no calendar is connected", async () => {
    const { container } = await renderForWorkDomain(false);
    expect(container.querySelectorAll(".proposed-agenda-item").length).toBeGreaterThan(0);
    const prompt = container.querySelector(".proposed-agenda-calendar-prompt");
    expect(prompt.textContent).toContain("No calendar is connected to the Work Task Domain");
    const link = prompt.querySelector(".proposed-agenda-calendar-link");
    expect(link.getAttribute("href")).toBe("https://www.amplenote.com/task_calendar?taskDomainUUID=dom-work");
    expect(link.getAttribute("target")).toBe("_blank");
  });

  it("hides for good once dismissed, persisting the dismissal to the plugin settings", async () => {
    const { app, container } = await renderForWorkDomain(false);
    await act(async () => container.querySelector(".proposed-agenda-calendar-dismiss").click());
    expect(container.querySelector(".proposed-agenda-calendar-prompt")).toBeNull();
    const dismissalCall = app.setSetting.mock.calls.find(([key]) => key === SETTING_KEYS.PROPOSED_AGENDA_CALENDAR_PROMPT_DISMISSED);
    expect(Number.isNaN(Date.parse(dismissalCall[1]))).toBe(false);
  });

  it("does not show to a user who dismissed it on an earlier load", async () => {
    const workDomain = { hasConnectedCalendar: false, name: "Work", uuid: "dom-work" };
    const { container } = await renderWidget({ taskDomainName: "Work", taskDomainUUID: "dom-work" },
      { getTaskDomains: jest.fn().mockResolvedValue([workDomain]) },
      { [SETTING_KEYS.PROPOSED_AGENDA_CALENDAR_PROMPT_DISMISSED]: "2026-10-18T09:00:00.000Z" });
    expect(container.querySelectorAll(".proposed-agenda-item").length).toBeGreaterThan(0);
    expect(container.querySelector(".proposed-agenda-calendar-prompt")).toBeNull();
  });

  it("stays quiet when a calendar is connected or the client does not report the flag", async () => {
    const connected = await renderForWorkDomain(true);
    expect(connected.container.querySelector(".proposed-agenda-calendar-prompt")).toBeNull();
    document.body.innerHTML = "";
    const unreported = await renderForWorkDomain(undefined);
    expect(unreported.container.querySelector(".proposed-agenda-calendar-prompt")).toBeNull();
  });

  it("does not suggest a calendar while the agenda itself cannot be produced", async () => {
    llmMock.mockRejectedValue(new Error("Model unavailable"));
    const { container } = await renderForWorkDomain(false);
    expect(container.querySelector(".proposed-agenda-item")).toBeNull();
    expect(container.querySelector(".proposed-agenda-calendar-prompt")).toBeNull();
  });
});
