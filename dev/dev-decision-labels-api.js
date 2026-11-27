// Serve the decision labeling page at /decision-labels, where a person picks the right answer to each question in the
// cases dev-decision-capture-api.js saved. Labels are written into the case file's `labels`, which
// test/decisions-model-eval-live.test.js scores each model against: an option key for a choice, the 1-based rubric
// level for a score, and true or false for a predicate. The models' answers from the latest evaluation report can be
// shown beside each question, hidden by default so they do not sway the label.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DECISION_CAPTURE_DIRECTORY } from "./dev-decision-capture-api.js";

const LABELS_PAGE_PATH = fileURLToPath(new URL("./decision-labels.html", import.meta.url));
const MAXIMUM_BODY_BYTES = 1024 * 1024;

// ----------------------------------------------------------------------------------------------
// @desc Route the labeling page and its two APIs: GET /decision-labels, GET /api/decision-cases, and
//   POST /api/decision-labels with { fileName, questionName, label }, where a null label clears it.
// @param {object} request - Node HTTP request.
// @param {object} response - Node HTTP response.
// @param {object} [options] - { directory = DECISION_CAPTURE_DIRECTORY }, injected for tests.
// @returns {boolean} Whether this handler answered the request.
export function handleDecisionLabelsApi(request, response, { directory = DECISION_CAPTURE_DIRECTORY } = {}) {
  const requestPath = request.url.split("?")[0];
  if (requestPath === "/decision-labels" && request.method === "GET") {
    response.writeHead(200, { "Cache-Control": "no-store", "Content-Type": "text/html; charset=utf-8" });
    response.end(fs.readFileSync(LABELS_PAGE_PATH, "utf8"));
    return true;
  }
  if (requestPath === "/api/decision-cases" && request.method === "GET") {
    _sendJson(response, 200, { cases: listDecisionCases({ directory }) });
    return true;
  }
  if (requestPath !== "/api/decision-labels" || request.method !== "POST") return false;
  let body = "";
  request.on("data", chunk => {
    body += chunk;
    if (body.length > MAXIMUM_BODY_BYTES) request.destroy();
  });
  request.on("end", () => {
    try {
      const { fileName, label, questionName } = JSON.parse(body);
      const labels = saveDecisionLabel({ fileName, label, questionName }, { directory });
      _sendJson(response, 200, { labels });
    } catch (error) {
      _sendJson(response, 400, { error: error.message });
    }
  });
  return true;
}

// ----------------------------------------------------------------------------------------------
// @desc Every saved case, newest first, with the models' settled answers from the latest report that ran it.
// @param {object} [options] - { directory = DECISION_CAPTURE_DIRECTORY }.
// @returns {Array<object>} { capturedAt, fileName, labels, modelAnswers, questions, state }; modelAnswers maps each
//   contender's label to its settled answer per question as the report saved it (a score on the zero-based scale).
export function listDecisionCases({ directory = DECISION_CAPTURE_DIRECTORY } = {}) {
  if (!fs.existsSync(directory)) return [];
  const modelAnswersByCase = _latestModelAnswers(path.dirname(directory));
  const fileNames = fs.readdirSync(directory).filter(fileName => fileName.endsWith(".json")).sort().reverse();
  const decisionCases = fileNames.map(fileName => {
    const { capturedAt = null, labels = {}, questions = {}, state = null } = JSON.parse(fs.readFileSync(path.join(directory, fileName), "utf8"));
    const modelAnswers = modelAnswersByCase.get(path.basename(fileName, ".json")) || {};
    return { capturedAt, fileName, labels, modelAnswers, questions, state };
  });
  return decisionCases;
}

// ----------------------------------------------------------------------------------------------
// @desc Set or clear one question's label in a case file, checking it is one of the question's answers.
// @param {object} labelChange - { fileName, label, questionName }; label null or "" clears it.
// @param {object} [options] - { directory = DECISION_CAPTURE_DIRECTORY }.
// @returns {object} The case's labels after the change.
export function saveDecisionLabel({ fileName, label, questionName }, { directory = DECISION_CAPTURE_DIRECTORY } = {}) {
  const safeFileName = path.basename(String(fileName || ""));
  const filePath = path.join(directory, safeFileName);
  if (!safeFileName.endsWith(".json") || !fs.existsSync(filePath)) throw new Error(`No case named ${ safeFileName }`);
  const decisionCase = JSON.parse(fs.readFileSync(filePath, "utf8"));
  const question = decisionCase.questions?.[questionName];
  if (!question) throw new Error(`The case has no question named ${ questionName }`);
  const labels = { ...(decisionCase.labels || {}) };
  if (label === null || label === undefined || label === "") delete labels[questionName];
  else labels[questionName] = validatedLabel(question, label);
  fs.writeFileSync(filePath, `${ JSON.stringify({ ...decisionCase, labels }, null, 2) }\n`);
  return labels;
}

// ----------------------------------------------------------------------------------------------
// @desc A label in the form its question takes it, or an error naming what was expected.
// @param {object} question - { type, criteria }.
// @param {string|number|boolean} label - The picked answer.
// @returns {string|number|boolean} An option key, a 1-based rubric level, or a boolean.
export function validatedLabel(question, label) {
  if (question.type === "choice") {
    const optionKeys = Object.keys(question.criteria || {});
    if (!optionKeys.includes(String(label))) throw new Error(`"${ label }" is not one of the question's options`);
    return String(label);
  }
  if (question.type === "predicate") {
    if (label === true || label === "true") return true;
    if (label === false || label === "false") return false;
    throw new Error("A predicate label is true or false");
  }
  const level = Number(label);
  const levelCount = Array.isArray(question.criteria) ? question.criteria.length : 0;
  if (!Number.isInteger(level) || level < 1 || level > levelCount) throw new Error(`A score label is a level from 1 to ${ levelCount }`);
  return level;
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc The settled answers of the most recent report that ran each case, preferring its unsplit batch.
// @param {string} evalDirectory - The folder reports are written to.
// @returns {Map<string, object>} Case name to { contenderLabel: { questionName: answer } }.
function _latestModelAnswers(evalDirectory) {
  const modelAnswersByCase = new Map();
  if (!fs.existsSync(evalDirectory)) return modelAnswersByCase;
  const reportFileNames = fs.readdirSync(evalDirectory).filter(fileName => /^report-.*\.json$/.test(fileName)).sort();
  for (const reportFileName of reportFileNames) {
    let caseReports = [];
    try {
      caseReports = JSON.parse(fs.readFileSync(path.join(evalDirectory, reportFileName), "utf8"));
    } catch (_error) {
      continue;
    }
    for (const caseReport of caseReports) {
      const isPreferredBatch = caseReport.batchSize === "all" || !modelAnswersByCase.has(caseReport.caseName);
      if (isPreferredBatch && caseReport.settledByLabel) modelAnswersByCase.set(caseReport.caseName, caseReport.settledByLabel);
    }
  }
  return modelAnswersByCase;
}

// ----------------------------------------------------------------------------------------------
// @desc Send a JSON reply.
// @param {object} response - Node HTTP response.
// @param {number} status - HTTP status.
// @param {object} payload - Reply body.
function _sendJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(payload));
}
