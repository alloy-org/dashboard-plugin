/**
 * [Claude-authored file]
 * Created: 2026-02-17 | Model: claude-sonnet-4-5-20250929
 * Task: Root dashboard component — fetches data and renders widget grid
 * Prompt summary: "main React component that calls init, shows loading/error, and lays out widgets"
 */
import { Component, memo, useEffect, useState, useCallback, useRef, useMemo } from "react";
import PlanningWidget from 'planning';
import AgendaWidget from 'agenda';
import CalendarWidget from 'calendar';
import { quarterFromDate } from 'constants/quarters';
import { apiKeyBucketFromLlmProvider, apiKeyFromProvider, apiKeySettingFromKeyProvider, DASHBOARD_FOCUS, DEFAULT_DASHBOARD_COMPONENTS, SETTING_KEYS } from 'constants/settings';
import { reportPriorCrashIfAny, stampBreadcrumbSettled, writeRenderBreadcrumb } from "crash-breadcrumb";
import { dashboardAdminToolsAvailability } from 'dashboard-admin-tools';
import { DashboardLoadContext, useDashboardLoadTracker, useReportWidgetLoaded, useWidgetLoadedEvent } from 'dashboard-load-tracking';
import { countOpenTasks, fetchCompletedTaskCount, taskCountEventProps } from 'dashboard/dashboard-load-task-counts';
import DashboardLayoutPopup from 'dashboard-layout-popup';
import DashboardSettingNote from "dashboard-setting-note";
import DashboardSettingsPopup from 'dashboard-settings-popup';
import DashboardUpdateIndicator from 'dashboard-update-indicator';
import DaySketchWidget from 'day-sketch';
import DebugConsoleWidget from 'debug-console';
import { useDashboardDrag } from 'draggable-heading';
import GoalCoachWidget from 'goal-coach';
import EnergyPerHabitWidget from 'energy-per-habit';
import { gridCellFocusProps, useDashboardWidgetFocus, widgetConfigForFocus } from 'focus-widget';
import GraveyardWidget from 'graveyard';
import useBackgroundSwap, { BACKGROUND_FADE_ANIMATION_NAME, BACKGROUND_FADE_DURATION_MS } from 'hooks/use-background-swap';
import useCalendarHistoryJournal from 'hooks/use-calendar-history-journal';
import useCompletedTasks from 'hooks/use-completed-tasks';
import useDashboardLayout from 'hooks/use-dashboard-layout';
import useDashboardTaskUpdates from 'hooks/use-dashboard-task-updates';
import useDashboardWorkQueue from 'hooks/use-dashboard-work-queue';
import useDomainTasks from 'hooks/use-domain-tasks';
import useExternalCalendarEvents from 'hooks/use-external-calendar-events';
import { useProjectMaintenanceQueue } from 'hooks/use-project-maintenance-queue';
import useSuggestedActionsVisibility from 'hooks/use-suggested-actions-visibility';
import LayoutPickerWidget, { saveLayoutWithProfile } from 'layout-picker';
import { WIDGET_REGISTRY } from 'layout-profiles';
import LazyWidgetMount from "lazy-widget-mount";
import MoodWidget from 'mood';
import NotePeekWidget from 'note-peek';
import PeakHoursWidget from 'peak-hours';
import ProposedAgendaWidget from 'dashboard/proposed-agenda/proposed-agenda';
import { setPluginData, updatePluginSetting } from "plugin-data";
import QuotesWidget from 'quotes';
import QuickActionsWidget from 'quick-actions';
import RecentNotesWidget from 'recent-notes';
import SharedNotesWidget from 'shared-notes';
import SuggestedActionsWidget from 'dashboard/suggested-actions/suggested-actions';
import { componentsWithSuggestedActions, SUGGESTED_ACTIONS_WIDGET_ID, widgetIdsKeepingSuggestedActions } from 'dashboard/suggested-actions/suggested-actions-placement';
import TaskDomains from 'task-domains';
import { backgroundSplashUrl } from 'util/background-splash-images';
import { dateKeyFromDateInput, localMidnightFromDateInput, weekStartFromDateInput } from 'util/date-utility';
import { logIfEnabled, setLoggingEnabled } from "util/log";
import { snapDashboardAction } from "util/plausible";
import { captureDashboardException, captureDashboardMessage, capturePluginFailure, logSentryStatus } from "util/sentry-reporting";
import { WidgetSizeContext } from "widget-wrapper";
import WidgetMemoryMeasurementPopup from "widget-memory-measurement-popup";
import VictoryValueWidget from 'victory-value';
import { DashboardWorkProvider } from "dashboard/work-queue/dashboard-work-context";
import { SCHEDULED_WIDGET_MOUNTING_ENABLED, queuedMaintenanceSelected } from "dashboard/work-queue/dashboard-work-features";
import { projectWorkScopeKey } from "dashboard/work-queue/jobs/project-job-requests";
import { deviceProfile as readDeviceProfile, isMemoryConstrainedDevice } from "util/device-profile";
import { logMemorySample } from "util/memory-instrumentation";

import "styles/dashboard.scss"

// How long init may run before we report that it has stalled. Generous on purpose: a memory-constrained phone with a
// large account can legitimately still be fetching, and this reports a warning without touching what the user sees.
const INIT_WATCHDOG_MILLISECONDS = 30000;

// ------------------------------------------------------------------------------------------
// @desc Build the inline background properties for one background layer. Shared by the dashboard's
//   base background and by the overlay that cross-fades in a swapped background, so both layers crop,
//   tile, and anchor identically and the fade reads as one image dissolving into another.
// @param {string} url - Image URL to paint; an empty value means this layer paints nothing
// @param {string} backgroundMode - A BACKGROUND_MODE_OPTIONS value: 'cover', 'contain', or a 'repeat*' variant
// @returns {Object|undefined} React style object for the layer, or undefined when there is no image
function backgroundLayerStyle(url, backgroundMode) {
  if (!url) return undefined;
  const isTiling = backgroundMode.startsWith('repeat');

  return { backgroundAttachment: 'fixed', backgroundImage: `url(${ url })`, backgroundPosition: 'center',
    backgroundRepeat: isTiling ? backgroundMode : 'no-repeat', backgroundSize: isTiling ? 'auto' : backgroundMode };
}

// ----------------------------------------------------------------------------------------------
function gridCellClassName(config) {
  const w = Number(config?.gridWidthSize) > 0 ? Number(config.gridWidthSize) : 1;
  const h = Number(config?.gridHeightSize) > 0 ? Number(config.gridHeightSize) : 1;
  return `grid-cell horizontal-${w}-cell vertical-${h}-cell`;
}

// ----------------------------------------------------------------------------------------------
function gridCellContainerProps(config, draggingWidgetId, focusedWidgetId, widgetFocusTransform) {
  const widgetId = config?.widgetId;
  const { classNames: focusClassNames, style } = gridCellFocusProps(focusedWidgetId, widgetFocusTransform, widgetId);
  const className = [
    gridCellClassName(config),
    draggingWidgetId ? 'grid-cell--drag-active' : '',
    draggingWidgetId && draggingWidgetId === widgetId ? 'grid-cell--dragging-ready' : '',
    draggingWidgetId && draggingWidgetId !== widgetId ? 'grid-cell--drag-shift' : '',
    ...focusClassNames,
  ].filter(Boolean).join(' ');
  return {
    className,
    'data-widget-id': widgetId,
    style,
  };
}

