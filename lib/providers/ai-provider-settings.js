import { apiKeyBucketFromLlmProvider, apiKeyFromProvider, configuredProviderEms, hasProviderKey, IS_TEST_ENVIRONMENT, SETTING_KEYS } from "constants/settings"
import {
  AUDIT_MODEL,
  DEFAULT_MODEL_TOKEN_LIMIT,
  LIGHT_REASONING_MODEL,
  MODELS_PER_PROVIDER,
  MODEL_TOKEN_LIMITS,
  PROVIDER_DEFAULT_MODEL,
  FAST_TIER_REASONING_EFFORT,
  INCIDENTAL_TIER_REASONING_EFFORT,
  PROVIDER_FAST_MODEL,
  PROVIDER_INCIDENTAL_MODEL,
  PROVIDER_ENDPOINTS,
} from "constants/llm-providers"
import { pluginSettings } from "plugin-data"
import { logIfEnabled } from "util/log"

// The plugin listing the AI upsell opens when the account has neither a plugin LLM license nor a configured key.
export const AMPLE_AGENT_PRO_URL = "https://www.amplenote.com/plugins/ample_agent_pro";

// --------------------------------------------------------------------------
export function preferredModels() {
  const providerEm = pluginSettings()[SETTING_KEYS.LLM_PROVIDER_MODEL];
  if (!providerEm || providerEm === 'none') return [];
  const bucketEm = apiKeyBucketFromLlmProvider(providerEm) || providerEm;
  const models = MODELS_PER_PROVIDER[bucketEm];
  if (!models || models.length === 0) return [];
  const defaultModel = PROVIDER_DEFAULT_MODEL[bucketEm];
  if (defaultModel) {
    return [defaultModel, ...models.filter(m => m !== defaultModel)];
  }
  return [...models];
}

// [Claude] Task: read per-provider API key from embed-side settings with backward-compat fallback
// Prompt: "store the API key in a settings key that corresponds to the provider"
// Date: 2026-04-04 | Model: claude-4.6-opus-high-thinking
// [Claude claude-opus-4-7] Refactor: read from pluginSettings() rather than app.settings;
//   still takes `app` because it may need to surface a user-facing alert.
// --------------------------------------------------------------------------
export function apiKeyFromApp(app, providerEm) {
  const settings = pluginSettings();
  const providerSettingKey = apiKeyFromProvider(providerEm);
  if (providerSettingKey && settings[providerSettingKey]) {
    return settings[providerSettingKey].trim();
  }
  const legacyKey = settings["LLM API Key"];
  if (legacyKey) return legacyKey.trim();
  if (IS_TEST_ENVIRONMENT) {
    throw new Error(`Couldnt find a ${ providerEm } key in ${ JSON.stringify(Object.keys(settings)) }`);
  } else {
    app.alert("Please configure your API key in plugin settings.");
  }
  return null;
}

// --------------------------------------------------------------------------
export function modelTokenLimit(model) {
  return MODEL_TOKEN_LIMITS[model] || DEFAULT_MODEL_TOKEN_LIMIT;
}

// --------------------------------------------------------------------------
// Get the API endpoint URL for a given provider and model
// Some providers (like Gemini) include the model name and/or API key in the URL
// See: https://ai.google.dev/gemini-api/docs/text-generation#generate-text
export function providerEndpointUrl(model, apiKey) {
  const providerEm = providerFromModel(model);
  let endpoint = PROVIDER_ENDPOINTS[providerEm];
  endpoint = endpoint.replace('{model-name}', model);
  // Gemini uses API key as URL query parameter
  if (providerEm === "gemini") {
    endpoint = `${ endpoint }?key=${ apiKey }`;
  }
  // Anthropic blocks CORS requests, so we route through a proxy
  return endpoint;
}

// --------------------------------------------------------------------------
// Determine which provider a model belongs to based on the model name
export function providerFromModel(model) {
  for (const [providerEm, models] of Object.entries(MODELS_PER_PROVIDER)) {
    if (models.includes(model)) {
      return providerEm;
    }
  }
  throw new Error(`Model ${ model } not found in any provider`);
}

// --------------------------------------------------------------------------
export function providerNameFromProviderEm(providerEm) {
  const providerNames = {
    anthropic: "Anthropic",
    deepseek: "DeepSeek",
    gemini: "Gemini",
    grok: "Grok",
    openai: "OpenAI",
    perplexity: "Perplexity",
  };
  return providerNames[providerEm] || providerEm.charAt(0).toUpperCase() + providerEm.slice(1);
}

