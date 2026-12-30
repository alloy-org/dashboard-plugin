import { WIDGET_REGISTRY } from "dashboard/layout-profiles";

export const DASHBOARD_FOCUS = {
  DEFAULT:         'default',
  LAYOUT_CONFIG:   'layoutConfig',
  MEMORY_MEASUREMENT: 'memoryMeasurement',
  SETTINGS_CONFIG: 'settingsConfig',
};

export const ADD_PROVIDER_API_KEY_LABEL = "Add Provider API key";
export const CORS_PROXY = "https://wispy-darkness-7716.amplenote.workers.dev"; // Only proxies whitelisted image generation domain & folder
export const IS_TEST_ENVIRONMENT = typeof process !== "undefined" && process.env?.NODE_ENV === "test";
// [Claude] Task: remove typeof guard so esbuild's define replacement works in browser bundles
// Prompt: "IS_DEV_ENVIRONMENT was false in browser because typeof process guard short-circuited"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
export const IS_DEV_ENVIRONMENT = process.env.NODE_ENV === "development";
// The date esbuild produced the loaded bundle, as YYYY-MM-DD. Both builds define it; a bundle compiled by anything
// that does not (a bare jest run, for example) leaves the define unreplaced, so fall back to an explicit "unknown".
export const BUILD_DATE = process.env.BUILD_DATE || "unknown";
export const MAX_SPACES_ABORT_RESPONSE = 30;
export const DASHBOARD_NOTE_TAG = "plugins/dashboard";
export const DEFAULT_PLANNING_TAG = "planning/quarterly";
export const DEFAULT_RETROSPECTIVE_TAG = "planning/retrospective";
export const PROVIDER_SETTING_KEY_LABELS = {
  anthropic: "Anthropic API Key",
  deepseek: "DeepSeek API Key",
  gemini: "Gemini API Key",
  grok: "Grok API Key",
  openai: "OpenAI API Key",
  // perplexity: "Perplexity API Key",
};

export const PLUGIN_NAME = "amplenote-dashboard";

// -------------------------------------------------------------------------------------
export function settingKeyLabel(providerEm) {
  return PROVIDER_SETTING_KEY_LABELS[providerEm];
}

export const SETTING_KEYS = {
  // JSON map of provider to { failures, keySuffix, successes }: the last few times the saved key failed and succeeded,
  // which decides when a persistently failing key is retired in favor of the plugin LLM license (api-key-health).
  API_KEY_HEALTH: "dashboard_api_key_health",
  BACKGROUND_IMAGE_URL: "Background Image URL",
  BACKGROUND_IMAGE_MODE: "Background Image Mode",
  // JSON { dayKeys, generatedAtSeconds } naming when calendar suggestions were last generated and for which days, so a
  // pass soon after can re-check only the suggestions whose notes changed since (suggestion-staleness).
  CALENDAR_SUGGESTIONS_GENERATED: "calendar_generated_data",
  CONSOLE_LOGGING: "Console logging",
  DASHBOARD_COMPONENTS: "dashboard_elements",
  DEBUG_CONSOLE: "debug_console",
  GOAL_COACH_SEEN_UUIDS: "dashboard_dream-task_seen_uuids",
  // TypeSafe or OpenRouter key for Jev, which rates prospective tasks against projects. A TypeSafe key reaches Jev
  // from a browser through the plugin CORS proxy; an OpenRouter key goes to OpenRouter directly (providers/jev-client).
  JEV_ACCESS_TOKEN: "Jev Access Token",
  LLM_API_KEY_ANTHROPIC: "Anthropic API Key",
  LLM_API_KEY_GEMINI: "Gemini API Key",
  LLM_API_KEY_GROK: "Grok API Key",
  LLM_API_KEY_OPENAI: "OpenAI API Key",
  LLM_PROVIDER_MODEL: "LLM Provider",
  FIRST_INSTALLED_AT: "dashboard_first_installed_at",
  // JSON array of ISO times at which "Generate ideas" runs started, kept for two days (idea-generation-allowance).
  IDEA_GENERATION_RUNS: "dashboard_idea_generation_runs",
  // JSON array of quarter keys whose first Plan Builder Done already started a "Generate ideas" run (first-plan-idea-run).
  FIRST_PLAN_IDEA_RUNS: "dashboard_first_plan_idea_runs",
  RENDER_BREADCRUMB: "dashboard_render_breadcrumb",
  SELECTED_LAYOUT_PROFILE: "dashboard_selected_layout_profile",
  TASK_DOMAINS: "dashboard_task_domains",
  PLANNING_NOTE_TAG: "Tag to apply to planning notes",
  // Minimum Jev match score each project accepted tasks at, by domain and quarter (stack-rank/project-match-scores).
  PROJECT_MATCH_SCORES: "dashboard_project_match_scores",
  PROPOSED_AGENDA_CALENDAR_PROMPT_DISMISSED: "dashboard_calendar_dismissed", // ISO time the user dismissed the Proposed Agenda's "connect a calendar" prompt; once set, the prompt stays hidden.
  PROPOSED_AGENDA_PRIORITY: "dashboard_proposed_agenda_priority",
  PROPOSED_AGENDA_LLM: "dashboard_proposed_agenda_llm",
  QUARTERLY_PLAN_TOGGLES: "dashboard_quarterly_plan_toggles",
  // "true" or "false": whether the Quarter Retrospective's soundtrack is muted. Unset follows the reduced-motion preference.
  // The tag the Quarter Retrospective applies to the notes it writes, chosen on its options screen.
  RETROSPECTIVE_NOTE_TAG: "dashboard_retrospective_note_tag",
  RETROSPECTIVE_SOUNDTRACK_MUTED: "dashboard_retrospective_soundtrack_muted",
};

