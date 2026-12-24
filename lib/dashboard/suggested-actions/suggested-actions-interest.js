// Predict how much of the user's attention the waiting Suggested Actions deserve, so the dashboard can place the
// widget higher the more relevant they are and leave it out of a load when nothing is worth suggesting.
//   high:   a tag rated 90 or more for a note carrying no tag besides daily-jots, updated in the past week, holding
//           tasks or at least 200 characters
//   medium: a tag rated 90 or more for any other note, such as one that already carries a tag besides daily-jots
//   low:    a suggestion whose best tag rates below 90
//   none:   no suggestion is waiting
// The widget's attention is the highest any one suggestion earns.
import { ADDITIONAL_TAG_MINIMUM_RATING } from "dashboard/suggested-actions/tag-fit-rating";
import { MINIMUM_CONTENT_CHARACTERS } from "dashboard/suggested-actions/tag-note-candidates";

export const HIGH_INTEREST_MINIMUM_RATING = ADDITIONAL_TAG_MINIMUM_RATING;
export const HIGH_INTEREST_UPDATE_WINDOW_DAYS = 7;
export const PREDICTED_INTEREST = Object.freeze({ high: "high", low: "low", medium: "medium", none: "none" });
const DAILY_JOTS_TAG = "daily-jots";
const DAY_MILLISECONDS = 86400000;
const INTEREST_RANK = { [PREDICTED_INTEREST.high]: 3, [PREDICTED_INTEREST.medium]: 2, [PREDICTED_INTEREST.low]: 1,
  [PREDICTED_INTEREST.none]: 0 };

// ----------------------------------------------------------------------------------------------
// @desc The attention one tag suggestion deserves.
// @param {object} suggestion - { contentLength, hasTasks, noteTags, noteUpdatedAt, recommendations }, recommendations
//   best first.
// @param {object} [options] - { now = new Date() }.
// @returns {string} A PREDICTED_INTEREST value.
export function predictedInterestEmFromSuggestion(suggestion, { now = new Date() } = {}) {
  const topRating = suggestion?.recommendations?.[0]?.rating;
  if (!Number.isFinite(topRating)) return PREDICTED_INTEREST.none;
  if (topRating < HIGH_INTEREST_MINIMUM_RATING) return PREDICTED_INTEREST.low;
  const hasSubjectTag = (suggestion.noteTags || []).some(tag => tag !== DAILY_JOTS_TAG && !String(tag).startsWith(`${ DAILY_JOTS_TAG }/`));
  if (hasSubjectTag) return PREDICTED_INTEREST.medium;
  const updatedAt = Date.parse(suggestion.noteUpdatedAt);
  const isRecentlyUpdated = Number.isFinite(updatedAt) && now.getTime() - updatedAt <= HIGH_INTEREST_UPDATE_WINDOW_DAYS * DAY_MILLISECONDS;
  const hasSubstance = !!suggestion.hasTasks || Number(suggestion.contentLength) >= MINIMUM_CONTENT_CHARACTERS;
  return isRecentlyUpdated && hasSubstance ? PREDICTED_INTEREST.high : PREDICTED_INTEREST.medium;
}

// ----------------------------------------------------------------------------------------------
// @desc The attention the widget deserves: the highest any suggestion earns, or none without suggestions.
// @param {Array<object>} suggestions - Waiting suggestions, as readStoredTagSuggestions returns them.
// @param {object} [options] - { now = new Date() }.
// @returns {string} A PREDICTED_INTEREST value.
export function predictedInterestEmFromSuggestions(suggestions, { now = new Date() } = {}) {
  const interestEms = (suggestions || []).map(suggestion => predictedInterestEmFromSuggestion(suggestion, { now }));
  const highestInterestEm = interestEms.reduce((highest, interestEm) => (INTEREST_RANK[interestEm] > INTEREST_RANK[highest]
    ? interestEm : highest), PREDICTED_INTEREST.none);
  return highestInterestEm;
}

// ----------------------------------------------------------------------------------------------
// @desc Order suggestions for display: higher attention first, then the better-rated top tag.
// @param {Array<object>} suggestions - Waiting suggestions.
// @param {object} [options] - { now = new Date() }.
// @returns {Array<object>} The same suggestions, reordered in a new array.
export function suggestionsByInterest(suggestions, { now = new Date() } = {}) {
  const rankedSuggestions = (suggestions || []).map(suggestion => ({ suggestion,
    interestRank: INTEREST_RANK[predictedInterestEmFromSuggestion(suggestion, { now })] }));
  const orderedSuggestions = rankedSuggestions.sort((first, second) => second.interestRank - first.interestRank
    || (second.suggestion.recommendations[0]?.rating || 0) - (first.suggestion.recommendations[0]?.rating || 0));
  const suggestionsInOrder = orderedSuggestions.map(({ suggestion }) => suggestion);
  return suggestionsInOrder;
}
