// Place the Suggested Actions widget in the dashboard's components for this load. Its slot is chosen each load
// rather than taken from the saved layout, and it always spans the full grid width, one cell tall:
//   high:   the row under Quarterly Goals (the planning widget), and never before the 3rd widget
//   medium: two widgets further down, and never before the 5th widget
//   low:    the last row
// A full-width widget wraps to a row of its own wherever it is inserted, so the slot is moved down to the next row
// start, leaving no hole in the row above it. With no attention predicted, or before it is known, the widget is left out.
import { PREDICTED_INTEREST } from "dashboard/suggested-actions/suggested-actions-interest";

export const SUGGESTED_ACTIONS_WIDGET_ID = "suggested-actions";
export const SUGGESTED_ACTIONS_GRID_WIDTH = 4;
const GOALS_WIDGET_ID = "planning";
const GRID_COLUMN_COUNT = 4;
// The earliest slot for each attention: a full-width widget is never placed before the 3rd widget.
const HIGH_MINIMUM_INDEX = 2;
const MEDIUM_MINIMUM_INDEX = 4;
const MEDIUM_WIDGETS_BELOW_HIGH = 2;

// ----------------------------------------------------------------------------------------------
// @desc The components to render, with Suggested Actions moved to the slot its attention earns, or removed.
// @param {Array<object>} components - The layout's components, possibly already listing the widget.
// @param {string|null} predictedInterestEm - A PREDICTED_INTEREST value, or null while it is being predicted.
// @returns {Array<object>} A new component list.
export function componentsWithSuggestedActions(components, predictedInterestEm) {
  const layoutComponents = Array.isArray(components) ? components : [];
  const otherComponents = layoutComponents.filter(component => component?.widgetId !== SUGGESTED_ACTIONS_WIDGET_ID);
  const targetIndex = _targetIndexFromInterest(otherComponents, predictedInterestEm);
  if (targetIndex === null) return otherComponents;
  const rowStartIndexes = rowStartIndexesFromComponents(otherComponents);
  const insertIndex = rowStartIndexes.find(index => index >= targetIndex) ?? otherComponents.length;
  const storedComponent = layoutComponents.find(component => component?.widgetId === SUGGESTED_ACTIONS_WIDGET_ID);
  const placedComponent = { gridHeightSize: 1, gridWidthSize: SUGGESTED_ACTIONS_GRID_WIDTH, settings: storedComponent?.settings || {},
    widgetId: SUGGESTED_ACTIONS_WIDGET_ID };
  const placedComponents = [...otherComponents.slice(0, insertIndex), placedComponent, ...otherComponents.slice(insertIndex)];
  return placedComponents;
}

// ----------------------------------------------------------------------------------------------
// @desc The indexes at which a widget would begin a new grid row, following the grid's auto-placement by width: a
//   widget too wide for what is left of a row wraps to the next. Heights are not modeled, so a two-cell-tall widget
//   is counted as one row.
// @param {Array<object>} components - Components in render order, each with gridWidthSize.
// @returns {Array<number>} Ascending indexes, always including 0 and components.length.
export function rowStartIndexesFromComponents(components) {
  const rowStartIndexes = new Set([0]);
  let column = 0;
  components.forEach((component, index) => {
    const width = Math.min(GRID_COLUMN_COUNT, Math.max(1, Math.round(Number(component?.gridWidthSize) || 1)));
    if (column + width > GRID_COLUMN_COUNT) column = 0;
    if (column === 0) rowStartIndexes.add(index);
    column += width;
    if (column >= GRID_COLUMN_COUNT) {
      column = 0;
      rowStartIndexes.add(index + 1);
    }
  });
  rowStartIndexes.add(components.length);
  const sortedIndexes = [...rowStartIndexes].sort((first, second) => first - second);
  return sortedIndexes;
}

// ----------------------------------------------------------------------------------------------
// @desc The earliest index the widget may take for an attention, before it is moved to a row start.
// @param {Array<object>} components - The other components.
// @param {string|null} predictedInterestEm - A PREDICTED_INTEREST value.
// @returns {number|null} The index, or null when the widget is left out.
function _targetIndexFromInterest(components, predictedInterestEm) {
  const goalsIndex = components.findIndex(component => component?.widgetId === GOALS_WIDGET_ID);
  const highIndex = Math.max(HIGH_MINIMUM_INDEX, goalsIndex + 1);
  if (predictedInterestEm === PREDICTED_INTEREST.high) return highIndex;
  if (predictedInterestEm === PREDICTED_INTEREST.medium) return Math.max(MEDIUM_MINIMUM_INDEX, highIndex + MEDIUM_WIDGETS_BELOW_HIGH);
  if (predictedInterestEm === PREDICTED_INTEREST.low) return components.length;
  return null;
}
