// Score the waiting tag suggestions, to decide whether Suggested Actions shows on this load and in what order its rows
// appear. A suggestion starts from its best tag's 0–100 rating, loses SEEN_PENALTY_POINTS for every load on which it
// stayed on screen for SEEN_DWELL_MILLISECONDS, and loses DAILY_AGE_PENALTY_POINTS for every day since its note was
// updated. The widget shows when its SCORED_SUGGESTION_COUNT best suggestions add up to SHOW_MINIMUM_SCORE or more, so
// fresh, well-rated suggestions bring it up and ones the user has already looked past let it drop away. Rows are
// ordered by the confidence tier of their best tag first, so no Confident suggestion sits below a less confident one,
// and by score within a tier.
import { confidenceTierFromRating } from "dashboard/suggested-actions/tag-fit-rating";


export const DAILY_AGE_PENALTY_POINTS = 3;
export const SCORED_SUGGESTION_COUNT = 3;
export const SEEN_DWELL_MILLISECONDS = 10000;
export const SEEN_PENALTY_POINTS = 10;
export const SHOW_MINIMUM_SCORE = 100;
const DAY_MILLISECONDS = 86400000;

// ----------------------------------------------------------------------------------------------
// @desc One suggestion's score: its best tag's rating, less SEEN_PENALTY_POINTS per counted showing and
//   DAILY_AGE_PENALTY_POINTS per calendar day since the note was updated, never below zero.
// @param {object} suggestion - { noteUpdatedAt, recommendations, seenCount }, recommendations best first; an unknown
//   update time costs nothing.
// @param {object} [options] - { now = new Date() }.
// @returns {number} The score, from 0 to 100.
export function suggestionScore(suggestion, { now = new Date() } = {}) {
  const topRating = Number(suggestion?.recommendations?.[0]?.rating);
  if (!Number.isFinite(topRating)) return 0;
  const seenPenalty = SEEN_PENALTY_POINTS * (Number(suggestion.seenCount) || 0);
  const agePenalty = DAILY_AGE_PENALTY_POINTS * daysSinceUpdate(suggestion.noteUpdatedAt, now);
  return Math.max(0, topRating - seenPenalty - agePenalty);
}

// ----------------------------------------------------------------------------------------------
// @desc Order suggestions by the confidence tier of their best tag, most confident first; within a tier, best score
//   first, ties broken by the better-rated top tag. A seen or stale suggestion so falls below fresher ones of its own
//   tier, but never below a less confident one.
// @param {Array<object>} suggestions - Waiting suggestions.
// @param {object} [options] - { now = new Date() }.
// @returns {Array<object>} The same suggestions, reordered in a new array.
export function suggestionsByScore(suggestions, { now = new Date() } = {}) {
  const scoredSuggestions = (suggestions || []).map(suggestion => {
    const topRating = Number(suggestion?.recommendations?.[0]?.rating) || 0;
    return { score: suggestionScore(suggestion, { now }), suggestion, tier: confidenceTierFromRating(topRating), topRating };
  });
  const orderedScoredSuggestions = scoredSuggestions.sort((first, second) => second.tier - first.tier
    || second.score - first.score || second.topRating - first.topRating);
  const orderedSuggestions = orderedScoredSuggestions.map(({ suggestion }) => suggestion);
  return orderedSuggestions;
}

// ----------------------------------------------------------------------------------------------
// @desc The widget's score: the sum of its SCORED_SUGGESTION_COUNT best suggestion scores.
// @param {Array<object>} suggestions - Waiting suggestions.
// @param {object} [options] - { now = new Date() }.
// @returns {number} The score, 0 without suggestions.
export function widgetScoreFromSuggestions(suggestions, { now = new Date() } = {}) {
  const scores = (suggestions || []).map(suggestion => suggestionScore(suggestion, { now }));
  const topScores = scores.sort((first, second) => second - first).slice(0, SCORED_SUGGESTION_COUNT);
  const widgetScore = topScores.reduce((sum, score) => sum + score, 0);
  return widgetScore;
}

// ----------------------------------------------------------------------------------------------
// @desc Whether Suggested Actions earns a place on the dashboard this load.
// @param {Array<object>} suggestions - Waiting suggestions.
// @param {object} [options] - { now = new Date() }.
// @returns {boolean} True when the widget's score reaches SHOW_MINIMUM_SCORE.
export function shouldShowSuggestedActions(suggestions, { now = new Date() } = {}) {
  return widgetScoreFromSuggestions(suggestions, { now }) >= SHOW_MINIMUM_SCORE;
}

// ----------------------------------------------------------------------------------------------
// @desc Whole calendar days between the day a note was updated and today, in local time.
// @param {string|number|null} updatedAt - The note's update time.
// @param {Date} now - The time "today" is measured from.
// @returns {number} Days, 0 for today, a future time, or an unknown time.
export function daysSinceUpdate(updatedAt, now) {
  const updatedDate = new Date(typeof updatedAt === "number" ? updatedAt : Date.parse(updatedAt));
  if (Number.isNaN(updatedDate.getTime())) return 0;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfUpdatedDay = new Date(updatedDate.getFullYear(), updatedDate.getMonth(), updatedDate.getDate()).getTime();
  return Math.max(0, Math.round((startOfToday - startOfUpdatedDay) / DAY_MILLISECONDS));
}
