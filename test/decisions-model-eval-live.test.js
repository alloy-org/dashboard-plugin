// A live comparison of the decision models that could answer the Dashboard's decision requests (Jev, OpenAI's Decisions
// API, the same API through an Azure OpenAI deployment, and Gemini's Decisions API), run only when DECISIONS_MODEL_EVAL=1
// is set, since every run spends provider credit. Each contender is asked through the route the Dashboard would use,
// with the same { questions, state } the Dashboard sent, and is timed per request. Answers are scored three ways:
// against the contender's own repeated runs (stability), against the other contenders' consensus (agreement), and
// against a case's hand labels when it has them (accuracy). Contenders take turns within each round, starting with a
// different one each round, so a slow minute on the network affects every model rather than one.
//
//   DECISIONS_MODEL_EVAL=1 NODE_OPTIONS=--experimental-vm-modules npx jest --runTestsByPath test/decisions-model-eval-live.test.js --no-coverage
//
// Cases come from test/fixtures/decisions-model-eval-cases.js and from *.json files in the cases folder, each
// { questions, state, labels? }, where labels maps a question name to the right answer: an option key for a choice, the
// 1-based rubric level for a score, or true or false for a predicate. Run the dev server with DECISIONS_CAPTURE=1 to save
// the Dashboard's real requests there, and pick labels at http://localhost:3030/decision-labels.
//
// Options, all read from the environment or .env:
//   DECISIONS_EVAL_PROVIDERS - Comma-separated provider[:model] contenders (default "jev,openai,azure,gemini"); a
//     contender without a key is skipped and named in the report. For azure, the model is the deployment name.
//   DECISIONS_EVAL_RUNS - Rounds per case (default 3).
//   DECISIONS_EVAL_BATCH_SIZES - Comma-separated questions per request, each run as its own pass over every case, such
//     as "5,20,all" (default "all", the batch as captured).
//   DECISIONS_EVAL_CASES_DIR - Folder of extra cases (default notes/decisions-model-eval/cases, which git ignores).
//   Keys: JEV_ACCESS_TOKEN, OPEN_AI_ACCESS_TOKEN, GEMINI_AI_ACCESS_TOKEN, AZURE_OPENAI_API_KEY with AZURE_OPENAI_ENDPOINT
//     (and AZURE_OPENAI_DECISIONS_DEPLOYMENT, default "gpt-6-luna").
// The report is written to notes/decisions-model-eval/report-<time>.md, with the raw answers beside it as JSON.
import dotenv from "dotenv";
import fs from "fs";
import fetch from "isomorphic-fetch";
import path from "path";
import { azureKeyRoute, DECISIONS_PROVIDER_JEV, decisionsRoute, GEMINI_DECISIONS_MODEL, geminiKeyRoute, OPENAI_DECISIONS_MODEL,
  openAiKeyRoute } from "providers/decisions-endpoint";
import DecisionsResponse from "providers/decisions-response";
import { JEV_DIRECT_MODEL, requestJevAnswers } from "providers/jev-client";
import { DECISIONS_MODEL_EVAL_CASES } from "./fixtures/decisions-model-eval-cases.js";
import { answerDistance, answerValue, comparedWithReference, consensusValue, labelValues, median, percentile, questionKind,
  runStability } from "./support/decisions-model-eval-scoring.js";

dotenv.config();

const ENABLED = process.env.DECISIONS_MODEL_EVAL === "1";
const CONTENDER_SPECS = (process.env.DECISIONS_EVAL_PROVIDERS || "jev,openai,azure,gemini").split(",").map(spec => spec.trim())
  .filter(Boolean);
const RUN_COUNT = Number(process.env.DECISIONS_EVAL_RUNS) || 3;
const BATCH_SIZES = (process.env.DECISIONS_EVAL_BATCH_SIZES || "all").split(",").map(size => size.trim()).filter(Boolean);
const EVAL_DIRECTORY = path.resolve("notes/decisions-model-eval");
const CASES_DIRECTORY = path.resolve(process.env.DECISIONS_EVAL_CASES_DIR || path.join(EVAL_DIRECTORY, "cases"));
const REQUEST_TIMEOUT_MILLISECONDS = 60000;
const ENVIRONMENT = Object.fromEntries(["AZURE_OPENAI_API_KEY", "AZURE_OPENAI_DECISIONS_DEPLOYMENT", "AZURE_OPENAI_ENDPOINT",
  "GEMINI_AI_ACCESS_TOKEN", "JEV_ACCESS_TOKEN", "OPEN_AI_ACCESS_TOKEN"].map(name => [name, (process.env[name] || "").trim()]));
