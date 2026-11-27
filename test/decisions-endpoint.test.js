// DecisionsEndpoint asks Jev, OpenAI's Decisions API (directly or through Azure), Gemini's Decisions API,
// app.callDecisionModel, or the fast model through ordered routes,
// falls back when a route fails, keeps a failed Jev out of the routes for an hour, and returns every reply as one
// DecisionsResponse; decisionsEndpointForApp chooses those routes from the user's keys and plugin LLM license.
import { jest } from "@jest/globals";
import { SETTING_KEYS } from "constants/settings";
import { setPluginData } from "plugin-data";
import { azureDecisionsUrl, azureKeyRoute, choiceQuestion, DECISIONS_PROVIDER_AZURE, DECISIONS_PROVIDER_GEMINI, DECISIONS_PROVIDER_JEV, DECISIONS_PROVIDER_OPENAI, DecisionsEndpoint, decisionsRoute, forgetJevFailure,
  JEV_FAILURE_COOLDOWN_MILLISECONDS, jevFailedRecently, jevKeyRoute, OPENAI_DECISIONS_ENDPOINT, OPENAI_DECISIONS_MODEL,
  GEMINI_DECISIONS_ENDPOINT, GEMINI_DECISIONS_MODEL, geminiKeyRoute, openAiDecisionsBody, openAiKeyRoute, recordJevFailure,
  scoreQuestion } from "providers/decisions-endpoint";
import { decisionsEndpointForApp } from "providers/decisions-endpoint-for-app";
import DecisionsResponse from "providers/decisions-response";

const SCORE_QUESTIONS = { task_1: scoreQuestion("How applicable is task_1?", ["unrelated", "directly advances the project"]) };
const NOW = Date.UTC(2026, 9, 11, 12);

// ----------------------------------------------------------------------------------------------
// @desc A fetch response whose body is the given JSON value, or the string as text when it is not an object.
// @param {object|string} body - Response body.
// @param {number} [status=200] - HTTP status.
// @returns {object} The slice of a fetch Response the endpoint reads.
function jsonResponse(body, status = 200) {
  const bodyText = typeof body === "string" ? body : JSON.stringify(body);
  return { ok: status >= 200 && status < 300, status, text: async () => bodyText };
}

// ----------------------------------------------------------------------------------------------
// @desc An app whose plugin LLM license has quota, answering decision requests with the given callDecisionModel.
// @param {object} options - { callDecisionModel }: the callDecisionModel mock.
// @returns {object} The app.
function licensedApp({ callDecisionModel }) {
  return { callDecisionModel, callLLM: jest.fn(async ({ checkQuota } = {}) => (checkQuota ? 5 : null)) };
}

beforeEach(() => {
  forgetJevFailure();
  setPluginData({ settings: {} });
});

describe("DecisionsResponse", () => {
  it("reads a zero-based score on the rubric's 1-based scale and normalizes usage names", () => {
    const response = new DecisionsResponse({ answers: { held: { score: 12, type: "score" }, task_1: { confidence: 0.4,
      score: 7.64, type: "score" }, task_2: { type: "refusal" }, task_3: { type: "mystery" } }, providerEm: "openai",
    usage: { prompt_tokens: 12 } });
    expect(response.ratingFor("task_1")).toBe(8.6);
    expect(response.confidenceFor("task_1")).toBe(0.4);
    expect(response.ratingFor("held")).toBe(10);
    expect(response.ratingFor("task_2")).toBeNull();
    expect(response.answerFor("task_3")).toEqual({ type: "refusal" });
    expect(response.ratingFor("missing")).toBeNull();
    expect(response.usage).toEqual({ inputTokens: 12, outputTokens: 0 });
  });
});

