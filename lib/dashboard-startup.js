// Keep a short, content-free startup timeline across host HTML delivery, bundle evaluation and the first widget mounts.
import { DEFAULT_DASHBOARD_COMPONENTS, SETTING_KEYS } from "constants/settings";
import { logIfEnabled, setLoggingEnabled } from "util/log";

const MAXIMUM_PENDING_MARKS = 24;
export let initialPreview = null;
let pendingMarks = [];
let startedAt = Date.now();

// ----------------------------------------------------------------------------------------------
// @desc Start measuring before init. Only the logging preference and display fields travel in the HTML.
// @param {object} [preview] - Snapshot supplied by renderEmbed, absent in the dev server.
export function beginDashboardStartup(preview) {
  initialPreview = preview;
  const now = Date.now();
  startedAt = preview?.startedAt || now;
  pendingMarks = [];
  if (preview) {
    recordStartup("host theme", preview.themeReadyAt);
    recordStartup("embed document", window.__dashboardDocumentStartedAt);
    recordStartup("bundle inflated", window.__dashboardInflatedAt);
    enableStartupLogging(preview.logging);
  }
  recordStartup("client started", now);
}

// ----------------------------------------------------------------------------------------------
// @desc Resolve saved grid cells synchronously, using the default layout on first use or after a corrupt setting.
// @param {object} settings - Host plugin settings.
// @returns {object[]} Grid cells in display order.
export function dashboardLayout(settings) {
  try {
    const raw = settings[SETTING_KEYS.DASHBOARD_COMPONENTS];
    const layout = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(layout) && layout.length && layout.every(cell => typeof cell?.widgetId === "string")) return layout;
  } catch { return DEFAULT_DASHBOARD_COMPONENTS; }
  return DEFAULT_DASHBOARD_COMPONENTS;
}

// ----------------------------------------------------------------------------------------------
// @desc Select only layout geometry, display preferences and the active domain label. Never inline the complete
//   settings map, widget options, provider credentials, or any note content in the embed document.
// @param {object} settings - Host plugin settings.
// @returns {object} Safe fields for the first render.
export function dashboardPreview(settings = {}) {
  const layout = dashboardLayout(settings);
  const components = layout.map(({ gridHeightSize, gridWidthSize, widgetId }) => ({ gridHeightSize, gridWidthSize, widgetId }));
  let domainName = "";
  try {
    const stored = JSON.parse(settings[SETTING_KEYS.TASK_DOMAINS] || "{}");
    domainName = stored.domains?.find(domain => domain.uuid === stored.selectedDomainUuid)?.name || "";
  } catch { domainName = ""; }
  return { backgroundMode: settings[SETTING_KEYS.BACKGROUND_IMAGE_MODE], backgroundUrl: settings[SETTING_KEYS.BACKGROUND_IMAGE_URL],
    components, domainName, logging: settings[SETTING_KEYS.CONSOLE_LOGGING] || false };
}

// ----------------------------------------------------------------------------------------------
// @desc Publish pending measurements with their original offsets only if the user enabled logging.
// @param {boolean|string} setting - Console logging preference.
export function enableStartupLogging(setting) {
  setLoggingEnabled(setting);
  for (const message of pendingMarks || []) logIfEnabled(message);
  pendingMarks = null;
}

// ----------------------------------------------------------------------------------------------
// @desc Record a phase name and elapsed time, keeping no request arguments or responses.
// @param {string} phase - Static name of the milestone.
// @param {number} [at] - Epoch milliseconds when the milestone was reached.
export function recordStartup(phase, at = Date.now()) {
  const message = `[dashboard-startup] +${ Math.max(0, at - startedAt) }ms ${ phase }`;
  if (!pendingMarks) logIfEnabled(message);
  else if (pendingMarks.length < MAXIMUM_PENDING_MARKS) pendingMarks.push(message);
}
