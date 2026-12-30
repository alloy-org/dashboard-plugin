/**
 * [Claude-authored file]
 * Created: 2026-02-17 | Model: claude-sonnet-4-5-20250929
 * Task: Amplenote dashboard plugin entry point
 * Prompt summary: "build an Amplenote plugin with embed rendering and action dispatch"
 */
import { buildEmbedHTML } from "./embed-html"
import { buildIdeaRunProgressHTML, ideaRunProgressRunId } from "./idea-run-progress-embed"
import { readIdeaRunProgress, updateIdeaRunProgress } from "./idea-run-progress-relay"
import { buildSuggestionRerollHTML, rememberedSuggestionRerollChoice, rememberSuggestionRerollChoice, suggestionRerollValue } from "./suggestion-reroll-embed"
import { classicThemeStyles } from "classic-theme-styles"
import { SETTING_KEYS, widgetConfigKey } from "constants/settings"
import { fetchDashboardData, refreshDashboardSettings } from "dashboard-init-service"
import { dashboardPreview } from "dashboard-startup"
import { suggestScheduledTasksFromDashboard } from "dashboard/proposed-agenda/proposed-agenda-suggest-action"
import { plainDecisionModelResponse, plainLlmResponse } from "providers/amplenote-llm-response"
import { configureProviderKey, licenseRequest, providerProgress, requestProvider } from "providers/provider-host"
import { boundedNoteContent } from "util/bounded-note-content"
import { logIfEnabled, setLoggingEnabled } from "util/log"
import { snapHostAction } from "util/plausible-host"

// Only methods used by installed dashboard widgets are exposed. Custom actions have separate handlers.
const DASHBOARD_METHODS = new Set([
  "addNoteTag", "addTaskDomainNote", "alert", "createNote", "deleteNote", "filterNotes", "findNote",
  "getCompletedTasks", "getCurrentPerson", "getExternalCalendarEvents", "getMoodRatings", "getNoteContent",
  "getNoteOpenCounts", "getNoteSections", "getNoteTasks", "getPeople", "getTask", "getTaskDomainTasks",
  "getTaskDomains", "htmlFromContent", "insertNoteContent", "insertTask", "navigate", "prompt", "recordMoodRating",
  "removeNoteTag", "replaceNoteContent", "searchNotes", "setNoteName", "updateMoodRating", "updateTask",
]);

// Generic settings writes must not change credentials or their failure history.
const DASHBOARD_SETTINGS = new Set([
  SETTING_KEYS.BACKGROUND_IMAGE_MODE, SETTING_KEYS.BACKGROUND_IMAGE_URL,
  SETTING_KEYS.CALENDAR_SUGGESTIONS_GENERATED, SETTING_KEYS.DASHBOARD_COMPONENTS, SETTING_KEYS.FIRST_PLAN_IDEA_RUNS,
  SETTING_KEYS.GOAL_COACH_SEEN_UUIDS, SETTING_KEYS.IDEA_GENERATION_RUNS, SETTING_KEYS.LLM_PROVIDER_MODEL,
  SETTING_KEYS.PROJECT_MATCH_SCORES, SETTING_KEYS.PROPOSED_AGENDA_CALENDAR_PROMPT_DISMISSED,
  SETTING_KEYS.PROPOSED_AGENDA_LLM, SETTING_KEYS.PROPOSED_AGENDA_PRIORITY,
  SETTING_KEYS.QUARTERLY_PLAN_TOGGLES, SETTING_KEYS.RENDER_BREADCRUMB, SETTING_KEYS.RETROSPECTIVE_NOTE_TAG,
  SETTING_KEYS.RETROSPECTIVE_SOUNDTRACK_MUTED, SETTING_KEYS.SELECTED_LAYOUT_PROFILE, SETTING_KEYS.TASK_DOMAINS,
  ...[ "calendar", "mood", "note-peek", "quotes", "recent-notes", "victory-value" ].map(widgetConfigKey),
]);

// The message app.callLLM and app.callDecisionModel reject with when the account has no plugin LLM license and the
// call carried no userApiKey.
const MISSING_LLM_LICENSE_PATTERN = /requires a plugin license or a userApiKey option/;

