// Let the cells admitted by LazyWidgetMount request their shared data without delaying other widgets.
import { useCallback, useEffect, useMemo, useState } from "react";
import { findQuarterlyPlans } from "quarterly-plan-service";
import { fetchDomainOrAllNotesTasks, forgetSharedTaskReads } from "util/all-notes-tasks";
import { localMidnightFromDateInput } from "util/date-utility";
import useCompletedTasks from "./use-completed-tasks";
import { useDashboardRead } from "./use-dashboard-read";
import useExternalCalendarEvents from "./use-external-calendar-events";

const CALENDAR_CONSUMERS = ["agenda", "day-sketch", "proposed-agenda"];
const DOMAIN_CONSUMERS = [...CALENDAR_CONSUMERS, "calendar", "dream-task", "graveyard", "planning", "recent-notes", "shared-notes", "victory-value"];
const TASK_CONSUMERS = ["agenda", "calendar", "day-sketch"];

// ----------------------------------------------------------------------------------------------
// @desc Each cell registers after its mount is admitted. Several consumers of one resource trigger only one
//   effect. A pending domain is distinct from a resolved All Notes selection.
// @param {object} options - { activeTaskDomain, app, currentDate, domainReady, onDomainChange, referenceDate, taskDomains, work }.
// @returns {object} Shared data, a mount subscription and a per-widget pending or failed dependency.
export default function useDashboardResources({ activeTaskDomain, app, currentDate, domainReady, onDomainChange, referenceDate, taskDomains, work }) {
  const [mounted, setMounted] = useState([]);
  const registerWidget = useCallback(widgetId => {
    setMounted(previous => [...previous, widgetId]);
    return () => setMounted(previous => {
      const index = previous.indexOf(widgetId);
      return index < 0 ? previous : [...previous.slice(0, index), ...previous.slice(index + 1)];
    });
  }, []);
  const requested = id => mounted.includes(id);
  const domainKey = domainReady ? activeTaskDomain || "all" : null;
  const domainInfo = { domains: taskDomains, selectedDomainUuid: activeTaskDomain };
  const calendar = useExternalCalendarEvents(app, { enabled: domainReady && CALENDAR_CONSUMERS.some(requested), taskDomainUUID: activeTaskDomain, work });
  const tasks = useDashboardRead(TASK_CONSUMERS.some(requested) ? domainKey : null,
    () => fetchDomainOrAllNotesTasks(app, activeTaskDomain), "domainTasks", work);
  const plans = useDashboardRead(requested("planning") ? domainKey : null, () => findQuarterlyPlans(app, domainInfo), "quarterlyPlans", work);
  const victory = requested("victory-value");
  const historyDate = requested("calendar") || victory ? referenceDate : null;
  const history = useCompletedTasks(app, { includePreviousDays: victory, referenceDate: historyDate, work });
  const mood = useMoodHistory(app, { currentDate, enabled: requested("mood") || victory, referenceDate: victory ? referenceDate : currentDate, work });

  const [publishedTasks, setPublishedTasks] = useState(null);
  useEffect(() => {
    if (!tasks.value) return;
    onDomainChange(null, activeTaskDomain, { tasks: tasks.value });
    setPublishedTasks(tasks.value);
  }, [activeTaskDomain, onDomainChange, tasks.value]);

  // ----------------------------------------------------------------------------------------------
  // @desc Keep missing data distinct from an empty result. Widgets that fetch their own data start immediately.
  const pendingResource = widgetId => {
    if (!domainReady && DOMAIN_CONSUMERS.includes(widgetId)) return {};
    if (TASK_CONSUMERS.includes(widgetId) && (!tasks.value || publishedTasks !== tasks.value)) {
      if (!tasks.error) return tasks;
      // A timed-out bridge call may still be in the shared cache. A deliberate retry needs a new request.
      return { ...tasks, retry: () => {
        forgetSharedTaskReads(app);
        tasks.retry();
      } };
    }
    if (widgetId === "planning" && !plans.value) return plans;
    if (["calendar", "victory-value"].includes(widgetId) && !history.value) return history;
    if (["mood", "victory-value"].includes(widgetId) && !mood.value) return mood;
    return null;
  };
  return { ...calendar, completedTasksByDate: history.value, moodRatings: mood.value, onMoodRecorded: mood.addRating,
    pendingResource, quarterlyPlans: plans.value, registerWidget };
}

// ----------------------------------------------------------------------------------------------
// @desc Preserve Mood's two-week history for infrequent raters. Extend the same window to cover the seven
//   days Victory Value displays and retain any ratings written while that request is in flight.
// @param {object} app - Embed bridge.
// @param {object} options - { currentDate, enabled, referenceDate, work }.
// @returns {object} The pending read or merged ratings and a local append callback.
function useMoodHistory(app, { currentDate, enabled, referenceDate, work }) {
  const [added, setAdded] = useState([]);
  const [history, setHistory] = useState(null);
  const start = localMidnightFromDateInput(referenceDate || new Date());
  start.setDate(start.getDate() - 6);
  const moodStart = localMidnightFromDateInput(currentDate || new Date());
  moodStart.setDate(moodStart.getDate() - 14);
  const from = Math.floor(Math.min(moodStart.getTime(), start.getTime()) / 1000);
  const covered = history && history.from <= from;
  const identity = enabled && currentDate ? String(covered ? history.from : from) : null;
  const read = useDashboardRead(identity, async () => {
    const ratings = await app.getMoodRatings(from);
    if (!Array.isArray(ratings)) throw new Error(ratings?.error || "Mood history unavailable");
    return { from, ratings };
  }, "moodHistory", work);
  useEffect(() => {
    if (read.value) setHistory(read.value);
  }, [read.value]);
  const addRating = useCallback(rating => setAdded(previous => [...previous, rating]), []);
  const value = useMemo(() => {
    if (!history) return null;
    const ratings = new Map();
    for (const rating of [...history.ratings, ...added]) {
      const key = rating.uuid || JSON.stringify([rating.timestamp, rating.rating, rating.note]);
      ratings.set(key, rating);
    }
    return [...ratings.values()].sort((first, second) => first.timestamp - second.timestamp);
  }, [added, history]);
  return { ...read, addRating, value };
}
