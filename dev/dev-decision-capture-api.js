// Save the decision requests a development dashboard makes as cases for test/decisions-model-eval-live.test.js. Capture
// is off unless DECISIONS_CAPTURE=1 is set in .env, since each case holds the notebook's task text and terms dictionary.
// Cases are written to notes/decisions-model-eval/cases, which git ignores, and a request already saved is not saved again.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const DECISION_CAPTURE_DIRECTORY = path.resolve("notes/decisions-model-eval/cases");
const MAXIMUM_BODY_BYTES = 20 * 1024 * 1024;

// ----------------------------------------------------------------------------------------------
// @desc Answer whether capture is on (GET), or save one { questions, state } request as a case file (POST).
// @param {object} request - Node HTTP request.
// @param {object} response - Node HTTP response.
// @param {object} [options] - { directory = DECISION_CAPTURE_DIRECTORY, enabled }: enabled defaults to
//   DECISIONS_CAPTURE=1 in the environment; both are injected for tests.
// @returns {boolean} Whether this handler accepted the request method.
export function handleDecisionCaptureApi(request, response, { directory = DECISION_CAPTURE_DIRECTORY,
    enabled = process.env.DECISIONS_CAPTURE === "1" } = {}) {
  if (request.method === "GET") {
    _sendJson(response, 200, { enabled });
    return true;
  }
  if (request.method !== "POST") return false;
  if (!enabled) {
    _sendJson(response, 403, { error: "Set DECISIONS_CAPTURE=1 in .env to capture decision requests" });
    return true;
  }
  let body = "";
  request.on("data", chunk => {
    body += chunk;
    if (body.length > MAXIMUM_BODY_BYTES) request.destroy();
  });
  request.on("end", () => {
    try {
      const { questions, state } = JSON.parse(body);
      if (!questions || typeof questions !== "object" || !Object.keys(questions).length) {
        _sendJson(response, 400, { error: "questions required" });
        return;
      }
      const savedPath = saveDecisionCase({ questions, state }, { directory });
      _sendJson(response, 200, { saved: Boolean(savedPath), path: savedPath });
    } catch (error) {
      _sendJson(response, 500, { error: error.message });
    }
  });
  return true;
}

// ----------------------------------------------------------------------------------------------
// @desc Write one decision request as a case file named by its capture time and the first question's name prefix,
//   unless a case with the same questions and state was saved before.
// @param {object} decisionRequest - { questions, state } as the DecisionsEndpoint was asked.
// @param {object} [options] - { directory = DECISION_CAPTURE_DIRECTORY, now = new Date() }.
// @returns {string|null} The saved file's path, or null when the request was already saved.
export function saveDecisionCase({ questions, state }, { directory = DECISION_CAPTURE_DIRECTORY, now = new Date() } = {}) {
  const requestText = JSON.stringify({ questions, state });
  const contentHash = crypto.createHash("sha256").update(requestText).digest("hex").slice(0, 10);
  fs.mkdirSync(directory, { recursive: true });
  if (fs.readdirSync(directory).some(fileName => fileName.includes(contentHash))) return null;
  const questionPrefix = (Object.keys(questions)[0] || "question").replace(/_?\d+$/, "").replace(/[^A-Za-z0-9-]+/g, "-");
  const timestamp = now.toISOString().replace(/[:.]/g, "-");
  const filePath = path.join(directory, `${ timestamp }-${ questionPrefix }-${ contentHash }.json`);
  const decisionCase = { capturedAt: now.toISOString(), labels: {}, questions, state };
  fs.writeFileSync(filePath, `${ JSON.stringify(decisionCase, null, 2) }\n`);
  return filePath;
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
