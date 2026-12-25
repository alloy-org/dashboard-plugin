// Decide, once per dashboard load, whether Suggested Actions shows, from the scores of the suggestions already stored.
// When it does not, new notes are still rated in the background after the dashboard has had time to load, so a later
// load has fresh suggestions to score. A widget the user adds to the layout during the visit shows for the rest of it,
// whatever its score, so adding it is never answered by nothing appearing.
import { shouldShowSuggestedActions, widgetScoreFromSuggestions } from "dashboard/suggested-actions/suggested-actions-score";
import { loadTagSuggestionsOnce, readStoredTagSuggestions } from "dashboard/suggested-actions/suggested-actions-service";
import { useEffect, useRef, useState } from "react";
import { logIfEnabled } from "util/log";

// How long after the decision a hidden widget's background rating starts, leaving the dashboard load to finish.
const BACKGROUND_RATING_DELAY_MILLISECONDS = 15000;

// ----------------------------------------------------------------------------------------------
// @desc Read the stored suggestions and decide whether the widget shows this load. The decision is not revisited
//   during the load, so the widget does not vanish as its rows are seen. Once the saved layout is known, the widget
//   going from absent to present in it means the user just added it, and it then shows until the dashboard reloads.
// @param {object} app - Amplenote app bridge.
// @param {object} [layout] - { isInLayout, isLayoutKnown }: whether the saved layout holds the widget, and whether the
//   saved layout has been read yet (before then, its absence means nothing).
// @returns {object} { isAddedThisSession, isShown, storedSuggestions }: isShown is null until decided, unless the
//   widget was just added; storedSuggestions are what the widget shows first.
export default function useSuggestedActionsVisibility(app, { isInLayout = false, isLayoutKnown = false } = {}) {
  const [visibility, setVisibility] = useState({ isShown: null, storedSuggestions: [] });
  const isAddedThisSession = useAddedThisSession({ isInLayout, isLayoutKnown });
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
  const isShown = isAddedThisSession || visibility.isShown;
  return { isAddedThisSession, isShown, storedSuggestions: visibility.storedSuggestions };
}

// ----------------------------------------------------------------------------------------------
// @desc Whether the user added the widget to the layout during this visit: once the layout is known, it went from
//   absent to present. It stays true until the dashboard reloads, even if the widget is removed again.
// @param {object} layout - { isInLayout, isLayoutKnown }.
// @returns {boolean} True once the widget has been added this visit.
function useAddedThisSession({ isInLayout, isLayoutKnown }) {
  const [isAddedThisSession, setIsAddedThisSession] = useState(false);
  const wasInLayoutRef = useRef(null);
  useEffect(() => {
    if (!isLayoutKnown) return;
    if (wasInLayoutRef.current === false && isInLayout) setIsAddedThisSession(true);
    wasInLayoutRef.current = isInLayout;
  }, [isInLayout, isLayoutKnown]);
  return isAddedThisSession;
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
