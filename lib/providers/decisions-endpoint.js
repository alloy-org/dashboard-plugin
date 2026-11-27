// Ask a decisions model to score, choose, or check a shared piece of state, and read every reply as a
// DecisionsResponse. Callers build the questions Jev accepts (a name-keyed object, score questions carrying an ordered
// criteria list, choice questions a criteria object describing each choice) and never learn which model answered. An
// endpoint holds an ordered list of routes, each one way of asking: Jev with a key, Jev through app.callDecisionModel,
// OpenAI's Decisions API with a key (directly or through an Azure OpenAI deployment), Google's Gemini Decisions API with a
// key, or the generative fast model. A request goes to the first route and moves to
// the next when that one fails. A failed Jev route is remembered for JEV_FAILURE_COOLDOWN_MILLISECONDS, so later
// requests and later endpoints skip it rather than waiting on it again; decisionsEndpointForApp reads the same record
// when choosing routes. The record is held in memory, so the host plugin and the dashboard, which run as separate
// bundles, each keep their own.
//
// OpenAI (and Azure, which serves the same API) takes a question array, an input string, and score levels of
// { label, description }. Gemini takes name-keyed questions like Jev, but calls the state `input` and a yes/no question
// "noul", and answers a noul with its probability under that name. The translations stay inside this module. Both decision models index a rubric from zero, so DecisionsResponse.ratingFor reads either one
// on the 1-based scale.
import DecisionsResponse from "providers/decisions-response";
import { requestJevAnswers } from "providers/jev-client";
import { logIfEnabled } from "util/log";

export const DECISIONS_PROVIDER_AZURE = "azure";
export const DECISIONS_PROVIDER_GEMINI = "gemini";
export const DECISIONS_PROVIDER_GENERATIVE = "generative";
export const DECISIONS_PROVIDER_JEV = "jev";
export const DECISIONS_PROVIDER_OPENAI = "openai";
// How long a failed Jev request keeps Jev out of the routes. Long enough that an outage or an exhausted key is not
// retried on every batch of a pass, short enough that Jev is back in use within the session.
export const JEV_FAILURE_COOLDOWN_MILLISECONDS = 60 * 60 * 1000;
export const AZURE_DECISIONS_PATH = "/openai/v1/decisions";
export const GEMINI_DECISIONS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/decisions";
export const GEMINI_DECISIONS_MODEL = "gemini-decision-1";
export const OPENAI_DECISIONS_ENDPOINT = "https://api.openai.com/v1/decisions";
export const OPENAI_DECISIONS_MODEL = "gpt-6-luna";
const DECISIONS_TIMEOUT_MILLISECONDS = 30000;
const ENDPOINT_LOG_LABEL = "[decisions-endpoint]";

let jevFailedAt = null; // {number|null} Epoch milliseconds of the most recent failed Jev request in this bundle.
const requestObservers = new Set(); // {Set<function>} Each called with { questions, state } as a request is made.

// ----------------------------------------------------------------------------------------------
// @desc Rate one piece of state through the first route that answers. scorerEm tells a caller how to size its work:
//   "jev" for a decision model, which rates hundreds of tasks cheaply, or "generative" for the fast model, which
//   costs far more per task. It also names the provider permit a dispatched request waits for.
export class DecisionsEndpoint {
  clock; // {function} () => epoch milliseconds, injected for tests.
  providerDispatch; // {object|null} A work runtime's provider dispatcher; each request then waits for a permit.
  routes; // {Array<object>} { providerEm, recordsJevFailure, request }, tried in order.
  scorerEm; // {string} "jev" or "generative".
  signal; // {AbortSignal|null} Gives up a request still waiting for its permit.

