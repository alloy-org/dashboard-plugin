// Tests for fast-model resolution: the model and API key a short-timeout caller (the plan wizard) should use,
// and the wizard's option builder that wraps it. The behavior under test is that a model is never named without
// the key that authenticates it, which is what a request carrying `key=null` demonstrated was possible.
import { SETTING_KEYS } from "constants/settings";
import { WIZARD_LLM_TIMEOUT_SECONDS } from "plan-wizard/plan-models";
import { AUDIT_LLM_TIMEOUT_SECONDS, auditLlmOptions, incidentalLlmOptions, lightLlmOptions,
  wizardLlmOptions } from "plan-wizard/wizard-prompt-diagnostics";
import { fastModelOptions, incidentalModelOptions, lightModelOptions } from "providers/ai-provider-settings";

describe("fastModelOptions", () => {
  it("prefers Gemini's flash tier when a Gemini key is stored, even under another configured provider", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_GEMINI]: "gemini-key",
      [SETTING_KEYS.LLM_API_KEY_OPENAI]: "openai-key", [SETTING_KEYS.LLM_PROVIDER_MODEL]: "openai" };
    expect(fastModelOptions(settings)).toEqual({ aiModel: "gemini-3.5-flash-lite", apiKey: "gemini-key",
      providerEm: "gemini", reasoningEffort: null });
  });

  it("uses the dashboard's own configured provider when no Gemini key is stored", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_ANTHROPIC]: "anthropic-key",
      [SETTING_KEYS.LLM_API_KEY_OPENAI]: "openai-key", [SETTING_KEYS.LLM_PROVIDER_MODEL]: "anthropic-sonnet" };
    expect(fastModelOptions(settings)).toEqual({ aiModel: "claude-haiku-5-5", apiKey: "anthropic-key",
      providerEm: "anthropic", reasoningEffort: null });
  });

  it("falls back to any keyed provider when the dashboard provider itself has no key", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_GROK]: "grok-key", [SETTING_KEYS.LLM_PROVIDER_MODEL]: "none" };
    expect(fastModelOptions(settings)).toEqual({ aiModel: "grok-4.3", apiKey: "grok-key", providerEm: "grok",
      reasoningEffort: null });
  });

  it("names no model when no provider has a key, rather than one that cannot authenticate", () => {
    expect(fastModelOptions({ [SETTING_KEYS.LLM_PROVIDER_MODEL]: "openai" })).toBeNull();
    expect(fastModelOptions({})).toBeNull();
  });

  it("treats a blank stored key as no key", () => {
    expect(fastModelOptions({ [SETTING_KEYS.LLM_API_KEY_GEMINI]: "   " })).toBeNull();
  });

  // OpenAI's fast tier is a reasoning model rather than a small one, so it only answers inside the wizard's budget
  // with its reasoning capped. Left uncapped it spent the whole sixty seconds deliberating and returned nothing.
  it("caps the reasoning budget when OpenAI's fast tier is a reasoning model", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_OPENAI]: "openai-key", [SETTING_KEYS.LLM_PROVIDER_MODEL]: "openai" };
    expect(fastModelOptions(settings)).toEqual({ aiModel: "gpt-6.2-sol", apiKey: "openai-key", providerEm: "openai",
      reasoningEffort: "low" });
  });
});

describe("wizardLlmOptions", () => {
  it("carries the resolved model and its key alongside the wizard's timeout", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_GEMINI]: "gemini-key" };
    expect(wizardLlmOptions(settings)).toEqual({ aiModel: "gemini-3.5-flash-lite", apiKey: "gemini-key",
      jsonResponse: true, timeoutSeconds: WIZARD_LLM_TIMEOUT_SECONDS });
  });

  it("omits the model entirely when no provider is keyed, leaving Ample Agent Pro to supply its own", () => {
    const options = wizardLlmOptions({});
    expect(options).toEqual({ jsonResponse: true, timeoutSeconds: WIZARD_LLM_TIMEOUT_SECONDS });
    expect("aiModel" in options).toBe(false);
    expect("apiKey" in options).toBe(false);
  });
});

