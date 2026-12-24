/**
 * [Claude-authored file]
 * Created: 2026-03-14 | Model: claude-4.6-opus-high-thinking
 * Task: Browser-side dev app — full simulation of Amplenote plugin app interface
 * Prompt summary: "dev app simulates all app functions, reducing or eliminating callPlugin"
 */

import { noteHandleMatchesGroups, sampleNoteContentFromUUID, SAMPLE_NOTE_HANDLES, SAMPLE_PEOPLE,
  withAsyncIterator } from "./dev-sample-notes.js";
import { quarterMonthNames } from "constants/quarters";
import { buildIdeaRunProgressHTML, ideaRunProgressRunId } from "idea-run-progress-embed";
import { readIdeaRunProgress, updateIdeaRunProgress } from "idea-run-progress-relay";
import { buildSuggestionRerollHTML, rememberedSuggestionRerollChoice, rememberSuggestionRerollChoice,
  suggestionRerollValue } from "suggestion-reroll-embed";
import { amplenoteMarkdownRenderBlock } from "util/amplenote-markdown-render";
import { devCallDecisionModel, devCallLlm } from "util/dev-amplenote-llm";
import { seedDevTagSuggestions } from "util/dev-suggested-actions-seed";
import { millisFromDateInput } from "util/date-utility";
import { evaluateDebugExpression } from "util/debug-evaluate";
import { logIfEnabled } from "util/log";
import { taskSummaryFromTasks } from "util/task-victory-summary";

const CONSOLE_LOGGING_KEY = "Console logging";
// Height of a prompt's embed frame. The host sizes its own; this fits the "Generate ideas" progress page, and a taller
// page such as the re-roll choices grows the frame to fit, up to PROMPT_EMBED_MAXIMUM_VIEWPORT_SHARE of the window.
const PROMPT_EMBED_HEIGHT_PIXELS = 380;
const PROMPT_EMBED_MAXIMUM_VIEWPORT_SHARE = 0.75;
const NOTE_SORT_ORDERS = new Set(["changed", "created", "opened", "relevance", "title", "updated"]);
function _widgetConfigKey(widgetId) { return `dashboard_${widgetId}_config`; }

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function _resolveUUID(noteHandle) {
  return typeof noteHandle === "string" ? noteHandle : noteHandle?.uuid;
}

