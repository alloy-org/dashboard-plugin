// Verify the real Dashboard's bridge and mount queue under slow and failed mobile reads.
import { jest } from "@jest/globals";
import DashboardApp from "dashboard/dashboard";
import plugin from "plugin";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { getLogBuffer, setLoggingEnabled } from "util/log";

let container, root;
const observers = new Set();
const workDomain = { hasConnectedCalendar: true, name: "Work", uuid: "work" };

// ----------------------------------------------------------------------------------------------
// @desc Retain only the observers watching each cell so tests can scroll it into view explicitly.
class ViewportObserver {
  elements = new Set();

  // ----------------------------------------------------------------------------------------------
  // @desc Register the coordinator's observer callback.
  constructor(callback) {
    this.callback = callback;
    observers.add(this);
  }

  disconnect() { observers.delete(this); }
  observe(element) { this.elements.add(element); }
  unobserve(element) { this.elements.delete(element); }
}

beforeEach(() => {
  jest.useFakeTimers();
  globalThis.IntersectionObserver = ViewportObserver;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  observers.clear();
  delete globalThis.IntersectionObserver;
  setLoggingEnabled(false);
  jest.useRealTimers();
});

// ----------------------------------------------------------------------------------------------
// @desc Simulate the production bridge with a cached domain and selected layout.
function dashboardHost(widgetIds) {
  const cells = widgetIds.map(widgetId => ({ gridWidthSize: 2, widgetId }));
  const cache = { domains: [workDomain], lastRetrieved: Date.now(), selectedDomainUuid: "work" };
  const host = { context: {}, filterNotes: jest.fn(async () => []), findNote: jest.fn(async () => null),
    getCompletedTasks: jest.fn(async () => []), getExternalCalendarEvents: jest.fn(async () => []), getMoodRatings: jest.fn(async () => []),
    getTaskDomainTasks: jest.fn(async () => []), getTaskDomains: jest.fn(async () => [workDomain]), setSetting: jest.fn(async () => true),
    settings: { "Console logging": "true", dashboard_elements: JSON.stringify(cells), dashboard_task_domains: JSON.stringify(cache), debug_console: "true" } };
  return host;
}

// ----------------------------------------------------------------------------------------------
// @desc Mount the actual root without automatically admitting any lazy cell.
async function mount(host) {
  const app = new Proxy({}, { get: (_, action) => (...args) => plugin.onEmbedCall(host, action, ...args) });
  await act(async () => root.render(createElement(DashboardApp, { app, initPromise: app.init() })));
}

// ----------------------------------------------------------------------------------------------
// @desc Advance observer delivery and the animation frames admitting mounts and data jobs.
async function showWidget(widgetId) {
  const target = container.querySelector(`.lazy-widget-placeholder[data-widget-id="${ widgetId }"]`);
  expect(target).not.toBeNull();
  await act(async () => {
    for (const observer of observers) {
      if (observer.elements.has(target)) observer.callback([{ isIntersecting: true, target }]);
    }
  });
  for (let frame = 0; frame < 4; frame++) await act(async () => jest.advanceTimersByTimeAsync(20));
}

// ----------------------------------------------------------------------------------------------
// @desc A visible slow widget releases the mount slot immediately and a deferred widget incurs no data cost.
it("keeps Quick Actions available through ten seconds of pending plans, then replays startup logs", async () => {
  const host = dashboardHost(["planning", "quick-actions", "calendar", "mood", "debug-console"]);
  host.filterNotes.mockImplementation(() => new Promise(() => {}));
  host.context.refreshSettings = () => new Promise(() => {});
  await mount(host);
  await showWidget("planning");
  await showWidget("quick-actions");
  expect(container.querySelector(".widget-quick-actions")).not.toBeNull();
  expect(host.filterNotes).toHaveBeenCalled();
  expect(host.getTaskDomains).not.toHaveBeenCalled();
  expect(host.getTaskDomainTasks).not.toHaveBeenCalled();
  expect(host.getCompletedTasks).not.toHaveBeenCalled();
  expect(host.getMoodRatings).not.toHaveBeenCalled();
  expect(host.getExternalCalendarEvents).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTimeAsync(10000));
  expect(container.querySelector(".widget-quick-actions")).not.toBeNull();
  expect(container.querySelector(".dashboard-loading")).toBeNull();
  expect(container.querySelector(".debug-console")).toBeNull();
  expect(getLogBuffer().some(entry => String(entry.args[0]).includes("maintenance eligible"))).toBe(false);
  await showWidget("debug-console");
  expect(container.querySelector(".debug-console").textContent).toContain("layout committed");
  expect(container.querySelector(".debug-console").textContent).toContain("quarterlyPlans started");
});

