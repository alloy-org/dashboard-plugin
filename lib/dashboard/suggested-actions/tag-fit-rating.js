// Rate how well each catalog tag fits one note, from 0 to 100, through a DecisionsEndpoint, then choose which tags to
// recommend. A decision model is asked one score question per tag on a ten-step rubric (10, 20, … 100), the most
// criteria Jev accepts; when it reports a probability for every step, the rating is their expected value, which
// separates two tags the rubric would place on the same step. The generative fast model rates on the same ten steps.
//
// A broad tag tends to look like a safe fit for anything beneath it, so after rating, a tag loses
// HIERARCHY_PENALTY_PER_CHILD points for each of its descendants that outscored it. A recommended child already
// implies its parent in Amplenote, so a parent is never recommended alongside one of its children.
import { lineageFromTag } from "dashboard/suggested-actions/tag-catalog";
import { scoreQuestion } from "providers/decisions-endpoint";

export const ADDITIONAL_TAG_MINIMUM_RATING = 90;
// The confidence tiers a rating falls in, from the lowest rating each starts at. Confident starts where a tag is good
// enough to offer beside a better one.
export const CONFIDENT_MINIMUM_RATING = ADDITIONAL_TAG_MINIMUM_RATING;
export const PROSPECTIVE_MINIMUM_RATING = 70;
export const CONFIDENCE_TIER = Object.freeze({ confident: 2, maybe: 0, prospective: 1 });
export const HIERARCHY_PENALTY_PER_CHILD = 2;
export const MAXIMUM_ADDITIONAL_TAGS = 3;
// A note whose best tag rates below this is given no recommendation rather than a poor one.
export const MINIMUM_TOP_RATING = 50;
export const NOTE_EXCERPT_LENGTH = 250;
// Questions sent in one decision-model request, and in one fast-model prompt, which costs more per request.
const DECISION_QUESTIONS_PER_REQUEST = 50;
const GENERATIVE_QUESTIONS_PER_REQUEST = 200;
const GENERATIVE_LEVEL_COUNT = 10;
const TAG_FIT_RUBRIC = [
  "10: The tag has nothing to do with this note, or shares only a word with it.",
  "20: The tag's notes and this note belong to loosely neighboring areas of life or work.",
  "30: The note touches the tag's subject in passing.",
  "40: The note is partly about the tag's subject, but filing it there would surprise the user.",
  "50: The tag is a plausible home for the note, though another tag likely fits better.",
  "60: The tag fits the note's general area, but not its specific subject.",
  "70: The tag fits the note well; its notes cover similar ground.",
  "80: The tag fits the note's subject clearly; the user would likely file it here.",
  "90: The tag is an excellent fit; the note belongs beside the tag's example notes.",
  "100: The tag is exactly where this note belongs, at the most specific level that applies.",
];

// ----------------------------------------------------------------------------------------------
// @desc Lower each tag's rating by HIERARCHY_PENALTY_PER_CHILD for every descendant tag that rated above it.
// @param {Array<object>} ratedTags - { rating, tag } for each rated tag, with any other fields it carries.
// @param {object} [options] - { penaltyPerChild = HIERARCHY_PENALTY_PER_CHILD }.
// @returns {Array<object>} Each rated tag with adjustedRating added, in the order given.
export function hierarchyAdjustedRatings(ratedTags, { penaltyPerChild = HIERARCHY_PENALTY_PER_CHILD } = {}) {
  const adjustedTags = ratedTags.map(ratedTag => {
    const outscoringChildren = ratedTags.filter(other => other.tag.startsWith(`${ ratedTag.tag }/`) && other.rating > ratedTag.rating);
    const adjustedRating = Math.max(0, ratedTag.rating - penaltyPerChild * outscoringChildren.length);
    return { ...ratedTag, adjustedRating };
  });
  return adjustedTags;
}