function _parseHeadingsFromMarkdown(content) {
  const matches = content.match(/^(#{1,6})\s+(.+)$/gm) || [];
  return matches.map((line, i) => ({
    heading: {
      text: line.replace(/^#{1,6}\s+/, '').trim(),
      level: (line.match(/^#+/) || [''])[0].length,
    },
    index: i,
  }));
}

// [OpenAI gpt-5.4] Task: guarantee explicit task score values throughout the browser dev app
// Prompt: "Ensure that all tasks in the dev app have a defined score value"
function _tasksWithDefinedScore(tasks) {
  return (tasks || []).map(task => ({
    ...task,
    score: task?.score ?? task?.victoryValue ?? 0,
  }));
}

// ----------------------------------------------------------------------------------------------
// @desc Forward task operations, distinguishing stale server routes and invalid HTTP responses from note parsing failures.
// @param {string} action - Supported task operation.
// @param {Array} args - Positional Amplenote API arguments.
// @returns {Promise<*>} Operation result.
async function _callTaskApi(action, args) {
  const response = await fetch("/api/note-tasks", { body: JSON.stringify({ action, args }),
    headers: { "Content-Type": "application/json" }, method: "POST" });
  if (response.status === 404) throw new Error("The development task endpoint is unavailable. Restart npm run dev, then try again.");
  let data;
  try { data = await response.json(); }
  catch {
    throw new Error(`The development task endpoint returned an invalid response (HTTP ${ response.status }). `
      + "Restart npm run dev, then try again.");
  }
  if (!response.ok || data.error) throw new Error(data.error || "Development task operation failed");
  return data.result;
}

// ----------------------------------------------------------------------------------------------
// @desc Ask the dev server for note files carrying a tag or named by a query, so notes the client created through
//   createNote are discoverable the way the live filterNotes finds them.
// @param {object} options - { group, query, tag, taskDomainUUID } forwarded as query parameters. A query matches a note's full title.
// @param {string} sortOrder - Optional server-side note ordering.
// @returns {Promise<Array>} Note handles, empty when the dev server is unavailable.
async function _filterNoteFiles({ group, query, tag, taskDomainUUID }, sortOrder = "") {
  const params = new URLSearchParams();
  if (sortOrder) params.set("sortOrder", sortOrder);
  if (tag) params.set("tag", tag);
  if (taskDomainUUID) params.set("taskDomainUUID", taskDomainUUID);
  if (query) params.set("query", query);
  if (group) params.set("group", group);
  try {
    const res = await fetch(`/api/note-filter?${ params.toString() }`);
    const handles = await res.json();
    return Array.isArray(handles) ? handles : [];
  } catch {
    return [];
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Add the note files titled exactly as a filterNotes query to the sample handles that matched it, leaving out
//   any file whose UUID a sample already carries.
// @param {Array<object>} sampleHandles - Sample note handles that matched the query.
// @param {object} options - { group, query } from the filterNotes call.
// @returns {Promise<Array<object>>} Sample handles followed by the matching note files.
async function _withNoteFilesNamed(sampleHandles, { group, query }) {
  const fileHandles = await _filterNoteFiles({ group, query });
  const sampleUuids = new Set(sampleHandles.map(handle => handle.uuid));
  const unseenFileHandles = fileHandles.filter(handle => !sampleUuids.has(handle.uuid));
  const combinedHandles = sampleHandles.concat(unseenFileHandles);
  return combinedHandles;
}

// ---------------------------------------------------------------------------
// @desc Style one dev-prompt form control so it reads as part of a dashboard dialog rather than as a
//   raw browser default, matching the border, radius, and type scale the dashboard's own popups use.
// @param {HTMLElement} field - A select, input, or textarea inside the dev prompt modal.
// @returns {void}
// [Claude claude-opus-5 (1M context)] Task: give the dev prompt's fields the dashboard's dialog styling
// Prompt: "these buttons would be styled in a familiar way with other dialogs in the Dashboard"
function _stylePromptField(field) {
  field.style.background = "var(--dashboard-color-bg-card, #ffffff)";
  field.style.border = "1px solid var(--dashboard-color-border, #d8dde6)";
  field.style.borderRadius = "6px";
  field.style.color = "var(--dashboard-color-text, #1f2933)";
  field.style.fontFamily = "inherit";
  field.style.fontSize = "0.85rem";
  field.style.padding = "6px 8px";
  field.style.width = "100%";
}

// ----------------------------------------------------------------------------------------------
// @desc Dev counterpart of the plugin's renderEmbed for an embed opened inside a prompt: the "Generate ideas" progress
//   page when the input's value names a run, the calendar re-roll choices when it is a re-roll value, otherwise a note
//   that dev cannot draw that embed.
// @param {*} embedValue - The embed input's value, as the host would pass it to renderEmbed.
// @param {object} hostTheme - { lightDarkMode, styleProperties } from getDashboardTheme.
// @returns {string} A complete HTML document.
function _promptEmbedHTML(embedValue, hostTheme) {
  const progressRunId = ideaRunProgressRunId([embedValue]);
  if (progressRunId) return buildIdeaRunProgressHTML({ hostTheme, runId: progressRunId });
  const rerollValue = suggestionRerollValue([embedValue]);
  const rememberedValue = rememberedSuggestionRerollChoice(rerollValue?.promptToken);
  if (rerollValue) return buildSuggestionRerollHTML({ hostTheme, value: { ...rerollValue, ...rememberedValue } });
  return "<!DOCTYPE html><html><body style=\"font: 13px sans-serif; color: #777;\">The dev app has no page for this embed.</body></html>";
}

// ----------------------------------------------------------------------------------------------
// @desc Give an embed page the window.callAmplenotePlugin the host injects, answering each call from the dev app the
//   way the plugin's onEmbedCall would. The frame is same-origin (srcdoc), so the bridge reaches the parent's app.
// @param {string} embedHTML - The page from _promptEmbedHTML.
// @returns {string} The page with the bridge script at the start of its head.
function _withDevEmbedBridge(embedHTML) {
  const bridgeScript = "<script>window.callAmplenotePlugin = function () { return window.parent.__devCallAmplenotePlugin.apply(null, arguments); };</script>";
  if (/<head>/i.test(embedHTML)) return embedHTML.replace(/<head>/i, `<head>${ bridgeScript }`);
  return `${ bridgeScript }${ embedHTML }`;
}

// ----------------------------------------------------------------------------------------------
// @desc Build the prompt line for an "embed" input: a full-width frame showing the page the plugin would render for
//   the input's value. The frame fills once the dev theme is read, and grows to fit a page taller than its default
//   height; the input contributes null to the prompt's result.
// @param {object} input - { type: "embed", value }.
// @returns {object} { focusTarget, getValue, line } like the other prompt lines.
function _buildPromptEmbedLine(input) {
  const line = document.createElement("div");
  line.dataset.devPromptEmbed = "true";
  const frame = document.createElement("iframe");
  frame.style.border = "0";
  frame.style.height = `${ PROMPT_EMBED_HEIGHT_PIXELS }px`;
  frame.style.width = "100%";
  frame.addEventListener("load", () => {
    const contentHeight = frame.contentDocument?.body?.scrollHeight || 0;
    const maximumHeight = Math.floor(window.innerHeight * PROMPT_EMBED_MAXIMUM_VIEWPORT_SHARE);
    frame.style.height = `${ Math.min(Math.max(contentHeight, PROMPT_EMBED_HEIGHT_PIXELS), maximumHeight) }px`;
  });
  line.appendChild(frame);
  const app = createBrowserDevApp();
  window.__devCallAmplenotePlugin = (actionType, ...args) => Promise.resolve().then(() => app[actionType](...args));
  Promise.resolve().then(() => app.getDashboardTheme()).catch(() => ({})).then(hostTheme => {
    frame.srcdoc = _withDevEmbedBridge(_promptEmbedHTML(input?.value, hostTheme || {}));
  });
  return { focusTarget: null, getValue: () => null, line };
}

// [Claude gpt-5.3-codex] Task: convert Amplenote prompt input descriptors into one-line HTML form controls
// Prompt: "Mock app.prompt in dev environment as the simplest possible modal window that transforms an array of inputs into lines within an HTML form"
// [Claude claude-opus-5 (1M context)] Task: style the generated controls like dashboard dialog fields
// Prompt: "The popup shown uses odd, non-standard buttons"
function _buildPromptLine(input, idx) {
  if (input?.type === "embed") return _buildPromptEmbedLine(input);
  const line = document.createElement("label");
  line.style.display = "flex";
  line.style.alignItems = "center";
  line.style.gap = "10px";

  const label = document.createElement("span");
  label.textContent = input?.label || `Input ${idx + 1}`;
  label.style.color = "var(--dashboard-color-text-secondary, #7a8699)";
  label.style.fontWeight = "600";
  label.style.minWidth = "140px";
  line.appendChild(label);

  const fieldWrap = document.createElement("div");
  fieldWrap.style.flex = "1";
  line.appendChild(fieldWrap);

  const type = input?.type || "text";
  const options = Array.isArray(input?.options) ? input.options : [];

  if (type === "checkbox") {
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(input?.value);
    fieldWrap.appendChild(checkbox);
    return { line, focusTarget: checkbox, getValue: () => checkbox.checked };
  }

  if (type === "radio") {
    const group = document.createElement("div");
    group.style.display = "flex";
    group.style.flexWrap = "wrap";
    group.style.gap = "10px";
    const radioName = `dev-prompt-radio-${Date.now()}-${idx}`;
    let firstRadio = null;
    for (const [optionIdx, option] of options.entries()) {
      const optionLabel = document.createElement("label");
      optionLabel.style.display = "inline-flex";
      optionLabel.style.alignItems = "center";
      optionLabel.style.gap = "4px";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = radioName;
      radio.value = String(option?.value ?? option?.label ?? "");
      if (input?.value != null && String(input.value) === radio.value) radio.checked = true;
      if (!firstRadio) firstRadio = radio;
      const text = document.createElement("span");
      text.textContent = option?.label ?? radio.value;
      optionLabel.append(radio, text);
      group.appendChild(optionLabel);
      if (optionIdx === options.length - 1 && !group.querySelector("input:checked") && firstRadio) {
        firstRadio.checked = true;
      }
    }
    fieldWrap.appendChild(group);
    return {
      line,
      focusTarget: firstRadio,
      getValue: () => {
        const selected = group.querySelector("input:checked");
        return selected ? selected.value : null;
      }
    };
  }

  // [Claude claude-opus-5 (1M context)] Task: offer the sample notes as a dev stand-in for the host's
  //   note-selector prompt input, resolving to a noteHandle the way Amplenote's "note" input does
  // Prompt: "clicking/tapping anywhere in the note should pop an app.prompt that includes a note selector"
  if (type === "note") {
    const noteHandles = Object.values(SAMPLE_NOTE_HANDLES).flat();
    const select = document.createElement("select");
    _stylePromptField(select);
    for (const noteHandle of noteHandles) {
      const option = document.createElement("option");
      option.value = noteHandle.uuid;
      option.textContent = noteHandle.name || noteHandle.uuid;
      select.appendChild(option);
    }
    if (input?.value != null) select.value = String(_resolveUUID(input.value));
    fieldWrap.appendChild(select);
    const getValue = () => noteHandles.find(noteHandle => noteHandle.uuid === select.value) || null;
    return { line, focusTarget: select, getValue };
  }

  if (type === "select") {
    const select = document.createElement("select");
    _stylePromptField(select);
    for (const option of options) {
      const opt = document.createElement("option");
      opt.value = String(option?.value ?? option?.label ?? "");
      opt.textContent = option?.label ?? opt.value;
      select.appendChild(opt);
    }
    if (input?.value != null) select.value = String(input.value);
    fieldWrap.appendChild(select);
    return { line, focusTarget: select, getValue: () => select.value };
  }

  if (type === "date") {
    const dateInput = document.createElement("input");
    dateInput.type = "date";
    if (input?.value != null) {
      const inputMillis = millisFromDateInput(input.value);
      if (inputMillis !== null) {
        dateInput.value = new Date(inputMillis).toISOString().slice(0, 10);
      }
    }
    _stylePromptField(dateInput);
    fieldWrap.appendChild(dateInput);
    return {
      line,
      focusTarget: dateInput,
      getValue: () => {
        if (!dateInput.value) return null;
        const parsed = Date.parse(`${dateInput.value}T00:00:00Z`);
        return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
      }
    };
  }

  if (type === "text") {
    const textarea = document.createElement("textarea");
    textarea.rows = 2;
    _stylePromptField(textarea);
    textarea.value = String(input?.value ?? "");
    if (input?.placeholder) textarea.placeholder = input.placeholder;
    fieldWrap.appendChild(textarea);
    return { line, focusTarget: textarea, getValue: () => textarea.value };
  }

  const textInput = document.createElement("input");
  textInput.type = type === "secureText" ? "password" : "text";
  _stylePromptField(textInput);
  textInput.value = String(input?.value ?? "");
  if (input?.placeholder) textInput.placeholder = input.placeholder;
  fieldWrap.appendChild(textInput);
  return { line, focusTarget: textInput, getValue: () => textInput.value };
}

// ---------------------------------------------------------------------------
// @desc Style one dev-prompt modal button to match the dashboard's own dialog buttons, whose look
//   comes from .config-popup-btn in config-popup.scss. The modal is built outside React and appended
//   to document.body, so it borrows the same theme custom properties rather than those classes.
// @param {HTMLButtonElement} button - The button to style.
// @param {boolean} isPrimary - True for the accent-filled affirmative button, false for a quiet one.
// @returns {void}
// [Claude claude-opus-5 (1M context)] Task: make the dev prompt's buttons look like dashboard dialogs
// Prompt: "The popup shown uses odd, non-standard buttons. If it is using the plugin-standard
//   app.prompt, these buttons would be styled in a familiar way with other dialogs in the Dashboard"
function _stylePromptButton(button, isPrimary) {
  button.style.border = "1px solid var(--dashboard-color-border, #d8dde6)";
  button.style.borderRadius = "6px";
  button.style.cursor = "pointer";
  button.style.fontSize = "0.8rem";
  button.style.fontWeight = "600";
  button.style.padding = "8px 16px";
  if (isPrimary) {
    button.style.background = "var(--dashboard-color-background-accent, #e8853d)";
    button.style.borderColor = "var(--dashboard-color-background-accent, #e8853d)";
    button.style.color = "var(--dashboard-color-text-on-accent, #ffffff)";
  } else {
    button.style.background = "transparent";
    button.style.color = "var(--dashboard-color-text-secondary, #7a8699)";
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Build the overlay/panel/heading the dev dialogs share, mirroring .config-popup-container so a dev
//   prompt or alert reads like the dashboard's own dialogs. The caller fills the panel below the heading.
// @param {string} headingText - Text for the dialog's bold header row.
// @returns {Object} An object with the following properties:
//   - {HTMLElement} overlay - The fixed backdrop element, not yet attached to the document
//   - {HTMLElement} panel - The card inside the overlay, with its heading already appended
function _buildModalShell(headingText) {
  const overlay = document.createElement("div");
  overlay.dataset.devPrompt = "overlay";
  overlay.style.position = "fixed";
  overlay.style.inset = "0";
  overlay.style.background = "var(--dashboard-color-overlay-backdrop, rgba(0,0,0,0.4))";
  overlay.style.zIndex = "99999";
  overlay.style.display = "grid";
  overlay.style.placeItems = "center";

  const panel = document.createElement("div");
  panel.style.width = "min(650px, 92vw)";
  panel.style.background = "var(--dashboard-color-bg-card, #ffffff)";
  panel.style.border = "1px solid var(--dashboard-color-border, #d8dde6)";
  panel.style.borderRadius = "14px";
  panel.style.color = "var(--dashboard-color-text, #1f2933)";
  panel.style.fontFamily = "Roboto, system-ui, sans-serif";
  panel.style.boxShadow = "0 8px 32px rgba(0,0,0,0.25)";
  overlay.appendChild(panel);

  if (headingText === "") return { overlay, panel };
  const heading = document.createElement("div");
  heading.textContent = String(headingText ?? "Prompt");
  heading.style.borderBottom = "1px solid var(--dashboard-color-border, #d8dde6)";
  heading.style.color = "var(--dashboard-color-navy, #2c3e6b)";
  heading.style.fontSize = "0.95rem";
  heading.style.fontWeight = "700";
  heading.style.padding = "16px";
  panel.appendChild(heading);

  return { overlay, panel };
}

// ----------------------------------------------------------------------------------------------
// @desc Dev stand-in for app.alert. Shows the preface as the dialog heading and the message as scrollable
//   preformatted text, so a multi-line result (an evaluated expression's output) stays readable. Mirrors the
//   host's return contract: null when dismissed, -1 for the affirmative button, or the chosen action's value.
// @param {string} message - Body text; newlines and runs of spaces are preserved.
// @param {object} options - Amplenote alert options; `actions`, `preface`, and `primaryAction.label` (the affirmative
//   button's text, "OK" when absent) are honored, the rest ignored.
// @returns {Promise<*>} null, -1, or an action's `value` (its index when the action declares none).
function _showSimpleAlertModal(message, options = {}) {
  if (typeof document === "undefined") return Promise.resolve(null);

  const actions = Array.isArray(options?.actions) ? options.actions : [];

  return new Promise((resolve) => {
    const { overlay, panel } = _buildModalShell(options?.preface || "Alert");

    const body = document.createElement("pre");
    body.dataset.devAlertBody = "true";
    body.textContent = String(message ?? "");
    body.style.fontFamily = "'Courier New', Courier, monospace";
    body.style.fontSize = "0.8rem";
    body.style.margin = "0";
    body.style.maxHeight = "50vh";
    body.style.overflow = "auto";
    body.style.padding = "16px";
    body.style.whiteSpace = "pre-wrap";
    body.style.wordBreak = "break-word";
    panel.appendChild(body);

    const buttonRow = document.createElement("div");
    buttonRow.style.display = "flex";
    buttonRow.style.justifyContent = "flex-end";
    buttonRow.style.gap = "8px";
    buttonRow.style.borderTop = "1px solid var(--dashboard-color-border, #d8dde6)";
    buttonRow.style.padding = "16px";
    panel.appendChild(buttonRow);

    const finish = (result) => {
      overlay.remove();
      resolve(result);
    };

    for (const [actionIndex, action] of actions.entries()) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = action?.label || `Action ${ actionIndex + 1 }`;
      _stylePromptButton(button, false);
      button.addEventListener("click", () => finish(action?.value ?? actionIndex));
      buttonRow.appendChild(button);
    }

    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.dataset.devAlertDismiss = "true";
    dismiss.textContent = options?.primaryAction?.label || "OK";
    _stylePromptButton(dismiss, true);
    dismiss.addEventListener("click", () => finish(-1));
    buttonRow.appendChild(dismiss);

    document.body.appendChild(overlay);
    dismiss.focus();
  });
}

// ----------------------------------------------------------------------------------------------
// @desc Dev stand-in for app.prompt: the message as the dialog heading (none when it is empty), one form line per
//   input, then a button for each action, Cancel, and the primary button. As in the host, the primary button reads
//   "Submit" unless options.primaryAction.label names it, e.g. { primaryAction: { label: "Accept" } }.
// @param {string} message - Heading text; an empty string shows no heading.
// @param {object} options - Amplenote prompt options; `actions`, `inputs`, and `primaryAction.label` are honored.
// @returns {Promise<*>} null when cancelled; otherwise the single input's value, the inputs' values, or the values
//   followed by the chosen action's value (-1 for the primary button).
function _showSimplePromptModal(message, options = {}) {
  if (typeof document === "undefined") return Promise.resolve(null);

  const inputs = Array.isArray(options?.inputs) && options.inputs.length > 0
    ? options.inputs
    : [{ type: "text" }];
  const actions = Array.isArray(options?.actions) ? options.actions : [];

  return new Promise((resolve) => {
    const { overlay, panel } = _buildModalShell(message);

    const form = document.createElement("form");
    form.style.display = "flex";
    form.style.flexDirection = "column";
    form.style.fontSize = "0.85rem";
    form.style.gap = "10px";
    form.style.padding = "16px";
    panel.appendChild(form);

    const controls = inputs.map((input, idx) => _buildPromptLine(input, idx));
    for (const control of controls) {
      form.appendChild(control.line);
    }

    const buttonRow = document.createElement("div");
    buttonRow.style.display = "flex";
    buttonRow.style.justifyContent = "flex-end";
    buttonRow.style.gap = "8px";
    buttonRow.style.borderTop = "1px solid var(--dashboard-color-border, #d8dde6)";
    buttonRow.style.marginTop = "8px";
    buttonRow.style.paddingTop = "16px";
    form.appendChild(buttonRow);

    let selectedAction = -1;
    for (const [actionIdx, action] of actions.entries()) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = action?.label || `Action ${actionIdx + 1}`;
      _stylePromptButton(button, false);
      button.addEventListener("click", () => {
        selectedAction = action?.value ?? actionIdx;
        form.requestSubmit();
      });
      buttonRow.appendChild(button);
    }

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.dataset.devPromptCancel = "true";
    cancel.textContent = "Cancel";
    _stylePromptButton(cancel, false);
    cancel.addEventListener("click", () => {
      overlay.remove();
      resolve(null);
    });
    buttonRow.appendChild(cancel);

    const submit = document.createElement("button");
    submit.type = "submit";
    submit.textContent = options?.primaryAction?.label || "Submit";
    _stylePromptButton(submit, true);
    buttonRow.appendChild(submit);

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const values = controls.map(control => control.getValue());
      overlay.remove();
      if (values.length === 1 && actions.length === 0) {
        resolve(values[0]);
      } else if (actions.length === 0) {
        resolve(values);
      } else {
        resolve([...values, selectedAction]);
      }
    });

    document.body.appendChild(overlay);
    const focusTarget = controls.find(c => c.focusTarget)?.focusTarget;
    if (focusTarget) focusTarget.focus();
  });
}

// ---------------------------------------------------------------------------
// Settings persistence
// ---------------------------------------------------------------------------

let _persistedSettings = null;

async function _loadSettings() {
  if (_persistedSettings !== null) return _persistedSettings;
  try {
    const res = await fetch("/api/settings");
    _persistedSettings = await res.json();
  } catch {
    _persistedSettings = {};
  }
  return _persistedSettings;
}

async function _saveSetting(key, value) {
  const settings = await _loadSettings();
  settings[key] = value;
  try {
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value }),
    });
  } catch (err) {
    console.warn("[dev-app] failed to persist setting", key, err);
  }
}

// ---------------------------------------------------------------------------
// Task fetching
// ---------------------------------------------------------------------------

async function _fetchAllTasks() {
  try {
    const res = await fetch("/api/tasks");
    return _tasksWithDefinedScore(await res.json());
  } catch {
    return [];
  }
}

async function _fetchCompletedTasksInRange(fromSec, toSec) {
  try {
    const res = await fetch(`/api/tasks?from=${fromSec}&to=${toSec}`);
    return _tasksWithDefinedScore(await res.json());
  } catch {
    return [];
  }
}

async function _fetchMoodRatings(fromSec) {
  try {
    const url = fromSec ? `/api/moods?from=${fromSec}` : '/api/moods';
    const res = await fetch(url);
    return await res.json();
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Domain data
// ---------------------------------------------------------------------------

const _SAMPLE_DOMAINS_WITH_NOTES = [
  { hasConnectedCalendar: true,  id: "domain-work-uuid",     name: "Work",          uuid: "domain-work-uuid",     notes: SAMPLE_NOTE_HANDLES["domain-work-uuid"] },
  { hasConnectedCalendar: false, id: "domain-personal-uuid", name: "Personal",      uuid: "domain-personal-uuid", notes: SAMPLE_NOTE_HANDLES["domain-personal-uuid"] },
  { hasConnectedCalendar: false, id: "domain-side-uuid",     name: "Side Projects", uuid: "domain-side-uuid",     notes: SAMPLE_NOTE_HANDLES["domain-side-uuid"] },
];

// ----------------------------------------------------------------------------------------------
// @desc Sort browser-dev note handles when filterNotes receives a supported sort-order argument.
// @param {Array<object>} noteHandles - Note handles returned by the browser dev shim.
// @param {string} query - Original filterNotes query for relevance sorting.
// @param {string} sortOrder - Optional Amplenote sort-order argument.
// [OpenAI gpt-5.4] Task: support Amplenote filterNotes sort-order argument in browser dev shim
// Prompt: "Implement a function called by filterNotes where, if a second param is given that matches one of the valid sort options, that we call a function that sorts the filtered notes by whatever criteria the caller passed in"
// Date: 2026-05-09 | Model: gpt-5.4
function _sortFilteredNoteHandles(noteHandles, query = "", sortOrder = "") {
  const normalizedSortOrder = typeof sortOrder === "string" ? sortOrder.trim().toLowerCase() : "";
  if (!NOTE_SORT_ORDERS.has(normalizedSortOrder)) return noteHandles;
  if (normalizedSortOrder === "relevance" && !query) return noteHandles;

  // [Claude claude-opus-4-8] Task: sort browser-dev handles by updated/changed/created timestamps
  // Prompt: "create sample notes in dev mode that have the attributes necessary to be found by the filterNotes seeking shared notes"
  if (!["relevance", "title"].includes(normalizedSortOrder)) {
    const sortField = normalizedSortOrder === "created" ? "created"
      : normalizedSortOrder === "opened" ? "opened" : "updated";
    const timestampFromHandle = (handle) => {
      const millis = Date.parse(handle?.[sortField] || (sortField === "opened" ? handle?.updated || handle?.created : "") || "");
      return Number.isNaN(millis) ? 0 : millis;
    };
    return [...noteHandles].sort((left, right) => {
      const difference = timestampFromHandle(right) - timestampFromHandle(left);
      if (difference !== 0) return difference;
      return (left?.name || "").localeCompare(right?.name || "");
    });
  }

  const lowerQuery = query.trim().toLowerCase();
  return [...noteHandles].sort((left, right) => {
    const leftTitle = left?.name || "";
    const rightTitle = right?.name || "";
    if (normalizedSortOrder === "title") return leftTitle.localeCompare(rightTitle);

    const relevanceScoreFromTitle = (title) => {
      const normalizedTitle = title.toLowerCase();
      if (normalizedTitle === lowerQuery) return 3;
      if (normalizedTitle.startsWith(lowerQuery)) return 2;
      if (normalizedTitle.includes(lowerQuery)) return 1;
      return 0;
    };
    const scoreDifference = relevanceScoreFromTitle(rightTitle) - relevanceScoreFromTitle(leftTitle);
    if (scoreDifference !== 0) return scoreDifference;
    return leftTitle.localeCompare(rightTitle);
  });
}

// ---------------------------------------------------------------------------
// Note helpers via dev server API
// ---------------------------------------------------------------------------

async function _findNoteByName(name) {
  try {
    const res = await fetch(`/api/note-find?name=${encodeURIComponent(name)}`);
    return await res.json();
  } catch {
    return null;
  }
}

async function _fetchNoteSections(uuid) {
  try {
    const app = createBrowserDevApp();
    const content = await app.getNoteContent(uuid);
    return _parseHeadingsFromMarkdown(content || '');
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Dev App Factory
// ---------------------------------------------------------------------------

let _instance = null;

// [Claude] Task: full browser-side dev app simulating all Amplenote plugin functionality
// Prompt: "dev app simulates all requisite functionality provided by the plugin environment"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
export function createBrowserDevApp() {
  if (_instance) return _instance;

  const _navigate = (url) => {
    const isValid = /^https:\/\/www\.amplenote\.com\/notes(?:$|[/?].*)/.test(url);
    if (isValid) {
      console.log("[dev-app] navigate", url);
    } else {
      console.warn("[dev-app] navigate rejected invalid URL", url);
    }
    return isValid;
  };

  _instance = {
    settings: {},

    context: {
      // ------------------------------------------------------------------------------------------
      // @desc Mirror the host mode using the development browser's current color preference.
      // @returns {string} Light or dark mode.
      get lightDarkMode() { return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light"; },
      // ------------------------------------------------------------------------------------------
      // @desc Return the copied classic theme CSS through the real host API method name.
      // @returns {Promise<string>} Root-scoped custom properties.
      async getStyleProperties() { return _instance.getStyles(); },
    },

    // ------------------------------------------------------------------------------------------
    // @desc Return the current development palette and mode for the dashboard theme bridge.
    // @returns {Promise<object>} CSS and the matching light/dark mode.
    async getDashboardTheme() {
      const lightDarkMode = this.context.lightDarkMode;
      const styleProperties = await this.getStyles(lightDarkMode);
      return { lightDarkMode, styleProperties };
    },

    // ------------------------------------------------------------------------------------------
    // @desc Fetch locally copied classic theme variables compiled by the dev server.
    // @param {string} lightDarkMode - Optional mode, defaulting to the browser preference.
    // @returns {Promise<string>} Theme CSS with Sass variables and RGB helpers resolved.
    async getStyles(lightDarkMode = this.context.lightDarkMode) {
      const response = await fetch(`/api/theme-styles?mode=${ encodeURIComponent(lightDarkMode) }`);
      if (!response.ok) throw new Error(`Development theme request failed (HTTP ${ response.status })`);
      return response.text();
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Add a dev note directly to a Task Domain with membership persisted by the server.
    // @param {string} domainUuid - Task Domain identity.
    // @param {object|string} noteHandle - Existing note identity.
    // @returns {Promise<boolean>} Whether the note was included.
    async addTaskDomainNote(domainUuid, noteHandle) {
      return _callTaskApi("addTaskDomainNote", [domainUuid, noteHandle]);
    },

    // ------------------------------------------------------------------
    // Init
    // ------------------------------------------------------------------
    async init() {
      const settings = await _loadSettings();
      if (!settings[CONSOLE_LOGGING_KEY]) settings[CONSOLE_LOGGING_KEY] = "true";

      if (typeof settings.dashboard_elements === "string") {
        try { settings.dashboard_elements = JSON.parse(settings.dashboard_elements); }
        catch { settings.dashboard_elements = null; }
      }
      const parsedConfigWidgetIds = ["victory-value", "calendar", "mood", "note-peek", "quotes"];
      for (const key of parsedConfigWidgetIds.map(_widgetConfigKey)) {
        if (typeof settings[key] === "string") {
          try { settings[key] = JSON.parse(settings[key]); }
          catch { settings[key] = null; }
        }
      }

      const now = new Date();
      const tasks = await _fetchAllTasks();
      const moodRatings = await _fetchMoodRatings();

      const currentQuarter = Math.ceil((now.getMonth() + 1) / 3);
      const currentLabel = `Q${currentQuarter} ${now.getFullYear()}`;
      const nextQuarter = currentQuarter === 4 ? 1 : currentQuarter + 1;
      const nextYear = currentQuarter === 4 ? now.getFullYear() + 1 : now.getFullYear();
      const nextLabel = `Q${nextQuarter} ${nextYear}`;

      const [currentFound, nextFound] = await Promise.all([
        _findNoteByName(`${currentLabel} Plan`),
        _findNoteByName(`${nextLabel} Plan`),
      ]);

      const [currentSections, nextSections] = await Promise.all([
        currentFound?.uuid ? _fetchNoteSections(currentFound.uuid) : Promise.resolve([]),
        nextFound?.uuid    ? _fetchNoteSections(nextFound.uuid)    : Promise.resolve([]),
      ]);
      const currentMonths = quarterMonthNames(currentQuarter);
      const nextMonths    = quarterMonthNames(nextQuarter);
      const currentHasAll = currentMonths.every(m => currentSections.some(s => s.heading?.text?.trim().toLowerCase() === m.toLowerCase()));
      const nextHasAll    = nextMonths.every(m => nextSections.some(s => s.heading?.text?.trim().toLowerCase() === m.toLowerCase()));

      _instance.settings = settings;
      // Suggested Actions always has rows to show in dev, rated or not.
      await seedDevTagSuggestions(_instance).catch(seedError => logIfEnabled("[browser-dev-app] could not seed tag suggestions", seedError?.message));

      return {
        ...taskSummaryFromTasks(now, tasks),
        moodRatings,
        quarterlyPlans: {
          current: {
            year: now.getFullYear(),
            quarter: currentQuarter,
            label: currentLabel,
            noteUUID: currentFound?.uuid ?? null,
            hasAllMonthlyDetails: currentHasAll,
          },
          next: {
            year: nextYear,
            quarter: nextQuarter,
            label: nextLabel,
            noteUUID: nextFound?.uuid ?? null,
            hasAllMonthlyDetails: nextHasAll,
          },
        },
        currentDate: now.toISOString(),
        settings,
        taskDomains: [
          { name: "Work", uuid: "domain-work-uuid" },
          { name: "Personal", uuid: "domain-personal-uuid" },
          { name: "Side Projects", uuid: "domain-side-uuid" }
        ],
        activeTaskDomain: "domain-work-uuid"
      };
    },

    // ------------------------------------------------------------------
    // Configure (no-op in dev)
    // ------------------------------------------------------------------
    async configure() {
      return null;
    },

    // ------------------------------------------------------------------
    // Data fetching
    // ------------------------------------------------------------------
    async getMoodRatings(fromSec) {
      return _fetchMoodRatings(fromSec);
    },

    async getCompletedTasks(fromSec, toSec) {
      return _fetchCompletedTasksInRange(fromSec, toSec);
    },

    // [Claude claude-4.6-opus] Task: mock external calendar events for dev environment
    // Prompt: "return two calendar events: birthday party at 4pm today, another at 11:25am in two days"
    async getExternalCalendarEvents() {
      const now = new Date();
      const y = now.getFullYear(), m = now.getMonth(), d = now.getDate();
      return [
        {
          allDay: false, calendar: { uuid: "cal-personal-uuid", name: "Personal" },
          color: "#4285f4", end: new Date(y, m, d, 17, 0, 0),
          start: new Date(y, m, d, 16, 0, 0), title: "Birthday party",
        },
        {
          allDay: false, attendees: [{ name: "Dana Whitfield", status: true }, { name: "ops@northwind.com", status: null }],
          calendar: { uuid: "cal-work-uuid", name: "Work" }, color: "#0b8043", end: new Date(y, m, d + 2, 12, 25, 0),
          start: new Date(y, m, d + 2, 11, 25, 0), title: "Quarterly Review Sync",
        },
      ];
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Add a tag to an in-memory sample note, as the host's addNoteTag would. A note only on disk is reported as
    //   tagged without changing its file.
    // @param {object} noteHandle - { uuid } of the note.
    // @param {string} tag - Tag text.
    // @returns {Promise<boolean>} True, as the host answers for a tag it applied.
    async addNoteTag(noteHandle, tag) {
      const sampleHandle = Object.values(SAMPLE_NOTE_HANDLES).flat().find(handle => handle.uuid === noteHandle?.uuid);
      if (sampleHandle && !(sampleHandle.tags || []).includes(tag)) sampleHandle.tags = [...(sampleHandle.tags || []), tag];
      logIfEnabled(`[browser-dev-app] addNoteTag ${ noteHandle?.uuid } "${ tag }"`);
      return true;
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Open counts for a note, derived from its UUID so each note keeps the same counts across reloads.
    // @param {object} noteHandle - { uuid } of the note.
    // @returns {Promise<object>} { month, quarter, week }.
    async getNoteOpenCounts(noteHandle) {
      const uuidText = String(noteHandle?.uuid || "");
      const quarter = [...uuidText].reduce((sum, character) => sum + character.charCodeAt(0), 0) % 120;
      return { month: Math.round(quarter / 3), quarter, week: Math.round(quarter / 12) };
    },

    // ----------------------------------------------------------------------------------------------
    // @desc The tags on the in-memory sample notes, as the host's getTags lists an account's tags.
    // @returns {Promise<Array<object>>} { color, noteCount, text } for each tag.
    async getTags() {
      const countsByTag = new Map();
      for (const handle of Object.values(SAMPLE_NOTE_HANDLES).flat()) {
        for (const tag of handle.tags || []) countsByTag.set(tag, (countsByTag.get(tag) || 0) + 1);
      }
      return [...countsByTag].map(([text, noteCount]) => ({ color: null, noteCount, text }));
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Remove a tag from an in-memory sample note, as the host's removeNoteTag would.
    // @param {object} noteHandle - { uuid } of the note.
    // @param {string} tag - Tag text.
    // @returns {Promise<boolean>} True, as the host answers for a tag it removed.
    async removeNoteTag(noteHandle, tag) {
      const sampleHandle = Object.values(SAMPLE_NOTE_HANDLES).flat().find(handle => handle.uuid === noteHandle?.uuid);
      if (sampleHandle) sampleHandle.tags = (sampleHandle.tags || []).filter(existingTag => existingTag !== tag);
      logIfEnabled(`[browser-dev-app] removeNoteTag ${ noteHandle?.uuid } "${ tag }"`);
      return true;
    },

    async getTaskDomains() {
      return _SAMPLE_DOMAINS_WITH_NOTES;
    },

    // [Claude claude-opus-4-8] Task: mirror production app.getPeople() in the browser dev shim
    // Prompt: "there is now documentation... app.getPeople... build and store an index of notesUUID => person"
    async getPeople() {
      return SAMPLE_PEOPLE;
    },

    // [Claude] Task: pass domain UUID to tasks API for tag-based filtering
    // Prompt: "search notes directory for tags matching the task domain"
    // Date: 2026-03-16 | Model: claude-4.6-opus-high-thinking
    async getTaskDomainTasks(domainUuid) {
      const url = domainUuid ? `/api/tasks?domain=${encodeURIComponent(domainUuid)}` : '/api/tasks';
      const res = await fetch(url);
      return _tasksWithDefinedScore(await res.json());
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Read fixture and persisted note tasks, retaining includeDone for safe agenda retries.
    // @param {object|string} noteHandle - Note identity.
    // @param {object} options - Task read options.
    // @returns {Promise<Array<object>>} Matching tasks.
    async getNoteTasks(noteHandle, options = {}) {
      return _callTaskApi("getNoteTasks", [noteHandle, options]);
    },

    // [Claude claude-sonnet-4-6] Task: stub getTask for graveyard/goal-coach UUID lookups
    // Prompt: "app2.getTask is not a function in dev environment"
    async getTask(uuid) {
      const tasks = await _fetchAllTasks();
      return tasks.find(t => t.uuid === uuid) || null;
    },

    // ------------------------------------------------------------------
    // Navigation (app.navigate is the real Amplenote API)
    // ------------------------------------------------------------------
    navigate(url) {
      return _navigate(url);
    },

    // ------------------------------------------------------------------
    // Settings persistence (app.setSetting is the real Amplenote API)
    // ------------------------------------------------------------------
    async setSetting(key, value) {
      const strValue = value == null ? '' : String(value);
      _instance.settings[key] = strValue;
      await _saveSetting(key, strValue);
    },

    // ------------------------------------------------------------------
    // Mood
    // ------------------------------------------------------------------
    // [Claude] Task: persist mood ratings through dev server API for dev-mode data continuity
    // Prompt: "update the dev environment to ensure that the call to updateMoodRating results in persisted data"
    // Date: 2026-03-24 | Model: claude-4.6-opus-high-thinking
    async recordMoodRating(value) {
      try {
        const res = await fetch('/api/moods', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value }),
        });
        const data = await res.json();
        return data.uuid;
      } catch (err) {
        logIfEnabled('[dev-app] recordMoodRating failed:', err);
        return null;
      }
    },

    async updateMoodRating(moodRatingUUID, updates) {
      try {
        await fetch('/api/moods', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uuid: moodRatingUUID, updates }),
        });
      } catch (err) {
        logIfEnabled('[dev-app] updateMoodRating failed:', err);
      }
    },

    // ------------------------------------------------------------------
    // Notes
    // ------------------------------------------------------------------
    // ------------------------------------------------------------------
    // @desc Return bundled sample-note content directly so fixture edits reach the browser through
    //   the development watcher; ask the server only for file-backed or dynamically created notes.
    // @param {Object|string} noteHandle - Note handle or UUID requested through the app interface.
    // @returns {Promise<string>} Markdown content for the requested note.
    // [GPT-5.6 Sol] Task: make Note Peek task and link fixture edits visible without restarting dev
    async getNoteContent(noteHandle) {
      const uuid = _resolveUUID(noteHandle);
      const sampleContent = sampleNoteContentFromUUID(uuid);
      if (sampleContent !== null) return sampleContent;
      try {
        const res = await fetch(`/api/note-content?uuid=${encodeURIComponent(uuid)}`);
        const data = await res.json();
        if (!res.ok) logIfEnabled(`[browser-dev-app] getNoteContent ${ uuid } returned ${ res.status }`, data.error);
        return data.content ?? '';
      } catch (fetchError) {
        logIfEnabled(`[browser-dev-app] getNoteContent ${ uuid } failed; returning empty content`, fetchError?.message);
        return '';
      }
    },

    async getNoteSections(noteHandle) {
      const content = await this.getNoteContent(noteHandle);
      return _parseHeadingsFromMarkdown(content);
    },

    // ------------------------------------------------------------------
    // @desc Dev stand-in for app.htmlFromContent. In production the host's own editor renders the
    //   markdown and returns it wrapped in a readonly ample-editor container — no plugin-side markdown
    //   parsing is involved. Dev has no host to ask, so the project's own block-level Amplenote renderer
    //   approximates it here (Rich Footnotes included), wrapped in the same container so widgets style
    //   dev and production content alike.
    // @param {string} content - Markdown content to render.
    // @returns {string} HTML string.
    // [Claude claude-opus-5 (1M context)] Task: answer htmlFromContent in the browser dev app
    // Prompt: "utilize app.htmlFromContent to ensure the full breadth of markdown content is displayed"
    htmlFromContent(content) {
      if (typeof content !== "string") throw new Error("htmlFromContent requires a String");
      return `<div class="ample-editor">${ amplenoteMarkdownRenderBlock(content) }</div>`;
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Delete a persisted development note through the server, preserving the API's boolean result.
    // @param {object} noteHandle - Note identity accepted by the file-backed development app.
    // @returns {Promise<boolean>} Whether the server deleted an existing note; transport failures throw.
    async deleteNote(noteHandle) {
      const response = await fetch("/api/note-delete", {
        body: JSON.stringify({ noteHandle }), headers: { "Content-Type": "application/json" }, method: "POST",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Development note deletion failed");
      return result.deleted === true;
    },

    async findNote(params = {}) {
      if (params.uuid) {
        const local = Object.values(SAMPLE_NOTE_HANDLES).flat().find(handle => handle.uuid === params.uuid);
        if (local) return local;
      }
      try {
        const qs = params.uuid
          ? `uuid=${encodeURIComponent(params.uuid)}`
          : `name=${encodeURIComponent(params.name)}`;
        const res = await fetch(`/api/note-find?${qs}`);
        const data = await res.json();
        return data?.uuid ? data : null;
      } catch {
        return null;
      }
    },

    // [OpenAI gpt-5.4] Task: support Amplenote filterNotes sort-order argument in browser dev shim
    // Prompt: "Implement a function called by filterNotes where, if a second param is given that matches one of the valid sort options, that we call a function that sorts the filtered notes by whatever criteria the caller passed in"
    // Date: 2026-05-09 | Model: gpt-5.4
    // [Claude claude-opus-4-7] Task: return a sync array carrying Symbol.asyncIterator so callers can iterate the result directly or await it as an array, matching production filterNoteHandles
    // Prompt: "App still says 'app2.filterNotes is not a function or its return value is not iterable'"
    // ----------------------------------------------------------------------------------------------
    // @desc Filter dev note handles. A tag query is answered by the dev server, because tagged notes the client
    //   created live in the notes directory rather than in the in-memory samples. A name query outside a task
    //   domain adds the note files with that exact title to the matching samples, so a note created by name, such
    //   as a quarterly plan, is found again instead of being created once more. Those two paths resolve to an
    //   array, while every other sample-backed path keeps returning a synchronously iterable array.
    // @param {object} options - filterNotes options; group, tag, query, and taskDomainUUID are honored.
    // @param {string} sortOrder - Optional Amplenote sort order.
    // @returns {Array|Promise<Array>} Note handles; a Promise for a tag query and for a name query.
    filterNotes(options = {}, sortOrder = "") {
      if (options.tag || options.taskDomainUUID) return _filterNoteFiles(options, sortOrder);
      let noteHandles;
      const allHandles = Object.values(SAMPLE_NOTE_HANDLES).flat()
        .filter(handle => noteHandleMatchesGroups(handle, options.group));
      const filtered = options.query
        ? allHandles.filter(handle => (handle.name || "").toLowerCase().includes(options.query.toLowerCase())) : allHandles;
      noteHandles = _sortFilteredNoteHandles(filtered, options.query || null, sortOrder);
      if (options.query) return _withNoteFilesNamed(noteHandles, options);
      return withAsyncIterator(noteHandles);
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Save a task edit through the file-backed development API.
    // @param {string} taskUuid - Existing task identity.
    // @param {object} patch - Changed fields.
    // @returns {Promise<boolean>} Whether the edit was persisted.
    async updateTask(taskUuid, patch) {
      return _callTaskApi("updateTask", [taskUuid, patch]);
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Create a dev note, forwarding the archive option the live API accepts as its third argument so that
    //   notes meant to stay out of the user's way are not returned by an unqualified filterNotes.
    // @param {string} name - Note name.
    // @param {Array<string>} tags - Tag names.
    // @param {object} options - { archive }.
    // @returns {Promise<string|null>} New note UUID, or null when the dev server rejected the request.
    async createNote(name, tags = [], options = {}) {
      try {
        const res = await fetch('/api/note-create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ archive: options.archive === true, name, tags }),
        });
        const data = await res.json();
        return data.uuid;
      } catch {
        return null;
      }
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Replace file-backed note content through the dev server and return true only when the server confirms
    //   that the requested whole-note or section write reached disk.
    // @param {object|string} noteHandle - Note handle or UUID to update.
    // @param {string} content - Replacement markdown.
    // @param {object} options - Optional Amplenote section descriptor.
    // @returns {Promise<boolean>} Whether the file-backed note was written.
    async replaceNoteContent(noteHandle, content, options = {}) {
      const uuid = _resolveUUID(noteHandle);
      try {
        const payload = { uuid, content };
        if (options.section) payload.section = options.section;
        const res = await fetch('/api/note-content', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || data.ok !== true) {
          logIfEnabled(`[browser-dev-app] replaceNoteContent ${ uuid } was not written (${ res.status })`, data.error);
        }
        return res.ok && data.ok === true;
      } catch (fetchError) {
        logIfEnabled(`[browser-dev-app] replaceNoteContent ${ uuid } failed`, fetchError?.message);
        return false;
      }
    },

    async insertNoteContent(noteHandle, content, options = {}) {
      const uuid = _resolveUUID(noteHandle);
      try {
        await fetch('/api/note-append', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uuid, content, atEnd: !!options.atEnd }),
        });
      } catch {
        // silent failure in dev
      }
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Insert an agenda checkbox and persist its identity through the development server.
    // @param {object|string} noteHandle - Existing note identity.
    // @param {object} task - Task content and optional scheduling attributes.
    // @returns {Promise<string|null>} Inserted task UUID.
    async insertTask(noteHandle, task) {
      return _callTaskApi("insertTask", [noteHandle, task]);
    },

    // ------------------------------------------------------------------
    // Media (app.attachNoteMedia is the real Amplenote API)
    // ------------------------------------------------------------------
    // [Claude] Task: add logIfEnabled logging for background image upload in dev mode
    // Prompt: "Add logIfEnabled logging for upload of background image to plugin"
    // Date: 2026-03-24 | Model: claude-4.6-opus-high-thinking
    async attachNoteMedia(_noteHandle, dataURL) {
      logIfEnabled('[dev-app] attachNoteMedia called, dataURL length:', dataURL?.length || 0);
      try {
        const res = await fetch("/api/attach-media", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dataURL }),
        });
        const result = await res.json();
        const url = result.url || null;
        logIfEnabled('[dev-app] attachNoteMedia response:', url ? `URL received: ${url}` : 'no URL in response');
        return url;
      } catch (err) {
        logIfEnabled('[dev-app] attachNoteMedia FAILED:', err);
        return null;
      }
    },

    // ------------------------------------------------------------------
    // Plugin LLM license
    // ------------------------------------------------------------------
    // ----------------------------------------------------------------------------------------------
    // @desc Dev counterpart of the host's app.callLLM, answered with the provider tokens in .env.
    // @param {object} options - app.callLLM options.
    // @returns {Promise<number|object>} From devCallLlm.
    async callLLM(options) {
      return devCallLlm(_instance, options);
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Dev counterpart of the host's app.callDecisionModel, answered with the Jev or OpenAI token in .env.
    // @param {object} options - app.callDecisionModel options.
    // @returns {Promise<number|object>} From devCallDecisionModel.
    async callDecisionModel(options) {
      return devCallDecisionModel(options);
    },

    // ------------------------------------------------------------------
    // Dialogs
    // ------------------------------------------------------------------
    async alert(message, options = {}) {
      return _showSimpleAlertModal(message, options);
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Dev counterpart of the plugin's `debugEvaluate` embed action: evaluate the operator's expression
    //   against this dev app, so the Debug Console's Debug button works the same way locally.
    // @param {string} expressionText - Expression or statement body to evaluate with `app` in scope.
    // @returns {Promise<Object>} { error, expression, output, resultType }, per evaluateDebugExpression.
    async debugEvaluate(expressionText) {
      return evaluateDebugExpression(_instance, expressionText);
    },

    async prompt(message, options = {}) {
      return _showSimplePromptModal(message, options);
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Dev counterpart of the plugin's ideaRunProgressUpdate embed action: hold the Dashboard's latest "Generate
    //   ideas" snapshot for the progress page a prompt embed polls.
    // @param {object} snapshot - A run snapshot carrying runId.
    // @returns {boolean} From updateIdeaRunProgress.
    ideaRunProgressUpdate(snapshot) {
      return updateIdeaRunProgress(snapshot);
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Dev counterpart of the plugin's ideaRunProgressRead embed action, answering the progress page's poll.
    // @param {string} runId - The run.
    // @returns {object} From readIdeaRunProgress.
    ideaRunProgressRead(runId) {
      return readIdeaRunProgress(runId);
    },

    // ----------------------------------------------------------------------------------------------
    // @desc Dev counterpart of the plugin's suggestionRerollChoice embed action: remember the choice the re-roll
    //   prompt's embed just sent, which is what the prompt reads once the user presses its re-roll button. The dev
    //   prompt has no embed arguments to update, so the remembered choice is the only one it resolves with.
    // @param {object} choice - { focusKey, projectUuids, promptToken, sourceKey, view, ... } as the embed sends it.
    // @returns {boolean} From rememberSuggestionRerollChoice.
    suggestionRerollChoice(choice) {
      return rememberSuggestionRerollChoice(choice);
    },

  };

  return _instance;
}