const API_KEY_FROM_PROVIDER = {
  anthropic: SETTING_KEYS.LLM_API_KEY_ANTHROPIC,
  gemini: SETTING_KEYS.LLM_API_KEY_GEMINI,
  grok: SETTING_KEYS.LLM_API_KEY_GROK,
  openai: SETTING_KEYS.LLM_API_KEY_OPENAI,
}

// Maps SETTING_KEYS.LLM_PROVIDER_MODEL values (Dashboard Settings dropdown) to the provider bucket
// used in API_KEY_FROM_PROVIDER. Must stay aligned with LLM_OPTIONS in dashboard-settings-popup.js
// (e.g. anthropic-sonnet stores the key under the same setting as anthropic).
const DASHBOARD_LLM_VALUE_TO_API_KEY_PROVIDER = {
  none: null,
  openai: 'openai',
  anthropic: 'anthropic',
  'anthropic-sonnet': 'anthropic',
  gemini: 'gemini',
  grok: 'grok',
};

// ----------------------------------------------------------------------------------------------
// @desc Map a dashboard LLM Provider setting value to the API-key bucket id used by apiKeyFromProvider.
// @param {string|null|undefined} providerEm - Raw value from SETTING_KEYS.LLM_PROVIDER_MODEL (dropdown id, e.g. anthropic-sonnet).
// @returns {string|null} - Bucket id e.g. 'anthropic', or null when none/disabled/unknown.
// [Claude claude-opus-4-6] Task: align dashboard LLM dropdown values with apiKeyFromProvider buckets
export function apiKeyBucketFromLlmProvider(providerEm) {
  if (!providerEm || providerEm === 'none') return null;
  if (Object.prototype.hasOwnProperty.call(DASHBOARD_LLM_VALUE_TO_API_KEY_PROVIDER, providerEm)) {
    return DASHBOARD_LLM_VALUE_TO_API_KEY_PROVIDER[providerEm];
  }
  if (API_KEY_FROM_PROVIDER[providerEm]) return providerEm;
  return null;
}

// ---------------------------------------------------------------------------------------------
export function apiKeyFromProvider(providerEm) {
  return API_KEY_FROM_PROVIDER[providerEm] || null;
}

// Key bucket the Dashboard Settings key field uses for Jev. Jev stays out of API_KEY_FROM_PROVIDER because it rates
// tasks but cannot answer the generative prompts the providers in that map serve.
export const JEV_KEY_PROVIDER = "jev";

// ----------------------------------------------------------------------------------------------
// @desc Name the setting that stores the key the Dashboard Settings key field edits for a provider bucket.
// @param {string|null} apiKeyProvider - A generative provider bucket (e.g. "anthropic") or JEV_KEY_PROVIDER.
// @returns {string|null} The setting key, or null for an unknown or empty bucket.
export function apiKeySettingFromKeyProvider(apiKeyProvider) {
  if (apiKeyProvider === JEV_KEY_PROVIDER) return SETTING_KEYS.JEV_ACCESS_TOKEN;
  return apiKeyFromProvider(apiKeyProvider);
}

