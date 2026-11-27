// The decisions model evaluation's scoring treats numeric choice options as ordered buckets, other choices as
// nominal, and scores as numbers; the dev capture endpoint saves each distinct decision request once, and the labeling
// page's API writes validated labels into it.
import fs from "fs";
import os from "os";
import path from "path";
import { saveDecisionCase } from "../dev/dev-decision-capture-api.js";
import { listDecisionCases, saveDecisionLabel } from "../dev/dev-decision-labels-api.js";
import { answerDistance, answerValue, comparedWithReference, consensusValue, labelValue, labelValues, percentile, questionKind,
  runStability } from "./support/decisions-model-eval-scoring.js";

const DURATION_QUESTION = { criteria: { 30: "30 minutes", 60: "60 minutes", 90: "90 minutes", 300: "300 minutes" },
  instructions: "How long?", type: "choice" };
const PROJECT_QUESTION = { criteria: { "Launch dashboard": "Advances the launch", "None of these": "An errand" },
  instructions: "Which project?", type: "choice" };
const SCORE_QUESTION = { criteria: ["unrelated", "somewhat", "directly"], instructions: "How applicable?", type: "score" };

describe("decisions model evaluation scoring", () => {
  it("tells ordinal choices from nominal ones and measures distance in option steps", () => {
    expect(questionKind(DURATION_QUESTION)).toBe("ordinal-choice");
    expect(questionKind(PROJECT_QUESTION)).toBe("choice");
    expect(questionKind(SCORE_QUESTION)).toBe("score");
    expect(answerDistance(DURATION_QUESTION, "60", "300")).toBe(2);
    expect(answerDistance(DURATION_QUESTION, "60", "45")).toBeNull();
    expect(answerDistance(PROJECT_QUESTION, "Launch dashboard", "None of these")).toBe(1);
    expect(answerDistance(SCORE_QUESTION, 0.5, 1.75)).toBe(1.25);
    expect(answerDistance(SCORE_QUESTION, null, 1)).toBeNull();
  });

  it("reads each answer type's comparable value", () => {
    expect(answerValue({ choice: "60", confidence: 0.5, type: "choice" })).toBe("60");
    expect(answerValue({ score: 1.2, type: "score" })).toBe(1.2);
    expect(answerValue({ probability: 0.2, type: "predicate" })).toBe(0.2);
    expect(answerValue({ type: "refusal" })).toBeNull();
    expect(answerValue(undefined)).toBeNull();
  });

  it("settles on the median bucket, the most common option, or the median score", () => {
    expect(consensusValue(DURATION_QUESTION, ["30", "300", "60", null])).toBe("60");
    expect(consensusValue(DURATION_QUESTION, ["30", "90"])).toBe("30");
    expect(consensusValue(PROJECT_QUESTION, ["None of these", "Launch dashboard", "None of these"])).toBe("None of these");
    expect(consensusValue(SCORE_QUESTION, [0.4, 2, 1])).toBe(1);
    expect(consensusValue(SCORE_QUESTION, [null])).toBeNull();
  });

  it("scores stability as the share of rounds that gave the settled answer", () => {
    expect(runStability(DURATION_QUESTION, ["60", "60", "90"])).toBeCloseTo(2 / 3);
    expect(runStability(SCORE_QUESTION, [1, 1.2, 0.8])).toBeCloseTo(1 - 0.4 / 3);
    expect(runStability(DURATION_QUESTION, ["60"])).toBeNull();
  });

  it("compares settled answers with references, skipping questions without one", () => {
    const questions = { duration_1: DURATION_QUESTION, duration_2: DURATION_QUESTION, duration_3: DURATION_QUESTION };
    const comparison = comparedWithReference(questions, { duration_1: "60", duration_2: "30", duration_3: "90" },
      { duration_1: "60", duration_2: "300" });
    expect(comparison).toEqual({ comparedCount: 2, exactShare: 0.5, meanDistance: 1.5, withinOneShare: 0.5 });
    expect(comparedWithReference(questions, {}, {}).exactShare).toBeNull();
  });

  it("reads a nearest-rank percentile", () => {
    expect(percentile([100, 200, 300, 400], 95)).toBe(400);
    expect(percentile([100, 200, 300, 400], 50)).toBe(200);
    expect(percentile([], 95)).toBeNull();
  });
});

describe("saveDecisionCase", () => {
  it("writes a request once, with empty labels to fill in", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "decision-capture-"));
    const decisionRequest = { questions: { duration_1: DURATION_QUESTION }, state: { tasks: {} } };
    const savedPath = saveDecisionCase(decisionRequest, { directory, now: new Date("2026-11-27T10:00:00Z") });
    expect(path.basename(savedPath)).toMatch(/^2026-11-27T10-00-00-000Z-duration-[0-9a-f]{10}\.json$/);
    expect(JSON.parse(fs.readFileSync(savedPath, "utf8"))).toEqual({ capturedAt: "2026-11-27T10:00:00.000Z", labels: {},
      ...decisionRequest });
    expect(saveDecisionCase(decisionRequest, { directory })).toBeNull();
    expect(fs.readdirSync(directory)).toHaveLength(1);
    fs.rmSync(directory, { force: true, recursive: true });
  });
});

describe("decision labels", () => {
  it("reads a score label as a 1-based level and a predicate label as a probability", () => {
    const questions = { done: { instructions: "Done?", type: "predicate" }, duration_1: DURATION_QUESTION, task_1: SCORE_QUESTION };
    expect(labelValues(questions, { done: true, duration_1: "90", missing: "60", task_1: 3 })).toEqual({ done: 1, duration_1: "90",
      task_1: 2 });
    expect(labelValue(SCORE_QUESTION, "")).toBeNull();
  });

  it("saves, validates, and clears a label in a case file", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "decision-labels-"));
    const savedPath = saveDecisionCase({ questions: { duration_1: DURATION_QUESTION, task_1: SCORE_QUESTION }, state: {} }, { directory });
    const fileName = path.basename(savedPath);
    expect(saveDecisionLabel({ fileName, label: "90", questionName: "duration_1" }, { directory })).toEqual({ duration_1: "90" });
    expect(saveDecisionLabel({ fileName, label: "3", questionName: "task_1" }, { directory })).toEqual({ duration_1: "90", task_1: 3 });
    expect(() => saveDecisionLabel({ fileName, label: "45", questionName: "duration_1" }, { directory })).toThrow("not one of");
    expect(() => saveDecisionLabel({ fileName, label: 4, questionName: "task_1" }, { directory })).toThrow("from 1 to 3");
    expect(() => saveDecisionLabel({ fileName: "../package.json", label: "90", questionName: "duration_1" }, { directory }))
      .toThrow("No case named package.json");
    expect(saveDecisionLabel({ fileName, label: null, questionName: "duration_1" }, { directory })).toEqual({ task_1: 3 });
    expect(listDecisionCases({ directory })[0]).toMatchObject({ fileName, labels: { task_1: 3 }, modelAnswers: {} });
    fs.rmSync(directory, { force: true, recursive: true });
  });
});
