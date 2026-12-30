// Exercise the widget client and the production host in separate runtimes with synthetic provider credentials.
import { jest } from "@jest/globals";
import { PROVIDER_DEFAULT_MODEL } from "constants/llm-providers";
import { apiKeySettingFromKeyProvider, configuredProviderEms, SETTING_KEYS } from "constants/settings";
import { readFileSync } from "node:fs";
import { TextDecoder, TextEncoder } from "node:util";
import { runInNewContext } from "node:vm";
import { raceWizardPrompt } from "plan-wizard/wizard-prompt-runner";
import { pluginSettings, setPluginData } from "plugin-data";
import { fastModelOptions, lightModelOptions } from "providers/ai-provider-settings";
import { amplenoteLlmPrompt } from "providers/amplenote-llm";
import { forgetJevFailure, scoreQuestion } from "providers/decisions-endpoint";
import { decisionsEndpointForApp } from "providers/decisions-endpoint-for-app";
import { llmPrompt, llmPromptWithAmplenoteFallback } from "providers/fetch-ai-provider";

const compiledPlugin = readFileSync(new URL("../build/compiled.js", import.meta.url), "utf8");
const generativeProviders = [ "anthropic", "gemini", "grok", "openai" ];
const openAiModel = PROVIDER_DEFAULT_MODEL.openai;
const syntheticKey = "synthetic-provider-secret";
const traffic = [];

// ----------------------------------------------------------------------------------------------
// @desc Keep host settings separate from the embed's cached settings. Record both sides of every bridge call.
// @param {object} settings - Host preferences.
// @returns {Promise<object>} Installed client, host and mock transport.
async function installedDashboard(settings = {}) {
  const transport = jest.fn();
  const plugin = runInNewContext(compiledPlugin, { clearTimeout, fetch: transport, performance, setTimeout, TextDecoder });
  const host = {
    callDecisionModel: jest.fn(),
    callLLM: jest.fn(),
    context: { noteUUID: "dashboard", pluginUUID: "installed" },
    prompt: jest.fn(),
    setSetting: jest.fn(async (key, value) => { settings[key] = value; }),
    settings,
  };
  const app = new Proxy({}, {
    get: (_, action) => async (...args) => {
      traffic.push(JSON.stringify([ action, args ]));
      const reply = await plugin.onEmbedCall(host, action, ...JSON.parse(JSON.stringify(args)));
      const serialized = JSON.stringify(reply);
      traffic.push(serialized);
      return serialized && JSON.parse(serialized);
    },
  });
  setPluginData(await app.init());
  return { app, host, transport };
}

// ----------------------------------------------------------------------------------------------
// @desc Match each provider's wire format without a network request.
// @param {string} provider - API name.
// @param {string} text - Model-generated answer.
// @returns {object} Response with the appropriate JSON envelope.
function modelResponse(provider, text = '{"ok":true}') {
  let body = { choices: [ { message: { content: text } } ] };
  if (provider === "anthropic") body = { content: [ { text } ] };
  if (provider === "gemini") body = { candidates: [ { content: { parts: [ { text } ] } } ] };
  return { json: async () => body, ok: true, status: 200 };
}

afterEach(() => {
  const messages = traffic.splice(0);
  setPluginData({ context: {}, settings: {} });
  forgetJevFailure();
  jest.useRealTimers();
  expect(messages.join("\n")).not.toContain(syntheticKey);
});

test("init and refresh expose availability only, preserving generative and ranking choices", async () => {
  const { app } = await installedDashboard({
    "Anthropic API Key": "  ",
    "Gemini API Key": syntheticKey,
    "Jev Access Token": syntheticKey,
    "LLM API Key": syntheticKey,
    "LLM Provider": "openai",
    "OpenAI API Key": syntheticKey,
    dashboard_api_key_health: syntheticKey,
  });
  await app.refreshDashboardSettings();
  const settings = pluginSettings();
  expect(settings.configuredKeyProviders.sort()).toEqual([ "gemini", "jev", "openai" ]);
  expect(configuredProviderEms(settings).sort()).toEqual([ "gemini", "openai" ]);
  expect(fastModelOptions(settings)).toMatchObject({ apiKey: "", providerEm: "gemini" });
  expect(lightModelOptions(settings)).toBeTruthy();
  for (const provider of [ ...generativeProviders, "jev" ]) {
    expect(settings).not.toHaveProperty(apiKeySettingFromKeyProvider(provider));
  }
});