  // ----------------------------------------------------------------------------------------------
  // @desc Hold the routes a request may take.
  // @param {object} options - An object with the following properties:
  //   - {function} [clock=Date.now] - Injected for tests
  //   - {object|null} [providerDispatch=null] - The dispatcher whose scorerEm permit each request waits for
  //   - {Array<object>} routes - At least one route, as decisionsRoute, jevKeyRoute, or openAiKeyRoute builds
  //   - {string} [scorerEm="jev"] - "jev" for a decision model, "generative" for the fast model
  //   - {AbortSignal|null} [signal=null] - Gives up a request still waiting for its permit
  constructor({ clock = () => Date.now(), providerDispatch = null, routes, scorerEm = "jev", signal = null }) {
    if (!Array.isArray(routes) || !routes.length) throw new Error("A decisions endpoint needs at least one route");
    Object.assign(this, { clock, providerDispatch, routes, scorerEm, signal });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc An endpoint that asks one injected request. It never records a Jev failure, so a test that rejects does
  //   not change which routes a later endpoint is given.
  // @param {function} requestAnswers - async ({ questions, state }) => { answers, model, usage }, answers name-keyed.
  // @param {object} [options] - { providerEm = "jev", scorerEm = "jev" }.
  // @returns {DecisionsEndpoint} The endpoint.
  static fromRequester(requestAnswers, { providerEm = DECISIONS_PROVIDER_JEV, scorerEm = "jev" } = {}) {
    return new DecisionsEndpoint({ routes: [{ providerEm, recordsJevFailure: false, request: requestAnswers }], scorerEm });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc The provider the next request would ask first.
  // @returns {string} "jev", "openai", or "generative".
  get providerEm() {
    return this._orderedRoutes()[0].providerEm;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Ask the routes in order until one answers. A route that throws is logged and the next is asked; a failed
  //   Jev route is recorded so it is skipped for JEV_FAILURE_COOLDOWN_MILLISECONDS. With a dispatcher, the whole
  //   request, fallbacks included, holds one permit.
  // @param {object} options - { questions, state }: questions keyed by name as scoreQuestion builds them, and the
  //   text or JSON object every question is asked about.
  // @returns {Promise<DecisionsResponse>} The first route's answers.
  async rankedResponses({ questions, state }) {
    _notifyRequestObservers({ questions, state });
    const askRoutes = () => this._askRoutes({ questions, state });
    if (!this.providerDispatch) return askRoutes();
    return this.providerDispatch[this.scorerEm](askRoutes, { signal: this.signal });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc The same endpoint, with each request waiting for its own permit from a work runtime's dispatcher.
  // @param {object} options - { providerDispatch, signal = null }.
  // @returns {DecisionsEndpoint} A new endpoint over the same routes.
  withProviderDispatch({ providerDispatch, signal = null }) {
    return new DecisionsEndpoint({ clock: this.clock, providerDispatch, routes: this.routes, scorerEm: this.scorerEm, signal });
  }

  // ----------------------------------------------------------------------------------------------
  // @desc Try each route until one answers, recording a Jev failure as it happens.
  // @param {object} request - { questions, state }.
  // @returns {Promise<DecisionsResponse>} The first answer.
  async _askRoutes({ questions, state }) {
    let lastError = null;
    for (const route of this._orderedRoutes()) {
      try {
        const reply = await route.request({ questions, state });
        if (lastError) logIfEnabled(`${ ENDPOINT_LOG_LABEL } answered by fallback ${ route.providerEm }`);
        return new DecisionsResponse({ ...reply, providerEm: route.providerEm });
      } catch (error) {
        lastError = error;
        if (route.recordsJevFailure) recordJevFailure(this.clock());
        logIfEnabled(`${ ENDPOINT_LOG_LABEL } ${ route.providerEm } request failed`, error?.message);
      }
    }
    throw lastError;
  }

  // ----------------------------------------------------------------------------------------------
  // @desc The routes a request tries, leaving out a Jev route while a recent Jev failure stands, unless every route
  //   would be left out.
  // @returns {Array<object>} Routes in the order they are asked.
  _orderedRoutes() {
    if (!jevFailedRecently(this.clock())) return this.routes;
    const healthyRoutes = this.routes.filter(route => !route.recordsJevFailure);
    return healthyRoutes.length ? healthyRoutes : this.routes;
  }
}

// ----------------------------------------------------------------------------------------------
// @desc A route that asks some provider through a request function, such as app.callDecisionModel or the fast model.
// @param {string} providerEm - "jev", "openai", or "generative"; a "jev" route records its failures.
// @param {function} request - async ({ questions, state }) => { answers, model, usage }, answers name-keyed.
// @returns {object} { providerEm, recordsJevFailure, request }.
export function decisionsRoute(providerEm, request) {
  return { providerEm, recordsJevFailure: providerEm === DECISIONS_PROVIDER_JEV, request };
}

// ----------------------------------------------------------------------------------------------
// @desc A route that calls OpenAI's Decisions API through an Azure OpenAI (Microsoft Foundry) deployment. The body is
//   the one OpenAI is sent; only the URL, the api-key header, and the model, which names the deployment, differ.
// @param {string} accessToken - The Azure OpenAI resource key.
// @param {object} options - An object with the following properties:
//   - {string} deployment - The deployment's name, sent as the body's model (Azure's examples name it "gpt-6-luna")
//   - {string} endpoint - The resource URL, such as "https://my-resource.openai.azure.com" (see azureDecisionsUrl)
//   - {function} [fetchImplementation=fetch] - Injected for tests
//   - {number} [timeoutMilliseconds=DECISIONS_TIMEOUT_MILLISECONDS] - Abort the request after this long
// @returns {object} The route.
export function azureKeyRoute(accessToken, { deployment, endpoint, fetchImplementation = globalThis.fetch,
    timeoutMilliseconds = DECISIONS_TIMEOUT_MILLISECONDS }) {
  return decisionsRoute(DECISIONS_PROVIDER_AZURE, async ({ questions, state }) => {
    if (!accessToken) throw new Error("An Azure OpenAI key is required");
    if (!deployment) throw new Error("An Azure OpenAI Decisions deployment name is required");
    const body = openAiDecisionsBody(questions, state, deployment);
    const parsedBody = await _postDecisionsRequest({ body, fetchImplementation, headers: { "api-key": accessToken },
      providerName: "Azure OpenAI Decisions", timeoutMilliseconds, url: azureDecisionsUrl(endpoint) });
    return _openAiShapedReply(parsedBody, "Azure OpenAI Decisions");
  });
}

// ----------------------------------------------------------------------------------------------
// @desc The Decisions URL for an Azure OpenAI resource. A resource URL gains AZURE_DECISIONS_PATH; a URL that already
//   ends in /decisions is used as given, so either form can be pasted from the Foundry portal.
// @param {string} endpoint - Such as "https://my-resource.openai.azure.com" or ".../openai/v1/".
// @returns {string} Such as "https://my-resource.openai.azure.com/openai/v1/decisions".
export function azureDecisionsUrl(endpoint) {
  const trimmedEndpoint = String(endpoint || "").trim().replace(/\/+$/, "");
  if (!trimmedEndpoint) throw new Error("An Azure OpenAI endpoint is required");
  if (trimmedEndpoint.endsWith("/decisions")) return trimmedEndpoint;
  if (trimmedEndpoint.endsWith("/openai/v1")) return `${ trimmedEndpoint }/decisions`;
  return `${ trimmedEndpoint }${ AZURE_DECISIONS_PATH }`;
}

// ----------------------------------------------------------------------------------------------
// @desc Build a choice question any route can ask. Jev requires the choices as a criteria object describing each
//   one, and answers with the chosen key, a confidence, and a probability for every choice; OpenAI is sent the same
//   choices as { value, description } pairs.
// @param {string|object} instructions - The question, as text or a JSON object.
// @param {object} criteria - At least two choices, each choice's name keyed to text describing when it applies.
// @returns {object} A choice question: { criteria, instructions, type: "choice" }.
export function choiceQuestion(instructions, criteria) {
  const criteriaEntries = criteria && typeof criteria === "object" && !Array.isArray(criteria) ? Object.entries(criteria) : [];
  if (criteriaEntries.length < 2) throw new Error("A choice question needs at least two choices");
  if (criteriaEntries.some(([, description]) => typeof description !== "string")) throw new Error("Every choice needs a description");
  return { criteria, instructions, type: "choice" };
}

// ----------------------------------------------------------------------------------------------
// @desc Forget the recorded Jev failure, so Jev is asked again. Used by tests and after the user changes keys.
export function forgetJevFailure() {
  jevFailedAt = null;
}

// ----------------------------------------------------------------------------------------------
// @desc The Gemini Decisions request body for name-keyed questions about one state. Questions keep their names as
//   keys; a predicate is asked as a "noul", a choice's described options stay a criteria object, and a score's rubric
//   stays a criteria list, lowest first.
// @param {object} questions - Questions keyed by name, each { type, instructions, criteria?, choices? }.
// @param {object|string} state - The text or JSON object every question is asked about.
// @param {string} [model=GEMINI_DECISIONS_MODEL] - The Decisions model.
// @returns {object} { input, model, questions }.
export function geminiDecisionsBody(questions, state, model = GEMINI_DECISIONS_MODEL) {
  if (!questions || typeof questions !== "object" || Array.isArray(questions) || !Object.keys(questions).length) {
    throw new Error("At least one decision question is required");
  }
  const geminiQuestionEntries = Object.entries(questions).map(([name, question]) => [name, _geminiQuestion(question)]);
  return { input: _decisionInputFromState(state), model, questions: Object.fromEntries(geminiQuestionEntries) };
}

// ----------------------------------------------------------------------------------------------
// @desc A route that calls Google's Gemini Decisions API with a Gemini API key.
// @param {string} accessToken - The Gemini API key.
// @param {object} [options] - { fetchImplementation, model, timeoutMilliseconds }.
// @returns {object} The route.
export function geminiKeyRoute(accessToken, { fetchImplementation = globalThis.fetch, model = GEMINI_DECISIONS_MODEL,
    timeoutMilliseconds = DECISIONS_TIMEOUT_MILLISECONDS } = {}) {
  return decisionsRoute(DECISIONS_PROVIDER_GEMINI, async ({ questions, state }) => {
    if (!accessToken) throw new Error("A Gemini API key is required");
    const body = geminiDecisionsBody(questions, state, model);
    const parsedBody = await _postDecisionsRequest({ body, fetchImplementation, headers: { "x-goog-api-key": accessToken },
      providerName: "Gemini Decisions", timeoutMilliseconds, url: GEMINI_DECISIONS_ENDPOINT });
    const answers = namedAnswersFromGeminiAnswers(parsedBody?.answers);
    if (!answers) throw new Error(`Gemini Decisions response carried no answers: ${ JSON.stringify(parsedBody).slice(0, 200) }`);
    return { answers, model: parsedBody.model ?? model, usage: parsedBody.usage ?? null };
  });
}

// ----------------------------------------------------------------------------------------------
// @desc A route that calls Jev with a TypeSafe or OpenRouter key.
// @param {string} accessToken - The Jev key.
// @param {object} [options] - { fetchImplementation, useProxy }, as requestJevAnswers takes them.
// @returns {object} The route.
export function jevKeyRoute(accessToken, { fetchImplementation, useProxy } = {}) {
  return decisionsRoute(DECISIONS_PROVIDER_JEV, ({ questions, state }) => requestJevAnswers({ accessToken,
    fetchImplementation, questions, state, useProxy }));
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a Jev request failed within the last JEV_FAILURE_COOLDOWN_MILLISECONDS.
// @param {number} [now=Date.now()] - Epoch milliseconds.
// @returns {boolean} True while Jev should not be asked first.
export function jevFailedRecently(now = Date.now()) {
  return jevFailedAt !== null && now - jevFailedAt < JEV_FAILURE_COOLDOWN_MILLISECONDS;
}

// ----------------------------------------------------------------------------------------------
// @desc Read Gemini's name-keyed answers in the shape Jev returns. A noul answer becomes a predicate whose probability
//   is the noul, and a score's probabilities map ("0", "1", ...) becomes a list in level order.
// @param {object|undefined} geminiAnswers - The response's answers object.
// @returns {object|null} Answers keyed by name, or null when the object holds none.
export function namedAnswersFromGeminiAnswers(geminiAnswers) {
  if (!geminiAnswers || typeof geminiAnswers !== "object" || Array.isArray(geminiAnswers)) return null;
  const answerEntries = Object.entries(geminiAnswers).map(([name, answer]) => [name, _jevShapedGeminiAnswer(answer)]);
  return answerEntries.length ? Object.fromEntries(answerEntries) : null;
}

// ----------------------------------------------------------------------------------------------
// @desc Key an OpenAI answers array by question name. Entries without a name are dropped.
// @param {Array<object>|undefined} decisionAnswers - The response's answers array.
// @returns {object|null} Answers keyed by name, or null when the array names nothing.
export function namedAnswersFromOpenAiAnswers(decisionAnswers) {
  if (!Array.isArray(decisionAnswers)) return null;
  const namedEntries = decisionAnswers.filter(answer => typeof answer?.name === "string" && answer.name);
  const answers = Object.fromEntries(namedEntries.map(answer => [answer.name, answer]));
  return Object.keys(answers).length ? answers : null;
}

// ----------------------------------------------------------------------------------------------
// @desc Watch every request any endpoint in this bundle makes, as it is made and before it waits for a permit, until
//   the returned function is called. The calendar generation report uses it to show what each day's ratings were asked.
// @param {function} observer - ({ questions, state }) => void; an observer that throws is logged and ignored.
// @returns {function} () => void, which stops the observing.
export function observeDecisionRequests(observer) {
  requestObservers.add(observer);
  return () => requestObservers.delete(observer);
}

// ----------------------------------------------------------------------------------------------
// @desc A route that calls OpenAI's Decisions API with the user's OpenAI key.
// @param {string} accessToken - The OpenAI key.
// @param {object} [options] - { fetchImplementation, model, timeoutMilliseconds }.
// @returns {object} The route.
export function openAiKeyRoute(accessToken, { fetchImplementation = globalThis.fetch, model = OPENAI_DECISIONS_MODEL,
    timeoutMilliseconds = DECISIONS_TIMEOUT_MILLISECONDS } = {}) {
  return decisionsRoute(DECISIONS_PROVIDER_OPENAI, async ({ questions, state }) => {
    if (!accessToken) throw new Error("An OpenAI access token is required");
    const body = openAiDecisionsBody(questions, state, model);
    const parsedBody = await _postDecisionsRequest({ body, fetchImplementation, headers: { Authorization: `Bearer ${ accessToken }` },
      providerName: "OpenAI Decisions", timeoutMilliseconds, url: OPENAI_DECISIONS_ENDPOINT });
    return _openAiShapedReply(parsedBody, "OpenAI Decisions");
  });
}

// ----------------------------------------------------------------------------------------------
// @desc The Decisions API request body for name-keyed questions about one state.
// @param {object} questions - Questions keyed by name, each { type, instructions, criteria?, choices? }.
// @param {object|string} state - The text or JSON object every question is asked about.
// @param {string} [model=OPENAI_DECISIONS_MODEL] - The Decisions model.
// @returns {object} { input, model, questions }.
export function openAiDecisionsBody(questions, state, model = OPENAI_DECISIONS_MODEL) {
  return { input: _decisionInputFromState(state), model, questions: _openAiQuestionsFromNamedQuestions(questions) };
}

// ----------------------------------------------------------------------------------------------
// @desc Remember that a Jev request failed, so Jev is skipped until the cooldown passes.
// @param {number} [now=Date.now()] - Epoch milliseconds of the failure.
export function recordJevFailure(now = Date.now()) {
  jevFailedAt = now;
}

// ----------------------------------------------------------------------------------------------
// @desc Build a score question any route can ask. Every provider reads the rubric from zero, so a 1–10 scale is a
//   ten-entry list whose first entry describes a 1, and DecisionsResponse.ratingFor reads the answer on that scale.
// @param {string|object} instructions - The question, as text or a JSON object.
// @param {Array<string>} criteria - At least two rubric descriptions, lowest score first. Jev rejects null entries.
// @returns {object} A score question: { criteria, instructions, type: "score" }.
export function scoreQuestion(instructions, criteria) {
  if (!Array.isArray(criteria) || criteria.length < 2) throw new Error("A score question needs at least two criteria");
  if (criteria.some(criterion => typeof criterion !== "string")) throw new Error("Every score criterion must be text");
  return { criteria, instructions, type: "score" };
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc The input string OpenAI scores. A string state is sent as itself; a structured state is sent as JSON.
// @param {object|string|null|undefined} state - The text or object every question is asked about.
// @returns {string} The Decisions API input.
function _decisionInputFromState(state) {
  if (typeof state === "string") return state;
  return JSON.stringify(state ?? null);
}

// ----------------------------------------------------------------------------------------------
// @desc The instructions string OpenAI scores. An object is sent as JSON, the same words Jev would have read.
// @param {object|string|null|undefined} instructions - The question, as text or a JSON object.
// @returns {string} Instructions text.
function _instructionsText(instructions) {
  if (typeof instructions === "string") return instructions;
  if (instructions == null) return "";
  return JSON.stringify(instructions);
}

// ----------------------------------------------------------------------------------------------
// @desc OpenAI score levels from a Jev criteria list, lowest first. The label is the 1-based rubric step; the
//   description is the criterion text. Level indices stay zero-based, which is the score both APIs return.
// @param {Array<string>} criteria - Rubric descriptions, lowest score first.
// @returns {Array<object>} { description, label } pairs.
function _levelsFromCriteria(criteria) {
  if (!Array.isArray(criteria) || criteria.length < 2) throw new Error("A score question needs at least two criteria");
  return criteria.map((criterion, index) => ({ description: String(criterion), label: String(index + 1) }));
}

// ----------------------------------------------------------------------------------------------
// @desc Hand a request to every observer, so a failing observer can never cost the caller its answers.
// @param {object} request - { questions, state } as rankedResponses was asked.
function _notifyRequestObservers(request) {
  for (const observer of requestObservers) {
    try {
      observer(request);
    } catch (error) {
      logIfEnabled(`${ ENDPOINT_LOG_LABEL } request observer failed`, error?.message);
    }
  }
}

// ----------------------------------------------------------------------------------------------
// @desc OpenAI choices for a choice question. The API takes each choice as { value, description? } and rejects a bare
//   string. A criteria object, as choiceQuestion builds it, becomes one choice per key described by its text; a
//   choices list, the older form, sends a name as its value and passes an object through.
// @param {object} question - { choices?, criteria? }.
// @returns {Array<object>} Decisions API choices.
function _openAiChoices(question) {
  const criteria = question?.criteria;
  if (criteria && typeof criteria === "object" && !Array.isArray(criteria)) {
    const describedChoices = Object.entries(criteria).map(([value, description]) => ({ description: String(description), value }));
    return describedChoices;
  }
  const openAiChoices = (question?.choices || []).map(choice => (typeof choice === "string" ? { value: choice } : choice));
  return openAiChoices;
}

// ----------------------------------------------------------------------------------------------
// @desc One named Jev question as an OpenAI Decisions question.
// @param {string} name - Question name, echoed back on the answer.
// @param {object} question - { choices?, criteria?, instructions, type }.
// @returns {object} A Decisions API question.
function _openAiQuestion(name, question) {
  const instructions = _instructionsText(question?.instructions);
  if (question?.type === "predicate") return { instructions, name, type: "predicate" };
  if (question?.type === "choice") return { choices: _openAiChoices(question), instructions, name, type: "choice" };
  return { instructions, levels: _levelsFromCriteria(question?.criteria), name, type: "score" };
}

// ----------------------------------------------------------------------------------------------
// @desc The questions array OpenAI scores, in the order of the name-keyed object callers already build.
// @param {object} questions - Questions keyed by name.
// @returns {Array<object>} Decisions API questions.
function _openAiQuestionsFromNamedQuestions(questions) {
  if (!questions || typeof questions !== "object" || Array.isArray(questions)) {
    throw new Error("At least one decision question is required");
  }
  const namedQuestions = Object.entries(questions).map(([name, question]) => _openAiQuestion(name, question));
  if (!namedQuestions.length) throw new Error("At least one decision question is required");
  return namedQuestions;
}

// ----------------------------------------------------------------------------------------------
// @desc One Gemini question from a question as callers build it for Jev.
// @param {object} question - { choices?, criteria?, instructions, type }.
// @returns {object} A Gemini Decisions question.
function _geminiQuestion(question) {
  const instructions = _instructionsText(question?.instructions);
  if (question?.type === "predicate") return { instructions, type: "noul" };
  if (question?.type === "choice") {
    const optionEntries = _openAiChoices(question).map(choice => [String(choice.value), choice.description ?? ""]);
    return { criteria: Object.fromEntries(optionEntries), instructions, type: "choice" };
  }
  const levels = _levelsFromCriteria(question?.criteria);
  return { criteria: levels.map(level => level.description), instructions, type: "score" };
}

// ----------------------------------------------------------------------------------------------
// @desc One Gemini answer in the shape Jev returns it.
// @param {object} answer - { type: "noul", noul, confidence }, { type: "choice", choice, probabilities, confidence },
//   or { type: "score", score, legend, probabilities, confidence }.
// @returns {object} The answer DecisionsResponse reads; an unknown type passes through to be read as a refusal.
function _jevShapedGeminiAnswer(answer) {
  if (answer?.type === "noul") return { confidence: answer.confidence ?? null, probability: answer.noul, type: "predicate" };
  if (answer?.type !== "score" || !answer.probabilities || Array.isArray(answer.probabilities)) return answer;
  const levelKeys = Object.keys(answer.probabilities).sort((first, second) => Number(first) - Number(second));
  const levelProbabilities = levelKeys.map(levelKey => answer.probabilities[levelKey]);
  return { ...answer, probabilities: levelProbabilities };
}

// ----------------------------------------------------------------------------------------------
// @desc Read a body shaped as OpenAI's Decisions API answers, which Azure shares.
// @param {object|null} parsedBody - The parsed response body.
// @param {string} providerName - Names the provider in the error, such as "OpenAI Decisions".
// @returns {object} { answers, model, usage }, answers keyed by question name.
function _openAiShapedReply(parsedBody, providerName) {
  const answers = namedAnswersFromOpenAiAnswers(parsedBody?.answers);
  if (!answers) throw new Error(`${ providerName } response carried no answers: ${ JSON.stringify(parsedBody).slice(0, 200) }`);
  return { answers, model: parsedBody.model ?? null, usage: parsedBody.usage ?? null };
}

// ----------------------------------------------------------------------------------------------
// @desc POST one Decisions request body as JSON and parse the reply. A non-2xx response or a timeout throws, naming
//   the provider, the HTTP status, and the start of the body.
// @param {object} request - An object with the following properties:
//   - {object} body - The request body
//   - {function} fetchImplementation - fetch, or a test double
//   - {object} headers - Authentication headers; Content-Type is added
//   - {string} providerName - Names the provider in errors, such as "OpenAI Decisions"
//   - {number} timeoutMilliseconds - Abort the request after this long
//   - {string} url - The Decisions endpoint
// @returns {Promise<object|null>} The parsed body, or null when it was not JSON.
async function _postDecisionsRequest({ body, fetchImplementation, headers, providerName, timeoutMilliseconds, url }) {
  const abortController = typeof AbortController === "function" ? new AbortController() : null;
  const timer = abortController ? setTimeout(() => abortController.abort(), timeoutMilliseconds) : null;
  let response;
  try {
    response = await fetchImplementation(url, { body: JSON.stringify(body), headers: { ...headers, "Content-Type": "application/json" },
      method: "POST", signal: abortController?.signal });
  } catch (error) {
    const reason = error?.name === "AbortError" ? `timed out after ${ timeoutMilliseconds }ms` : error?.message;
    throw new Error(`${ providerName } request failed: ${ reason }`);
  } finally {
    if (timer) clearTimeout(timer);
  }
  const bodyText = await response.text();
  if (!response.ok) throw new Error(`${ providerName } answered ${ response.status }: ${ bodyText.slice(0, 200) }`);
  try {
    return JSON.parse(bodyText);
  } catch (_error) {
    return null;
  }
}
