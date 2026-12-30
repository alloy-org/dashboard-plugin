// Only this side of the widget bridge can bind a saved credential to a provider request.
import { apiKeySettingFromKeyProvider } from "constants/settings";
import { providerFromModel } from "providers/ai-provider-settings";
import { keyProviderFromModel, promptAmplenoteModel } from "providers/amplenote-llm";
import { jevKeyRoute, openAiKeyRoute } from "providers/decisions-endpoint";
import { promptDirectModel } from "providers/fetch-ai-provider";

const DECISION_FIELDS = [ "model", "questions", "source", "state", "timeoutMs" ];
const KEY_PROVIDERS = new Set([ "anthropic", "gemini", "grok", "jev", "openai" ]);
const LLM_FIELDS = [ "input", "instructions", "model", "reasoningEffort", "source", "timeoutMs" ];
const partialTextByRequest = new Map();

// ----------------------------------------------------------------------------------------------
// @desc Prompt in Amplenote so the saved value and its replacement stay out of dashboard state.
// @param {object} app - Host interface.
// @param {string} provider - One of the configurable key providers.
// @returns {Promise<boolean>} Whether the user supplied a new key.
export async function configureProviderKey(app, provider) {
  if (!KEY_PROVIDERS.has(provider)) return false;
  const label = apiKeySettingFromKeyProvider(provider);
  try {
    const answer = await app.prompt(`Save a new ${ label } for Mission Control Dashboard`, {
      inputs: [ { label, type: "secureText" } ],
    });
    const value = Array.isArray(answer) ? answer[0] : answer;
    if (typeof value !== "string" || !value.trim()) return false;
    await app.setSetting(label, value.trim());
    return true;
  } catch {
    throw new Error("Could not save the provider key.");
  }
}

// ----------------------------------------------------------------------------------------------
// @desc The caller chooses a supported operation, never a credential, headers or URL.
// @param {string} provider - Requested operation.
// @param {object} request - Model selections or scoring inputs.
// @returns {string} Provider bucket assigned to that operation.
function keyProviderFromRequest(provider, { model, modelToUse }) {
  if (provider === "direct") return providerFromModel(modelToUse);
  if (provider === "amplenote" && typeof model === "string" && /^[\w.-]+$/.test(model)) return keyProviderFromModel(model);
  if (provider === "jev" || provider === "openai") return provider;
  return null;
}

// ----------------------------------------------------------------------------------------------
// @desc The unkeyed bridge is only for the account license. Saved credentials are attached in runProvider.
// @param {string} action - Host model method.
// @param {object} request - Widget request.
// @returns {object} Only the license options supported by the dashboard.
export function licenseRequest(action, request) {
  if (request?.checkQuota === true) return { checkQuota: true };
  const fields = action === "callDecisionModel" ? DECISION_FIELDS : LLM_FIELDS;
  const options = {};
  for (const field of fields) {
    if (request?.[field] !== undefined) options[field] = request[field];
  }
  return options;
}

// ----------------------------------------------------------------------------------------------
// @desc Scope concurrent previews to the installed dashboard.
// @param {object} app - Host interface.
// @param {string} requestId - Stream identifier supplied by the embed.
// @returns {string} Latest partial text, or empty when no such stream is active.
export function providerProgress(app, requestId) {
  return partialTextByRequest.get(streamKey(app, requestId)) || "";
}

// ----------------------------------------------------------------------------------------------
// @desc Keep transport errors, response objects and credential echoes off the bridge.
// @param {object} app - Host interface with current settings.
// @param {string} provider - Supported model or scoring operation.
// @param {object} request - Prompt or questions and state.
// @param {string|null} requestId - Optional identifier for a streamed preview.
// @returns {Promise<object>} Serializable result or a safe error message.
export async function requestProvider(app, provider, request, requestId) {
  const stream = provider === "direct" && typeof requestId === "string" && requestId ? streamKey(app, requestId) : null;
  try {
    if (!request || typeof request !== "object") return { error: "Invalid provider request" };
    if ([ "amplenote", "direct" ].includes(provider) && typeof request.prompt !== "string") {
      return { error: "Missing prompt" };
    }
    const bucket = keyProviderFromRequest(provider, request);
    if (!KEY_PROVIDERS.has(bucket)) return { error: "Unsupported provider" };
    const key = app.settings?.[apiKeySettingFromKeyProvider(bucket)]?.trim();
    // A failed key can be retired after the embed took its snapshot. The license may still answer.
    if (!key && provider !== "amplenote") return { error: "No saved key for this provider" };
    const onPartialText = stream ? text => {
      if (!text.includes(key)) partialTextByRequest.set(stream, text);
    } : null;
    const result = await runProvider(app, key, onPartialText, provider, request);
    if (key && JSON.stringify(result)?.includes(JSON.stringify(key).slice(1, -1))) {
      return { error: "Unexpected provider response" };
    }
    return { result };
  } catch (error) {
    const status = error?.response?.status || error?.status;
    if (Number.isInteger(status)) return { error: `Provider request failed with status ${ status }` };
    return { error: /timeout|timed out/i.test(error?.message) ? "Provider request timed out" : "Provider request failed" };
  } finally {
    if (stream) partialTextByRequest.delete(stream);
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Use the same request builders and license fallback as a host-initiated calendar suggestion.
// @param {object} app - Host interface.
// @param {string} key - Credential selected by the host.
// @param {Function|null} onPartialText - Progress handler.
// @param {string} provider - Requested operation.
// @param {object} request - Data for the selected model.
// @returns {Promise<*>} Model result.
function runProvider(app, key, onPartialText, provider, request) {
  if (provider === "direct") return promptDirectModel(app, request, key, onPartialText);
  if (provider === "amplenote") return promptAmplenoteModel(app, request.prompt, request, key);
  const route = provider === "jev" ? jevKeyRoute(key) : openAiKeyRoute(key);
  return route.request({ questions: request.questions, state: request.state });
}

// ----------------------------------------------------------------------------------------------
// @desc Polls can arrive through a different app object from the original request.
// @param {object} app - Host interface.
// @param {string} requestId - Stream identifier.
// @returns {string} Per-installation stream key.
function streamKey(app, requestId) {
  return JSON.stringify([ app.context?.pluginUUID, app.context?.noteUUID, requestId ]);
}
