// Place Suggested Actions at its saved width when its score qualifies it for this load. At two columns it shares
// a row in normal grid order. At the default four columns it starts its own row after filling any preceding gap.
import { GRID_COLUMN_COUNT, gridWidthFromComponent, MINIMUM_WIDGET_WIDTH } from "dashboard/layout-profiles";

export const SUGGESTED_ACTIONS_WIDGET_ID = "suggested-actions";
// How many widgets past the chosen position may be moved up to complete its row.
const ROW_FILL_LOOKAHEAD = 3;

// ----------------------------------------------------------------------------------------------
// @desc Omit a hidden or absent widget. Otherwise keep its saved position, completing a partial row first only
//   when Suggested Actions spans the entire grid.
// @param {Array<object>} components - The saved layout's components.
// @param {boolean|null} isShown - Whether the widget earned a place this load; null while that is being decided.
// @returns {Array<object>} A new component list.
export function componentsWithSuggestedActions(components, isShown) {
  const layoutComponents = Array.isArray(components) ? components : [];
  const storedIndex = layoutComponents.findIndex(component => component?.widgetId === SUGGESTED_ACTIONS_WIDGET_ID);
  const otherComponents = layoutComponents.filter(component => component?.widgetId !== SUGGESTED_ACTIONS_WIDGET_ID);
  if (storedIndex < 0 || !isShown) return otherComponents;
  const storedComponent = layoutComponents[storedIndex];
  const gridWidthSize = gridWidthFromComponent(storedComponent);
  const placedComponent = { ...storedComponent, gridHeightSize: storedComponent.gridHeightSize || 1, gridWidthSize,
    settings: storedComponent.settings || {} };
  if (gridWidthSize < GRID_COLUMN_COUNT) return _componentsWithInsertion(otherComponents, storedIndex, placedComponent);
  return componentsWithFullWidthComponentAt(otherComponents, storedIndex, placedComponent);
}

// ----------------------------------------------------------------------------------------------
// @desc Insert a full-width component as near a position as leaves no empty cell before it. At a row start it goes
//   at the position. Partway through a row, the next widgets (up to ROW_FILL_LOOKAHEAD of them) that fit what is left
//   of the row are moved up to complete it, in their order, and the component follows them; when they cannot complete
//   the row, the component goes at the next row start.
// @param {Array<object>} components - The other components, in render order, each with gridWidthSize.
// @param {number} targetIndex - How many of those components the user put before the full-width one.
// @param {object} fullWidthComponent - The component to insert.
// @returns {Array<object>} A new component list.
export function componentsWithFullWidthComponentAt(components, targetIndex, fullWidthComponent) {
  const boundedIndex = Math.min(Math.max(0, targetIndex), components.length);
  const rowStartIndexes = rowStartIndexesFromComponents(components);
  if (rowStartIndexes.includes(boundedIndex)) return _componentsWithInsertion(components, boundedIndex, fullWidthComponent);
  const rowStartIndex = rowStartIndexes.filter(index => index < boundedIndex).pop();
  const rowComponents = components.slice(rowStartIndex, boundedIndex);
  const usedColumns = rowComponents.reduce((sum, component) => sum + _gridWidth(component), 0);
  const fillIndexes = _rowFillIndexes(components, boundedIndex, GRID_COLUMN_COUNT - usedColumns);
  if (!fillIndexes) {
    const nextRowStartIndex = rowStartIndexes.find(index => index > boundedIndex) ?? components.length;
    return _componentsWithInsertion(components, nextRowStartIndex, fullWidthComponent);
  }
  const fillComponents = fillIndexes.map(index => components[index]);
  const laterComponents = components.filter((_component, index) => index >= boundedIndex && !fillIndexes.includes(index));
  const placedComponents = [...components.slice(0, boundedIndex), ...fillComponents, fullWidthComponent, ...laterComponents];
  return placedComponents;
}

// ----------------------------------------------------------------------------------------------
// @desc Widget ids to save after the user drags widgets on the dashboard. The dashboard leaves Suggested Actions out
//   of a load it does not earn, so a drag then would save a layout without it; it is put back at its saved index, so
//   hiding it for a load never removes it from the layout.
// @param {Array<string>} widgetIds - The dragged order, as rendered.
// @param {Array<object>} storedComponents - The saved layout before the drag.
// @returns {Array<string>} The ids to save.
export function widgetIdsKeepingSuggestedActions(widgetIds, storedComponents) {
  const storedIndex = (storedComponents || []).findIndex(component => component?.widgetId === SUGGESTED_ACTIONS_WIDGET_ID);
  if (storedIndex < 0 || widgetIds.includes(SUGGESTED_ACTIONS_WIDGET_ID)) return widgetIds;
  const keptWidgetIds = [...widgetIds.slice(0, storedIndex), SUGGESTED_ACTIONS_WIDGET_ID, ...widgetIds.slice(storedIndex)];
  return keptWidgetIds;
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
    const width = _gridWidth(component);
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
// Local helpers
// ----------------------------------------------------------------------------------------------

// ----------------------------------------------------------------------------------------------
// @desc Round a neighboring component's saved width and keep it within the dashboard's grid bounds.
// @param {object} component - { gridWidthSize }.
// @returns {number} The width.
function _gridWidth(component) {
  const width = Math.round(Number(component?.gridWidthSize) || MINIMUM_WIDGET_WIDTH);
  return Math.min(GRID_COLUMN_COUNT, Math.max(MINIMUM_WIDGET_WIDTH, width));
}

// ----------------------------------------------------------------------------------------------
// @desc A copy of the components with one inserted at an index.
// @param {Array<object>} components - The components.
// @param {number} index - Where the new component goes.
// @param {object} insertedComponent - The component to insert.
// @returns {Array<object>} A new component list.
function _componentsWithInsertion(components, index, insertedComponent) {
  return [...components.slice(0, index), insertedComponent, ...components.slice(index)];
}

// ----------------------------------------------------------------------------------------------
// @desc The indexes of the widgets that complete a row, taken in order from the next ROW_FILL_LOOKAHEAD widgets,
//   each one taken when it fits the columns still free.
// @param {Array<object>} components - The components.
// @param {number} startIndex - The first widget that may be moved up.
// @param {number} freeColumns - Columns left in the row.
// @returns {Array<number>|null} The indexes, or null when those widgets cannot fill the row exactly.
function _rowFillIndexes(components, startIndex, freeColumns) {
  const fillIndexes = [];
  let remainingColumns = freeColumns;
  const candidateComponents = components.slice(startIndex, startIndex + ROW_FILL_LOOKAHEAD);
  candidateComponents.forEach((component, offset) => {
    const width = _gridWidth(component);
    if (remainingColumns === 0 || width > remainingColumns) return;
    fillIndexes.push(startIndex + offset);
    remainingColumns -= width;
  });
  return remainingColumns === 0 ? fillIndexes : null;
}
