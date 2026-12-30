// Supply the embed with local configuration in one small response. Widgets request their data after mounting.
import { configuredProviderEms, DEFAULT_DASHBOARD_COMPONENTS, hasProviderKey, JEV_KEY_PROVIDER, SETTING_KEYS, widgetConfigKey } from "constants/settings";
import { dashboardLayout } from "dashboard-startup";
import { cachedTaskDomains } from "task-domain-service";
import { logIfEnabled } from "util/log";

// How long the background settings check waits for app.context.refreshSettings before using the settings it already has.
const SETTINGS_REFRESH_TIMEOUT_MS = 3000;
// Widgets whose config the init payload carries, parsed from each widget's JSON setting.
const WIDGET_CONFIG_IDS = ["victory-value", "calendar", "quotes", "mood", "note-peek", "recent-notes"];
// Plain string settings the init payload carries, with the value used when unset.
const STRING_SETTING_DEFAULTS = { [SETTING_KEYS.BACKGROUND_IMAGE_MODE]: 'cover', [SETTING_KEYS.BACKGROUND_IMAGE_URL]: '',
  [SETTING_KEYS.CONSOLE_LOGGING]: '', [SETTING_KEYS.DEBUG_CONSOLE]: '',
  [SETTING_KEYS.LLM_PROVIDER_MODEL]: '', [SETTING_KEYS.PROPOSED_AGENDA_CALENDAR_PROMPT_DISMISSED]: '',
  [SETTING_KEYS.PROPOSED_AGENDA_LLM]: '', [SETTING_KEYS.PROPOSED_AGENDA_PRIORITY]: '', [SETTING_KEYS.SELECTED_LAYOUT_PROFILE]: '' };

// ----------------------------------------------------------------------------------------------
// @desc Return only saved settings, identity, and the last known domain. No host reads or writes block this call.
// @param {object} app - Plugin-side app with the real settings and context.
// @returns {object} Dashboard configuration and flags for deferred cache repair and domain discovery.
export function fetchDashboardData(app) {
  const raw = app.settings || {};
  const configuredKeyProviders = configuredProviderEms(raw);
  if (hasProviderKey(raw, JEV_KEY_PROVIDER)) configuredKeyProviders.push(JEV_KEY_PROVIDER);
  const settings = { configuredKeyProviders };
  for (const widgetId of WIDGET_CONFIG_IDS) {
    const key = widgetConfigKey(widgetId);
    try {
      settings[key] = raw[key] ? JSON.parse(raw[key]) : null;
    } catch {
      settings[key] = null;
    }
  }
  for (const [key, fallback] of Object.entries(STRING_SETTING_DEFAULTS)) settings[key] = raw[key] || fallback;
  for (const key of [SETTING_KEYS.TASK_DOMAINS, SETTING_KEYS.QUARTERLY_PLAN_TOGGLES, SETTING_KEYS.PROJECT_MATCH_SCORES]) {
    settings[key] = raw[key] || "{}";
  }
  const layout = dashboardLayout(raw);
  settings[SETTING_KEYS.DASHBOARD_COMPONENTS] = layout;
  const { domains, needsDomainRefresh, selectedDomainUuid } = cachedTaskDomains(raw[SETTING_KEYS.TASK_DOMAINS]);
  const noteUUID = app.context?.noteUUID || null;
  return { activeTaskDomain: selectedDomainUuid, context: { noteUUID, pluginUUID: app.context?.pluginUUID || null },
    currentDate: new Date().toISOString(), needsDomainRefresh, needsLayoutRepair: layout === DEFAULT_DASHBOARD_COMPONENTS,
    pluginNoteUUID: noteUUID, settings, taskDomains: domains };
}

// ----------------------------------------------------------------------------------------------
// @desc Refresh only the two synchronized planning preferences, leaving all other settings untouched.
// @param {object} app - Host plugin app.
// @returns {Promise<object>} Serialized match thresholds and quarterly plan choices.
export async function refreshDashboardSettings(app) {
  const latest = await _refreshedSettings(app);
  const scores = SETTING_KEYS.PROJECT_MATCH_SCORES;
  const toggles = SETTING_KEYS.QUARTERLY_PLAN_TOGGLES;
  return { [scores]: latest[scores] ?? app.settings?.[scores] ?? "{}", [toggles]: latest[toggles] ?? app.settings?.[toggles] ?? "{}" };
}

// ----------------------------------------------------------------------------------------------
// @desc Ask Amplenote for the latest plugin settings, falling back to the possibly stale app.settings when the host
//   lacks app.context.refreshSettings, the request fails, or it takes longer than SETTINGS_REFRESH_TIMEOUT_MS.
// @returns {Promise<Object>} Settings keyed by setting name
async function _refreshedSettings(app) {
  if (typeof app.context?.refreshSettings !== "function") return app.settings || {};
  let timeoutId = null;
  const timeout = new Promise(resolve => { timeoutId = setTimeout(() => resolve(null), SETTINGS_REFRESH_TIMEOUT_MS); });
  try {
    const latestSettings = await Promise.race([app.context.refreshSettings(), timeout]);
    return latestSettings || app.settings || {};
  } catch (error) {
    logIfEnabled('[fetchDashboardData] refreshSettings failed:', error);
    return app.settings || {};
  } finally {
    clearTimeout(timeoutId);
  }
}