// ------------------------------------------------------------------------------------------
class WidgetErrorBoundary extends Component {
  static contextType = DashboardLoadContext;
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    logIfEnabled(`[WidgetErrorBoundary] Widget "${ this.props.widgetId }" crashed:`, error, info);
    captureDashboardException(error, { componentStack: info?.componentStack, source: "widget-boundary",
      widgetId: this.props.widgetId });
    this.context?.reportError(this.props.widgetId);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="widget-error-fallback">
          <p className="widget-error-fallback-title">{`⚠ ${ this.props.widgetId }`}</p>
          <p className="widget-error-fallback-message">
            {this.state.error?.message || 'An unexpected error occurred'}
          </p>
          <button
            className="widget-error-fallback-retry"
            onClick={() => this.setState({ hasError: false, error: null })}
          >Retry</button>
        </div>
      );
    }
    return this.props.children;
  }
}

function WidgetLoadReporter({ widgetId }) {
  useReportWidgetLoaded(widgetId);
  return null;
}

function WidgetLoadedEventReporter({ hasError = false, isReady, widgetId }) {
  useWidgetLoadedEvent(widgetId, isReady, hasError);
  return null;
}

// ------------------------------------------------------------------------------------------
// @desc Create a standard dashboard cell around one widget. Production grid cells defer work via
//   LazyWidgetMount, while the memory-measurement panel can opt into an immediate mount so its heap
//   sample includes the selected widget without a viewport-triggered delay.
// @param {string} widgetId - Stable registry id for the widget.
// @param {React.ComponentType} WidgetComponent - Concrete component rendered by the cell.
// @param {function(Object): Object} buildWidgetProps - Selects widget-specific props from cell props.
function createWidgetCell(widgetId, WidgetComponent, buildWidgetProps) {
  return memo(function DashboardWidgetCell(cellProps) {
    const { config, draggingWidgetId, focusedWidgetId, focusedWidgetSurfaceStyle, layoutConfig, loadedEventError,
      loadedEventReady, mountImmediately, widgetFocusTransform } = cellProps;
    const widgetSizeValue = {
      gridHeightSize: Number(config?.gridHeightSize) > 0 ? Number(config.gridHeightSize) : 1,
      gridWidthSize: Number(config?.gridWidthSize) > 0 ? Number(config.gridWidthSize) : 1,
    };
    const containerProps = gridCellContainerProps(layoutConfig || config, draggingWidgetId, focusedWidgetId, widgetFocusTransform);
    if (focusedWidgetSurfaceStyle) containerProps.className += ' grid-cell--focus-overlay-host';
    const surfaceClassName = focusedWidgetSurfaceStyle ? 'grid-cell-surface grid-cell-surface--focused' : 'grid-cell-surface';
    const widgetContents = (
      <>
        <WidgetLoadReporter widgetId={widgetId} />
        {loadedEventReady !== undefined || loadedEventError
          ? <WidgetLoadedEventReporter hasError={!!loadedEventError} isReady={!!loadedEventReady} widgetId={widgetId} />
          : null}
        <WidgetComponent {...buildWidgetProps(cellProps)} />
      </>
    );
    return (
      <div {...containerProps}>
        <div className={surfaceClassName} style={focusedWidgetSurfaceStyle || undefined}>
          <WidgetErrorBoundary widgetId={widgetId}>
            <WidgetSizeContext.Provider value={widgetSizeValue}>
              {mountImmediately ? widgetContents : <LazyWidgetMount widgetId={widgetId}>{widgetContents}</LazyWidgetMount>}
            </WidgetSizeContext.Provider>
          </WidgetErrorBoundary>
        </div>
      </div>
    );
  });
}

function pickProps(...keys) {
  return (cellProps) => {
    const result = {};
    for (const key of keys) result[key] = cellProps[key];
    return result;
  };
}

const AgendaCell = createWidgetCell('agenda', AgendaWidget, ({ agendaTasks, app, calendarEvents, calendarEventsLoaded, currentDate, selectedDate, timeFormat }) => ({
  app, calendarEvents: calendarEventsLoaded ? calendarEvents : null, currentDate, selectedDate, tasks: agendaTasks, timeFormat,
}));
const DaySketchCell = createWidgetCell('day-sketch', DaySketchWidget, ({ agendaTasks, app, calendarEvents, calendarEventsLoaded, currentDate, timeFormat }) => ({
  agendaTasks, app, calendarEvents: calendarEventsLoaded ? calendarEvents : null, currentDate, timeFormat,
}));
const CalendarCell = createWidgetCell('calendar', CalendarWidget, ({ app, completedTasksByDate, config, currentDate,
    onDateSelect, onOpenSettings, openTasks, selectedDate, weekFormat }) => ({
  app, completedTasksByDate, currentDate, gridHeightSize: config?.gridHeightSize, gridWidthSize: config?.gridWidthSize,
  onDateSelect, onOpenSettings, openTasks, selectedDate, weekFormat,
}));
const DebugConsoleCell = createWidgetCell('debug-console', DebugConsoleWidget, pickProps('adminToolsEnabled', 'app'));
const EnergyPerHabitCell = createWidgetCell('energy-per-habit', EnergyPerHabitWidget, pickProps('app'));
const GoalCoachCell = createWidgetCell('dream-task', GoalCoachWidget, ({ app, config, onOpenSettings, providerApiKey,
    providerEm, taskDomainName, taskDomainUUID }) => ({
  app, gridHeightSize: Number(config?.gridHeightSize) || 1, gridWidthSize: Number(config?.gridWidthSize) || 2,
  onOpenSettings, providerApiKey, providerEm, taskDomainName, taskDomainUUID,
}));
const MoodCell = createWidgetCell('mood', MoodWidget, pickProps('app', 'moodRatings', 'onMoodRecorded'));
const NotePeekCell = createWidgetCell('note-peek', NotePeekWidget, pickProps('app'));
const PeakHoursCell = createWidgetCell('peak-hours', PeakHoursWidget,
  pickProps('app', 'currentDate', 'selectedDate', 'timeFormat'));
