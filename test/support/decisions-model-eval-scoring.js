// Pure scoring for test/decisions-model-eval-live.test.js: how one provider's answers compare with its own repeated runs,
// with the other providers, and with hand labels. A choice question whose options are all numbers (such as the duration
// buckets 30, 60, ... 300) is ordinal, so picking 60 when the label says 90 is one step off rather than simply wrong;
// any other choice question is nominal and an answer is either the same option or not. Score and predicate answers are
// numbers and differ by their distance.

// ----------------------------------------------------------------------------------------------
// @desc How a question's answers are compared.
// @param {object} question - { type, criteria? } as the DecisionsEndpoint was asked.
// @returns {string} "ordinal-choice", "choice", "score", or "predicate".
export function questionKind(question) {
  if (question?.type === "choice") return ordinalOptions(question) ? "ordinal-choice" : "choice";
  if (question?.type === "predicate") return "predicate";
  return "score";
}

// ----------------------------------------------------------------------------------------------
// @desc The options of a choice question in numeric order, when every option is a number.
// @param {object} question - A choice question with a criteria object.
// @returns {Array<string>|null} Option keys, smallest first, or null for a nominal question.
export function ordinalOptions(question) {
  const criteria = question?.criteria;
  if (!criteria || typeof criteria !== "object" || Array.isArray(criteria)) return null;
  const optionKeys = Object.keys(criteria);
  if (optionKeys.length < 2 || optionKeys.some(optionKey => !Number.isFinite(Number(optionKey)))) return null;
  const sortedOptionKeys = [...optionKeys].sort((first, second) => Number(first) - Number(second));
  return sortedOptionKeys;
}

// ----------------------------------------------------------------------------------------------
// @desc The comparable value of one normalized answer.
// @param {object|null} answer - As DecisionsResponse.answerFor returns it.
// @returns {string|number|null} The chosen option, the zero-based score, or the predicate probability; null for a
//   missing or refused answer.
export function answerValue(answer) {
  if (answer?.type === "choice") return answer.choice ?? null;
  if (answer?.type === "score") return Number.isFinite(answer.score) ? answer.score : null;
  if (answer?.type === "predicate") return Number.isFinite(answer.probability) ? answer.probability : null;
  return null;
}

// ----------------------------------------------------------------------------------------------
// @desc A hand label as the answer value it is compared with. Labels are written as a person reads the question: a
//   score's 1-based rubric level, which answers give zero-based, and true or false for a predicate, compared with
//   its probability.
// @param {object} question - The question labeled.
// @param {string|number|boolean|null|undefined} label - The label from the case file.
// @returns {string|number|null} The comparable value, or null without a label.
export function labelValue(question, label) {
  if (label === null || label === undefined || label === "") return null;
  if (question?.type === "choice") return String(label);
  if (question?.type === "predicate") return label === true || label === "true" ? 1 : 0;
  const level = Number(label);
  return Number.isFinite(level) ? level - 1 : null;
}

// ----------------------------------------------------------------------------------------------
// @desc The case's labels as comparable answer values, keyed by question name.
// @param {object} questions - The case's questions.
// @param {object} labels - Labels keyed by question name.
// @returns {object} Values keyed by question name, holding only labeled questions.
export function labelValues(questions, labels) {
  const labeledEntries = Object.entries(labels || {}).filter(([questionName]) => questions[questionName]);
  const valueEntries = labeledEntries.map(([questionName, label]) => [questionName, labelValue(questions[questionName], label)]);
  const comparableEntries = valueEntries.filter(([, value]) => value !== null);
  return Object.fromEntries(comparableEntries);
}

// ----------------------------------------------------------------------------------------------
// @desc How far apart two answers to one question are: ordinal choices by option steps, nominal choices as 0 or 1,
//   numbers by their difference.
// @param {object} question - The question asked.
// @param {string|number|null} firstValue - One answer value.
// @param {string|number|null} secondValue - The other.
// @returns {number|null} The distance, or null when either value is missing or not one of the question's options.
export function answerDistance(question, firstValue, secondValue) {
  if (firstValue === null || firstValue === undefined || secondValue === null || secondValue === undefined) return null;
  const kind = questionKind(question);
  if (kind === "choice") return String(firstValue) === String(secondValue) ? 0 : 1;
  if (kind === "ordinal-choice") {
    const optionKeys = ordinalOptions(question);
    const firstIndex = optionKeys.indexOf(String(firstValue));
    const secondIndex = optionKeys.indexOf(String(secondValue));
    if (firstIndex < 0 || secondIndex < 0) return null;
    return Math.abs(firstIndex - secondIndex);
  }
  return Math.abs(Number(firstValue) - Number(secondValue));
}