// USD per million input tokens; these APIs bill no output tokens. A contender without an entry reports no cost. Gemini's
// rate is from its launch coverage (November 2026); add the others from each provider's pricing page.
const PRICE_PER_MILLION_INPUT_TOKENS = { [`gemini:${ GEMINI_DECISIONS_MODEL }`]: 0.1 };
const TASK_TEXT_LENGTH = 70;

const describeIfEnabled = ENABLED ? describe : describe.skip;

describeIfEnabled("Decisions model evaluation (live)", () => {
  // ----------------------------------------------------------------------------------------------
  // @desc Run every case at every batch size against every contender, then write the report and raw answers. A failed
  //   request is recorded, not thrown, so one provider's outage still leaves the others' results.
  it("times and scores each decision model on the Dashboard's requests", async () => {
    const { contenders, skippedContenders } = _availableContenders(CONTENDER_SPECS);
    expect(contenders.length).toBeGreaterThan(0);
    const cases = [...DECISIONS_MODEL_EVAL_CASES, ..._casesFromDirectory(CASES_DIRECTORY)];
    const caseReports = [];
    for (const batchSize of BATCH_SIZES) {
      for (const evalCase of cases) caseReports.push(await _evaluatedCase(evalCase, contenders, batchSize));
    }
    const reportText = _reportMarkdown(caseReports, contenders, skippedContenders);
    fs.mkdirSync(EVAL_DIRECTORY, { recursive: true });
    const reportStem = path.join(EVAL_DIRECTORY, `report-${ new Date().toISOString().replace(/[:.]/g, "-") }`);
    fs.writeFileSync(`${ reportStem }.md`, reportText);
    fs.writeFileSync(`${ reportStem }.json`, JSON.stringify(caseReports.map(_rawCaseReport), null, 2));
    console.log(`${ reportText }\nReport written to ${ reportStem }.md`);
    expect(caseReports.length).toBe(cases.length * BATCH_SIZES.length);
  }, 60 * 60 * 1000);
});

// ----------------------------------------------------------------------------------------------
// @desc Build each contender's route from its spec, setting aside those without the keys they need.
// @param {Array<string>} specs - Such as ["jev", "azure:my-luna-deployment"].
// @returns {object} { contenders, skippedContenders }: contenders are { label, model, providerEm, route }, skipped
//   ones are { label, reason }.
function _availableContenders(specs) {
  const contenders = [];
  const skippedContenders = [];
  for (const spec of specs) {
    const [providerEm, requestedModel] = spec.split(":");
    const contender = _contenderFromSpec(providerEm, requestedModel);
    if (contender.reason) skippedContenders.push({ label: spec, reason: contender.reason });
    else contenders.push(contender);
  }
  return { contenders, skippedContenders };
}