test("dashboard reads and layout writes still work while unrelated calls and reserved writes are refused", async () => {
  const { app, host } = await installedDashboard();
  host.getTaskDomains = jest.fn().mockResolvedValue([ { name: "Work" } ]);
  host.getSettings = jest.fn();
  expect(await app.getTaskDomains()).toEqual([ { name: "Work" } ]);
  expect(await app.getSettings()).toBeNull();
  expect(await app.constructor()).toBeNull();
  expect(host.getSettings).not.toHaveBeenCalled();
  for (const key of [ "OpenAI API Key", "Jev Access Token", "dashboard_api_key_health", "unrelated" ]) {
    expect(await app.setSetting(key, "value")).toBeNull();
  }
  expect(await app.setSetting(SETTING_KEYS.DASHBOARD_COMPONENTS, "[]")).toBe(true);
  expect(host.setSetting).toHaveBeenCalledTimes(1);
  expect(host.settings[SETTING_KEYS.DASHBOARD_COMPONENTS]).toBe("[]");
});

test("a native key prompt handles cancel, blank input, replacement and storage failures", async () => {
  const { app, host } = await installedDashboard({ "OpenAI API Key": "old-" + syntheticKey });
  host.prompt.mockResolvedValueOnce(null).mockResolvedValueOnce([ " " ]).mockResolvedValueOnce([ " " + syntheticKey + " " ]);
  expect(await app.configureProviderKey("unknown")).toBe(false);
  expect(host.prompt).not.toHaveBeenCalled();
  expect(await app.configureProviderKey("openai")).toBe(false);
  expect(await app.configureProviderKey("openai")).toBe(false);
  expect(host.setSetting).not.toHaveBeenCalled();
  expect(await app.configureProviderKey("openai")).toBe(true);
  expect(host.prompt).toHaveBeenCalledWith(expect.any(String), {
    inputs: [ { label: "OpenAI API Key", type: "secureText" } ],
  });
  expect(host.settings["OpenAI API Key"]).toBe(syntheticKey);
  host.callLLM.mockResolvedValue({ textOutput: "Updated" });
  expect(await amplenoteLlmPrompt(app, "Plan", { aiModel: openAiModel })).toBe("Updated");
  expect(host.callLLM).toHaveBeenCalledWith(expect.objectContaining({ userApiKey: syntheticKey }));
  host.prompt.mockResolvedValue(syntheticKey);
  host.setSetting.mockRejectedValue(new Error(syntheticKey));
  expect(await app.configureProviderKey("jev")).toMatchObject({ embedCallFailed: true });
});

test.each(generativeProviders)("direct %s requests use the matching host credential", async provider => {
  const settings = { [apiKeySettingFromKeyProvider(provider)]: syntheticKey, "LLM Provider": provider };
  const { app, transport } = await installedDashboard(settings);
  transport.mockResolvedValue(modelResponse(provider));
  expect(await llmPrompt(app, null, "Plan", null, null, true)).toEqual({ ok: true });
  const [ url, request ] = transport.mock.calls[0];
  if (provider === "anthropic") expect(request.headers["x-api-key"]).toBe(syntheticKey);
  else if (provider === "gemini") expect(url).toContain("key=" + syntheticKey);
  else expect(request.headers.Authorization).toBe("Bearer " + syntheticKey);
  expect(request.body).toContain("Plan");
});

