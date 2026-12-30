// When the host can't hand over the task list (it answers with an { embedCallFailed } envelope, as it does right after
// the app regains focus), Proposed Agenda says so in plain words with an inline "Try again in a moment" link, and that
// link generates the agenda again once the tasks can be read.
import { jest } from "@jest/globals";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { SETTING_KEYS } from "constants/settings";
import { mockFetchAiProvider } from "./mock-fetch-ai-provider.js";

const llmMock = jest.fn();

await mockFetchAiProvider({ llmPromptWithAmplenoteFallback: (...args) => llmMock(...args) });

const { default: ProposedAgendaWidget } = await import("dashboard/proposed-agenda/proposed-agenda");
const { forgetSharedTaskReads } = await import("util/all-notes-tasks");
const { setPluginData } = await import("plugin-data");

// Keep the proposed 09:00 slot in the future on a working day, independent of the runner's clock.
const CURRENT_DATE = new Date(2026, 9, 6, 8);

// ----------------------------------------------------------------------------------------------
// @desc App stub whose getTaskDomainTasks answers with a bridge failure envelope until `tasksReadable` is set.
// @returns {object} { app, makeTasksReadable }
function buildFlakyTaskApp() {
  const openTasks = [ { content: "Update budget", noteUUID: "budget-note", uuid: "task-7" } ];
  let tasksReadable = false;
  const app = {
    alert: jest.fn().mockResolvedValue(undefined),
    createNote: jest.fn().mockResolvedValue({ uuid: "archive-note" }),
    filterNotes: jest.fn().mockResolvedValue([]),
    findNote: jest.fn().mockResolvedValue(null),
    getExternalCalendarEvents: jest.fn().mockResolvedValue([]),
    getNoteContent: jest.fn().mockResolvedValue(""),
    getTaskDomains: jest.fn().mockResolvedValue([{ name: "Work", uuid: "dom-work" }]),
    getTaskDomainTasks: jest.fn(async () => (tasksReadable ? openTasks : { embedCallFailed: true, error: "Bridge not ready" })),
    navigate: jest.fn().mockResolvedValue(undefined),
    replaceNoteContent: jest.fn().mockResolvedValue(true),
    setSetting: jest.fn().mockResolvedValue(undefined),
    updateTask: jest.fn().mockResolvedValue(true),
  };
  return { app, makeTasksReadable: () => { tasksReadable = true; } };
}

// ----------------------------------------------------------------------------------------------
// @desc Let pending promises and short timers run until the predicate holds or the attempts run out.
// @param {function} predicate - Returns true once the expected state has rendered.
// @returns {Promise<void>}
async function waitFor(predicate) {
  for (let attempt = 0; attempt < 100 && !predicate(); attempt += 1) {
    await act(async () => jest.advanceTimersByTimeAsync(20));
  }
}

beforeEach(() => {
  jest.useFakeTimers({ now: CURRENT_DATE });
  llmMock.mockReset();
  llmMock.mockResolvedValue({ activities: [{ durationMinutes: 60, reason: "Highest-leverage item of the day.",
    startTime: "09:00", taskUuid: "task-7", title: "Update budget" }] });
  setPluginData({ context: {},
    settings: { [SETTING_KEYS.LLM_API_KEY_OPENAI]: "test-key", [SETTING_KEYS.LLM_PROVIDER_MODEL]: "openai" } });
});

afterEach(() => {
  jest.useRealTimers();
  document.body.innerHTML = "";
  setPluginData({ context: {}, settings: {} });
});

describe("ProposedAgendaWidget when tasks can't be read", () => {
  it("shows a plain message with a retry link that generates the agenda again", async () => {
    const { app, makeTasksReadable } = buildFlakyTaskApp();
    forgetSharedTaskReads(app);
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(ProposedAgendaWidget, { app, calendarEvents: [], currentDate: CURRENT_DATE,
        defaultNoteUuid: null, timeFormat: "12h" }));
    });

    await waitFor(() => !!container.querySelector(".proposed-agenda-retry-link"));
    const message = container.querySelector(".proposed-agenda-message");
    expect(message.textContent).toContain("Couldn't read your tasks from Amplenote. Try again in a moment.");
    expect(message.textContent).not.toContain("embedCallFailed");
    expect(container.querySelector(".proposed-agenda-retry")).toBeNull();
    expect(llmMock).not.toHaveBeenCalled();

    makeTasksReadable();
    await act(async () => container.querySelector(".proposed-agenda-retry-link").click());
    await waitFor(() => !container.querySelector(".proposed-agenda-message") && container.textContent.includes("Update budget"));

    expect(container.querySelector(".proposed-agenda-retry-link")).toBeNull();
    expect(container.textContent).toContain("Update budget");
    await act(async () => root.unmount());
  });
});