const ProposedAgendaCell = createWidgetCell('proposed-agenda', ProposedAgendaWidget, ({ app, calendarEvents,
    calendarEventsLoaded, currentDate, providerApiKey, providerEm, taskDomainName, taskDomainUUID, timeFormat }) => ({
  app, calendarEvents: calendarEventsLoaded ? calendarEvents : null, currentDate, defaultNoteUuid: null,
  providerApiKey, providerEm, taskDomainName, taskDomainUUID, timeFormat,
}));
const PlanningCell = createWidgetCell('planning', PlanningWidget, ({ app, config, onOpenSettings, quarterlyPlans, taskDomainName, taskDomainUUID }) => ({
  app, gridHeightSize: Number(config?.gridHeightSize) || 1, onOpenSettings, quarterlyPlans, taskDomainName, taskDomainUUID,
}));
const QuickActionsCell = createWidgetCell('quick-actions', QuickActionsWidget, pickProps('app', 'onSwapBackground'));
const QuotesCell = createWidgetCell('quotes', QuotesWidget, ({ app, config }) => ({
  app, gridHeightSize: Number(config?.gridHeightSize) || 1, planContent: null, quotes: null,
}));
const RecentNotesCell = createWidgetCell('recent-notes', RecentNotesWidget, ({ app, config, taskDomainUUID }) => ({
  app, gridHeightSize: Number(config?.gridHeightSize) || 1, taskDomainUUID,
}));
const SharedNotesCell = createWidgetCell('shared-notes', SharedNotesWidget, ({ app, config, taskDomainUUID }) => ({
  app, gridHeightSize: Number(config?.gridHeightSize) || 1, taskDomainUUID,
}));
const SuggestedActionsCell = createWidgetCell('suggested-actions', SuggestedActionsWidget, ({ app, suggestedActionsAddedThisSession,
  suggestedActionsSuggestions }) => ({ app, initialSuggestions: suggestedActionsSuggestions, isNewlyAdded: suggestedActionsAddedThisSession }));
const GraveyardCell = createWidgetCell('graveyard', GraveyardWidget, ({ app, config, taskDomainUUID }) => ({
  app, gridHeightSize: Number(config?.gridHeightSize) || 1, gridWidthSize: Number(config?.gridWidthSize) || 2, taskDomainUUID,
}));
const VictoryValueCell = createWidgetCell('victory-value', VictoryValueWidget,
  pickProps('app', 'completedTasksByDate', 'dailyValues', 'moodRatings', 'onReferenceDateChange', 'referenceDate',
    'taskDomainName', 'weekFormat', 'weeklyTotal'));
const LayoutPickerCell = createWidgetCell('layout-picker', LayoutPickerWidget,
  pickProps('app', 'currentLayout', 'onLayoutApply', 'onSelectedProfileChange'));

const CELL_COMPONENTS = {
  agenda: AgendaCell,
  calendar: CalendarCell,
  'day-sketch': DaySketchCell,
  'debug-console': DebugConsoleCell,
  'dream-task': GoalCoachCell,
  'energy-per-habit': EnergyPerHabitCell,
  graveyard: GraveyardCell,
  'layout-picker': LayoutPickerCell,
  mood: MoodCell,
  'note-peek': NotePeekCell,
  'peak-hours': PeakHoursCell,
  planning: PlanningCell,
  'proposed-agenda': ProposedAgendaCell,
  'quick-actions': QuickActionsCell,
  quotes: QuotesCell,
  'recent-notes': RecentNotesCell,
  'shared-notes': SharedNotesCell,
  'suggested-actions': SuggestedActionsCell,
  'victory-value': VictoryValueCell,
};

// ------------------------------------------------------------------------------------------
// @desc Resolve the widget ids the dashboard is about to render, from the persisted layout in the
//   init settings snapshot, filtered to widgets that have a real cell component. Used to fingerprint
//   the render in the crash breadcrumb before React mounts the (heavy) widget grid. Mirrors the
//   filtering the render loop applies to displayedComponents.
// @param {Object} settingsSnapshot - The settings map from the init payload.
// @returns {string[]} Ordered widget ids that will be rendered.
// [Claude claude-opus-4-8 (1M context)] Task: fingerprint the intended render for crash breadcrumbs
function intendedWidgetIds(settingsSnapshot) {
  const rawLayout = settingsSnapshot?.[SETTING_KEYS.DASHBOARD_COMPONENTS];
  let layout = rawLayout;
  if (typeof rawLayout === 'string') {
    try { layout = JSON.parse(rawLayout); } catch { layout = null; }
  }
  if (!Array.isArray(layout)) layout = DEFAULT_DASHBOARD_COMPONENTS;
  return layout.map(entry => entry?.widgetId).filter(widgetId => CELL_COMPONENTS[widgetId]);
}

// ------------------------------------------------------------------------------------------
// @desc Push the plugin's initial payload into the dashboard's React state, hydrating every
//   widget and flagging the data as freshly loaded
// @param {Object} initialPayload - The init data resolved from the plugin, with properties:
//   - {Object} settings - Plugin settings keyed by SETTING_KEYS (drives logging + config params)
//   - {Array} tasks - Domain tasks consumed by initializeDomainTasks
//   - {Array} moodRatings - Mood rating entries for the week
//   - {Array} quarterlyPlans - Quarterly planning entries
//   - {Array} dailyVictoryValues - Per-day victory values
//   - {number} weeklyVictoryValue - Aggregate victory value for the week
//   - {string} currentDate - The reference "today" for the dashboard
//   - {string} [pluginNoteUUID] - UUID of the plugin's backing note, when available
// @param {Object} setters - React state setters and refs used to apply the payload
// [Claude claude-opus-4-8] Task: document and rename the applyDashboardData payload parameter
function applyDashboardData(initialPayload, { initializeDomainTasks, setConfigParams,
    setCurrentDate, setDailyVictoryValues, setMoodRatings, setPluginNoteUUID,
    setQuarterlyPlans, setWeeklyVictoryValue }) {
  setLoggingEnabled(initialPayload.settings?.[SETTING_KEYS.CONSOLE_LOGGING]);
  logSentryStatus();
  logIfEnabled(`[dashboard] applyDashboardData — tasks:${ initialPayload.tasks?.length ?? 0 } moodRatings: ${ initialPayload.moodRatings?.length ?? 0 }`);
  // [Claude claude-opus-4-8] Task: surface captured device width metrics to the on-device DebugConsole
  if (window.__dashboardViewportDiag) logIfEnabled(`[viewport] ${ JSON.stringify(window.__dashboardViewportDiag) }`);
  initializeDomainTasks(initialPayload);
  setMoodRatings(initialPayload.moodRatings);
  setQuarterlyPlans(initialPayload.quarterlyPlans);
  setConfigParams(initialPayload.settings);
  setDailyVictoryValues(initialPayload.dailyVictoryValues);
  setWeeklyVictoryValue(initialPayload.weeklyVictoryValue);
  setCurrentDate(initialPayload.currentDate);
  if (initialPayload.pluginNoteUUID) setPluginNoteUUID(initialPayload.pluginNoteUUID);
}

