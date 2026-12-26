/**
 * [Claude-authored file]
 * Created: 2026-02-28 | Model: claude-sonnet-4-6
 * Task: DashboardApp integration tests — real hooks + real widgets, app object mocked
 * Prompt summary: "mock the app object so hooks receive real sample task data"
 */
import { jest } from "@jest/globals";
import { createElement } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
// No jest.unstable_mockModule calls — hooks AND widgets both run for real.
// The Amplenote app object is mocked; widgets receive it directly via the app prop.
import DashboardApp from 'dashboard/dashboard';
import { FOCUS_EXPANSION_DELAY_MS, FOCUS_RESIZE_TRANSITION_MS } from 'focus-widget';
import { BACKGROUND_FADE_ANIMATION_NAME, BACKGROUND_FADE_DURATION_MS } from 'hooks/use-background-swap';
import { mockPlugin } from "./test-helpers.js";
import { dateKeyFromDateInput, weekStartFromDateInput } from "util/date-utility";
import {
  SAMPLE_TASKS, COMPLETED_TASKS, DOMAINS, nowSec, daysAgo,
} from "./fixtures/tasks.js";

// --------------------------------------------------
// Factory: fresh mock app for each test so call counts start at zero.
// Builds a raw Amplenote API mock, then wraps it with a Proxy that routes
// high-level dashboard methods (init, saveSetting, etc.) through onEmbedCall.
// --------------------------------------------------
// [Claude] Task: build mock app that routes high-level methods through onEmbedCall
// Prompt: "only in dev do we need to create a simulated app; in production the app flows from renderEmbed"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
function buildMockApp(plugin) {
  const app = { settings: {} };

  app.getTaskDomains = jest.fn().mockResolvedValue(DOMAINS);

  app.getTaskDomainTasks = jest.fn().mockImplementation(async (domainUuid) => {
    if (domainUuid === 'dom-work') return SAMPLE_TASKS;
    return SAMPLE_TASKS.filter(t => !t.important);
  });

  app.getCompletedTasks = jest.fn().mockImplementation(async (fromSec, toSec) =>
    COMPLETED_TASKS.filter(t => t.completedAt >= fromSec && t.completedAt < toSec)
  );

  app.getMoodRatings = jest.fn().mockResolvedValue([
    { timestamp: daysAgo(6), rating:  1 },
    { timestamp: daysAgo(5), rating:  0 },
    { timestamp: daysAgo(4), rating:  2 },
    { timestamp: daysAgo(3), rating:  1 },
    { timestamp: daysAgo(2), rating:  2 },
    { timestamp: daysAgo(1), rating:  1 },
    { timestamp: nowSec,     rating:  2 },
  ]);

  app.recordMoodRating = jest.fn().mockResolvedValue('mock-mood-uuid');
  app.findNote = jest.fn().mockResolvedValue(null);
  app.createNote = jest.fn().mockResolvedValue('mock-note-uuid');
  app.insertNoteContent = jest.fn().mockResolvedValue();
  app.getNoteSections = jest.fn().mockResolvedValue([]);
  app.getNoteContent = jest.fn().mockResolvedValue('');
  app.attachNoteMedia = jest.fn().mockResolvedValue('https://example.com/image.png');

  app.filterNotes = jest.fn().mockResolvedValue([]);
  app.navigate    = jest.fn().mockResolvedValue();
  app.setSetting  = jest.fn().mockImplementation((k, v) => { app.settings[k] = v; });
  app.getExternalCalendarEvents = jest.fn().mockResolvedValue(null);

  // Wrap with a Proxy: methods present on `app` are used directly;
  // unknown methods (init, saveSetting, etc.) route through onEmbedCall.
  return new Proxy(app, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === 'symbol') return undefined;
      return (...args) => plugin.onEmbedCall(target, prop, ...args);
    }
  });
}

// --------------------------------------------------
// Shared test helpers
// --------------------------------------------------
const flushAsync = () =>
  act(async () => { await new Promise(r => setTimeout(r, 0)); });

// Advance real time inside act() so timer- and rAF-driven effects (the background cross-fade) can run.
const settleFor = (milliseconds) =>
  act(async () => { await new Promise(r => setTimeout(r, milliseconds)); });

// ------------------------------------------------------------------------------------------
// @desc Find a Quick Actions button by its visible label.
// @param {HTMLElement} container - Mounted dashboard container to search.
// @param {string} label - Button label text, e.g. "Swap Background".
// @returns {HTMLElement|undefined} The matching button element, or undefined when absent.
// [Cursor opus-5] Task: locate quick-action buttons by label for the new action tests
// Prompt: "Add two new items ... one for 'Swap background' ... the other should be 'Leave feedback'"
function quickActionButton(container, label) {
  return Array.from(container.querySelectorAll('.widget-quick-actions .qa-button'))
    .find(button => button.textContent.includes(label));
}