// ----------------------------------------------------------------------------------------------
// @desc Whole seconds elapsed since a start timestamp, for reporting how long a host action ran.
// @param {number} startedAtMs - Epoch milliseconds captured when the action began.
// @returns {number} Elapsed time in seconds, rounded to the nearest second.
function _durationSecondsSince(startedAtMs) {
  return Math.round((Date.now() - startedAtMs) / 1000);
}

// [Claude] Task: plugin object with appOption, renderEmbed, and onEmbedCall dispatch
// Prompt: "build an Amplenote plugin with embed rendering and action dispatch"
// Date: 2026-02-17 | Model: claude-sonnet-4-5-20250929
const plugin = {
  // --------------------------------------------------------------------------------------
  // Constants
  // --------------------------------------------------------------------------------------
  constants: {},

  // --------------------------------------------------------------------------------------
  // App Options — Quick Open menu entries
  // --------------------------------------------------------------------------------------
  appOption: {
    "Open Dashboard": async function(app) {
      await app.openSidebarEmbed(1.5);
    },
    "Open Dashboard (Full)": async function(app) {
      await app.openEmbed();
    }
  },

  // --------------------------------------------------------------------------------------
  // Embed Rendering
  // --------------------------------------------------------------------------------------
  // ------------------------------------------------------------------------------------------
  // @desc Render the dashboard with host theme colors, reporting failures through the embed error screen. A prompt
  //   opened for a "Generate ideas" run, whose embed input names the run, renders that run's progress page instead, and
  //   one opened to re-roll calendar suggestions renders the re-roll choices.
  // @param {object} app - Amplenote host interface.
  // @param {...*} renderArgs - The embed's arguments; a progress window's carry { runId, view: "ideaRunProgress" }, and
  //   a re-roll prompt's { focusKey, projectUuids, projects, promptToken, sourceKey, view: "suggestionReroll" }. A re-roll
  //   prompt shows the choice its embed last sent, when the plugin remembers one for that prompt.
  // @returns {Promise<string>} Self-contained dashboard or progress page HTML.
  async renderEmbed(app, ...renderArgs) {
    console.debug("Rendering Dashboard plugin embed");

    try {
      const startedAt = Date.now();
      const hostTheme = await readHostTheme(app);
      const themeReadyAt = Date.now();
      const progressRunId = ideaRunProgressRunId(renderArgs);
      if (progressRunId) return buildIdeaRunProgressHTML({ hostTheme, runId: progressRunId });
      const rerollValue = suggestionRerollValue(renderArgs);
      const rememberedValue = rememberedSuggestionRerollChoice(rerollValue?.promptToken);
      if (rerollValue) return buildSuggestionRerollHTML({ hostTheme, value: { ...rerollValue, ...rememberedValue } });
      return buildEmbedHTML({ ...hostTheme, preview: { ...dashboardPreview(app.settings), startedAt, themeReadyAt } });
    } catch (error) {
      console.error("Dashboard renderEmbed error:", error);
      return `<div style="padding:20px;color:red;">Dashboard failed to load: ${error.message}</div>`;
    }
  },

  // --------------------------------------------------------------------------------------
  // Calendar Suggestions
  // --------------------------------------------------------------------------------------
  // ------------------------------------------------------------------------------------------
  // @desc Generate calendar suggestions through Proposed Agenda, degrading failures to an empty result.
  // @param {object} app - Amplenote app interface.
  // @param {object} params - { endAt, schedulableTasks, scheduledTasks, startAt, taskDomain } from the host;
  //   endAt/startAt are unix seconds bounding the calendar view.
  // @returns {Promise<Array<object>>} Suggestions as { endAt, explanation, startAt, taskUUID|task }.
  async suggestScheduledTasks(app, params) {
    setLoggingEnabled(app.settings?.[SETTING_KEYS.CONSOLE_LOGGING]);
    logIfEnabled("[Dashboard] suggestScheduledTasks requested", {
      endAt: params?.endAt ?? null,
      schedulableTaskCount: params?.schedulableTasks?.length || 0,
      scheduledTaskCount: params?.scheduledTasks?.length || 0,
      startAt: params?.startAt ?? null,
      taskDomain: params?.taskDomain ?? null,
    });
    const startedAtMs = Date.now();
    try {
      const suggestions = await suggestScheduledTasksFromDashboard(app, params);
      logIfEnabled("[Dashboard] suggestScheduledTasks returning", { count: suggestions?.length || 0,
        durationSeconds: _durationSecondsSince(startedAtMs) });
      await snapHostAction("suggestScheduledTasks", { count: suggestions?.length || 0, durationSeconds: _durationSecondsSince(startedAtMs), outcome: "success" });
      return suggestions;
    } catch (error) {
      logIfEnabled("suggestScheduledTasks failed:", error);
      console.error("Dashboard suggestScheduledTasks error:", error);
      await snapHostAction("suggestScheduledTasks", { durationSeconds: _durationSecondsSince(startedAtMs), outcome: "error" });
      return [];
    }
  },

  // --------------------------------------------------------------------------------------
  // Embed Communication Bridge
  // --------------------------------------------------------------------------------------
  // ----------------------------------------------------------------------------------------------
  // @desc Dispatch dashboard actions, bridge the current plugin's update check, and restrict host API access to dashboard operations.
  // @param {object} app - Amplenote app interface.
  // @param {string} actionType - API method name or custom action identifier.
  // @param {...*} args - Positional arguments from the embed call.
  // @returns {Promise<*>} Action result or an embedCallFailed envelope for reliable mobile error handling.
  async onEmbedCall(app, actionType, ...args) {
    try {
      setLoggingEnabled(app.settings?.[SETTING_KEYS.CONSOLE_LOGGING]);
      switch (actionType) {
        // Both return class instances whose documented properties are getters, which the bridge would drop.
        case "callDecisionModel":
          return plainDecisionModelResponse(await app.callDecisionModel(licenseRequest(actionType, args[0])));
        case "callLLM":
          return plainLlmResponse(await app.callLLM(licenseRequest(actionType, args[0])));
        // Evidence readers ask for a note this way so one too long to process is dropped before the bridge relays it.
        case "boundedNoteContent":
          return await boundedNoteContent(app, args[0], args[1]);
        case "attachNoteMedia":
          const noteHandle = { uuid: app.context.noteUUID };
          logIfEnabled(`[plugin] attachNoteMedia called — uploading to plugin note ${noteHandle.uuid}`);
          const result = await app.attachNoteMedia(noteHandle, args[1]);
          logIfEnabled(`[plugin] attachNoteMedia result:`, result ? '(URL received)' : '(no URL)');
          return result;
        case "checkForUpdates":
          if (typeof app.context?.checkForUpdates !== "function") return false;
          return await app.context.checkForUpdates();
        case "configure":
          return await this._handleConfigure(app, args[0]);
        case "configureProviderKey":
          return await configureProviderKey(app, args[0]);
        case "providerProgress":
          return providerProgress(app, args[0]);
        case "requestProvider":
          return await requestProvider(app, args[0], args[1], args[2]);
        case "setSetting":
          if (!DASHBOARD_SETTINGS.has(args[0])) return null;
          await app.setSetting(args[0], args[1]);
          return true;
        case "getDashboardTheme":
          return await readHostTheme(app);
        case "init": {
          const startedAt = Date.now();
          const payload = fetchDashboardData(app);
          return { ...payload, hostMilliseconds: Date.now() - startedAt };
        }
        // The Dashboard pushes each "Generate ideas" snapshot here, and the run's progress window polls for it.
        case "ideaRunProgressRead":
          return readIdeaRunProgress(args[0]);
        case "ideaRunProgressUpdate":
          return updateIdeaRunProgress(args[0]);
        case "refreshDashboardSettings":
          return await refreshDashboardSettings(app);
        // The embed's note writer asks for this before a background pass reads its notes; see dashboard-note-writer.
        case "refreshNotesList":
          if (typeof app.context?.refreshNotesList !== "function") return false;
          return await app.context.refreshNotesList();
        // The re-roll prompt's embed sends its choice after every change. The plugin remembers it for the prompt that is
        // waiting on it, and stores it as the embed's arguments, which are what the prompt resolves with.
        case "suggestionRerollChoice": {
          const remembered = rememberSuggestionRerollChoice(args[0]);
          if (typeof app.context?.updateEmbedArgs !== "function") return remembered;
          await app.context.updateEmbedArgs(args[0]);
          return true;
        }
        default:
          if (DASHBOARD_METHODS.has(actionType) && typeof app[actionType] === "function") {
            return await app[actionType](...args);
          }
          return null;
      }
    } catch (error) {
      // Mobile hosts do not reliably reject callAmplenotePlugin when onEmbedCall throws, which is what leaves the
      // embed stuck on its loading spinner. Always resolve with an error envelope instead: `error` drives the
      // dashboard's error banner, `embedCallFailed` lets the embed tell a genuine bridge failure apart from a service
      // result that merely happens to carry an `error` key, and `errorStack` ferries the plugin-side frames across the
      // bridge — the embed cannot reconstruct them, and without them every bridge failure groups under one Sentry
      // stack. Falling back to String(error) keeps non-Error throws readable.
      // A call refused for want of a plugin LLM license is an expected answer for an unlicensed account, not a fault,
      // so its message is logged without the stack.
      if (MISSING_LLM_LICENSE_PATTERN.test(error?.message || "")) {
        logIfEnabled(`onEmbedCall declined (${ actionType }): ${ error.message }`);
      } else {
        logIfEnabled(`onEmbedCall error (${ actionType }):`, error);
      }
      return { embedCallFailed: true, error: error?.message || String(error) || `onEmbedCall(${ actionType }) failed`,
        errorAction: actionType, errorStack: error?.stack || null };
    }
  },

  // --------------------------------------------------------------------------------------
  // Private Methods
  // --------------------------------------------------------------------------------------
  async _handleConfigure(app, widgetId) {
    const configs = {
      "victory-value": {
        title: "Configure Victory Value",
        inputs: [
          { label: "Time range", type: "radio", options: [
              { label: "This week", value: "week" },
              { label: "This month", value: "month" },
              { label: "Last 30 days", value: "30days" }
            ]},
          { label: "Show mood overlay", type: "checkbox", value: true }
        ]
      },
      "calendar": {
        title: "Configure Calendar",
        inputs: [
          { label: "Week starts on", type: "radio", options: [
              { label: "Sunday", value: "0" },
              { label: "Monday", value: "1" }
            ]}
        ]
      },
      "quotes": {
        title: "Configure Quotes",
        inputs: [
          { label: "Quote style", type: "radio", options: [
              { label: "Motivational", value: "motivational" },
              { label: "Philosophical", value: "philosophical" },
              { label: "From quarterly goals", value: "goals" }
            ]}
        ]
      }
    };

    if (!Object.prototype.hasOwnProperty.call(configs, widgetId)) return null;
    const config = configs[widgetId];

    const result = await app.prompt(config.title, { inputs: config.inputs });
    if (!result) return null;

    await app.setSetting(widgetConfigKey(widgetId), JSON.stringify(
      Array.isArray(result) ? result : [result]
    ));
    return result;
  }
};