// ----------------------------------------------------------------------------------------------
// @desc One contender's route, or why it cannot run.
// @param {string} providerEm - "jev", "openai", "azure", or "gemini".
// @param {string|undefined} requestedModel - A model, or for azure a deployment name, overriding the default.
// @returns {object} { label, model, providerEm, route }, or { reason } when a key is missing.
function _contenderFromSpec(providerEm, requestedModel) {
  const options = { fetchImplementation: fetch, timeoutMilliseconds: REQUEST_TIMEOUT_MILLISECONDS };
  let model = requestedModel;
  let route = null;
  if (providerEm === "jev") {
    if (!ENVIRONMENT.JEV_ACCESS_TOKEN) return { reason: "no JEV_ACCESS_TOKEN" };
    model ||= JEV_DIRECT_MODEL;
    route = decisionsRoute(DECISIONS_PROVIDER_JEV, ({ questions, state }) => requestJevAnswers({ accessToken: ENVIRONMENT.JEV_ACCESS_TOKEN,
      fetchImplementation: fetch, model, questions, state, timeoutMilliseconds: REQUEST_TIMEOUT_MILLISECONDS, useProxy: false }));
  } else if (providerEm === "openai") {
    if (!ENVIRONMENT.OPEN_AI_ACCESS_TOKEN) return { reason: "no OPEN_AI_ACCESS_TOKEN" };
    model ||= OPENAI_DECISIONS_MODEL;
    route = openAiKeyRoute(ENVIRONMENT.OPEN_AI_ACCESS_TOKEN, { ...options, model });
  } else if (providerEm === "azure") {
    if (!ENVIRONMENT.AZURE_OPENAI_API_KEY || !ENVIRONMENT.AZURE_OPENAI_ENDPOINT) {
      return { reason: "no AZURE_OPENAI_API_KEY and AZURE_OPENAI_ENDPOINT" };
    }
    model ||= ENVIRONMENT.AZURE_OPENAI_DECISIONS_DEPLOYMENT || OPENAI_DECISIONS_MODEL;
    route = azureKeyRoute(ENVIRONMENT.AZURE_OPENAI_API_KEY, { ...options, deployment: model, endpoint: ENVIRONMENT.AZURE_OPENAI_ENDPOINT });
  } else if (providerEm === "gemini") {
    if (!ENVIRONMENT.GEMINI_AI_ACCESS_TOKEN) return { reason: "no GEMINI_AI_ACCESS_TOKEN" };
    model ||= GEMINI_DECISIONS_MODEL;
    route = geminiKeyRoute(ENVIRONMENT.GEMINI_AI_ACCESS_TOKEN, { ...options, model });
  } else {
    return { reason: `unknown provider "${ providerEm }"` };
  }
  return { label: `${ providerEm }:${ model }`, model, providerEm, route };
}

// ----------------------------------------------------------------------------------------------
// @desc Load the cases saved as JSON, such as requests captured from the dev Dashboard. A captured request's `model`
//   field, if any, is ignored: each contender names its own.
// @param {string} directory - Folder to read; a missing folder holds no cases.
// @returns {Array<object>} Cases { labels, name, questions, state }, in file name order.
function _casesFromDirectory(directory) {
  if (!fs.existsSync(directory)) return [];
  const fileNames = fs.readdirSync(directory).filter(fileName => fileName.endsWith(".json")).sort();
  return fileNames.map(fileName => {
    const { labels = {}, questions, state } = JSON.parse(fs.readFileSync(path.join(directory, fileName), "utf8"));
    return { labels, name: path.basename(fileName, ".json"), questions, state };
  });
}

// ----------------------------------------------------------------------------------------------
// @desc Split a case's questions into requests of batchSize questions, each sent with the whole state.
// @param {object} questions - Questions keyed by name.
// @param {string} batchSize - A number, or "all" for one request.
// @returns {Array<object>} Question objects, one per request.
function _questionBatches(questions, batchSize) {
  const questionEntries = Object.entries(questions);
  const size = batchSize === "all" ? questionEntries.length : Math.max(1, Number(batchSize) || questionEntries.length);
  const batches = [];
  for (let start = 0; start < questionEntries.length; start += size) {
    batches.push(Object.fromEntries(questionEntries.slice(start, start + size)));
  }
  return batches;
}

// ----------------------------------------------------------------------------------------------
// @desc Ask every contender every batch of a case RUN_COUNT times, rotating which contender goes first each round.
// @param {object} evalCase - { labels, name, questions, state }.
// @param {Array<object>} contenders - From _availableContenders.
// @param {string} batchSize - Questions per request, or "all".
// @returns {Promise<object>} { batchSize, evalCase, runsByLabel }; runsByLabel maps each label to its rounds, each
//   { answers, requests }: answers keyed by question name, requests { error, inputTokens, milliseconds, questionCount }.
async function _evaluatedCase(evalCase, contenders, batchSize) {
  const batches = _questionBatches(evalCase.questions, batchSize);
  const runsByLabel = new Map(contenders.map(contender => [contender.label, []]));
  for (let round = 0; round < RUN_COUNT; round++) {
    const rotatedContenders = [...contenders.slice(round % contenders.length), ...contenders.slice(0, round % contenders.length)];
    for (const contender of rotatedContenders) {
      const roundRun = { answers: {}, requests: [] };
      for (const questions of batches) {
        const request = await _timedRequest(contender, questions, evalCase.state);
        Object.assign(roundRun.answers, request.answers);
        roundRun.requests.push({ error: request.error, inputTokens: request.inputTokens, milliseconds: request.milliseconds,
          questionCount: Object.keys(questions).length });
      }
      runsByLabel.get(contender.label).push(roundRun);
    }
  }
  return { batchSize, evalCase, runsByLabel };
}