test.each(generativeProviders)("Amplenote requests select the %s key from the model", async provider => {
  const { app, host } = await installedDashboard({ [apiKeySettingFromKeyProvider(provider)]: syntheticKey });
  host.callLLM.mockResolvedValue({ textOutput: '{"ok":true}' });
  const aiModel = PROVIDER_DEFAULT_MODEL[provider];
  expect(await amplenoteLlmPrompt(app, "Plan", { aiModel, jsonResponse: true })).toEqual({ ok: true });
  expect(host.callLLM).toHaveBeenCalledWith(expect.objectContaining({ model: aiModel, userApiKey: syntheticKey }));
});

test("a declined key retries on the license without a key", async () => {
  const { app, host } = await installedDashboard({ "OpenAI API Key": syntheticKey });
  host.callLLM.mockRejectedValueOnce(new Error("401")).mockResolvedValueOnce(5).mockResolvedValueOnce({ textOutput: "Plan" });
  expect(await amplenoteLlmPrompt(app, "Plan", { aiModel: openAiModel })).toBe("Plan");
  expect(host.callLLM.mock.calls[0][0].userApiKey).toBe(syntheticKey);
  expect(host.callLLM.mock.calls[1][0]).toEqual({ checkQuota: true });
  expect(host.callLLM.mock.calls[2][0]).not.toHaveProperty("userApiKey");
});

test("a key retired since initialization leaves the account license available", async () => {
  const { app, host } = await installedDashboard({ "OpenAI API Key": syntheticKey });
  host.settings["OpenAI API Key"] = "";
  host.callLLM.mockResolvedValue({ textOutput: "Licensed" });
  expect(await amplenoteLlmPrompt(app, "Plan", { aiModel: openAiModel })).toBe("Licensed");
  expect(host.callLLM.mock.calls[0][0]).not.toHaveProperty("userApiKey");
});

test("license-only accounts can generate text without a provider setting", async () => {
  const { app, host, transport } = await installedDashboard();
  host.callLLM.mockImplementation(async options => options.checkQuota ? 10 : { textOutput: "Plan" });
  expect(await llmPromptWithAmplenoteFallback(app, "Generate")).toBe("Plan");
  expect(host.callLLM.mock.calls.at(-1)[0]).not.toHaveProperty("userApiKey");
  expect(transport).not.toHaveBeenCalled();
});

test("license requests retain model inputs and drop credentials and unsupported options", async () => {
  const { app, host } = await installedDashboard();
  const extras = { headers: { custom: "unused" }, userApiKey: "ignored" };
  const textRequest = { input: [], instructions: "Plan", model: openAiModel, reasoningEffort: "low", timeoutMs: 3000 };
  const ratingRequest = { model: "jev", questions: {}, source: "task-rating", state: "project" };
  await app.callLLM({ ...textRequest, ...extras });
  await app.callDecisionModel({ ...ratingRequest, ...extras });
  await app.callLLM({ checkQuota: true, ...extras });
  expect(host.callLLM.mock.calls).toEqual([ [ textRequest ], [ { checkQuota: true } ] ]);
  expect(host.callDecisionModel).toHaveBeenCalledWith(ratingRequest);
});

test("the plan wizard still races a direct model against the license using provider availability", async () => {
  const { app, host, transport } = await installedDashboard({ "OpenAI API Key": syntheticKey });
  host.callLLM.mockImplementation(async options => options.checkQuota ? 5 : null);
  transport.mockResolvedValue(modelResponse("openai"));
  const options = { aiModel: openAiModel, jsonResponse: true };
  const result = await raceWizardPrompt(app, "Plan", options);
  expect(result).toEqual({ ok: true, wizardPromptSource: "direct-provider" });
  expect(host.callLLM.mock.calls.at(-1)[0]).not.toHaveProperty("userApiKey");
  expect(transport).toHaveBeenCalledTimes(1);
});