// ----------------------------------------------------------------------------------------------
// @desc A cold domain lookup cannot prevent domain-independent widgets from starting or cause an All Notes scan.
it("waits for the active domain only in dependent cells and shares the result", async () => {
  const host = dashboardHost(["agenda", "calendar", "quick-actions"]);
  delete host.settings.dashboard_task_domains;
  let resolveDomains;
  host.getTaskDomains.mockImplementation(() => new Promise(resolve => { resolveDomains = resolve; }));
  await mount(host);
  await showWidget("agenda");
  await showWidget("quick-actions");
  expect(container.querySelector(".widget-quick-actions")).not.toBeNull();
  expect(host.getExternalCalendarEvents).not.toHaveBeenCalled();
  expect(host.getTaskDomainTasks).not.toHaveBeenCalled();
  await act(async () => resolveDomains([workDomain]));
  await showWidget("calendar");
  expect(host.getTaskDomainTasks).toHaveBeenCalledTimes(1);
  expect(host.getTaskDomainTasks).toHaveBeenCalledWith("work");
  expect(host.getExternalCalendarEvents).toHaveBeenCalledTimes(1);
  expect(host.getExternalCalendarEvents).toHaveBeenCalledWith({ days: 4, taskDomainUUID: "work" });
  expect(host.getCompletedTasks).toHaveBeenCalledTimes(1);
  expect(container.querySelector(".widget-calendar")).not.toBeNull();
});

// ----------------------------------------------------------------------------------------------
// @desc Retry a single widget after an embed failure without remounting its neighbors.
it("keeps failures and retries local", async () => {
  const host = dashboardHost(["quick-actions", "mood"]);
  host.getMoodRatings.mockRejectedValueOnce(new Error("offline"));
  await mount(host);
  await showWidget("quick-actions");
  await showWidget("mood");
  const quickActions = container.querySelector(".widget-quick-actions");
  await act(async () => container.querySelector(".widget-error-fallback-retry").click());
  await act(async () => jest.advanceTimersByTimeAsync(50));
  expect(container.querySelector(".widget-mood")).not.toBeNull();
  expect(container.querySelector(".widget-quick-actions")).toBe(quickActions);
  expect(host.getMoodRatings).toHaveBeenCalledTimes(2);
});

// ----------------------------------------------------------------------------------------------
// @desc A retry must not subscribe again to the same stalled host promise after a foreground timeout.
it("starts a fresh domain task request when retrying a timeout", async () => {
  const host = dashboardHost(["agenda"]);
  host.getTaskDomainTasks.mockImplementationOnce(() => new Promise(() => {}));
  await mount(host);
  await showWidget("agenda");
  await act(async () => jest.advanceTimersByTimeAsync(30100));
  await act(async () => container.querySelector(".widget-error-fallback-retry").click());
  await act(async () => jest.advanceTimersByTimeAsync(60));
  expect(host.getTaskDomainTasks).toHaveBeenCalledTimes(2);
  expect(container.querySelector(".widget-agenda")).not.toBeNull();
});

// ----------------------------------------------------------------------------------------------
// @desc Refreshing the domain selector leaves an unchanged selection's already published tasks in place.
it("preserves the loaded agenda when the active domain name is refreshed", async () => {
  jest.setSystemTime(new Date(2026, 11, 28, 9));
  const host = dashboardHost(["agenda"]);
  const startAt = Math.floor(Date.now() / 1000) + 3600;
  host.getTaskDomainTasks.mockResolvedValue([{ content: "Keep this appointment", startAt, uuid: "scheduled" }]);
  await mount(host);
  await showWidget("agenda");
  expect(container.textContent).toContain("Keep this appointment");
  host.getTaskDomains.mockResolvedValue([{ ...workDomain, name: "Renamed" }]);
  await act(async () => container.querySelector(".task-domains-refresh").click());
  expect(container.textContent).toContain("Renamed");
  expect(container.textContent).toContain("Keep this appointment");
  expect(host.getTaskDomainTasks).toHaveBeenCalledTimes(1);
});