// ----------------------------------------------------------------------------------------------
// @desc Send one request through a contender's route and time it.
// @param {object} contender - From _availableContenders.
// @param {object} questions - The batch's questions.
// @param {object|string} state - The case's state.
// @returns {Promise<object>} { answers, error, inputTokens, milliseconds }; answers are normalized and keyed by name.
async function _timedRequest(contender, questions, state) {
  const startedAt = performance.now();
  try {
    const reply = await contender.route.request({ questions, state });
    const response = new DecisionsResponse({ ...reply, providerEm: contender.providerEm });
    return { answers: response.answers, error: null, inputTokens: response.usage.inputTokens || null,
      milliseconds: performance.now() - startedAt };
  } catch (error) {
    return { answers: {}, error: error.message, inputTokens: null, milliseconds: performance.now() - startedAt };
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Each contender's settled answer per question: its consensus across rounds.
// @param {object} caseReport - From _evaluatedCase.
// @returns {Map<string, object>} Label to { questionName: value }.
function _settledValuesByLabel({ evalCase, runsByLabel }) {
  const settledValuesByLabel = new Map();
  for (const [label, runs] of runsByLabel) {
    const settledEntries = Object.entries(evalCase.questions).map(([questionName, question]) => {
      const roundValues = runs.map(run => answerValue(run.answers[questionName]));
      return [questionName, consensusValue(question, roundValues)];
    });
    settledValuesByLabel.set(label, Object.fromEntries(settledEntries));
  }
  return settledValuesByLabel;
}

// ----------------------------------------------------------------------------------------------
// @desc The consensus of every contender but one, per question, so a contender is never compared with itself.
// @param {object} questions - The case's questions.
// @param {Map<string, object>} settledValuesByLabel - From _settledValuesByLabel.
// @param {string} excludedLabel - The contender being scored.
// @returns {object} { questionName: value }, holding only questions at least one other contender answered.
function _othersConsensus(questions, settledValuesByLabel, excludedLabel) {
  const otherValueSets = [...settledValuesByLabel].filter(([label]) => label !== excludedLabel).map(([, values]) => values);
  const consensusEntries = Object.entries(questions).map(([questionName, question]) => [questionName,
    consensusValue(question, otherValueSets.map(values => values[questionName] ?? null))]);
  const answeredEntries = consensusEntries.filter(([, value]) => value !== null);
  return Object.fromEntries(answeredEntries);
}

// ----------------------------------------------------------------------------------------------
// @desc Summarize one contender on one case.
// @param {object} contender - From _availableContenders.
// @param {object} caseReport - From _evaluatedCase.
// @param {Map<string, object>} settledValuesByLabel - From _settledValuesByLabel.
// @returns {object} Request counts and timings, cost, stability, agreement, label accuracy, confidence when right and
//   wrong, and the histogram of its settled answers.
function _contenderSummary(contender, caseReport, settledValuesByLabel) {
  const { evalCase, runsByLabel } = caseReport;
  const runs = runsByLabel.get(contender.label);
  const requests = runs.flatMap(run => run.requests);
  const succeededRequests = requests.filter(request => !request.error);
  const millisecondsPerQuestion = succeededRequests.map(request => request.milliseconds / request.questionCount);
  const stabilities = Object.entries(evalCase.questions).map(([questionName, question]) => runStability(question,
    runs.map(run => answerValue(run.answers[questionName]))));
  const settledValues = settledValuesByLabel.get(contender.label);
  const agreement = comparedWithReference(evalCase.questions, settledValues, _othersConsensus(evalCase.questions, settledValuesByLabel,
    contender.label));
  const accuracy = comparedWithReference(evalCase.questions, settledValues, labelValues(evalCase.questions, evalCase.labels));
  const pricePerMillion = PRICE_PER_MILLION_INPUT_TOKENS[contender.label];
  const questionsPerRequest = median(succeededRequests.map(request => request.questionCount));
  const inputTokens = median(succeededRequests.map(request => request.inputTokens));
  const costPerThousandQuestions = pricePerMillion && inputTokens && questionsPerRequest
    ? (inputTokens / questionsPerRequest) * 1000 * pricePerMillion / 1e6 : null;
  const errors = [...new Set(requests.map(request => request.error).filter(Boolean))];
  return { accuracy, agreement, confidence: _confidenceWhenRightAndWrong(evalCase, runs, settledValues), costPerThousandQuestions,
    errors, histogram: _answerHistogram(evalCase.questions, settledValues), inputTokens,
    medianMilliseconds: median(succeededRequests.map(request => request.milliseconds)),
    millisecondsPerQuestion: median(millisecondsPerQuestion), p95Milliseconds: percentile(succeededRequests.map(request => request.milliseconds), 95),
    requestCount: requests.length, stability: median(stabilities), succeededCount: succeededRequests.length };
}

// ----------------------------------------------------------------------------------------------
// @desc The median confidence a contender reported on labeled questions it settled correctly and incorrectly. A
//   calibrated model is less confident when it is wrong. A score or predicate counts as right within half a level.
// @param {object} evalCase - The case, with labels.
// @param {Array<object>} runs - The contender's rounds.
// @param {object} settledValues - Its settled answer per question.
// @returns {object} { right, wrong }: median confidences, each null when there were none.
function _confidenceWhenRightAndWrong(evalCase, runs, settledValues) {
  const rightConfidences = [];
  const wrongConfidences = [];
  for (const [questionName, labeledValue] of Object.entries(labelValues(evalCase.questions, evalCase.labels))) {
    const distance = answerDistance(evalCase.questions[questionName], settledValues[questionName] ?? null, labeledValue);
    if (distance === null) continue;
    const confidences = runs.map(run => run.answers[questionName]?.confidence);
    const isRight = distance < 0.5;
    (isRight ? rightConfidences : wrongConfidences).push(median(confidences));
  }
  return { right: median(rightConfidences), wrong: median(wrongConfidences) };
}

// ----------------------------------------------------------------------------------------------
// @desc How often each option was a contender's settled answer to the case's choice questions.
// @param {object} questions - The case's questions.
// @param {object} settledValues - The contender's settled answer per question.
// @returns {string} Such as "30×2 60×5 300×1", ordered by option, or "" for a case without choice questions.
function _answerHistogram(questions, settledValues) {
  const countByOption = new Map();
  for (const [questionName, question] of Object.entries(questions)) {
    const value = settledValues[questionName];
    if (question.type !== "choice" || value === null || value === undefined) continue;
    countByOption.set(String(value), (countByOption.get(String(value)) || 0) + 1);
  }
  const sortedOptions = [...countByOption.keys()].sort((first, second) => (Number(first) - Number(second)) || first.localeCompare(second));
  const histogramParts = sortedOptions.map(option => `${ option }×${ countByOption.get(option) }`);
  return histogramParts.join(" ");
}

// ----------------------------------------------------------------------------------------------
// @desc Format milliseconds as seconds.
// @param {number|null} milliseconds - Duration.
// @returns {string} Such as "1.42s", or a dash when missing.
function _seconds(milliseconds) {
  return Number.isFinite(milliseconds) ? `${ (milliseconds / 1000).toFixed(2) }s` : "—";
}

// ----------------------------------------------------------------------------------------------
// @desc Format a 0–1 share as a percent.
// @param {number|null} share - The share.
// @returns {string} Such as "85%", or a dash when missing.
function _percent(share) {
  return Number.isFinite(share) ? `${ Math.round(share * 100) }%` : "—";
}

// ----------------------------------------------------------------------------------------------
// @desc Format a number to a fixed number of decimal places.
// @param {number|null} value - The number.
// @param {number} [digits=2] - Decimal places.
// @returns {string} Such as "0.42", or a dash when missing.
function _number(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : "—";
}

// ----------------------------------------------------------------------------------------------
// @desc A short description of the question's subject, read from the Dashboard's state shapes when it has one.
// @param {object|string} state - The case's state.
// @param {string} questionName - The question's name.
// @returns {string} Task text cut to TASK_TEXT_LENGTH, or "".
function _questionSubject(state, questionName) {
  const subjectText = state?.tasks?.[questionName]?.taskText || state?.candidates?.[questionName]?.text || "";
  const singleLineText = String(subjectText).replace(/\s+/g, " ").replace(/\|/g, "/").trim();
  return singleLineText.length > TASK_TEXT_LENGTH ? `${ singleLineText.slice(0, TASK_TEXT_LENGTH - 1) }…` : singleLineText;
}

// ----------------------------------------------------------------------------------------------
// @desc The Markdown report: an overall table per contender, then per case a table of timings and scores, and a
//   side-by-side table of each contender's settled answer per question for labeling and reading.
// @param {Array<object>} caseReports - From _evaluatedCase.
// @param {Array<object>} contenders - The contenders that ran.
// @param {Array<object>} skippedContenders - { label, reason }.
// @returns {string} Markdown.
function _reportMarkdown(caseReports, contenders, skippedContenders) {
  const lines = [`# Decisions model evaluation, ${ new Date().toLocaleString() }`, "",
    `${ RUN_COUNT } round(s) per contender per case; batch sizes ${ BATCH_SIZES.join(", ") }. Times are per request (median and `
    + "p95 of successful requests). Stability is the median share of rounds that gave the settled answer. Agreement compares "
    + "each contender with the consensus of the others; accuracy compares it with the case's labels. \"Off\" is the mean "
    + "distance, in option steps for numeric choices.", ""];
  if (skippedContenders.length) {
    const skippedDescriptions = skippedContenders.map(({ label, reason }) => `${ label } (${ reason })`);
    lines.push(`Skipped: ${ skippedDescriptions.join(", ") }`, "");
  }
  const summariesByCase = caseReports.map(caseReport => {
    const settledValuesByLabel = _settledValuesByLabel(caseReport);
    const summaries = new Map(contenders.map(contender => [contender.label, _contenderSummary(contender, caseReport, settledValuesByLabel)]));
    return { caseReport, settledValuesByLabel, summaries };
  });
  lines.push(..._overallLines(summariesByCase, contenders), "");
  for (const { caseReport, settledValuesByLabel, summaries } of summariesByCase) {
    lines.push(..._caseLines(caseReport, contenders, summaries, settledValuesByLabel), "");
  }
  return lines.join("\n");
}

// ----------------------------------------------------------------------------------------------
// @desc The overall table: each contender's medians across every case and batch size.
// @param {Array<object>} summariesByCase - { summaries } per case report.
// @param {Array<object>} contenders - The contenders that ran.
// @returns {Array<string>} Markdown lines.
function _overallLines(summariesByCase, contenders) {
  const lines = ["## Overall", "", "| Contender | OK requests | Median/request | ms/question | $/1k questions | Stability | Agree exact | "
    + "Agree ±1 | Label exact | Label ±1 | Labeled |", "|---|---|---|---|---|---|---|---|---|---|---|"];
  for (const contender of contenders) {
    const summaries = summariesByCase.map(({ summaries: caseSummaries }) => caseSummaries.get(contender.label));
    const succeededCount = summaries.reduce((total, summary) => total + summary.succeededCount, 0);
    const requestCount = summaries.reduce((total, summary) => total + summary.requestCount, 0);
    const labeledCount = summaries.reduce((total, summary) => total + summary.accuracy.comparedCount, 0);
    const pick = reader => median(summaries.map(reader));
    lines.push(`| ${ contender.label } | ${ succeededCount }/${ requestCount } | ${ _seconds(pick(summary => summary.medianMilliseconds)) } | `
      + `${ _number(pick(summary => summary.millisecondsPerQuestion), 0) } | ${ _number(pick(summary => summary.costPerThousandQuestions), 4) } | `
      + `${ _percent(pick(summary => summary.stability)) } | ${ _percent(pick(summary => summary.agreement.exactShare)) } | `
      + `${ _percent(pick(summary => summary.agreement.withinOneShare)) } | ${ _percent(pick(summary => summary.accuracy.exactShare)) } | `
      + `${ _percent(pick(summary => summary.accuracy.withinOneShare)) } | ${ labeledCount } |`);
  }
  return lines;
}

// ----------------------------------------------------------------------------------------------
// @desc One case's tables. Settled scores are shown on the 1-based rubric scale, as labels are written.
// @param {object} caseReport - From _evaluatedCase.
// @param {Array<object>} contenders - The contenders that ran.
// @param {Map<string, object>} summaries - Label to _contenderSummary.
// @param {Map<string, object>} settledValuesByLabel - From _settledValuesByLabel.
// @returns {Array<string>} Markdown lines.
function _caseLines({ batchSize, evalCase }, contenders, summaries, settledValuesByLabel) {
  const questionCount = Object.keys(evalCase.questions).length;
  const stateCharacters = JSON.stringify(evalCase.state ?? null).length;
  const lines = [`## ${ evalCase.name } (batch ${ batchSize }; ${ questionCount } questions, ~${ Math.round(stateCharacters / 4) } state tokens)`, "",
    "| Contender | OK | Median | p95 | ms/question | Input tokens | $/1k q | Stability | Agree exact / ±1 / off | "
    + "Label exact / ±1 / off | Confidence right / wrong | Answers | Errors |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|"];
  for (const contender of contenders) {
    const summary = summaries.get(contender.label);
    const { accuracy, agreement, confidence } = summary;
    lines.push(`| ${ contender.label } | ${ summary.succeededCount }/${ summary.requestCount } | ${ _seconds(summary.medianMilliseconds) } | `
      + `${ _seconds(summary.p95Milliseconds) } | ${ _number(summary.millisecondsPerQuestion, 0) } | ${ summary.inputTokens ?? "—" } | `
      + `${ _number(summary.costPerThousandQuestions, 4) } | ${ _percent(summary.stability) } | `
      + `${ _percent(agreement.exactShare) } / ${ _percent(agreement.withinOneShare) } / ${ _number(agreement.meanDistance) } | `
      + `${ _percent(accuracy.exactShare) } / ${ _percent(accuracy.withinOneShare) } / ${ _number(accuracy.meanDistance) } | `
      + `${ _number(confidence.right) } / ${ _number(confidence.wrong) } | ${ summary.histogram } | `
      + `${ summary.errors.join(" / ").replace(/\|/g, "/").slice(0, 200) } |`);
  }
  lines.push("", "| Question | Subject | Label | " + contenders.map(contender => contender.label).join(" | ") + " |",
    `|---|---|---|${ contenders.map(() => "---").join("|") }|`);
  for (const [questionName, question] of Object.entries(evalCase.questions)) {
    const settledAnswers = contenders.map(contender => {
      const value = settledValuesByLabel.get(contender.label)[questionName];
      if (value === null || value === undefined) return "—";
      if (question.type === "predicate") return _number(value);
      return questionKind(question) === "score" ? _number(value + 1, 1) : String(value);
    });
    const disagreementMarker = new Set(settledAnswers.filter(answer => answer !== "—")).size > 1 ? " ⚠" : "";
    lines.push(`| ${ questionName }${ disagreementMarker } | ${ _questionSubject(evalCase.state, questionName) } | `
      + `${ evalCase.labels?.[questionName] ?? "" } | ${ settledAnswers.join(" | ") } |`);
  }
  return lines;
}

// ----------------------------------------------------------------------------------------------
// @desc A case report as JSON for later analysis: every round's answers and request timings per contender, and each
//   contender's settled answers, without the state, which the case file already holds.
// @param {object} caseReport - From _evaluatedCase.
// @returns {object} { batchSize, caseName, labels, runsByLabel, settledByLabel }.
function _rawCaseReport({ batchSize, evalCase, runsByLabel }) {
  const settledByLabel = Object.fromEntries(_settledValuesByLabel({ evalCase, runsByLabel }));
  return { batchSize, caseName: evalCase.name, labels: evalCase.labels || {}, runsByLabel: Object.fromEntries(runsByLabel), settledByLabel };
}