test("host refuses unsupported models, ignores destination overrides and withholds sensitive errors and replies", async () => {
  const { app, transport } = await installedDashboard({ "OpenAI API Key": syntheticKey });
  expect(await app.requestProvider("other", {})).toHaveProperty("error");
  expect(await app.requestProvider("direct", { modelToUse: "unknown", prompt: "Plan" })).toHaveProperty("error");
  expect(await app.requestProvider("direct", { modelToUse: PROVIDER_DEFAULT_MODEL.gemini, prompt: "Plan" })).toHaveProperty("error");
  expect(transport).not.toHaveBeenCalled();
  const request = { headers: { extra: "unused" }, modelToUse: openAiModel, prompt: "Plan", url: "https://unused.invalid" };
  const echoed = modelResponse("openai", JSON.stringify({ value: syntheticKey }));
  transport.mockRejectedValueOnce(new Error(syntheticKey)).mockResolvedValueOnce(echoed);
  expect(await app.requestProvider("direct", request)).toHaveProperty("error");
  expect(await app.requestProvider("direct", request)).toHaveProperty("error");
  const [ url, options ] = transport.mock.calls[0];
  expect(new URL(url).hostname).toBe("api.openai.com");
  expect(options.headers).not.toHaveProperty("extra");
});

test("Jev-only accounts can score tasks without a generative provider or a license", async () => {
  const { app, host, transport } = await installedDashboard({ "Jev Access Token": syntheticKey });
  const answers = { task: { confidence: 0.5, score: 3, type: "score" } };
  transport.mockResolvedValue({ ok: true, text: async () => JSON.stringify({ answers, model: "jev-latest" }) });
  const endpoint = await decisionsEndpointForApp(app);
  const questions = { task: scoreQuestion("How applicable?", [ "low", "high" ]) };
  const result = await endpoint.rankedResponses({ questions, state: "project" });
  expect(result.providerEm).toBe("jev");
  expect(result.answerFor("task")).toEqual(answers.task);
  expect(result.ratingFor("task")).toBe(4);
  expect(host.callLLM).not.toHaveBeenCalled();
  expect(transport.mock.calls[0][1].headers.Authorization).toBe("Bearer " + syntheticKey);
});

test("a failing Jev score falls back to OpenAI without exposing either credential", async () => {
  const { app, transport } = await installedDashboard({
    "Jev Access Token": "sk-or-" + syntheticKey,
    "OpenAI API Key": syntheticKey,
  });
  const answers = [ { confidence: 0.4, name: "task", score: 0.6, type: "score" } ];
  transport.mockRejectedValueOnce(new Error("Unavailable"))
    .mockResolvedValueOnce({ ok: true, text: async () => JSON.stringify({ answers }) });
  const endpoint = await decisionsEndpointForApp(app);
  const questions = { task: scoreQuestion("How applicable?", [ "low", "high" ]) };
  const result = await endpoint.rankedResponses({ questions, state: "project" });
  expect(result.providerEm).toBe("openai");
  expect(transport.mock.calls[0][1].headers.Authorization).toBe("Bearer sk-or-" + syntheticKey);
  expect(transport.mock.calls[1][1].headers.Authorization).toBe("Bearer " + syntheticKey);
});

test("the wizard can display partial text until the host finishes its stream", async () => {
  jest.useFakeTimers();
  const { app, transport } = await installedDashboard({ "OpenAI API Key": syntheticKey });
  const preview = jest.fn();
  const chunk = content => ({
    done: false,
    value: new TextEncoder().encode("data: " + JSON.stringify({ choices: [ { delta: { content } } ] }) + "\n"),
  });
  const read = jest.fn().mockResolvedValueOnce(chunk("First"))
    .mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve(chunk(" draft")), 600)))
    .mockResolvedValueOnce({ done: true });
  transport.mockResolvedValue({ body: { getReader: () => ({ read }) }, ok: true });
  const result = llmPrompt(app, null, "Plan", openAiModel, null, false, 10, null, preview);
  await jest.advanceTimersByTimeAsync(500);
  expect(preview.mock.calls).toEqual([ [ "First" ] ]);
  await jest.advanceTimersByTimeAsync(1000);
  expect(await result).toBe("First draft");
  const polls = traffic.filter(message => message?.startsWith('["providerProgress"'));
  expect(polls).toHaveLength(2);
  const requestId = JSON.parse(polls[0])[1][0];
  expect(await app.providerProgress(requestId)).toBe("");
});