// ----------------------------------------------------------------------------------------------
// @desc The prompt the generative fast model is asked in place of a decision model, as generativeScoreRequester
//   takes it: one 1–10 rating per tag question, replied as { "ratings": { [questionName]: number } }.
// @param {object} questions - Score questions keyed by name, as tagFitRequests builds them.
// @param {object} state - The note being tagged, as tagFitRequests builds it.
// @returns {string} The prompt.
export function generativeTagFitPrompt(questions, state) {
  const questionEntries = Object.entries(questions);
  const questionLines = questionEntries.map(([questionName, question]) => `- ${ questionName }: ${ question.instructions }`);
  const exampleRatings = Object.fromEntries(questionEntries.map(([questionName]) => [questionName, 1]));
  const rubricLines = TAG_FIT_RUBRIC.map((criterion, index) => `- ${ index + 1 }: ${ criterion.replace(/^\d+: /, "") }`);
  return [
    "Your only job is to rate, from 1 to 10, how well each tag in the user's notebook fits one note.",
    "Judge each tag by its name, the names of the notes recently filed under it, and how many notes carry it, or, "
      + "for a tag the user does not have yet, by its description. A child tag (a/b) that fits should be rated "
      + "at least as high as its broader parent (a). Most tags will not fit, so expect most ratings to be low.",
    "", "Rubric:", ...rubricLines,
    "", "Note:", JSON.stringify(state, null, 2),
    "", "Questions:", ...questionLines,
    "", `Reply with JSON only, rating every question: ${ JSON.stringify({ ratings: exampleRatings }) }`,
  ].join("\n");
}

// ----------------------------------------------------------------------------------------------
// @desc Rate every catalog tag the note does not already carry, in batches sized for the endpoint's provider.
// @param {object} options - An object with the following properties:
//   - {Array<object>} catalogTags - Catalog entries, as tagCatalogFromNoteHandles builds them
//   - {object} endpoint - A DecisionsEndpoint
//   - {object} note - { excerpt, name, tags }
//   - {AbortSignal|null} [signal] - Stops before the next batch
// @returns {Promise<Array<object>>} { isNewTag, rating, tag } for every tag answered, unadjusted; isNewTag is true for a
//   generally recommended tag the user does not have yet.
export async function rateNoteTags({ catalogTags, endpoint, note, signal = null }) {
  const batchSize = endpoint.scorerEm === "generative" ? GENERATIVE_QUESTIONS_PER_REQUEST : DECISION_QUESTIONS_PER_REQUEST;
  const ratedTags = [];
  const newTags = new Set(catalogTags.filter(entry => entry.isNewTag).map(entry => entry.text));
  for (const { questions, state, tagsByQuestionName } of tagFitRequests({ batchSize, catalogTags, note })) {
    if (signal?.aborted) break;
    const response = await endpoint.rankedResponses({ questions, state });
    for (const [questionName, tag] of tagsByQuestionName) {
      const rating = tagFitRatingFromResponse(response, questionName);
      if (rating !== null) ratedTags.push({ isNewTag: newTags.has(tag), rating, tag });
    }
  }
  return ratedTags;
}

