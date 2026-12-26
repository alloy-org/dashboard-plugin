// Load the calendar weeks needed by mounted widgets in one contiguous host read, keeping local-day boundaries.
import { useDashboardRead } from "hooks/use-dashboard-read";
import { useRef } from "react";
import { dateKeyFromDateInput, localMidnightFromDateInput, weekBoundariesFromDateInput } from "util/date-utility";

// ----------------------------------------------------------------------------------------------
// @desc Fetch missing weeks together, retaining earlier weeks for Calendar navigation. Victory Value's rolling
//   seven days may cross a Monday. Both consumers use the same all-notes completion history.
// @param {object} app - Embed bridge.
// @param {object} options - { includePreviousDays, referenceDate, work }. A null date defers all reads.
// @returns {object} Dashboard read with a map of local day keys to completed tasks.
export default function useCompletedTasks(app, { includePreviousDays, referenceDate, work }) {
  const history = useRef({});
  const boundaries = referenceDate ? _weekBoundaries(includePreviousDays, referenceDate) : [];
  const identity = boundaries.length ? `${ boundaries[0].dateKey }-${ boundaries.at(-1).dateKey }` : null;
  const read = useDashboardRead(identity, async () => {
    const missing = boundaries.filter(day => !history.current[day.dateKey]);
    if (!missing.length) return history.current;
    const tasks = await app.getCompletedTasks(missing[0].from, missing.at(-1).to);
    if (!Array.isArray(tasks)) throw new Error(tasks?.error || "Completion history unavailable");
    const grouped = Object.fromEntries(missing.map(day => [day.dateKey, []]));
    for (const task of tasks) {
      if (task?.completedAt) grouped[dateKeyFromDateInput(task.completedAt)]?.push(task);
    }
    history.current = { ...history.current, ...grouped };
    return history.current;
  }, "completionHistory", work);
  return { ...read, value: read.value || (Object.keys(history.current).length ? history.current : null) };
}

// ----------------------------------------------------------------------------------------------
// @desc Include the preceding week only when a trailing seven-day chart needs it.
// @returns {object[]} Local midnight boundaries for one or two weeks.
function _weekBoundaries(includePreviousDays, referenceDate) {
  const last = weekBoundariesFromDateInput(referenceDate);
  if (!includePreviousDays) return last.boundaries;
  const start = localMidnightFromDateInput(referenceDate);
  start.setDate(start.getDate() - 6);
  const first = weekBoundariesFromDateInput(start);
  return first.weekStartKey === last.weekStartKey ? last.boundaries : [...first.boundaries, ...last.boundaries];
}
