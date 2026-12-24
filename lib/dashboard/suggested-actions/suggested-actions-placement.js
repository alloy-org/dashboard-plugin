// Place the Suggested Actions widget in the dashboard's components for this load. Its slot is chosen each load
// rather than taken from the saved layout: right after Quarterly Goals (the planning widget) when the layout shows
// it, otherwise at the 2nd position, then one slot further down for medium attention and two for low, always two
// cells wide and one tall. With no attention predicted, or before it is known, the widget is left out.
import { PREDICTED_INTEREST } from "dashboard/suggested-actions/suggested-actions-interest";

export const SUGGESTED_ACTIONS_WIDGET_ID = "suggested-actions";
const GOALS_WIDGET_ID = "planning";
// Without Quarterly Goals, the widget's highest slot is the 2nd position.
const DEFAULT_ANCHOR_INDEX = 1;
const SLOT_OFFSET_BY_INTEREST = { [PREDICTED_INTEREST.high]: 0, [PREDICTED_INTEREST.medium]: 1, [PREDICTED_INTEREST.low]: 2 };

// ----------------------------------------------------------------------------------------------
// @desc The components to render, with Suggested Actions moved to the slot its attention earns, or removed.
// @param {Array<object>} components - The layout's components, possibly already listing the widget.
// @param {string|null} predictedInterestEm - A PREDICTED_INTEREST value, or null while it is being predicted.
// @returns {Array<object>} A new component list.
export function componentsWithSuggestedActions(components, predictedInterestEm) {
  const layoutComponents = Array.isArray(components) ? components : [];
  const otherComponents = layoutComponents.filter(component => component?.widgetId !== SUGGESTED_ACTIONS_WIDGET_ID);
  const slotOffset = SLOT_OFFSET_BY_INTEREST[predictedInterestEm];
  if (slotOffset === undefined) return otherComponents;
  const goalsIndex = otherComponents.findIndex(component => component?.widgetId === GOALS_WIDGET_ID);
  const anchorIndex = goalsIndex >= 0 ? goalsIndex + 1 : DEFAULT_ANCHOR_INDEX;
  const insertIndex = Math.min(otherComponents.length, anchorIndex + slotOffset);
  const storedComponent = layoutComponents.find(component => component?.widgetId === SUGGESTED_ACTIONS_WIDGET_ID);
  const placedComponent = { gridHeightSize: 1, gridWidthSize: 2, settings: storedComponent?.settings || {},
    widgetId: SUGGESTED_ACTIONS_WIDGET_ID };
  const placedComponents = [...otherComponents.slice(0, insertIndex), placedComponent, ...otherComponents.slice(insertIndex)];
  return placedComponents;
}