// ------------------------------------------------------------------------------------------
// @desc Replace window.Image with a stub that reports a successful load on the next tick. jsdom never
//   fetches images, so without this the background swap's preload would sit until its 4s timeout.
// @returns {function(): void} Restores the original Image constructor.
// [Cursor opus-5] Task: let the background-swap preload resolve under jsdom
// Prompt: "which animates a transition to a new background from our array"
function stubImmediateImageLoading() {
  const OriginalImage = global.Image;
  global.Image = class StubbedImage {
    set src(value) { this._src = value; setTimeout(() => { if (this.onload) this.onload(); }, 0); }
    get src() { return this._src; }
  };
  return () => { global.Image = OriginalImage; };
}

function mondayWeekStartKey(date) {
  return dateKeyFromDateInput(weekStartFromDateInput(date));
}

// Mount DashboardApp into container and flush all async work.
// initPromise defaults to app.init() so most callers don't need to supply it.
async function mountDashboard(container, root, app, initPromise = app.init()) {
  await act(async () => { root.render(createElement(DashboardApp, { app, initPromise })); });
  await flushAsync();
}

// --------------------------------------------------
// @description Temporarily overrides jsdom's viewport width so responsive dashboard behaviors
//   can be tested without remounting the entire test environment.
// @param {number} width - New window.innerWidth value to expose during the test
// [OpenAI gpt-5.4] Task: test desktop-only widget focus mode across viewport sizes
// Prompt: "Implement a new widget behavior via a new behavior only available on desktop clients"
function setWindowInnerWidth(width) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width, writable: true });
}

// --------------------------------------------------
// Tests
// --------------------------------------------------