// ------------------------------------------------------------------------------------------
// @desc Read the host's current theme CSS and explicit light/dark mode, substituting the bundled classic palette
//   when the host predates getStyleProperties or a release has shipped without it.
// @param {object} app - Amplenote host interface.
// @returns {Promise<object>} Theme CSS and light/dark mode.
async function readHostTheme(app) {
  const lightDarkMode = app.context?.lightDarkMode;
  if (typeof app.context?.getStyleProperties !== "function") {
    return { lightDarkMode, styleProperties: classicThemeFallback(lightDarkMode) };
  }
  const styleProperties = await app.context.getStyleProperties();
  return { lightDarkMode, styleProperties };
}

// ------------------------------------------------------------------------------------------
// @desc Choose the bundled classic palette for a host that cannot supply its own theme CSS.
// @param {string} lightDarkMode - Host mode; anything other than "light" or "dark" leaves the choice to the device.
// @returns {string} Root-scoped classic custom properties. Without an explicit mode the embed carries no data-theme
//   attribute, so the dark palette is applied under the system preference, matching how theme-dark.scss decides.
function classicThemeFallback(lightDarkMode) {
  if (lightDarkMode === "dark" || lightDarkMode === "light") return classicThemeStyles[lightDarkMode];
  return `${ classicThemeStyles.light }@media (prefers-color-scheme: dark){${ classicThemeStyles.dark }}`;
}

export default plugin;
