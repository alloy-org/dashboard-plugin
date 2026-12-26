// Fetch meetings only when a mounted widget needs them, keeping prior results during same-domain refocus.
import { dashboardRead } from "hooks/use-dashboard-read";
import { useEffect, useState } from "react";
import { normalizeExternalCalendarEvents } from "util/calendar-utility";
import { logIfEnabled } from "util/log";

// Friday evening's proposed agenda can reach Monday.
export const EXTERNAL_CALENDAR_WINDOW_DAYS = 4;

// ----------------------------------------------------------------------------------------------
// @desc Share one calendar window per active domain. Ignore out-of-order responses and never expose a previous
//   domain's meetings while fetching a new one. A calendar outage leaves task-only agendas usable.
// @param {object} app - Embed bridge.
// @param {object} options - { enabled, taskDomainUUID, work }.
// @returns {object} Calendar events and whether the initial request settled.
export default function useExternalCalendarEvents(app, { enabled, taskDomainUUID, work }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const key = `calendarEvents:${ taskDomainUUID || "all" }`;
    const options = { days: EXTERNAL_CALENDAR_WINDOW_DAYS };
    if (taskDomainUUID) options.taskDomainUUID = taskDomainUUID;
    let generation = 0;
    const fetchEvents = async () => {
      const request = ++generation;
      try {
        const operation = () => app.getExternalCalendarEvents(options);
        const raw = await dashboardRead({ key, operation, type: "calendarEvents", work });
        if (generation === request) setResult({ events: normalizeExternalCalendarEvents(raw), taskDomainUUID });
      } catch (error) {
        if (generation !== request) return;
        logIfEnabled("[calendarEvents] read failed", error?.message);
        setResult({ events: [], taskDomainUUID });
      }
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") fetchEvents();
    };
    fetchEvents();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      generation++;
      if (work?.mountCoordinator) work.runtime.scheduler.cancel(key);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [app, enabled, taskDomainUUID, work]);
  const calendarEvents = enabled && result?.taskDomainUUID === taskDomainUUID ? result.events : null;
  return { calendarEvents, calendarEventsLoaded: calendarEvents !== null };
}
