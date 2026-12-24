// Predict, once per dashboard load, how much attention Suggested Actions deserves, from the suggestions already
// stored, so the dashboard can place the widget or leave it out. When it is left out, new notes are still rated in
// the background after the dashboard has had time to load, so a later load has suggestions to weigh.
import { PREDICTED_INTEREST, predictedInterestEmFromSuggestions } from "dashboard/suggested-actions/suggested-actions-interest";
import { loadTagSuggestionsOnce, readStoredTagSuggestions } from "dashboard/suggested-actions/suggested-actions-service";
import { useEffect, useState } from "react";
import { logIfEnabled } from "util/log";

// How long after the prediction a hidden widget's background rating starts, leaving the dashboard load to finish.
const BACKGROUND_RATING_DELAY_MILLISECONDS = 15000;

// ----------------------------------------------------------------------------------------------
// @desc Read the stored suggestions and predict the widget's attention for this load.
// @param {object} app - Amplenote app bridge.
// @returns {object} { predictedInterestEm, storedSuggestions }: predictedInterestEm is null until predicted, and
//   storedSuggestions are what the widget shows first.
export default function useSuggestedActionsInterest(app) {
  const [interest, setInterest] = useState({ predictedInterestEm: null, storedSuggestions: [] });
  useEffect(() => {
    let isActive = true;
    let backgroundTimer = null;
    readStoredTagSuggestions(app).then(storedSuggestions => {
      if (!isActive) return;
      const predictedInterestEm = predictedInterestEmFromSuggestions(storedSuggestions);
      logIfEnabled("[useSuggestedActionsInterest] predicted", { predictedInterestEm, suggestionCount: storedSuggestions.length });
      setInterest({ predictedInterestEm, storedSuggestions });
      if (predictedInterestEm === PREDICTED_INTEREST.none) backgroundTimer = setTimeout(() => _rateInBackground(app), BACKGROUND_RATING_DELAY_MILLISECONDS);
    }).catch(error => {
      if (!isActive) return;
      logIfEnabled("[useSuggestedActionsInterest] could not read stored suggestions", error?.message);
      setInterest({ predictedInterestEm: PREDICTED_INTEREST.none, storedSuggestions: [] });
    });
    return () => {
      isActive = false;
      if (backgroundTimer) clearTimeout(backgroundTimer);
    };
  }, [app]);
  return interest;
}

// ----------------------------------------------------------------------------------------------
// @desc Rate new notes while the widget is hidden, logging rather than surfacing a failure.
// @param {object} app - Amplenote app bridge.
function _rateInBackground(app) {
  loadTagSuggestionsOnce(app).then(result => {
    logIfEnabled("[useSuggestedActionsInterest] background rating finished", { suggestionCount: result.suggestions.length,
      unratedCount: result.unratedCount });
  }).catch(error => logIfEnabled("[useSuggestedActionsInterest] background rating failed", error?.message));
}