describe("incidentalModelOptions", () => {
  // Incidental text, such as an agenda suggestion's benefit sentence, needs no deliberation, so OpenAI is asked for its
  // small model with reasoning off rather than the reasoning model its fast tier names.
  it("asks OpenAI for its small model with reasoning switched off", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_OPENAI]: "openai-key", [SETTING_KEYS.LLM_PROVIDER_MODEL]: "openai" };
    expect(incidentalModelOptions(settings)).toEqual({ aiModel: "gpt-5.4-mini", apiKey: "openai-key", providerEm: "openai",
      reasoningEffort: "none" });
  });

  it("uses the fast tier for a provider with no smaller incidental model", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_ANTHROPIC]: "anthropic-key", [SETTING_KEYS.LLM_PROVIDER_MODEL]: "anthropic" };
    expect(incidentalModelOptions(settings)).toEqual(fastModelOptions(settings));
  });

  it("names no model when no provider has a key", () => {
    expect(incidentalModelOptions({})).toBeNull();
    expect(incidentalLlmOptions({})).toEqual({ jsonResponse: true, timeoutSeconds: WIZARD_LLM_TIMEOUT_SECONDS });
  });
});

describe("lightLlmOptions", () => {
  // Light-reasoning work asks Gemini's flash-lite model: directly with a Gemini key, otherwise through callLLM while the
  // direct leg falls back to the keyed provider's small model rather than its reasoning fast tier.
  it("asks Gemini's flash-lite directly when a Gemini key is stored", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_GEMINI]: "gemini-key", [SETTING_KEYS.LLM_API_KEY_OPENAI]: "openai-key" };
    expect(lightLlmOptions(settings)).toEqual({ aiModel: "gemini-3.5-flash-lite", amplenoteAiModel: "gemini-3.5-flash-lite",
      amplenoteReasoningEffort: null, apiKey: "gemini-key", jsonResponse: true, timeoutSeconds: WIZARD_LLM_TIMEOUT_SECONDS });
  });

  it("asks callLLM for flash-lite and OpenAI for its small model when only an OpenAI key is stored", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_OPENAI]: "openai-key", [SETTING_KEYS.LLM_PROVIDER_MODEL]: "openai" };
    expect(lightModelOptions(settings)).toEqual(incidentalModelOptions(settings));
    expect(lightLlmOptions(settings)).toEqual({ aiModel: "gpt-5.4-mini", amplenoteAiModel: "gemini-3.5-flash-lite",
      amplenoteReasoningEffort: null, apiKey: "openai-key", jsonResponse: true, reasoningEffort: "none",
      timeoutSeconds: WIZARD_LLM_TIMEOUT_SECONDS });
  });

  it("still names flash-lite for callLLM when no provider has a key", () => {
    expect(lightLlmOptions({})).toEqual({ amplenoteAiModel: "gemini-3.5-flash-lite", amplenoteReasoningEffort: null,
      jsonResponse: true, timeoutSeconds: WIZARD_LLM_TIMEOUT_SECONDS });
  });
});

describe("auditLlmOptions", () => {
  it("asks the default OpenAI model at its default reasoning, directly only with an OpenAI key", () => {
    const settings = { [SETTING_KEYS.LLM_API_KEY_GEMINI]: "gemini-key", [SETTING_KEYS.LLM_API_KEY_OPENAI]: "openai-key" };
    expect(auditLlmOptions(settings)).toEqual({ aiModel: "gpt-6.2-astra", amplenoteAiModel: "gpt-6.2-astra", apiKey: "openai-key",
      jsonResponse: true, timeoutSeconds: AUDIT_LLM_TIMEOUT_SECONDS });
    expect(auditLlmOptions({ [SETTING_KEYS.LLM_API_KEY_GEMINI]: "gemini-key" })).toEqual({ amplenoteAiModel: "gpt-6.2-astra",
      jsonResponse: true, timeoutSeconds: AUDIT_LLM_TIMEOUT_SECONDS });
  });
});