// ----------------------------------------------------------------------------------------------
// @desc Choose the fast model and matching API key for a caller that must answer inside a short timeout, such as the
//   plan wizard's one-minute budget. Naming a model alone is not enough: makeRequest resolves the key from whichever
//   provider the model belongs to, so a model the user has no key for produces a request with a null key rather than
//   a fallback. This returns the model and its key together, and only ever names a provider the user has a key for.
//
//   Gemini is preferred when configured because its flash tier is the fastest of the registered options; otherwise
//   the dashboard's own configured provider is used, and any other keyed provider only as a last resort. A provider
//   with no fast tier falls back to its default model, which is still better than a request that cannot authenticate.
// @param {Object} settings - Settings map, normally pluginSettings().
// @returns {Object|null} An object with the following properties, or null when no provider has a usable key:
//   - {string} aiModel - The model id to request
//   - {string} apiKey - Empty in an installed embed, where the host supplies the key
//   - {string} providerEm - The provider bucket the model and key came from
//   - {string|null} reasoningEffort - The capped reasoning budget for a provider whose fast tier is a reasoning
//     model, or null for a provider whose fast tier is already a small model
export function fastModelOptions(settings) {
  const keyedProviderEms = configuredProviderEms(settings);
  if (!keyedProviderEms.length) return null;
  const dashboardBucket = apiKeyBucketFromLlmProvider(settings?.[SETTING_KEYS.LLM_PROVIDER_MODEL]);
  const preferenceOrder = ["gemini", dashboardBucket, ...keyedProviderEms];
  const chosenProviderEm = preferenceOrder.find(providerEm => providerEm && keyedProviderEms.includes(providerEm));
  if (!chosenProviderEm) return null;
  const aiModel = PROVIDER_FAST_MODEL[chosenProviderEm] || PROVIDER_DEFAULT_MODEL[chosenProviderEm] || null;
  const apiKey = (settings?.[apiKeyFromProvider(chosenProviderEm)] || "").trim();
  if (!aiModel) return null;
  const reasoningEffort = chosenProviderEm === "openai" ? FAST_TIER_REASONING_EFFORT : null;
  return { aiModel, apiKey, providerEm: chosenProviderEm, reasoningEffort };
}

// ----------------------------------------------------------------------------------------------
// @desc Choose the model and matching API key for incidental text, such as the benefit sentence on an agenda
//   suggestion, where a quick answer matters more than a considered one. The provider is chosen exactly as
//   fastModelOptions chooses it; a provider with a smaller incidental model is asked for that model with its
//   reasoning switched off, and any other provider answers with its fast tier.
// @param {Object} settings - Settings map, normally pluginSettings().
// @returns {Object|null} { aiModel, apiKey, providerEm, reasoningEffort }, as fastModelOptions returns, or null when
//   no provider has a usable key.
export function incidentalModelOptions(settings) {
  const fastOptions = fastModelOptions(settings);
  if (!fastOptions) return null;
  const incidentalModel = PROVIDER_INCIDENTAL_MODEL[fastOptions.providerEm];
  if (!incidentalModel) return fastOptions;
  const reasoningEffort = fastOptions.providerEm === "openai" ? INCIDENTAL_TIER_REASONING_EFFORT : null;
  return { ...fastOptions, aiModel: incidentalModel, reasoningEffort };
}

// ----------------------------------------------------------------------------------------------
// @desc Choose the direct-provider model and key for light-reasoning work. A stored Gemini key asks for
//   LIGHT_REASONING_MODEL directly; without one, the direct request falls back to the keyed provider's incidental
//   tier, since LIGHT_REASONING_MODEL can only be reached through app.callLLM.
// @param {Object} settings - Settings map, normally pluginSettings().
// @returns {Object|null} { aiModel, apiKey, providerEm, reasoningEffort }, as fastModelOptions returns, or null when
//   no provider has a usable key.
export function lightModelOptions(settings) {
  const geminiKey = (settings?.[apiKeyFromProvider("gemini")] || "").trim();
  if (hasProviderKey(settings, "gemini")) return { aiModel: LIGHT_REASONING_MODEL, apiKey: geminiKey, providerEm: "gemini", reasoningEffort: null };
  return incidentalModelOptions(settings);
}

// ----------------------------------------------------------------------------------------------
// @desc Choose the direct-provider model and key for an audit, which asks AUDIT_MODEL at its default reasoning. Only
//   an OpenAI key can authenticate it directly; without one the audit is answered by app.callLLM alone.
// @param {Object} settings - Settings map, normally pluginSettings().
// @returns {Object|null} { aiModel, apiKey, providerEm, reasoningEffort }, or null when no OpenAI key is stored.
export function auditModelOptions(settings) {
  const openaiKey = (settings?.[apiKeyFromProvider("openai")] || "").trim();
  if (!hasProviderKey(settings, "openai")) return null;
  return { aiModel: AUDIT_MODEL, apiKey: openaiKey, providerEm: "openai", reasoningEffort: null };
}