describe("DecisionsEndpoint routes", () => {
  it("sends a Jev question object to TypeSafe and returns a DecisionsResponse", async () => {
    const fetchImplementation = jest.fn().mockResolvedValue(jsonResponse({ answers: { task_1: { confidence: 0.5, score: 3,
      type: "score" } }, model: "jev-latest", usage: { input_tokens: 10, output_tokens: 1 } }));
    const endpoint = new DecisionsEndpoint({ routes: [jevKeyRoute("ts-key", { fetchImplementation, useProxy: false })] });
    const response = await endpoint.rankedResponses({ questions: SCORE_QUESTIONS, state: { project: "Diff Digest" } });
    const [url, request] = fetchImplementation.mock.calls[0];
    expect(url).toBe("https://api.typesafe.ai/v1/systemone");
    expect(request.headers.Authorization).toBe("Bearer ts-key");
    expect(JSON.parse(request.body).questions.task_1.criteria).toEqual(["unrelated", "directly advances the project"]);
    expect(response).toBeInstanceOf(DecisionsResponse);
    expect(response).toMatchObject({ model: "jev-latest", providerEm: DECISIONS_PROVIDER_JEV, usage: { inputTokens: 10,
      outputTokens: 1 } });
    expect(response.ratingFor("task_1")).toBe(4);
  });

  it("translates score, predicate, and choice questions for OpenAI and keys its answers by name", async () => {
    const fetchImplementation = jest.fn().mockResolvedValue(jsonResponse({ answers: [{ confidence: 0.4, name: "task_1",
      score: 0.4, type: "score" }, { name: "damaged", probability: 0.2, type: "predicate" },
    { choice: "billing", confidence: 0.9, name: "department", type: "choice" }], model: OPENAI_DECISIONS_MODEL,
    usage: { input_tokens: 80 } }));
    const endpoint = new DecisionsEndpoint({ routes: [openAiKeyRoute("sk-test", { fetchImplementation })] });
    const response = await endpoint.rankedResponses({ questions: { ...SCORE_QUESTIONS, damaged: { instructions: "Is it damaged?",
      type: "predicate" }, department: { choices: [{ description: "Payments", value: "billing" }], instructions: { ask: "Where?" },
      type: "choice" } }, state: "I was charged twice" });
    const [url, request] = fetchImplementation.mock.calls[0];
    expect(url).toBe(OPENAI_DECISIONS_ENDPOINT);
    expect(request.headers.Authorization).toBe("Bearer sk-test");
    expect(JSON.parse(request.body)).toEqual({ input: "I was charged twice", model: OPENAI_DECISIONS_MODEL, questions: [
      { instructions: "How applicable is task_1?", levels: [{ description: "unrelated", label: "1" },
        { description: "directly advances the project", label: "2" }], name: "task_1", type: "score" },
      { instructions: "Is it damaged?", name: "damaged", type: "predicate" },
      { choices: [{ description: "Payments", value: "billing" }], instructions: JSON.stringify({ ask: "Where?" }),
        name: "department", type: "choice" }] });
    expect(response.providerEm).toBe(DECISIONS_PROVIDER_OPENAI);
    expect(response.ratingFor("task_1")).toBe(1.4);
    expect(response.answerFor("damaged")).toEqual({ probability: 0.2, type: "predicate" });
    expect(response.answerFor("department")).toEqual({ choice: "billing", confidence: 0.9, type: "choice" });
    expect(response.usage.inputTokens).toBe(80);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc choiceQuestion builds the criteria object Jev requires (see jev-decisions-live.test.js), refusing fewer than
  //   two choices or a choice without a description, and OpenAI is sent the same choices as described values.
  it("builds a choice question from described criteria and translates it for OpenAI", () => {
    const criteria = { billing: "Payments and refunds", shipping: "Delivery and tracking" };
    const question = choiceQuestion("Which department?", criteria);
    expect(question).toEqual({ criteria, instructions: "Which department?", type: "choice" });
    expect(() => choiceQuestion("Which?", { billing: "Payments" })).toThrow("at least two choices");
    expect(() => choiceQuestion("Which?", ["billing", "shipping"])).toThrow("at least two choices");
    expect(() => choiceQuestion("Which?", { billing: "Payments", shipping: null })).toThrow("Every choice needs a description");
    expect(openAiDecisionsBody({ department: question }, "Where is my parcel?").questions).toEqual([{ choices: [
      { description: "Payments and refunds", value: "billing" }, { description: "Delivery and tracking", value: "shipping" }],
    instructions: "Which department?", name: "department", type: "choice" }]);
  });

  it("names the status when OpenAI rejects a request, and rejects a body with no answers", async () => {
    const rejected = new DecisionsEndpoint({ routes: [openAiKeyRoute("sk-test",
      { fetchImplementation: jest.fn().mockResolvedValue(jsonResponse("nope", 401)) })] });
    await expect(rejected.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" }))
      .rejects.toThrow("OpenAI Decisions answered 401: nope");
    const empty = new DecisionsEndpoint({ routes: [openAiKeyRoute("sk-test",
      { fetchImplementation: jest.fn().mockResolvedValue(jsonResponse({ answers: [] })) })] });
    await expect(empty.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" }))
      .rejects.toThrow("OpenAI Decisions response carried no answers");
    await expect(empty.rankedResponses({ questions: {}, state: "note" })).rejects.toThrow("At least one decision question is required");
  });
});

describe("DecisionsEndpoint fallback", () => {
  it("falls back to OpenAI when Jev fails, then skips Jev until the cooldown passes", async () => {
    let now = NOW;
    const jevRequest = jest.fn().mockRejectedValue(new Error("Jev answered 503: down"));
    const openAiRequest = jest.fn().mockResolvedValue({ answers: { task_1: { score: 5, type: "score" } } });
    const endpoint = new DecisionsEndpoint({ clock: () => now, routes: [decisionsRoute(DECISIONS_PROVIDER_JEV, jevRequest),
      decisionsRoute(DECISIONS_PROVIDER_OPENAI, openAiRequest)] });
    expect(endpoint.providerEm).toBe(DECISIONS_PROVIDER_JEV);
    const first = await endpoint.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" });
    expect(first.providerEm).toBe(DECISIONS_PROVIDER_OPENAI);
    expect(jevFailedRecently(now)).toBe(true);
    await endpoint.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" });
    expect(jevRequest).toHaveBeenCalledTimes(1);
    expect(endpoint.providerEm).toBe(DECISIONS_PROVIDER_OPENAI);
    now += JEV_FAILURE_COOLDOWN_MILLISECONDS;
    jevRequest.mockResolvedValueOnce({ answers: { task_1: { score: 8, type: "score" } } });
    const recovered = await endpoint.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" });
    expect(recovered.providerEm).toBe(DECISIONS_PROVIDER_JEV);
    expect(jevRequest).toHaveBeenCalledTimes(2);
  });

  it("keeps asking Jev when it is the only route, and throws the last error when every route fails", async () => {
    recordJevFailure(Date.now());
    const jevOnly = new DecisionsEndpoint({ routes: [decisionsRoute(DECISIONS_PROVIDER_JEV,
      jest.fn().mockRejectedValue(new Error("Jev answered 401: bad key")))] });
    await expect(jevOnly.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" })).rejects.toThrow("bad key");
  });

  it("holds one dispatcher permit, named by scorerEm, across the whole request", async () => {
    const providerDispatch = { generative: jest.fn(), jev: jest.fn(async (request, { signal }) => {
      expect(signal).toBe("abort-signal");
      return request();
    }) };
    const endpoint = DecisionsEndpoint.fromRequester(async () => ({ answers: { task_1: { score: 1, type: "score" } } }))
      .withProviderDispatch({ providerDispatch, signal: "abort-signal" });
    const response = await endpoint.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" });
    expect(response.ratingFor("task_1")).toBe(2);
    expect(providerDispatch.jev).toHaveBeenCalledTimes(1);
    expect(providerDispatch.generative).not.toHaveBeenCalled();
  });

  it("does not record a Jev failure from an injected request", async () => {
    const injected = DecisionsEndpoint.fromRequester(jest.fn().mockRejectedValue(new Error("test rejection")));
    await expect(injected.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" })).rejects.toThrow("test rejection");
    expect(jevFailedRecently()).toBe(false);
  });
});

describe("decisionsEndpointForApp", () => {
  it("asks Jev first and OpenAI second when both keys are set, and OpenAI first once Jev has failed", async () => {
    setPluginData({ settings: { [SETTING_KEYS.JEV_ACCESS_TOKEN]: "ts-key", [SETTING_KEYS.LLM_API_KEY_OPENAI]: "sk-key" } });
    const healthy = await decisionsEndpointForApp({});
    expect(healthy.routes.map(route => route.providerEm)).toEqual([DECISIONS_PROVIDER_JEV, DECISIONS_PROVIDER_OPENAI]);
    expect(healthy.scorerEm).toBe("jev");
    recordJevFailure(NOW);
    const afterFailure = await decisionsEndpointForApp({}, { now: NOW + 1000 });
    expect(afterFailure.providerEm).toBe(DECISIONS_PROVIDER_OPENAI);
  });

  it("rates with OpenAI Decisions when only an OpenAI key is set, rather than with the fast model", async () => {
    setPluginData({ settings: { [SETTING_KEYS.LLM_API_KEY_OPENAI]: "sk-key" } });
    const endpoint = await decisionsEndpointForApp({});
    expect(endpoint.routes.map(route => route.providerEm)).toEqual([DECISIONS_PROVIDER_OPENAI]);
    expect(endpoint.scorerEm).toBe("jev");
  });

  it("asks app.callDecisionModel for Jev on the plugin LLM license, and OpenAI with a key once it has failed", async () => {
    setPluginData({ settings: { [SETTING_KEYS.LLM_API_KEY_OPENAI]: "openai-key" } });
    const callDecisionModel = jest.fn().mockRejectedValueOnce(Object.assign(new Error("quota exhausted"), { status: 402 }));
    const originalFetch = globalThis.fetch;
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse({
      answers: [{ name: "task_1", score: 6, type: "score" }], model: OPENAI_DECISIONS_MODEL }));
    globalThis.fetch = fetchMock;
    try {
      const endpoint = await decisionsEndpointForApp(licensedApp({ callDecisionModel }));
      expect(endpoint.routes.map(route => route.providerEm)).toEqual([DECISIONS_PROVIDER_JEV, DECISIONS_PROVIDER_OPENAI]);
      const response = await endpoint.rankedResponses({ questions: SCORE_QUESTIONS, state: { project: "Diff Digest" } });
      expect(response).toMatchObject({ model: OPENAI_DECISIONS_MODEL, providerEm: DECISIONS_PROVIDER_OPENAI });
      expect(response.ratingFor("task_1")).toBe(7);
      expect(callDecisionModel).toHaveBeenCalledWith(expect.objectContaining({ model: "jev-latest", questions: SCORE_QUESTIONS,
        source: "task-rating", state: { project: "Diff Digest" } }));
      expect(fetchMock.mock.calls[0][0]).toBe(OPENAI_DECISIONS_ENDPOINT);
      expect(jevFailedRecently()).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  // ----------------------------------------------------------------------------------------------
  // @desc callDecisionModel answers in Jev's shape for score and choice questions and names a predicate "noul";
  //   the route asks a predicate as "noul" and reads its answer back as a predicate.
  it("reads callDecisionModel's answers, including a noul answer, as Jev answers", async () => {
    const questions = { duration_1: choiceQuestion("How many minutes?", { 30: "30 minutes", 60: "60 minutes" }),
      is_meeting: { instructions: "Is this a meeting?", type: "predicate" }, task_1: SCORE_QUESTIONS.task_1 };
    const callDecisionModel = jest.fn().mockResolvedValue({ answers: { duration_1: { choice: "60", type: "choice" },
      is_meeting: { noul: 0.92, type: "noul" }, task_1: { score: 0.4, type: "score" } }, resolvedModel: "jev-1.13.0" });
    const endpoint = await decisionsEndpointForApp(licensedApp({ callDecisionModel }));
    const response = await endpoint.rankedResponses({ questions, state: {} });
    expect(callDecisionModel.mock.calls[0][0].questions.is_meeting.type).toBe("noul");
    expect(response.model).toBe("jev-1.13.0");
    expect(response.answerFor("duration_1")).toMatchObject({ choice: "60", type: "choice" });
    expect(response.answerFor("is_meeting")).toEqual({ probability: 0.92, type: "predicate" });
    expect(response.ratingFor("task_1")).toBe(1.4);
  });

  it("does not ask callDecisionModel when the plugin LLM license has no quota", async () => {
    const callDecisionModel = jest.fn();
    const app = { callDecisionModel, callLLM: jest.fn().mockRejectedValue(new Error("app.callLLM has no quota remaining")) };
    expect(await decisionsEndpointForApp(app, { includeFastScore: false })).toBeNull();
    expect(callDecisionModel).not.toHaveBeenCalled();
  });

  it("falls to the fast model only when no decision model can be asked, and to null without one", async () => {
    expect(await decisionsEndpointForApp({})).toBeNull();
    setPluginData({ settings: { [SETTING_KEYS.LLM_API_KEY_GEMINI]: "gemini-key" } });
    const promptRunner = jest.fn().mockResolvedValue({ ratings: { task_1: 9 } });
    const endpoint = await decisionsEndpointForApp({}, { promptRunner });
    expect(endpoint.scorerEm).toBe("generative");
    const response = await endpoint.rankedResponses({ questions: SCORE_QUESTIONS, state: { project: "Diff Digest" } });
    expect(response.providerEm).toBe("generative");
    expect(response.ratingFor("task_1")).toBe(9);
    expect(await decisionsEndpointForApp({}, { includeFastScore: false })).toBeNull();
  });
});

describe("Azure and Gemini Decisions routes", () => {
  const durationQuestion = choiceQuestion("How many minutes?", { 30: "30 minutes", 60: "60 minutes" });

  it("sends Azure the OpenAI body with the deployment as its model and the key in an api-key header", async () => {
    const fetchImplementation = jest.fn().mockResolvedValue(jsonResponse({ answers: [{ choice: "60", confidence: 0.7,
      name: "duration_1", type: "choice" }], model: "gpt-6-luna", usage: { input_tokens: 40 } }));
    const route = azureKeyRoute("azure-key", { deployment: "luna-deployment", endpoint: "https://acme.openai.azure.com/",
      fetchImplementation });
    const response = await new DecisionsEndpoint({ routes: [route] }).rankedResponses({ questions: { duration_1: durationQuestion },
      state: { task: "Email Stripe" } });
    const [url, request] = fetchImplementation.mock.calls[0];
    expect(url).toBe("https://acme.openai.azure.com/openai/v1/decisions");
    expect(request.headers["api-key"]).toBe("azure-key");
    expect(request.headers.Authorization).toBeUndefined();
    expect(JSON.parse(request.body)).toEqual(openAiDecisionsBody({ duration_1: durationQuestion }, { task: "Email Stripe" },
      "luna-deployment"));
    expect(response.providerEm).toBe(DECISIONS_PROVIDER_AZURE);
    expect(response.answerFor("duration_1")).toEqual({ choice: "60", confidence: 0.7, type: "choice" });
  });

  it("accepts an Azure resource URL with or without the Decisions path", () => {
    expect(azureDecisionsUrl("https://acme.openai.azure.com")).toBe("https://acme.openai.azure.com/openai/v1/decisions");
    expect(azureDecisionsUrl("https://acme.openai.azure.com/openai/v1/")).toBe("https://acme.openai.azure.com/openai/v1/decisions");
    expect(azureDecisionsUrl("https://acme.openai.azure.com/openai/v1/decisions")).toBe("https://acme.openai.azure.com/openai/v1/decisions");
    expect(() => azureDecisionsUrl("")).toThrow("An Azure OpenAI endpoint is required");
  });

  it("sends Gemini name-keyed questions and reads its noul, choice, and score answers", async () => {
    const fetchImplementation = jest.fn().mockResolvedValue(jsonResponse({ answers: {
      damaged: { confidence: 0.97, noul: 0.03, type: "noul" },
      duration_1: { choice: "60", confidence: 0.8, probabilities: { 30: 0.2, 60: 0.8 }, type: "choice" },
      task_1: { confidence: 0.6, legend: { 0: "unrelated", 1: "directly advances the project" }, probabilities: { 1: 0.6, 0: 0.4 },
        score: 0.6, type: "score" } }, usage: { total_input_tokens: 55, total_output_tokens: 0 } }));
    const route = geminiKeyRoute("gemini-key", { fetchImplementation });
    const response = await new DecisionsEndpoint({ routes: [route] }).rankedResponses({ questions: { ...SCORE_QUESTIONS,
      damaged: { instructions: "Is it damaged?", type: "predicate" }, duration_1: durationQuestion }, state: "I was charged twice" });
    const [url, request] = fetchImplementation.mock.calls[0];
    expect(url).toBe(GEMINI_DECISIONS_ENDPOINT);
    expect(request.headers["x-goog-api-key"]).toBe("gemini-key");
    expect(JSON.parse(request.body)).toEqual({ input: "I was charged twice", model: GEMINI_DECISIONS_MODEL, questions: {
      damaged: { instructions: "Is it damaged?", type: "noul" },
      duration_1: { criteria: { 30: "30 minutes", 60: "60 minutes" }, instructions: "How many minutes?", type: "choice" },
      task_1: { criteria: ["unrelated", "directly advances the project"], instructions: "How applicable is task_1?", type: "score" } } });
    expect(response).toMatchObject({ model: GEMINI_DECISIONS_MODEL, providerEm: DECISIONS_PROVIDER_GEMINI,
      usage: { inputTokens: 55, outputTokens: 0 } });
    expect(response.answerFor("damaged")).toEqual({ probability: 0.03, type: "predicate" });
    expect(response.answerFor("duration_1")).toEqual({ choice: "60", confidence: 0.8, type: "choice" });
    expect(response.answerFor("task_1").probabilities).toEqual([0.4, 0.6]);
    expect(response.ratingFor("task_1", { levelCount: 2 })).toBe(1.6);
  });

  it("names the status when Gemini rejects a request, and rejects a body with no answers", async () => {
    const rejected = new DecisionsEndpoint({ routes: [geminiKeyRoute("gemini-key",
      { fetchImplementation: jest.fn().mockResolvedValue(jsonResponse("bad key", 403)) })] });
    await expect(rejected.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" })).rejects.toThrow("Gemini Decisions answered 403: bad key");
    const empty = new DecisionsEndpoint({ routes: [geminiKeyRoute("gemini-key",
      { fetchImplementation: jest.fn().mockResolvedValue(jsonResponse({ answers: {} })) })] });
    await expect(empty.rankedResponses({ questions: SCORE_QUESTIONS, state: "note" })).rejects.toThrow("Gemini Decisions response carried no answers");
  });
});