// ------------------------------------------------------------------------------------------
function mergeMoodRatingsByIdentity(currentRatings, fetchedRatings) {
  const ratingsByKey = new Map();
  for (const rating of [...(currentRatings || []), ...(fetchedRatings || [])]) {
    if (!rating || rating.timestamp == null) continue;
    const key = rating.uuid || `${rating.timestamp}:${rating.rating}:${rating.note || ''}`;
    ratingsByKey.set(key, rating);
  }
  return Array.from(ratingsByKey.values()).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

// ------------------------------------------------------------------------------------------
// @desc Load mood ratings from the first of the seven displayed days and merge them into the dashboard cache.
// @param {Object} app - Dashboard app interface.
// @param {Date|string} referenceDate - Last displayed date.
// @param {Function} setMoodRatings - Setter for the shared mood history.
async function fetchMoodRatingsForDate(app, referenceDate, setMoodRatings) {
  const rangeStart = localMidnightFromDateInput(referenceDate);
  rangeStart.setDate(rangeStart.getDate() - 6);
  const fromUnixSeconds = Math.floor(rangeStart.getTime() / 1000);
  try {
    const ratings = await app.getMoodRatings(fromUnixSeconds);
    if (Array.isArray(ratings)) {
      setMoodRatings(currentRatings => mergeMoodRatingsByIdentity(currentRatings, ratings));
    }
  } catch (err) {
    logIfEnabled('fetchMoodRatings: failed to load mood ratings', err);
  }
}

// ------------------------------------------------------------------------------------------
function applyDomainChange(onDomainChange, setDailyVictoryValues, setQuarterlyPlans, setWeeklyVictoryValue, newDomains,
    newActiveDomain, taskData) {
  onDomainChange(newDomains, newActiveDomain, taskData);
  if (taskData) {
    setDailyVictoryValues(taskData.dailyVictoryValues);
    setWeeklyVictoryValue(taskData.weeklyVictoryValue);
    if (taskData.quarterlyPlans) setQuarterlyPlans(taskData.quarterlyPlans);
  }
}

// ------------------------------------------------------------------------------------------
async function saveLayout(app, currentConfigParams, setConfigParams, newRenderedWidgetIds, isReset = false,
    sizing = null) {
  const existingLayout = Array.isArray(currentConfigParams?.[SETTING_KEYS.DASHBOARD_COMPONENTS])
    ? currentConfigParams[SETTING_KEYS.DASHBOARD_COMPONENTS] : DEFAULT_DASHBOARD_COMPONENTS;
  const configByWidgetId = {};
  if (!isReset) {
    existingLayout.forEach(c => { configByWidgetId[c.widgetId] = c; });
  }
  const newLayout = newRenderedWidgetIds.map(widgetId => {
    const existing = configByWidgetId[widgetId];
    const registryEntry = WIDGET_REGISTRY.find(w => w.widgetId === widgetId);
    const sizeOverride = sizing?.[widgetId];
    return {
      widgetId,
      gridWidthSize: sizeOverride?.gridWidthSize ?? existing?.gridWidthSize ?? registryEntry?.defaultGridWidthSize ?? 1,
      gridHeightSize: sizeOverride?.gridHeightSize ?? existing?.gridHeightSize ?? 1,
      settings: existing?.settings || {},
    };
  });
  await app.setSetting(SETTING_KEYS.DASHBOARD_COMPONENTS, JSON.stringify(newLayout));
  updatePluginSetting(SETTING_KEYS.DASHBOARD_COMPONENTS, newLayout);
  setConfigParams(prev => ({ ...prev, [SETTING_KEYS.DASHBOARD_COMPONENTS]: newLayout }));
}

// ------------------------------------------------------------------------------------------
// @desc Persist the Dashboard Settings popup's fields, mirror them into the embed's settings snapshot and the
//   dashboard's own state, and close the popup. The snapshot write is what lets code reading pluginSettings()
//   synchronously — the plan wizard's provider lookup among it — see a key the moment it is saved.
// @param {object} app - Amplenote embed app proxy.
// @param {object} dashboardSettingNoteRef - Ref holding the DashboardSettingNote, for the note-stored formats.
// @param {Function} setConfigParams - Setter for the dashboard's settings state.
// @param {Function} onSettingsClosed - Closes the popup and runs whatever was waiting on it being closed.
// @param {Function} setTimeFormat - Setter for the clock format.
// @param {Function} setWeekFormat - Setter for the week-start format.
// @param {object} params - The popup's submitted fields: { apiKey, apiKeyProvider, backgroundImageUrl,
//   backgroundMode, llmProvider, timeFormat, weekFormat }.
// @returns {Promise<void>} Resolves once the writes have settled and the popup has closed.
async function saveSettings(app, dashboardSettingNoteRef, setConfigParams, onSettingsClosed, setTimeFormat, setWeekFormat,
    { apiKey, apiKeyProvider, backgroundImageUrl, backgroundMode, llmProvider, timeFormat, weekFormat }) {
  logIfEnabled('[dashboard] handleSettingsSave called with:', { llmProvider, apiKeyProvider, backgroundMode, backgroundImageUrl: backgroundImageUrl != null ? '(set)' : '(unchanged)', timeFormat, weekFormat });
  const providerSettingKey = apiKeySettingFromKeyProvider(apiKeyProvider || llmProvider);
  const saves = [
    app.setSetting(SETTING_KEYS.LLM_PROVIDER_MODEL, llmProvider),
    app.setSetting(SETTING_KEYS.BACKGROUND_IMAGE_URL, backgroundImageUrl || ''),
  ];
  if (providerSettingKey && apiKey) {
    saves.push(app.setSetting(providerSettingKey, apiKey));
  }
  if (backgroundImageUrl && backgroundMode) {
    saves.push(app.setSetting(SETTING_KEYS.BACKGROUND_IMAGE_MODE, backgroundMode));
  }
  if (dashboardSettingNoteRef.current && (timeFormat || weekFormat)) {
    saves.push(dashboardSettingNoteRef.current.save({ timeFormat, weekFormat }));
  }
  try {
    await Promise.all(saves);
    logIfEnabled('[dashboard] settings save completed successfully');
  } catch (err) {
    logIfEnabled('[dashboard] settings save FAILED:', err);
  }
  updatePluginSetting(SETTING_KEYS.LLM_PROVIDER_MODEL, llmProvider);
  if (providerSettingKey) updatePluginSetting(providerSettingKey, apiKey);
  const configUpdate = {
    [SETTING_KEYS.LLM_PROVIDER_MODEL]: llmProvider,
    [SETTING_KEYS.BACKGROUND_IMAGE_URL]: backgroundImageUrl || '',
    [SETTING_KEYS.BACKGROUND_IMAGE_MODE]: backgroundImageUrl ? (backgroundMode || 'cover') : '',
  };
  if (providerSettingKey) configUpdate[providerSettingKey] = apiKey;
  setConfigParams(prev => ({ ...prev, ...configUpdate }));
  if (timeFormat) setTimeFormat(timeFormat);
  if (weekFormat) setWeekFormat(weekFormat);
  onSettingsClosed();
}

function appendMoodRating(setMoodRatings, newRating) {
  setMoodRatings(prev => [...(prev || []), newRating]);
}

// ------------------------------------------------------------------------------------------
// @description Root dashboard component. Manages shared state and renders the widget grid.
export default function DashboardApp({ app, initPromise }) {
  const { activeTaskDomain, buildAgendaTasksByDate, initializeDomainTasks,
    onDomainChange, openTasks, taskDomains } = useDomainTasks();
  const activeTaskDomainName = taskDomains.find(domain => domain.uuid === activeTaskDomain)?.name || "All Notes";
  // Project maintenance runs only through the work queue; disabling durable work pauses it.
  const maintenanceQueued = queuedMaintenanceSelected();
  const { completedTasksByDate, completedTasksLoaded, fetchCompletedTasks } = useCompletedTasks(app);

  const { calendarEvents, calendarEventsLoaded } = useExternalCalendarEvents(app, activeTaskDomain);
  useCalendarHistoryJournal(app, { calendarEvents, domainName: activeTaskDomainName, domainUuid: activeTaskDomain });
  const [configParams, setConfigParams] = useState(null);
  const [currentDate, setCurrentDate] = useState(null);
  const [dailyVictoryValues, setDailyVictoryValues] = useState(null);
  const [error, setError] = useState(null);
  const [focusState, setFocusState] = useState(DASHBOARD_FOCUS.DEFAULT);
  const [moodRatings, setMoodRatings] = useState(null);
  const [pluginNoteUUID, setPluginNoteUUID] = useState(null);
  const [quarterlyPlans, setQuarterlyPlans] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [timeFormat, setTimeFormat] = useState('meridian');
  const [weekFormat, setWeekFormat] = useState('sunday');
  const [weeklyVictoryValue, setWeeklyVictoryValue] = useState(null);
  const workQuarter = quarterFromDate(currentDate ? localMidnightFromDateInput(currentDate) : new Date());
  const workScopeKey = projectWorkScopeKey({ domainUuid: activeTaskDomain, quarter: workQuarter.quarter, year: workQuarter.year });
  const { reportLoadSettled, work } = useDashboardWorkQueue({ app, enabled: SCHEDULED_WIDGET_MOUNTING_ENABLED,
    scopeKey: workScopeKey });
  const startQueuedMaintenance = useProjectMaintenanceQueue({ domainName: activeTaskDomainName, domainUuid: activeTaskDomain,
    enabled: maintenanceQueued, quarter: workQuarter.quarter, scopeKey: workScopeKey, work, year: workQuarter.year });
  const dashboardSettingNoteRef = useRef(null);
  // What to run when the Dashboard Settings popup closes, for a widget that sent the user there and wants to resume afterwards. Held only between opening the popup and closing it.
  const settingsClosedCallbackRef = useRef(null);
  // Crash-breadcrumb session state: a stable device profile + start time for this dashboard load,
  // the pending breadcrumb write promise (so the settle-stamp can be chained after it, avoiding a
  // last-write-wins race), and a flag so we stamp at most once.
  const deviceProfileRef = useRef(null);
  if (deviceProfileRef.current === null) deviceProfileRef.current = readDeviceProfile();
  const breadcrumbStartedAtRef = useRef(Date.now());
  const breadcrumbWriteRef = useRef(null);
  const breadcrumbStampedRef = useRef(false);
  // The Task Domain's task counts for the load event, read once the initial payload arrives.
  const loadTaskCountsRef = useRef(null);

  useEffect(() => {
    const t0 = Date.now();
    logIfEnabled('[dashboard] awaiting init data');
    // An init call the host never settles is the failure mode the Amplenote mobile app exhibited: no data, no error,
    // an indefinite spinner, and nothing reported anywhere. This cannot repair that, but it makes it visible. It stays
    // a warning and leaves the spinner alone because a slow device with a large account may still be loading.
    const initWatchdogTimer = setTimeout(() => {
      captureDashboardMessage(`Dashboard init has not settled after ${ INIT_WATCHDOG_MILLISECONDS / 1000 }s`, {
        action: "init", level: "warning", mobile: !!deviceProfileRef.current?.mobile, source: "init-watchdog",
        tier: deviceProfileRef.current?.tier });
      snapDashboardAction("dashboardInitStalled", { tier: deviceProfileRef.current?.tier ?? "unknown" });
    }, INIT_WATCHDOG_MILLISECONDS);
    initPromise.then(async (data) => {
      clearTimeout(initWatchdogTimer);
      logIfEnabled(`[dashboard] init data received in ${ Date.now() - t0 }ms`);
      // onEmbedCall resolves an error envelope instead of rejecting, because mobile hosts do not reliably deliver a
      // rejection to the embed — so this, rather than the .catch below, is where most init failures actually arrive.
      if (data?.error) {
        const message = String(data.error);
        capturePluginFailure(data, { action: data.errorAction || "init", source: "init-payload-error" });
        snapDashboardAction("dashboardInitError", { path: "payload" });
        setError(message);
        return;
      }
      if (!data || typeof data !== "object") {
        const message = "Dashboard init returned no data";
        captureDashboardMessage(message, { action: "init", source: "init-empty" });
        snapDashboardAction("dashboardInitError", { path: "empty" });
        setError(message);
        return;
      }
      setPluginData(data);
      // Branches that soft-failed still produce a usable dashboard, so they never reach the error banner. Reporting
      // them is what turns a plugin-side log nobody reads into a per-branch failure rate we can actually watch.
      for (const failure of Array.isArray(data.initFailures) ? data.initFailures : []) {
        capturePluginFailure(failure, { action: failure?.source || "init", source: "init-soft-fail" });
      }
      // Instrumentation: surface a prior OOM crash (if the last session never settled), record a
      // baseline heap sample, and — on memory-constrained devices only — persist a render
      // breadcrumb BEFORE the heavy widget grid mounts so a crash this session is detectable next
      // launch. The write promise is retained so the settle-stamp can be chained after it.
      reportPriorCrashIfAny(data.settings);
      logMemorySample('init');
      if (isMemoryConstrainedDevice()) {
        breadcrumbWriteRef.current = writeRenderBreadcrumb(app, { deviceProfile: deviceProfileRef.current,
          startedAt: breadcrumbStartedAtRef.current, widgetIds: intendedWidgetIds(data.settings) });
      }
      const openTaskCount = countOpenTasks(data.tasks);
      loadTaskCountsRef.current = fetchCompletedTaskCount(app, data.activeTaskDomain || null)
        .then(completedTaskCount => taskCountEventProps({ completedTaskCount, openTaskCount }));
      applyDashboardData(data, {
        initializeDomainTasks, setConfigParams,
        setCurrentDate, setDailyVictoryValues, setMoodRatings, setPluginNoteUUID,
        setQuarterlyPlans, setWeeklyVictoryValue });
      dashboardSettingNoteRef.current = new DashboardSettingNote(app);
      const t1 = Date.now();
      logIfEnabled('[dashboard] loading DashboardSettingNote');
      // The settings note only holds display preferences (time and week format), so failing to read it - as when the
      // host can't reach the note offline - leaves the defaults in place rather than replacing the dashboard with an error.
      try {
        const { timeFormat: loadedTime, weekFormat: loadedWeek } = await dashboardSettingNoteRef.current.load();
        logIfEnabled(`[dashboard] DashboardSettingNote loaded in ${ Date.now() - t1 }ms`);
        if (loadedTime) setTimeFormat(loadedTime);
        if (loadedWeek) setWeekFormat(loadedWeek);
      } catch (settingNoteError) {
        captureDashboardException(settingNoteError, { action: "init", source: "setting-note-load" });
      }
    }).catch(err => {
      clearTimeout(initWatchdogTimer);
      captureDashboardException(err, { action: "init", source: "init-promise-reject" });
      snapDashboardAction("dashboardInitError", { path: "reject" });
      setError(err?.message || String(err));
    });
    return () => clearTimeout(initWatchdogTimer);
  }, []);

  // Report whether the Debug Console is available once per settings change. Logged from an effect
  // rather than the render body, which re-runs on every state change across the dashboard.
  useEffect(() => {
    if (!configParams) return;
    const adminTools = dashboardAdminToolsAvailability(configParams);
    if (adminTools.enabled) {
      logIfEnabled(`[dashboard] Debug console enabled (setting "${ adminTools.settingValue || "(empty)" }", dev bundle ${ adminTools.developmentBundle }, dev server ${ adminTools.devServerHosted }, plugin ${ adminTools.pluginUuid }), including in layout popup`);
    } else {
      logIfEnabled(`[dashboard] Debug console disabled (${ SETTING_KEYS.DEBUG_CONSOLE } is '${ adminTools.settingValue }', dev bundle ${ adminTools.developmentBundle }, dev server ${ adminTools.devServerHosted }, pluginUUID ${ adminTools.pluginUuid }), excluding from layout popup`);
    }
  }, [configParams]);

  const victoryReferenceDate = selectedDate || currentDate;

  const fetchMoodRatings = useCallback(
    (referenceDate) => fetchMoodRatingsForDate(app, referenceDate, setMoodRatings), [app]
  );

  // ------------------------------------------------------------------------------------------
  // @desc Load both calendar weeks touched by the rolling seven-day range, retaining calendar task coverage.
  useEffect(() => {
    if (!victoryReferenceDate) return;
    fetchMoodRatings(victoryReferenceDate);
    fetchCompletedTasks(victoryReferenceDate, activeTaskDomain);
    const rangeStart = localMidnightFromDateInput(victoryReferenceDate);
    rangeStart.setDate(rangeStart.getDate() - 6);
    const firstWeekKey = dateKeyFromDateInput(weekStartFromDateInput(rangeStart));
    const lastWeekKey = dateKeyFromDateInput(weekStartFromDateInput(victoryReferenceDate));
    if (firstWeekKey !== lastWeekKey) fetchCompletedTasks(rangeStart, activeTaskDomain);
  }, [activeTaskDomain, fetchCompletedTasks, fetchMoodRatings, victoryReferenceDate]);

  const handleDomainChange = useCallback(
    (newDomains, newActiveDomain, taskData) =>
      applyDomainChange(onDomainChange, setDailyVictoryValues, setQuarterlyPlans, setWeeklyVictoryValue,
        newDomains, newActiveDomain, taskData),
    [onDomainChange]
  );

  const handleLayoutPersist = useCallback(
    (newRenderedWidgetIds, isReset = false, sizing = null) =>
      saveLayout(app, configParams, setConfigParams, newRenderedWidgetIds, isReset, sizing),
    [app, configParams]
  );

  const handleSelectedProfileChange = useCallback(
    (profileId) => setConfigParams(prev => ({ ...prev, [SETTING_KEYS.SELECTED_LAYOUT_PROFILE]: profileId })),
    []
  );

  const handleLayoutSave = useCallback(
    async (newRenderedWidgetIds, isReset = false, sizing = null, profileId = undefined) => {
      await saveLayoutWithProfile({ app, isReset, onLayoutPersist: handleLayoutPersist, onSelectedProfileChange: handleSelectedProfileChange, profileId, sizing, widgetIds: newRenderedWidgetIds });
      setFocusState(DASHBOARD_FOCUS.DEFAULT);
    },
    [app, handleLayoutPersist, handleSelectedProfileChange]
  );

  // ------------------------------------------------------------------------------------------
  // @desc Open the Dashboard Settings popup, optionally on behalf of a widget that wants to pick up where it
  //   left off once the user is done there. Plan Builder is that caller: it closes itself to send the user to
  //   settings for an API key, and reopens when they come back. The callback is held in a ref rather than
  //   state because it must not be part of what a render reads, and is dropped as soon as it has run.
  // @param {Function} [onSettingsClosed] - Runs when the popup closes, whether by save or by cancel. Anything
  //   that is not a function is ignored, so this may safely be used directly as a click handler.
  const handleOpenSettings = useCallback((onSettingsClosed) => {
    settingsClosedCallbackRef.current = typeof onSettingsClosed === "function" ? onSettingsClosed : null;
    setFocusState(DASHBOARD_FOCUS.SETTINGS_CONFIG);
  }, []);

  // ------------------------------------------------------------------------------------------
  // @desc Close the Dashboard Settings popup and hand control back to whatever asked to open it.
  const handleSettingsClosed = useCallback(() => {
    setFocusState(DASHBOARD_FOCUS.DEFAULT);
    const onSettingsClosed = settingsClosedCallbackRef.current;
    settingsClosedCallbackRef.current = null;
    if (onSettingsClosed) onSettingsClosed();
  }, []);

  const handleSettingsSave = useCallback(
    (params) => saveSettings(app, dashboardSettingNoteRef, setConfigParams, handleSettingsClosed, setTimeFormat, setWeekFormat, params),
    [app, handleSettingsClosed]
  );

  const handleMoodRecorded = useCallback(
    (newRating) => appendMoodRating(setMoodRatings, newRating),
    []
  );

  // ------------------------------------------------------------------------------------------
  // @desc Once the dashboard reaches a clean settle, stamp the crash breadcrumb as settled so the
  //   next launch does not misread this session as an out-of-memory crash. Reaching settle at all
  //   means the render survived (even if an individual widget's error boundary tripped), so we stamp
  //   regardless of per-widget errors. Chained after the pending write to avoid a last-write-wins
  //   race, and guarded to run at most once.
  //
  //   Settling starts the maintenance gate, which opens after its grace period once the visible widgets have rendered
  //   their content; the quarter's queued reconciliation is submitted only then, so its queue note write and task read
  //   do not compete with the widgets' first loads. These signals precede the breadcrumb guard so its stamped-already
  //   condition cannot suppress queue startup.
  const handleDashboardSettled = useCallback(() => {
    reportLoadSettled(startQueuedMaintenance);
    if (breadcrumbStampedRef.current || !breadcrumbWriteRef.current) return;
    breadcrumbStampedRef.current = true;
    logMemorySample('load-settle');
    breadcrumbWriteRef.current.then(written => {
      if (!written) return;
      stampBreadcrumbSettled(app, { deviceProfile: deviceProfileRef.current, settledAt: Date.now(),
        startedAt: breadcrumbStartedAtRef.current, widgetIds: written.widgetIds });
    });
  }, [app, reportLoadSettled, startQueuedMaintenance]);

  useDashboardTaskUpdates({ activeTaskDomain, app, onDomainChange, openTasks });

  const agendaTasks = useMemo(
    () => currentDate ? buildAgendaTasksByDate(currentDate) : {},
    [buildAgendaTasksByDate, currentDate]
  );

  const { activeComponents } = useDashboardLayout({ configParams });
  // Suggested Actions shows at the user's position in the saved layout when its suggestions score high enough this load,
  // or for the rest of the visit once the user adds it to the layout.
  const suggestedActionsInLayout = activeComponents.some(component => component?.widgetId === SUGGESTED_ACTIONS_WIDGET_ID);
  const { isAddedThisSession: suggestedActionsAddedThisSession, isShown: suggestedActionsShown,
    storedSuggestions: suggestedActionsSuggestions } = useSuggestedActionsVisibility(app, { isInLayout: suggestedActionsInLayout,
    isLayoutKnown: !!configParams });
  const placedComponents = useMemo(() => componentsWithSuggestedActions(activeComponents, suggestedActionsShown),
    [activeComponents, suggestedActionsShown]);

  const handleDragReorder = useCallback(
    widgetIds => handleLayoutPersist(widgetIdsKeepingSuggestedActions(widgetIds, activeComponents)),
    [activeComponents, handleLayoutPersist]
  );
  const { draggingWidgetId, displayedComponents } = useDashboardDrag(placedComponents, handleDragReorder);
  const { clearFocusedWidget, expandedWidgetId, focusedWidgetId, focusedWidgetSurfaceStyle, isWidgetFocusMode,
    widgetFocusTransforms } = useDashboardWidgetFocus(draggingWidgetId, focusState);
  const { incomingBackgroundUrl, swapBackground, swappedBackgroundUrl } = useBackgroundSwap();

  // ------------------------------------------------------------------------------------------
  // @desc Resolve parent-fed widget readiness for the one-shot widget-loaded CustomEvent. Widgets
  //   with their own async loaders report from inside the widget instead, so this returns undefined.
  // @param {string} widgetId - Dashboard widget id.
  // @returns {boolean|undefined} Readiness for parent-fed/sync widgets, or undefined for self-reporters.
  const loadedEventReadyFromWidgetId = (widgetId) => {
    switch (widgetId) {
      case 'agenda': return calendarEventsLoaded;
      case 'calendar': return completedTasksLoaded;
      case 'debug-console': return true;
      case 'layout-picker': return true;
      case 'mood': return moodRatings !== null;
      case 'quick-actions': return true;
      case 'quotes': return true;
      case 'victory-value': return completedTasksLoaded && dailyVictoryValues !== null && moodRatings !== null;
      default: return undefined;
    }
  };

  // ------------------------------------------------------------------------------------------
  // @desc Render one selected widget with the same providers, shared data, and default grid size
  //   it receives in the dashboard. The measurement popup passes mountImmediately through the cell
  //   factory so LazyWidgetMount cannot postpone the measured work.
  // @param {string} widgetId - Id of the registry widget chosen by the administrator.
  // @returns {React.ReactNode|null} The immediately mounted cell, or null for an unknown id.
  const renderMemoryMeasurementWidget = (widgetId) => {
    const CellComponent = CELL_COMPONENTS[widgetId];
    const registryEntry = WIDGET_REGISTRY.find(widget => widget.widgetId === widgetId);
    if (!CellComponent || !registryEntry) return null;
    const providerEm = configParams?.[SETTING_KEYS.LLM_PROVIDER_MODEL];
    const apiKeyBucket = apiKeyBucketFromLlmProvider(providerEm);
    const providerSettingKey = apiKeyBucket ? apiKeyFromProvider(apiKeyBucket) : null;
    const providerApiKey = providerSettingKey ? (configParams?.[providerSettingKey] || '') : '';
    const providerEmForWidgets = apiKeyBucket || providerEm || null;
    const config = { gridHeightSize: 1, gridWidthSize: registryEntry.defaultGridWidthSize || 1, settings: {}, widgetId };
    return (
      <CellComponent
        agendaTasks={agendaTasks}
        app={app}
        calendarEvents={calendarEvents}
        calendarEventsLoaded={calendarEventsLoaded}
        completedTasksByDate={completedTasksByDate}
        config={config}
        currentDate={currentDate}
        currentLayout={currentLayoutArray}
        dailyValues={dailyVictoryValues}
        loadedEventReady={loadedEventReadyFromWidgetId(widgetId)}
        mountImmediately
        moodRatings={moodRatings}
        onDateSelect={setSelectedDate}
        onLayoutApply={handleLayoutPersist}
        onMoodRecorded={handleMoodRecorded}
        onOpenSettings={handleOpenSettings}
        onReferenceDateChange={setSelectedDate}
        onSelectedProfileChange={handleSelectedProfileChange}
        openTasks={openTasks}
        providerApiKey={providerApiKey}
        providerEm={providerEmForWidgets}
        quarterlyPlans={quarterlyPlans}
        referenceDate={victoryReferenceDate}
        selectedDate={selectedDate}
        taskDomainName={activeTaskDomainName}
        taskDomainUUID={activeTaskDomain}
        timeFormat={timeFormat}
        weekFormat={weekFormat}
        weeklyTotal={weeklyVictoryValue}
      />
    );
  };

  // Ids of the widget cells actually rendered this pass (unknown widgetIds render nothing and so
  // never settle); the tracker fires one aggregate Plausible event once all of these have settled.
  // Suggested Actions joins the grid once its visibility is decided, and a changed id list restarts the tracker, so
  // it is not counted.
  const renderedWidgetIds = displayedComponents
    .map((config, index) => config?.widgetId || DEFAULT_DASHBOARD_COMPONENTS[index]?.widgetId)
    .filter(id => CELL_COMPONENTS[id] && id !== SUGGESTED_ACTIONS_WIDGET_ID);
  const loadTracker = useDashboardLoadTracker(renderedWidgetIds, { eventProps: () => loadTaskCountsRef.current,
    onSettle: handleDashboardSettled });

  if (error) {
    return (
      <div className="dashboard-error">
        <h2>Dashboard Error</h2>
        <p>{error}</p>
      </div>
    );
  }

  if (!configParams) {
    return (
      <div className="dashboard-outer-container">
        <div className="dashboard-loading">
          <div className="spinner" />
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  const backgroundUrl = configParams?.[SETTING_KEYS.BACKGROUND_IMAGE_URL];
  const backgroundMode = configParams?.[SETTING_KEYS.BACKGROUND_IMAGE_MODE] || 'cover';
  const configuredBackgroundUrl = backgroundUrl || backgroundSplashUrl('large', dateKeyFromDateInput(currentDate || new Date()));
  if (backgroundUrl) {
    logIfEnabled('[dashboard] background image URL from settings:', backgroundUrl, 'mode:', backgroundMode);
  }
  // A swapped background wins for the rest of the session; it is never persisted, so reloading the dashboard returns to the configured (or date-seeded) image.
  const backgroundStyle = backgroundLayerStyle(swappedBackgroundUrl || configuredBackgroundUrl, backgroundMode);
  // The animation shorthand is inline so the fade length has exactly one definition (the hook's BACKGROUND_FADE_DURATION_MS), which the commit timer reuses; only the keyframes live in SCSS.
  const backgroundFadeStyle = incomingBackgroundUrl
    ? { ...backgroundLayerStyle(incomingBackgroundUrl, backgroundMode),
        animation: `${ BACKGROUND_FADE_ANIMATION_NAME } ${ BACKGROUND_FADE_DURATION_MS }ms ease-in-out forwards` }
    : null;

  const adminTools = dashboardAdminToolsAvailability(configParams);
  const debugConsoleEnabled = adminTools.enabled;
  const memoryMeasurementEnabled = debugConsoleEnabled;
  const layoutPopupExcludeWidgetIds = debugConsoleEnabled ? [] : ['debug-console'];

  const currentLayoutArray = Array.isArray(configParams?.[SETTING_KEYS.DASHBOARD_COMPONENTS])
    ? configParams[SETTING_KEYS.DASHBOARD_COMPONENTS]
    : DEFAULT_DASHBOARD_COMPONENTS;

  return (
    <div className="dashboard-outer-container" style={backgroundStyle}>
      {backgroundFadeStyle ? <div className="dashboard-background-fade" style={backgroundFadeStyle} /> : null}
      {focusState === DASHBOARD_FOCUS.LAYOUT_CONFIG ? (
        <DashboardLayoutPopup
          currentLayout={currentLayoutArray}
          excludeWidgetIds={layoutPopupExcludeWidgetIds}
          onSave={handleLayoutSave}
          onCancel={() => setFocusState(DASHBOARD_FOCUS.DEFAULT)}
          selectedLayoutProfile={configParams?.[SETTING_KEYS.SELECTED_LAYOUT_PROFILE] || null}
        />
      ) : null}
      {focusState === DASHBOARD_FOCUS.SETTINGS_CONFIG ? (() => {
        logIfEnabled('[dashboard] rendering DashboardSettingsPopup, bgUrl:', configParams?.[SETTING_KEYS.BACKGROUND_IMAGE_URL]);
        return (
          <DashboardSettingsPopup
            app={app}
            configParams={configParams}
            onCancel={handleSettingsClosed}
            onOpenMemoryMeasurement={memoryMeasurementEnabled ? () => setFocusState(DASHBOARD_FOCUS.MEMORY_MEASUREMENT) : null}
            onSave={handleSettingsSave}
            pluginNoteUUID={pluginNoteUUID}
            timeFormat={timeFormat}
            weekFormat={weekFormat}
          />
        );
      })() : null}
      {focusState === DASHBOARD_FOCUS.MEMORY_MEASUREMENT ? (
        <WidgetMemoryMeasurementPopup
          onClose={() => setFocusState(DASHBOARD_FOCUS.SETTINGS_CONFIG)}
          renderWidget={renderMemoryMeasurementWidget}
        />
      ) : null}
      {focusState !== DASHBOARD_FOCUS.MEMORY_MEASUREMENT ? (
      <div className={`dashboard-content${isWidgetFocusMode ? ' dashboard-content--widget-focused' : ''}`}>
        <div className="dashboard-toolbar">
          <TaskDomains
            activeTaskDomain={activeTaskDomain}
            app={app}
            domains={taskDomains}
            onDomainChange={handleDomainChange}
          />
          <div className="dashboard-toolbar-actions">
            <DashboardUpdateIndicator app={app} />
            {/* NODE_ENV is tested directly so the production build drops this button; see dashboard-load.jsx. */}
            {process.env.NODE_ENV === "development" ? (
              <button
                className="dashboard-configure-button"
                type="button"
                onClick={() => window.location.assign('/calendar-suggestions')}
                title="Dev only: run the calendar's Suggest action and see each date's suggestions and rationale"
              >📅 Suggestions (dev)</button>
            ) : null}
            <button
              className="dashboard-configure-button"
              type="button"
              onClick={() => { logIfEnabled('[dashboard] opening Settings popup'); handleOpenSettings(); }}
              title="Configure LLM provider and API key for AI-powered features"
            >⚙️ Settings</button>
            <button
              className="dashboard-configure-button"
              type="button"
              onClick={() => setFocusState(DASHBOARD_FOCUS.LAYOUT_CONFIG)}
              title="Configure which widgets are shown and in what order"
            >☰ Layout</button>
          </div>
        </div>
        <div className={`dashboard-grid-shell${isWidgetFocusMode ? ' dashboard-grid-shell--focused' : ''}`}>
          {isWidgetFocusMode ? (
            <button
              className="dashboard-grid-focus-backdrop"
              type="button"
              title="Return all widgets to the dashboard grid"
              aria-label="Return all widgets to the dashboard grid"
              onClick={clearFocusedWidget}
            />
          ) : null}
          <DashboardLoadContext.Provider value={loadTracker}>
          <DashboardWorkProvider value={work}>
          <div
            className={`dashboard-grid${draggingWidgetId ? ' dashboard-grid--dragging' : ''}${isWidgetFocusMode ? ' dashboard-grid--focused' : ''}`}
          >
            {displayedComponents.map((config, index) => {
              const widgetId = config?.widgetId || DEFAULT_DASHBOARD_COMPONENTS[index]?.widgetId;
              const CellComponent = CELL_COMPONENTS[widgetId];
              if (!CellComponent) return null;
              const providerEm = configParams?.[SETTING_KEYS.LLM_PROVIDER_MODEL];
              const apiKeyBucket = apiKeyBucketFromLlmProvider(providerEm);
              const providerSettingKey = apiKeyBucket ? apiKeyFromProvider(apiKeyBucket) : null;
              const providerApiKey = providerSettingKey ? (configParams?.[providerSettingKey] || '') : '';
              const providerEmForWidgets = apiKeyBucket || providerEm || null;
              const renderedConfig = widgetConfigForFocus(config, expandedWidgetId);
              return (
                <CellComponent
                  key={widgetId}
                  adminToolsEnabled={debugConsoleEnabled}
                  agendaTasks={agendaTasks}
                  app={app}
                  calendarEvents={calendarEvents}
                  calendarEventsLoaded={calendarEventsLoaded}
                  completedTasksByDate={completedTasksByDate}
                  config={renderedConfig}
                  currentDate={currentDate}
                  dailyValues={dailyVictoryValues}
                  draggingWidgetId={draggingWidgetId}
                  focusedWidgetId={focusedWidgetId}
                  focusedWidgetSurfaceStyle={focusedWidgetId === widgetId ? focusedWidgetSurfaceStyle : null}
                  layoutConfig={config}
                  loadedEventReady={loadedEventReadyFromWidgetId(widgetId)}
                  moodRatings={moodRatings}
                  onDateSelect={setSelectedDate}
                  currentLayout={currentLayoutArray}
                  onLayoutApply={handleLayoutPersist}
                  onSelectedProfileChange={handleSelectedProfileChange}
                  onMoodRecorded={handleMoodRecorded}
                  onOpenSettings={handleOpenSettings}
                  onReferenceDateChange={setSelectedDate}
                  onSwapBackground={swapBackground}
                  openTasks={openTasks}
                  providerApiKey={providerApiKey}
                  providerEm={providerEmForWidgets}
                  quarterlyPlans={quarterlyPlans}
                  referenceDate={victoryReferenceDate}
                  selectedDate={selectedDate}
                  suggestedActionsAddedThisSession={suggestedActionsAddedThisSession}
                  suggestedActionsSuggestions={suggestedActionsSuggestions}
                  taskDomainName={activeTaskDomainName}
                  taskDomainUUID={activeTaskDomain}
                  timeFormat={timeFormat}
                  weekFormat={weekFormat}
                  weeklyTotal={weeklyVictoryValue}
                  widgetFocusTransform={widgetFocusTransforms[widgetId] || null}
                />
              );
            }).filter(Boolean)}
          </div>
          </DashboardWorkProvider>
          </DashboardLoadContext.Provider>
        </div>
      </div>) : null}
    </div>
  );
}