// ----------------------------------------------------------------------------------------------
// @desc The confidence tier a tag's rating falls in, higher meaning more confident.
// @param {number} rating - A 0–100 rating.
// @returns {number} CONFIDENCE_TIER.confident from CONFIDENT_MINIMUM_RATING, .prospective from
//   PROSPECTIVE_MINIMUM_RATING, otherwise .maybe.
export function confidenceTierFromRating(rating) {
  if (rating >= CONFIDENT_MINIMUM_RATING) return CONFIDENCE_TIER.confident;
  if (rating >= PROSPECTIVE_MINIMUM_RATING) return CONFIDENCE_TIER.prospective;
  return CONFIDENCE_TIER.maybe;
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a suggestion's best tag is rated Confident.
// @param {object} suggestion - { recommendations }, best first.
// @returns {boolean} True when the first recommendation rates CONFIDENT_MINIMUM_RATING or higher.
export function isConfidentSuggestion(suggestion) {
  const topRating = Number(suggestion?.recommendations?.[0]?.rating);
  return Number.isFinite(topRating) && topRating >= CONFIDENT_MINIMUM_RATING;
}

// ----------------------------------------------------------------------------------------------
// @desc Choose the tags to offer: the best-rated tag, then up to MAXIMUM_ADDITIONAL_TAGS more rated
//   ADDITIONAL_TAG_MINIMUM_RATING or higher, after the hierarchy adjustment. A tag whose descendant is also chosen is
//   dropped, since the descendant implies it.
// @param {Array<object>} ratedTags - { isNewTag, rating, tag }, as rateNoteTags returns them.
// @returns {Array<object>} { isNewTag, modelRating, rating, tag }, best first: rating is the adjusted rating and
//   modelRating the one the model gave; isNewTag is present only when true. Empty when no tag rates
//   MINIMUM_TOP_RATING or higher.
export function recommendedTagsFromRatings(ratedTags) {
  const adjustedTags = hierarchyAdjustedRatings(ratedTags);
  const rankedTags = adjustedTags.sort((first, second) => second.adjustedRating - first.adjustedRating
    || second.tag.split("/").length - first.tag.split("/").length);
  const [topTag, ...otherTags] = rankedTags;
  if (!topTag || topTag.adjustedRating < MINIMUM_TOP_RATING) return [];
  const additionalTags = otherTags.filter(({ adjustedRating }) => adjustedRating >= ADDITIONAL_TAG_MINIMUM_RATING);
  const chosenTags = [topTag, ...additionalTags];
  const specificTags = chosenTags.filter(({ tag }) => !chosenTags.some(other => other.tag.startsWith(`${ tag }/`)));
  const offeredTags = specificTags.slice(0, MAXIMUM_ADDITIONAL_TAGS + 1);
  const recommendations = offeredTags.map(({ adjustedRating, isNewTag, rating, tag }) => ({ ...(isNewTag ? { isNewTag } : {}),
    modelRating: Math.round(rating), rating: Math.round(adjustedRating), tag }));
  return recommendations;
}

// ----------------------------------------------------------------------------------------------
// @desc The recommendations to show for a note as it is tagged now, most relevant first. A note already filed under a
//   tag is offered only tags the user already has that rate CONFIDENT_MINIMUM_RATING or higher (Confident): it
//   already has a home, so a weaker or brand-new tag is more likely noise than help. Other notes keep them all.
// @param {Array<object>|undefined} recommendations - { isNewTag, rating, tag, ... }, as recommendedTagsFromRatings
//   returns them or as stored.
// @param {boolean} isTagged - Whether the note is already filed under a tag (daily-jots alone does not count).
// @returns {Array<object>} The recommendations kept, in descending order of rating; a tie keeps its stored order.
export function recommendationsForTaggedState(recommendations, isTagged) {
  const allRecommendations = Array.isArray(recommendations) ? recommendations : [];
  const keptRecommendations = isTagged
    ? allRecommendations.filter(({ isNewTag, rating }) => !isNewTag && rating >= CONFIDENT_MINIMUM_RATING) : allRecommendations;
  const orderedRecommendations = [...keptRecommendations].sort((first, second) => (Number(second.rating) || 0) - (Number(first.rating) || 0));
  return orderedRecommendations;
}

// ----------------------------------------------------------------------------------------------
// @desc The requests that rate a note against the catalog. Tags the note carries, and their ancestors, are left
//   out; a child of a carried tag stays in, as a refinement.
// @param {object} options - { batchSize, catalogTags, note }, note being { excerpt, name, tags }.
// @returns {Array<object>} { questions, state, tagsByQuestionName } per batch.
export function tagFitRequests({ batchSize = DECISION_QUESTIONS_PER_REQUEST, catalogTags, note }) {
  const noteTags = Array.isArray(note.tags) ? note.tags.map(String) : [];
  const carriedTags = new Set(noteTags.flatMap(lineageFromTag));
  const askedTags = catalogTags.filter(entry => !carriedTags.has(entry.text));
  const state = { note: { existingTags: noteTags, name: note.name || "Untitled", opening: note.excerpt || "" } };
  const requests = [];
  for (let start = 0; start < askedTags.length; start += batchSize) {
    const batch = askedTags.slice(start, start + batchSize);
    const questionEntries = batch.map((entry, index) => [`tag_${ start + index }`, _tagFitQuestion(entry)]);
    const tagsByQuestionName = new Map(batch.map((entry, index) => [`tag_${ start + index }`, entry.text]));
    requests.push({ questions: Object.fromEntries(questionEntries), state, tagsByQuestionName });
  }
  return requests;
}

// ----------------------------------------------------------------------------------------------
// @desc One tag's 0–100 rating from a response. A decision model's probabilities, when it gave one for every rubric
//   step, give the expected rating; otherwise its chosen step is used. Either model's 1–10 step is scaled by ten.
// @param {object} response - A DecisionsResponse.
// @param {string} questionName - The tag's question name.
// @returns {number|null} The rating, or null when the question went unanswered.
export function tagFitRatingFromResponse(response, questionName) {
  if (response.providerEm === "generative") {
    const generativeRating = response.ratingFor(questionName, { levelCount: GENERATIVE_LEVEL_COUNT });
    return generativeRating === null ? null : Math.round(generativeRating * 10);
  }
  const probabilities = response.answerFor(questionName)?.probabilities;
  const expectedRating = _expectedRatingFromProbabilities(probabilities);
  if (expectedRating !== null) return expectedRating;
  const stepRating = response.ratingFor(questionName, { levelCount: TAG_FIT_RUBRIC.length });
  return stepRating === null ? null : Math.round(stepRating * 10);
}

// ----------------------------------------------------------------------------------------------
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc The probability-weighted rating across the rubric's steps.
// @param {*} probabilities - One probability per rubric step, lowest first, as a decision model reports them.
// @returns {number|null} A rating from 10 to 100, or null when the probabilities do not cover every step.
function _expectedRatingFromProbabilities(probabilities) {
  if (!Array.isArray(probabilities) || probabilities.length !== TAG_FIT_RUBRIC.length) return null;
  if (!probabilities.every(Number.isFinite)) return null;
  const total = probabilities.reduce((sum, probability) => sum + probability, 0);
  if (total <= 0) return null;
  const weightedSum = probabilities.reduce((sum, probability, index) => sum + probability * (index + 1) * 10, 0);
  return Math.round(weightedSum / total);
}

// ----------------------------------------------------------------------------------------------
// @desc The score question asking whether one tag fits the note.
// @param {object} entry - A catalog entry: { description, exampleNoteNames, isNewTag, noteCount, text }. A generally
//   recommended tag the user does not have yet is described rather than shown by its notes.
// @returns {object} A score question.
function _tagFitQuestion({ description, exampleNoteNames, isNewTag, noteCount, text }) {
  if (isNewTag) {
    const instructions = `How well does the tag "${ text }" fit this note? The user has no notes under this tag yet; it `
      + `is a commonly recommended tag, described as: ${ description }`;
    return scoreQuestion(instructions, TAG_FIT_RUBRIC);
  }
  const examples = exampleNoteNames.length ? exampleNoteNames.map(name => `"${ name }"`).join(", ") : "none listed";
  const depthHint = text.includes("/") ? " It is a sub-tag; prefer it over its parent when it fits." : "";
  const instructions = `How well does the tag "${ text }" fit this note? The tag is on ${ noteCount } recently updated `
    + `note${ noteCount === 1 ? "" : "s" }, most recently: ${ examples }.${ depthHint }`;
  return scoreQuestion(instructions, TAG_FIT_RUBRIC);
}