// ----------------------------------------------------------------------------------------------
// @desc List the LLM provider buckets that currently have a non-empty API key stored in dashboard settings.
//   Used by the in-widget provider chooser to hide providers the user has no key for (unless an Ample Agent
//   Pro fallback, which can run any provider, is available).
// @param {Object} settings - Settings map (e.g. embed pluginSettings() or plugin-side app.settings).
// @returns {Array<string>} Provider bucket ids (e.g. ["anthropic", "openai"]) that have a usable key.
// [Claude claude-opus-4-8 (1M context)] Task: surface which providers have keys so selectors can hide keyless ones
export function configuredProviderEms(settings) {
  return Object.keys(API_KEY_FROM_PROVIDER).filter(providerEm => hasProviderKey(settings, providerEm));
}

// ----------------------------------------------------------------------------------------------
// @desc An installed embed only knows which providers are configured. Host and local development
//   callers have the underlying settings instead.
// @param {object} settings - Host settings or an embed snapshot.
// @param {string} providerEm - Key provider, including Jev.
// @returns {boolean} Whether the provider can use a saved credential.
export function hasProviderKey(settings, providerEm) {
  if (Array.isArray(settings?.configuredKeyProviders)) return settings.configuredKeyProviders.includes(providerEm);
  const value = settings?.[apiKeySettingFromKeyProvider(providerEm)];
  return typeof value === "string" && !!value.trim();
}

// Dev-only env token names esbuild injects in development, used to keep dev/dev-server.js's define
// block in sync. Token VALUES must be read through literal process.env.X accesses (see
// devTokenFromProvider) — esbuild's define only substitutes literal member expressions, not
// process.env[dynamicKey], so a computed lookup would read undefined in the browser bundle.
export const DEV_ENV_TOKEN_VAR_NAMES = ["OPEN_AI_ACCESS_TOKEN", "ANTHROPIC_AI_ACCESS_TOKEN",
  "GROK_AI_ACCESS_TOKEN", "GEMINI_AI_ACCESS_TOKEN", "JEV_ACCESS_TOKEN"];

// ----------------------------------------------------------------------------------------------
// @desc Read the dev-only Jev key from .env, so the dev dashboard can rank project tasks without the key being
//   entered in Dashboard Settings. A TypeSafe key works here because a browser sends it through the CORS proxy.
// @returns {string} Trimmed token, or "" outside development or when unset.
export function devJevAccessToken() {
  if (!IS_DEV_ENVIRONMENT) return "";
  return (process.env.JEV_ACCESS_TOKEN || "").trim();
}

// ----------------------------------------------------------------------------------------------
// @desc Read the dev-only OpenAI key from .env, so a development dashboard can call the Decisions API without the
//   key being entered in Dashboard Settings.
// @returns {string} Trimmed token, or "" outside development or when unset.
export function devOpenAiAccessToken() {
  if (!IS_DEV_ENVIRONMENT) return "";
  return (process.env.OPEN_AI_ACCESS_TOKEN || "").trim();
}