// ----------------------------------------------------------------------------------------------
// @desc The answer a set of answers settles on: the median option of an ordinal choice (the lower one on a tie), the
//   most common option of a nominal choice (the first seen on a tie), or the median number.
// @param {object} question - The question asked.
// @param {Array<string|number|null>} values - Answer values; missing ones are ignored.
// @returns {string|number|null} The settled value, or null when no value was given.
export function consensusValue(question, values) {
  const givenValues = values.filter(value => value !== null && value !== undefined);
  if (!givenValues.length) return null;
  const kind = questionKind(question);
  if (kind === "choice") return mostCommonValue(givenValues);
  if (kind === "ordinal-choice") {
    const optionKeys = ordinalOptions(question);
    const optionIndices = givenValues.map(value => optionKeys.indexOf(String(value))).filter(index => index >= 0);
    if (!optionIndices.length) return null;
    const sortedIndices = optionIndices.sort((first, second) => first - second);
    return optionKeys[sortedIndices[Math.floor((sortedIndices.length - 1) / 2)]];
  }
  return median(givenValues.map(Number));
}

// ----------------------------------------------------------------------------------------------
// @desc The most common value, the first seen winning a tie.
// @param {Array<string|number>} values - Values.
// @returns {string|number|null} The value, or null for an empty list.
export function mostCommonValue(values) {
  const countByValue = new Map();
  for (const value of values) countByValue.set(String(value), (countByValue.get(String(value)) || 0) + 1);
  let bestValue = null;
  let bestCount = 0;
  for (const value of values) {
    const count = countByValue.get(String(value));
    if (count > bestCount) [bestValue, bestCount] = [value, count];
  }
  return bestValue;
}

// ----------------------------------------------------------------------------------------------
// @desc How consistently one provider answered a question across repeated runs: the share of runs that gave its
//   settled answer for a choice, or one minus the mean distance from its median for a number (a score's distance is
//   counted in rubric levels, so runs averaging a level or more from the median read as 0).
// @param {object} question - The question asked.
// @param {Array<string|number|null>} values - The provider's answer on each run.
// @returns {number|null} From 0 to 1, or null with fewer than two answered runs.
export function runStability(question, values) {
  const givenValues = values.filter(value => value !== null && value !== undefined);
  if (givenValues.length < 2) return null;
  const settledValue = consensusValue(question, givenValues);
  const kind = questionKind(question);
  if (kind === "choice" || kind === "ordinal-choice") {
    const matchingValues = givenValues.filter(value => String(value) === String(settledValue));
    return matchingValues.length / givenValues.length;
  }
  const distances = givenValues.map(value => answerDistance(question, value, settledValue));
  const meanDistance = distances.reduce((total, distance) => total + distance, 0) / distances.length;
  return Math.max(0, 1 - meanDistance);
}

// ----------------------------------------------------------------------------------------------
// @desc Compare one provider's settled answers with reference values (hand labels, or the other providers' consensus).
// @param {object} questions - The questions asked, keyed by name.
// @param {object} providerValues - The provider's settled value per question name.
// @param {object} referenceValues - The reference value per question name; questions without one are skipped.
// @returns {object} { comparedCount, exactShare, meanDistance, withinOneShare }; the shares and mean are null when
//   nothing was compared. withinOneShare counts an ordinal choice one step off, or a number within 1, as close.
export function comparedWithReference(questions, providerValues, referenceValues) {
  const distances = [];
  for (const [questionName, question] of Object.entries(questions)) {
    const distance = answerDistance(question, providerValues[questionName] ?? null, referenceValues[questionName] ?? null);
    if (distance !== null) distances.push(distance);
  }
  if (!distances.length) return { comparedCount: 0, exactShare: null, meanDistance: null, withinOneShare: null };
  const exactCount = distances.filter(distance => distance === 0).length;
  const withinOneCount = distances.filter(distance => distance <= 1).length;
  const meanDistance = distances.reduce((total, distance) => total + distance, 0) / distances.length;
  return { comparedCount: distances.length, exactShare: exactCount / distances.length, meanDistance,
    withinOneShare: withinOneCount / distances.length };
}

// ----------------------------------------------------------------------------------------------
// @desc The median of a list of numbers, ignoring anything that is not finite.
// @param {Array<number|null>} values - Values.
// @returns {number|null} The median, or null for an empty list.
export function median(values) {
  const numbers = values.filter(Number.isFinite).sort((first, second) => first - second);
  if (!numbers.length) return null;
  const middle = Math.floor(numbers.length / 2);
  return numbers.length % 2 ? numbers[middle] : (numbers[middle - 1] + numbers[middle]) / 2;
}

// ----------------------------------------------------------------------------------------------
// @desc The value at a percentile, by the nearest-rank method.
// @param {Array<number|null>} values - Values.
// @param {number} percentileRank - From 0 to 100, such as 95.
// @returns {number|null} The value, or null for an empty list.
export function percentile(values, percentileRank) {
  const numbers = values.filter(Number.isFinite).sort((first, second) => first - second);
  if (!numbers.length) return null;
  const rankIndex = Math.min(numbers.length - 1, Math.max(0, Math.ceil((percentileRank / 100) * numbers.length) - 1));
  return numbers[rankIndex];
}
