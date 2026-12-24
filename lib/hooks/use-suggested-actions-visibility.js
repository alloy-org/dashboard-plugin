// Decide, once per dashboard load, whether Suggested Actions shows, from the scores of the suggestions already stored.
// When it does not, new notes are still rated in the background after the dashboard has had time to load, so a later
// load has fresh suggestions to score.
import { shouldShowSuggestedActions, widgetScoreFromSuggestions } from "dashboard/suggested-actions/suggested-actions-score";
import { loadTagSuggestionsOnce, readStoredTagSuggestions } from "dashboard/suggested-actions/suggested-actions-service";
import { useEffect, useState } from "react";
import { logIfEnabled } from "util/log";

// How long after the decision a hidden widget's background rating starts, leaving the dashboard load to finish.
const BACKGROUND_RATING_DELAY_MILLISECONDS = 15000;

// ----------------------------------------------------------------------------------------------
// @desc Read the stored suggestions and decide whether the widget shows this load. The decision is not revisited
//   during the load, so the widget does not vanish as its rows are seen.
// @param {object} app - Amplenote app bridge.
// @returns {object} { isShown, storedSuggestions }: isShown is null until decided, and storedSuggestions are what the
//   widget shows first.
export default function useSuggestedActionsVisibility(app) {
  const [visibility, setVisibility] = useState({ isShown: null, storedSuggestions: [] });
  useEffect(() => {
    let isActive = true;
    let backgroundTimer = null;
    readStoredTagSuggestions(app).then(storedSuggestions => {
      if (!isActive) return;
      const isShown = shouldShowSuggestedActions(storedSuggestions);
      logIfEnabled("[useSuggestedActionsVisibility] decided", { isShown, suggestionCount: storedSuggestions.length,
        widgetScore: widgetScoreFromSuggestions(storedSuggestions) });
      setVisibility({ isShown, storedSuggestions });
      if (!isShown) backgroundTimer = setTimeout(() => _rateInBackground(app), BACKGROUND_RATING_DELAY_MILLISECONDS);
    }).catch(error => {
      if (!isActive) return;
      logIfEnabled("[useSuggestedActionsVisibility] could not read stored suggestions", error?.message);
      setVisibility({ isShown: false, storedSuggestions: [] });
    });
    return () => {
      isActive = false;
      if (backgroundTimer) clearTimeout(backgroundTimer);
    };
  }, [app]);
  return visibility;
}

// ----------------------------------------------------------------------------------------------
// @desc Rate new notes while the widget is hidden, logging rather than surfacing a failure.
// @param {object} app - Amplenote app bridge.
function _rateInBackground(app) {
  loadTagSuggestionsOnce(app).then(result => {
    logIfEnabled("[useSuggestedActionsVisibility] background rating finished", { suggestionCount: result.suggestions.length,
      unratedCount: result.unratedCount });
  }).catch(error => logIfEnabled("[useSuggestedActionsVisibility] background rating failed", error?.message));
}