// ----------------------------------------------------------------------------------------------
// @desc Read the dev token for a single provider bucket via a literal process.env access (so esbuild's
//   define substitution applies in the browser bundle). Returns "" when unset.
// @param {string} provider - Provider bucket id (openai/anthropic/grok/gemini).
// @returns {string} Trimmed token, or "" when not provided.
// [Claude claude-opus-4-8 (1M context)] Task: read each dev token via a literal env access
// Prompt: "GROK_AI_ACCESS_TOKEN not surfacing suggestions in dev"
function devTokenFromProvider(provider) {
  switch (provider) {
    case "openai": return (process.env.OPEN_AI_ACCESS_TOKEN || "").trim();
    case "anthropic": return (process.env.ANTHROPIC_AI_ACCESS_TOKEN || "").trim();
    case "grok": return (process.env.GROK_AI_ACCESS_TOKEN || "").trim();
    case "gemini": return (process.env.GEMINI_AI_ACCESS_TOKEN || "").trim();
    default: return "";
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Whether any dev LLM token is present (development only). Lets UI gate "is a provider configured"
//   on the dev token regardless of which provider's token it is.
// @returns {boolean}
// [Claude claude-opus-4-8 (1M context)] Task: detect any dev token so Goal Coach doesn't short-circuit to no-config
// Prompt: "dev environment isn't showing suggestions in spite of having GROK_AI_ACCESS_TOKEN present"
export function devTokenPresent() {
  if (!IS_DEV_ENVIRONMENT) return false;
  return ["openai", "anthropic", "grok", "gemini"].some(provider => !!devTokenFromProvider(provider));
}

// ----------------------------------------------------------------------------------------------
// @desc Resolve a dev-only LLM override from the first available process.env token, independent of the
//   dashboard's selected provider. Preference order: openai, anthropic, grok, gemini. Returns null
//   outside development or when no token is present.
// @param {Object} providerDefaultModel - Map of provider bucket → default model id (PROVIDER_DEFAULT_MODEL).
// @returns {{ provider: string, model: string, apiKey: string }|null} Override, or null when unavailable.
// [Claude claude-opus-4-8 (1M context)] Task: generalize dev token override beyond OpenAI to all providers
// Prompt: "dev environment isn't showing suggestions in spite of having GROK_AI_ACCESS_TOKEN present"
export function devLlmOverride(providerDefaultModel) {
  if (!IS_DEV_ENVIRONMENT) return null;
  for (const provider of ["openai", "anthropic", "grok", "gemini"]) {
    const apiKey = devTokenFromProvider(provider);
    const model = providerDefaultModel[provider] || null;
    if (apiKey && model) return { provider, model, apiKey };
  }
  return null;
}

// [Claude] Task: centralize widget config key derivation so callers use a constant instead of a template string
// Prompt: "Ensure that any call to app.setSetting uses a member of the SETTING_KEYS object"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
export function widgetConfigKey(widgetId) {
  return `dashboard_${widgetId}_config`;
}

// ------------------------------------------------------------------------------------------
// @desc Parse a widget's JSON config from a settings map, tolerating string or pre-parsed input.
// @param {Object} settings - Settings map (e.g. embed pluginSettings() or plugin-side app.settings).
// @param {string} widgetId - Widget id whose config key should be read.
// @returns {Array} Parsed config array, or [] when missing/unparseable.
export function parseWidgetConfig(settings, widgetId) {
  const raw = settings?.[widgetConfigKey(widgetId)];
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try { return JSON.parse(raw); } catch { return []; }
}

export const BACKGROUND_MODE_OPTIONS = [
  { value: 'cover',     label: 'Cover (fill entire background)' },
  { value: 'contain',   label: 'Contain (fit without cropping)' },
  { value: 'repeat',    label: 'Repeat (tile the image)' },
  { value: 'repeat-x',  label: 'Repeat horizontally' },
  { value: 'repeat-y',  label: 'Repeat vertically' },
  { value: 'no-repeat', label: 'No repeat (single centered image)' },
];

// Backward-compatible aliases — prefer SETTING_KEYS members in new code
export const DASHBOARD_COMPONENTS = SETTING_KEYS.DASHBOARD_COMPONENTS;

// How long before the cached task domain list is considered stale (24 hours)
export const TASK_DOMAIN_STALE_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------------------
// @desc The registry icon for a widget. Returns null for an id absent from the registry (a popup or
//   test-only widget) so callers such as WidgetWrapper can fall back rather than throw.
// [Claude claude-opus-5 (1M context)] Task: tolerate an unregistered widgetId now that WidgetWrapper
//   resolves its own icon from the registry
export function widgetIconFromId(widgetId) {
  return widgetDataFromId(widgetId)?.icon || null;
}

// ---------------------------------------------------------------------------------------
export function widgetTitleFromId(widgetId) {
  const entry = WIDGET_REGISTRY.find(w => w.widgetId === widgetId);
  return entry?.visibleTitle || entry?.name || widgetId;
}

// ---------------------------------------------------------------------------------------
// @desc The fixed tagline a widget shows beneath its title, for the widgets whose subtitle never
//   changes. Widgets with a subtitle that varies (a date, a chosen note name) pass their own.
// @returns {string|null} The registry's visibleSubtitle, or null when the widget has none.
// [Claude claude-opus-5 (1M context)] Task: registry source of truth for static widget subtitles
export function widgetSubtitleFromId(widgetId) {
  return widgetDataFromId(widgetId)?.visibleSubtitle || null;
}

// ---------------------------------------------------------------------------------------
export function widgetDataFromId(widgetId) {
  return WIDGET_REGISTRY.find(w => w.widgetId === widgetId) || null;
}

// Default dashboard layout derived from the registry. Consumers should prefer
// looking up sizes via WIDGET_REGISTRY directly; this export exists for
// backwards-compatible initialisation in dashboard-init-service and renderActiveComponents.
// Widgets marked debugOnly are intentionally excluded from all default layouts.
export const DEFAULT_DASHBOARD_COMPONENTS = WIDGET_REGISTRY.filter(w => !w.debugOnly).map(w => ({
  widgetId: w.widgetId,
  gridWidthSize: w.defaultGridWidthSize,
  gridHeightSize: 1,
  settings: {},
}));