// [Claude] Generated tests for: DashboardApp with real hooks, real widgets, mocked app object
// Date: 2026-02-28 | Model: claude-sonnet-4-6
describe('DashboardApp', () => {
  let container;
  let root;
  let plugin;
  let mockApp;

  beforeAll(() => {
    // VictoryValueWidget draws on <canvas>; stub the 2d context so jsdom doesn't throw.
    const mockGradient = { addColorStop: jest.fn() };
    const mockCtx = {
      scale: jest.fn(), clearRect: jest.fn(), fillRect: jest.fn(),
      beginPath: jest.fn(), closePath: jest.fn(), roundRect: jest.fn(),
      fill: jest.fn(), stroke: jest.fn(), moveTo: jest.fn(), lineTo: jest.fn(),
      arc: jest.fn(), fillText: jest.fn(), setLineDash: jest.fn(), save: jest.fn(),
      restore: jest.fn(), clip: jest.fn(), quadraticCurveTo: jest.fn(),
      createRadialGradient: jest.fn().mockReturnValue(mockGradient),
      createLinearGradient: jest.fn().mockReturnValue(mockGradient),
      measureText: jest.fn().mockReturnValue({ width: 0 }),
      fillStyle: '', strokeStyle: '', font: '', textAlign: '', textBaseline: '',
      globalAlpha: 1, lineWidth: 1, lineCap: '', lineJoin: '', shadowColor: '',
      shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    };
    HTMLCanvasElement.prototype.getContext = jest.fn().mockReturnValue(mockCtx);

    plugin = mockPlugin();
  });

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    mockApp = buildMockApp(plugin);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => { root.unmount(); });
      root = null;
    }
    container.remove();
  });

  // ------------------------------------------------
  describe('loading state', () => {
    it('shows the grid and toolbar without starting widgets before init resolves', async () => {
      const hangingApp = new Proxy({}, {
        get(_, prop) { if (typeof prop === 'symbol') return undefined; return () => Promise.resolve(null); }
      });
      const initPromise = new Promise(() => {}); // never resolves

      await act(async () => { root.render(createElement(DashboardApp, { app: hangingApp, initPromise })); });

      expect(container.querySelector('.dashboard-loading')).toBeNull();
      expect(container.querySelector('.dashboard-toolbar')).not.toBeNull();
      expect(container.querySelector('.dashboard-grid .dashboard-widget-pending')).not.toBeNull();
      expect(container.querySelector('.widget-planning')).toBeNull();
    });
  });

  // ------------------------------------------------
  describe('error state', () => {
    it('shows an error banner when init returns an error object', async () => {
      const initPromise = Promise.resolve({ error: 'Something went wrong' });
      const errorApp = new Proxy({}, {
        get(_, prop) { if (typeof prop === 'symbol') return undefined; return () => Promise.resolve(null); }
      });

      await act(async () => { root.render(createElement(DashboardApp, { app: errorApp, initPromise })); });
      await flushAsync();

      expect(container.querySelector('.dashboard-error')).not.toBeNull();
      expect(container.textContent).toContain('Dashboard Error');
      expect(container.textContent).toContain('Something went wrong');
    });

    it('shows an error banner when the init promise rejects', async () => {
      const initPromise = Promise.reject(new Error('Network timeout'));
      initPromise.catch(() => {}); // suppress unhandled rejection warning
      const errorApp = new Proxy({}, {
        get(_, prop) { if (typeof prop === 'symbol') return undefined; return () => Promise.resolve(null); }
      });

      await act(async () => { root.render(createElement(DashboardApp, { app: errorApp, initPromise })); });
      await flushAsync();

      expect(container.querySelector('.dashboard-error')).not.toBeNull();
      expect(container.textContent).toContain('Network timeout');
    });
  });

  // ------------------------------------------------
  describe('app object calls during init', () => {
    beforeEach(async () => {
      const initPromise = mockApp.init();
      await act(async () => { root.render(createElement(DashboardApp, { app: mockApp, initPromise })); });
      await flushAsync();
    });

    it('queries app.getTaskDomains to resolve the active domain', () => {
      expect(mockApp.getTaskDomains).toHaveBeenCalled();
    });

    it('fetches open tasks for the Work domain via app.getTaskDomainTasks', () => {
      expect(mockApp.getTaskDomainTasks).toHaveBeenCalledWith('dom-work');
    });

    it('fetches mood ratings via app.getMoodRatings', () => {
      expect(mockApp.getMoodRatings).toHaveBeenCalled();
    });

    it('shares completed history across calendar days', () => {
      const week = 7 * 24 * 60 * 60;
      expect(mockApp.getCompletedTasks.mock.calls.some(([from, until]) => until - from >= week - 3600)).toBe(true);
    });
  });

  // ------------------------------------------------
  // [Claude claude-opus-5 (1M context)] Generated test for: the debug_console setting reaching the
  //   dashboard, without which enabling it in plugin settings changed nothing about the Debug Console.
  describe('debug settings in the init payload', () => {
    it('carries the debug_console setting through to the settings the dashboard reads', async () => {
      const settingApp = buildMockApp(plugin);
      settingApp.settings['debug_console'] = 'true';

      const payload = await settingApp.init();

      expect(payload.settings['debug_console']).toBe('true');
    });
  });

  // ------------------------------------------------
  describe('widget rendering with real task data', () => {
    beforeEach(async () => {
      const initPromise = mockApp.init();
      await act(async () => { root.render(createElement(DashboardApp, { app: mockApp, initPromise })); });
      await flushAsync();
    });

    it('renders the outer dashboard shell without errors', () => {
      expect(container.querySelector('.dashboard-outer-container')).not.toBeNull();
      expect(container.querySelector('.dashboard-grid')).not.toBeNull();
      expect(container.querySelector('.dashboard-loading')).toBeNull();
      expect(container.querySelector('.dashboard-error')).toBeNull();
    });

    it('renders the Planning widget inviting a plan when none exists yet', async () => {
      await flushAsync();
      const widget = container.querySelector('.widget-planning');
      expect(widget).not.toBeNull();
      expect(widget.querySelector('.quarterly-plan-entry--import')).not.toBeNull();
    });

    it('renders the Mood widget with 5 emoji selector buttons', () => {
      const widget = container.querySelector('.widget-mood');
      expect(widget).not.toBeNull();
      expect(widget.querySelectorAll('.mood-btn').length).toBe(5);
    });

    it('renders the Victory Value widget with a canvas chart', () => {
      expect(container.querySelector('.widget-victory-value')).not.toBeNull();
      expect(container.querySelector('canvas')).not.toBeNull();
    });

    it('renders the Calendar widget with day cells for the current month', () => {
      expect(container.querySelector('.widget-calendar')).not.toBeNull();
      expect(container.querySelectorAll('.cal-day').length).toBeGreaterThan(0);
    });

    it('renders the Agenda widget', () => {
      expect(container.querySelector('.widget-agenda')).not.toBeNull();
    });

    it('renders the Quick Actions widget with its shortcut buttons', () => {
      const widget = container.querySelector('.widget-quick-actions');
      expect(widget).not.toBeNull();
      expect(widget.textContent).toContain('Daily Jot');
      expect(widget.textContent).toContain('Journal');
      expect(widget.textContent).toContain('Swap Background');
      expect(widget.textContent).toContain('Leave Feedback');
    });

    it('navigates to the plugin homepage from the Leave Feedback quick action', async () => {
      const feedbackButton = quickActionButton(container, 'Leave Feedback');
      expect(feedbackButton).not.toBeUndefined();

      await act(async () => { feedbackButton.click(); });
      await flushAsync();

      expect(mockApp.navigate).toHaveBeenCalledWith('https://www.amplenote.com/plugins/HXRa7ADW88bnyfA7hDwbXSLY');
    });

    it('cross-fades to a new background image from the Swap Background quick action', async () => {
      const restoreImageLoading = stubImmediateImageLoading();
      try {
        const outerContainer = container.querySelector('.dashboard-outer-container');
        const swapButton = quickActionButton(container, 'Swap Background');
        expect(swapButton).not.toBeUndefined();
        expect(container.querySelector('.dashboard-background-fade')).toBeNull();

        await act(async () => { swapButton.click(); });
        await settleFor(60);

        // Mid-swap: the incoming image is painted into an overlay running the cross-fade animation.
        const fadeLayer = container.querySelector('.dashboard-background-fade');
        expect(fadeLayer).not.toBeNull();
        expect(fadeLayer.style.animation).toContain(BACKGROUND_FADE_ANIMATION_NAME);
        expect(fadeLayer.style.animation).toContain(`${ BACKGROUND_FADE_DURATION_MS }ms`);
        expect(fadeLayer.style.backgroundImage).toContain('images.unsplash.com');
        const incomingBackgroundImage = fadeLayer.style.backgroundImage;

        await settleFor(BACKGROUND_FADE_DURATION_MS + 100);

        // After the fade the overlay is gone and its image has become the dashboard's base background.
        expect(container.querySelector('.dashboard-background-fade')).toBeNull();
        expect(outerContainer.style.backgroundImage).toBe(incomingBackgroundImage);
      } finally {
        restoreImageLoading();
      }
    });

    it('renders the TaskDomains selector showing both configured domains', () => {
      const domainList = container.querySelector('.task-domains-list');
      expect(domainList).not.toBeNull();
      expect(domainList.textContent).toContain('Work');
      expect(domainList.textContent).toContain('Personal');
    });

    it('shows the upcoming task "💼 Update budget" in the Agenda widget', () => {
      // task-7 has startAt = tomorrow, so it should appear in the agenda.
      const agendaWidget = container.querySelector('.widget-agenda');
      expect(agendaWidget.textContent).toContain('Update budget');
    });

    // [OpenAI GPT-5.6 Sol] Task: verify eligible focus sizing, restoration, and registry restrictions
    it('focuses a widget from its icon and restores the grid from the backdrop click', async () => {
      const planningIconButton = container.querySelector('.widget-planning .widget-icon-button');
      const planningCell = container.querySelector('.grid-cell[data-widget-id="planning"]');
      const planningWidget = container.querySelector('.widget-planning');
      const moodCell = container.querySelector('.grid-cell[data-widget-id="mood"]');
      const usualPlanningCellClassName = planningCell.className;
      const usualPlanningWidgetClassName = planningWidget.className;
      expect(planningIconButton).not.toBeNull();
      expect(planningCell).not.toBeNull();
      expect(moodCell).not.toBeNull();

      await act(async () => { planningIconButton.click(); });
      await flushAsync();

      const focusBackdrop = container.querySelector('.dashboard-grid-focus-backdrop');
      expect(container.querySelector('.dashboard-grid--focused')).not.toBeNull();
      expect(container.querySelector('.dashboard-content--widget-focused')).not.toBeNull();
      expect(focusBackdrop).not.toBeNull();
      expect(planningCell.className).toContain('grid-cell--focused');
      expect(moodCell.className).toContain('grid-cell--focus-hidden');
      expect(planningCell.style.getPropertyValue('--focus-x')).not.toBe('');
      expect(planningCell.className).not.toContain('horizontal-4-cell');
      expect(planningWidget.className).toBe(usualPlanningWidgetClassName);

      await settleFor(FOCUS_EXPANSION_DELAY_MS + 80);

      expect(planningCell.className).not.toContain('horizontal-4-cell');
      expect(planningCell.className).toContain('grid-cell--focus-overlay-host');
      expect(planningWidget.className).toContain('horizontal-4-cell');
      expect(planningWidget.className).toContain('vertical-2-cell');
      const focusedSurface = planningWidget.closest('.grid-cell-surface');
      expect(focusedSurface.className).toContain('grid-cell-surface--focused');
      expect(focusedSurface.style.left).toBe('0px');
      expect(focusedSurface.style.top).toBe(`${window.innerHeight * 0.2}px`);
      expect(moodCell.style.getPropertyValue('--focus-opacity')).toBe('0');

      await act(async () => { focusBackdrop.click(); });
      await flushAsync();

      expect(container.querySelector('.dashboard-grid--focused')).not.toBeNull();
      expect(planningCell.className).not.toContain('horizontal-4-cell');
      expect(planningWidget.className).toContain('horizontal-4-cell');

      await settleFor(FOCUS_RESIZE_TRANSITION_MS + 40);

      expect(container.querySelector('.dashboard-grid--focused')).toBeNull();
      expect(container.querySelector('.dashboard-grid-focus-backdrop')).toBeNull();
      expect(planningCell.className).not.toContain('grid-cell--focused');
      expect(moodCell.className).not.toContain('grid-cell--focus-hidden');
      expect(planningCell.className).toBe(usualPlanningCellClassName);
      expect(planningWidget.className).toBe(usualPlanningWidgetClassName);
    });

    it('keeps a focused widget at its usual size when the registry restricts 4-by-2 sizing', async () => {
      const moodCell = container.querySelector('.grid-cell[data-widget-id="mood"]');
      const moodIconButton = container.querySelector('.widget-mood .widget-icon-button');
      const moodWidget = container.querySelector('.widget-mood');
      const usualMoodWidgetClassName = moodWidget.className;

      await act(async () => { moodIconButton.click(); });
      await settleFor(FOCUS_EXPANSION_DELAY_MS + 80);

      expect(moodCell.className).toContain('grid-cell--focused');
      expect(moodCell.className).not.toContain('horizontal-4-cell');
      expect(moodWidget.className).toBe(usualMoodWidgetClassName);
    });

    it('keeps widget focus mode unavailable below the desktop breakpoint', async () => {
      const originalWidth = window.innerWidth;
      try {
        setWindowInnerWidth(760);
        await act(async () => { window.dispatchEvent(new Event('resize')); });
        await flushAsync();

        expect(container.querySelector('.widget-planning .widget-icon-button')).toBeNull();
        expect(container.querySelector('.widget-planning .widget-icon')).not.toBeNull();

        const planningIcon = container.querySelector('.widget-planning .widget-icon');
        await act(async () => {
          planningIcon.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        });
        await flushAsync();

        expect(container.querySelector('.dashboard-grid--focused')).toBeNull();
      } finally {
        setWindowInnerWidth(originalWidth);
        await act(async () => { window.dispatchEvent(new Event('resize')); });
        await flushAsync();
      }
    });
  });

  // ------------------------------------------------
  describe('domain switching', () => {
    it('calls app.getTaskDomainTasks for the new domain when a domain button is clicked', async () => {
      const initPromise = mockApp.init();
      await act(async () => { root.render(createElement(DashboardApp, { app: mockApp, initPromise })); });
      await flushAsync();

      // Find the Personal domain button and click it.
      const domainItems = container.querySelectorAll('.task-domain-item');
      const personalBtn = Array.from(domainItems).find(el => el.textContent.includes('Personal'));
      expect(personalBtn).not.toBeNull();

      await act(async () => { personalBtn.click(); });
      await flushAsync();

      // Mounted task consumers follow the new selection.
      expect(mockApp.getTaskDomainTasks).toHaveBeenCalledWith('dom-personal');
    });
  });

  // ------------------------------------------------
  // [Claude] Generated tests for: Layout popup opens without error
  // Date: 2026-03-07 | Model: claude-4.6-opus-high-thinking
  describe('layout popup', () => {
    it('opens the Layout popup without error when the Layout button is clicked', async () => {
      const initPromise = mockApp.init();
      await act(async () => { root.render(createElement(DashboardApp, { app: mockApp, initPromise })); });
      await flushAsync();

      const layoutBtn = Array.from(container.querySelectorAll('.dashboard-configure-button'))
        .find(btn => btn.textContent.includes('Layout'));
      expect(layoutBtn).toBeDefined();

      await act(async () => { layoutBtn.click(); });
      await flushAsync();

      const popup = container.querySelector('.dashboard-layout-popup');
      expect(popup).not.toBeNull();
      expect(popup.textContent).toContain('Dashboard Layout');
      expect(popup.textContent).toContain('Components');
      expect(popup.textContent).toContain('Sizing');
    });

    it('opens the Layout popup without error when settings has non-array dashboard_elements', async () => {
      const origInit = mockApp.init.bind(mockApp);
      const overrideApp = new Proxy(mockApp, {
        get(target, prop) {
          if (prop === 'init') return async (...args) => {
            const result = await origInit(...args);
            return { ...result, settings: { ...result.settings, dashboard_elements: {} } };
          };
          const val = Reflect.get(target, prop);
          return typeof val === 'function' ? val.bind(target) : val;
        }
      });
      const initPromise = overrideApp.init();

      await act(async () => { root.render(createElement(DashboardApp, { app: overrideApp, initPromise })); });
      await flushAsync();

      const layoutBtn = Array.from(container.querySelectorAll('.dashboard-configure-button'))
        .find(btn => btn.textContent.includes('Layout'));
      expect(layoutBtn).toBeDefined();

      await act(async () => { layoutBtn.click(); });
      await flushAsync();

      const popup = container.querySelector('.dashboard-layout-popup');
      expect(popup).not.toBeNull();
      expect(popup.textContent).toContain('Dashboard Layout');
    });

    // [Claude] Generated test for: Save Layout from Sizing tab with non-array dashboard_elements
    // Date: 2026-03-07 | Model: claude-4.6-opus-high-thinking
    it('saves layout from the Sizing tab without error when dashboard_elements is non-array', async () => {
      const origInit = mockApp.init.bind(mockApp);
      const overrideApp = new Proxy(mockApp, {
        get(target, prop) {
          if (prop === 'init') return async (...args) => {
            const result = await origInit(...args);
            return { ...result, settings: { ...result.settings, dashboard_elements: {} } };
          };
          if (prop === 'saveLayout') return () => Promise.resolve();
          const val = Reflect.get(target, prop);
          return typeof val === 'function' ? val.bind(target) : val;
        }
      });
      const initPromise = overrideApp.init();

      await act(async () => { root.render(createElement(DashboardApp, { app: overrideApp, initPromise })); });
      await flushAsync();

      // Open the Layout popup
      const layoutBtn = Array.from(container.querySelectorAll('.dashboard-configure-button'))
        .find(btn => btn.textContent.includes('Layout'));
      await act(async () => { layoutBtn.click(); });
      await flushAsync();

      // Switch to the Sizing tab
      const sizingTab = Array.from(container.querySelectorAll('.dashboard-layout-popup-tab'))
        .find(btn => btn.textContent.includes('Sizing'));
      expect(sizingTab).toBeDefined();
      await act(async () => { sizingTab.click(); });
      await flushAsync();

      // Click "Save Layout" — this should not throw
      const saveBtn = Array.from(container.querySelectorAll('.config-popup-btn--submit'))
        .find(btn => btn.textContent.includes('Save Layout'));
      expect(saveBtn).toBeDefined();
      await act(async () => { saveBtn.click(); });
      await flushAsync();

      // Popup should close (no longer in DOM)
      expect(container.querySelector('.dashboard-layout-popup')).toBeNull();
    });

    it('updates both grid-cell and inner widget sizing classes after resizing a widget', async () => {
      await mountDashboard(container, root, mockApp);

      const initialPlanningCell = container.querySelector('.grid-cell[data-widget-id="planning"]');
      const initialPlanningWidget = container.querySelector('.widget-planning');
      expect(initialPlanningCell.className).toContain('horizontal-2-cell');
      expect(initialPlanningWidget.className).toContain('horizontal-2-cell');

      const layoutBtn = Array.from(container.querySelectorAll('.dashboard-configure-button'))
        .find(btn => btn.textContent.includes('Layout'));
      await act(async () => { layoutBtn.click(); });
      await flushAsync();

      const sizingTab = Array.from(container.querySelectorAll('.dashboard-layout-popup-tab'))
        .find(btn => btn.textContent.includes('Sizing'));
      await act(async () => { sizingTab.click(); });
      await flushAsync();

      const planningSizingItem = Array.from(container.querySelectorAll('.dashboard-layout-popup-sizing-item'))
        .find(item => item.textContent.includes('Planning'));
      expect(planningSizingItem).toBeDefined();

      const [widthSelect, heightSelect] = planningSizingItem.querySelectorAll('select');
      await act(async () => {
        widthSelect.value = '3';
        widthSelect.dispatchEvent(new Event('change', { bubbles: true }));
        heightSelect.value = '2';
        heightSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await flushAsync();

      const saveBtn = Array.from(container.querySelectorAll('.config-popup-btn--submit'))
        .find(btn => btn.textContent.includes('Save Layout'));
      await act(async () => { saveBtn.click(); });
      await flushAsync();

      const updatedPlanningCell = container.querySelector('.grid-cell[data-widget-id="planning"]');
      const updatedPlanningWidget = container.querySelector('.widget-planning');
      expect(updatedPlanningCell.className).toContain('horizontal-3-cell');
      expect(updatedPlanningCell.className).toContain('vertical-2-cell');
      expect(updatedPlanningWidget.className).toContain('horizontal-3-cell');
      expect(updatedPlanningWidget.className).toContain('vertical-2-cell');
    });

    // ------------------------------------------------------------------------------------------
    // @desc A width saved while Suggested Actions is hidden persists until the layout is reset.
    it('offers only two and four columns for Suggested Actions and remembers the saved width', async () => {
      await mountDashboard(container, root, mockApp);
      const configureButtons = Array.from(container.querySelectorAll('.dashboard-configure-button'));
      const layoutButton = configureButtons.find(button => button.textContent.includes('Layout'));
      const widthSelector = '.dashboard-layout-popup-sizing-item[data-widget-id="suggested-actions"] select';
      await act(async () => { layoutButton.click(); });
      const widthSelect = container.querySelector(widthSelector);
      expect(Array.from(widthSelect.options, option => option.value)).toEqual(['2', '4']);
      expect(widthSelect.value).toBe('4');

      await act(async () => {
        widthSelect.value = '2';
        widthSelect.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await act(async () => { container.querySelector('.dashboard-layout-popup .config-popup-btn--submit').click(); });
      const savedLayout = JSON.parse(mockApp.settings.dashboard_elements);
      expect(savedLayout.find(widget => widget.widgetId === 'suggested-actions').gridWidthSize).toBe(2);

      await act(async () => { layoutButton.click(); });
      expect(container.querySelector(widthSelector).value).toBe('2');
      await act(async () => { container.querySelector('.dashboard-layout-popup .config-popup-link').click(); });
      expect(container.querySelector(widthSelector).value).toBe('4');
    });

    // ------------------------------------------------------------------------------------------
    // @desc The popup opens on the Sizing tab, and each Sizing row's arrow buttons move it within the rendered list.
    it('opens on the Sizing tab and reorders rows with the up/down buttons', async () => {
      await mountDashboard(container, root, mockApp);

      const layoutBtn = Array.from(container.querySelectorAll('.dashboard-configure-button'))
        .find(btn => btn.textContent.includes('Layout'));
      await act(async () => { layoutBtn.click(); });
      await flushAsync();

      const activeTab = container.querySelector('.dashboard-layout-popup-tab.active');
      expect(activeTab.textContent).toBe('Sizing');

      const sizingRowNames = () => Array.from(container.querySelectorAll('.dashboard-layout-popup-sizing-item'))
        .map(item => item.querySelector('.dashboard-layout-popup-item-name').textContent);
      const initialNames = sizingRowNames();
      expect(initialNames.length).toBeGreaterThan(1);

      const sizingRows = container.querySelectorAll('.dashboard-layout-popup-sizing-item');
      const [firstUpButton, firstDownButton] = sizingRows[0].querySelectorAll('.dashboard-layout-popup-arrow-button');
      const lastDownButton = sizingRows[sizingRows.length - 1].querySelectorAll('.dashboard-layout-popup-arrow-button')[1];
      expect(firstUpButton.disabled).toBe(true);
      expect(lastDownButton.disabled).toBe(true);

      await act(async () => { firstDownButton.click(); });
      await flushAsync();

      const reorderedNames = sizingRowNames();
      expect(reorderedNames[0]).toBe(initialNames[1]);
      expect(reorderedNames[1]).toBe(initialNames[0]);
      expect(reorderedNames.length).toBe(initialNames.length);
    });

    // ------------------------------------------------------------------------------------------
    // @desc Saving after an arrow move reorders the grid, and the moved row is highlighted and kept under the cursor.
    it('reorders the grid on save, highlights the moved row, and scrolls by how far the clicked button moved', async () => {
      await mountDashboard(container, root, mockApp);
      const gridOrder = () => Array.from(container.querySelectorAll('.dashboard-grid .grid-cell[data-widget-id]'))
        .map(cell => cell.getAttribute('data-widget-id'));
      const initialGridOrder = gridOrder();

      const layoutBtn = Array.from(container.querySelectorAll('.dashboard-configure-button'))
        .find(btn => btn.textContent.includes('Layout'));
      await act(async () => { layoutBtn.click(); });
      await flushAsync();

      const firstRow = container.querySelectorAll('.dashboard-layout-popup-sizing-item')[0];
      const movedWidgetId = firstRow.getAttribute('data-widget-id');
      const downButton = firstRow.querySelectorAll('.dashboard-layout-popup-arrow-button')[1];
      let buttonTop = 100;
      downButton.getBoundingClientRect = () => ({ top: buttonTop });
      const popupBody = container.querySelector('.dashboard-layout-popup-body');
      popupBody.scrollTop = 0;
      await act(async () => { buttonTop = 100; downButton.dispatchEvent(new MouseEvent('click', { bubbles: true })); buttonTop = 160; });
      await flushAsync();

      const movedRow = container.querySelector(`.dashboard-layout-popup-sizing-item[data-widget-id="${ movedWidgetId }"]`);
      expect(movedRow.classList.contains('dashboard-layout-popup-row--moved')).toBe(true);
      expect(popupBody.scrollTop).toBe(60);

      const saveBtn = Array.from(container.querySelectorAll('.config-popup-btn--submit'))
        .find(btn => btn.textContent.includes('Save Layout'));
      await act(async () => { saveBtn.click(); });
      await flushAsync();

      const savedGridOrder = gridOrder();
      expect(savedGridOrder[0]).toBe(initialGridOrder[1]);
      expect(savedGridOrder[1]).toBe(initialGridOrder[0]);
    });
  });

  // ------------------------------------------------
  // ------------------------------------------------------------------------------------------
  // @desc Verify rolling dates, weekly arrows, and task/mood coverage across calendar-week boundaries.
  describe('Victory Value rolling week', () => {
    it('starts with today and the preceding six days, and returns after navigating backward', async () => {
      await mountDashboard(container, root, mockApp);
      const widget = container.querySelector('.widget-victory-value');
      const rangeLabel = widget.querySelector('.vv-label').textContent;
      const rangeStart = new Date();
      rangeStart.setDate(rangeStart.getDate() - 6);
      const options = { day: 'numeric', month: 'short' };
      expect(rangeLabel).toBe(`points ${ rangeStart.toLocaleDateString(undefined, options) } – ${
        new Date().toLocaleDateString(undefined, options) }`);
      expect(widget.querySelector('[aria-label="Next week"]').disabled).toBe(true);

      await act(async () => { widget.querySelector('[aria-label="Previous week"]').click(); });
      await flushAsync();
      expect(widget.querySelector('.vv-label').textContent).not.toBe(rangeLabel);
      expect(widget.querySelector('[aria-label="Next week"]').disabled).toBe(false);
      await act(async () => { widget.querySelector('[aria-label="Next week"]').click(); });
      await flushAsync();
      expect(widget.querySelector('.vv-label').textContent).toBe(rangeLabel);
      expect(widget.querySelector('[aria-label="Next week"]').disabled).toBe(true);
    });

    it('loads the entire trailing week on a Monday and displays zero for an empty preceding range', async () => {
      const payload = await mockApp.init();
      payload.currentDate = '2026-03-09';
      payload.settings.dashboard_elements = [{ widgetId: 'mood' }, { widgetId: 'victory-value' }];
      payload.weeklyVictoryValue = 999;
      const completedTasks = [
        { completedAt: new Date(2026, 2, 2, 12).getTime() / 1000, victoryValue: 100 },
        { completedAt: new Date(2026, 2, 3, 12).getTime() / 1000, victoryValue: 7 },
        { completedAt: new Date(2026, 2, 9, 12).getTime() / 1000, victoryValue: 11 },
        { completedAt: new Date(2026, 2, 10, 12).getTime() / 1000, victoryValue: 200 },
      ];
      mockApp.getCompletedTasks.mockImplementation(async (from, until) =>
        completedTasks.filter(task => task.completedAt >= from && task.completedAt < until));
      mockApp.getMoodRatings.mockClear();
      await mountDashboard(container, root, mockApp, Promise.resolve(payload));
      const widget = container.querySelector('.widget-victory-value');
      expect(widget.querySelector('.vv-total').textContent).toBe('18');
      expect(mockApp.getMoodRatings).toHaveBeenCalledTimes(1);
      expect(mockApp.getMoodRatings).toHaveBeenCalledWith(new Date(2026, 1, 23).getTime() / 1000);
      expect(mockApp.getCompletedTasks).toHaveBeenCalledWith(new Date(2026, 2, 2).getTime() / 1000, new Date(2026, 2, 16).getTime() / 1000);
      await act(async () => { widget.querySelector('[aria-label="Previous week"]').click(); });
      await flushAsync();
      expect(widget.querySelector('.vv-total').textContent).toBe('100');
      await act(async () => { widget.querySelector('[aria-label="Previous week"]').click(); });
      await flushAsync();
      expect(widget.querySelector('.vv-total').textContent).toBe('0');
    });
  });

  describe('calendar-selected week propagation', () => {
    it('re-fetches completed tasks when clicking a day in a different week', async () => {
      const initPromise = mockApp.init();
      await act(async () => { root.render(createElement(DashboardApp, { app: mockApp, initPromise })); });
      await flushAsync();

      const callCountBeforeClick = mockApp.getCompletedTasks.mock.calls.length;
      const monthLabel = container.querySelector('.cal-month');
      const dayCells = Array.from(container.querySelectorAll('.cal-cell .cal-day'));
      expect(monthLabel).not.toBeNull();
      expect(dayCells.length).toBeGreaterThan(0);

      const [monthName, yearString] = monthLabel.textContent.trim().split(' ');
      const monthIndex = new Date(`${monthName} 1, ${yearString}`).getMonth();
      const year = Number(yearString);
      const currentWeek = mondayWeekStartKey(new Date());
      const previousWeekDate = new Date();
      previousWeekDate.setDate(previousWeekDate.getDate() - 7);
      const previousWeek = mondayWeekStartKey(previousWeekDate);

      // [GPT-5.6 Sol] Task: select a week not already prefetched by the early-week Victory Value view
      const targetDayCell = dayCells.find((cell) => {
        const day = Number(cell.textContent.trim());
        const candidateDate = new Date(year, monthIndex, day);
        const candidateWeek = mondayWeekStartKey(candidateDate);
        return candidateWeek !== currentWeek && candidateWeek !== previousWeek;
      });
      expect(targetDayCell).toBeDefined();

      await act(async () => { targetDayCell.click(); });
      await flushAsync();

      expect(mockApp.getCompletedTasks.mock.calls.length).toBeGreaterThan(callCountBeforeClick);
    });
  });
});
