// [Claude claude-opus-4-8 (1M context)-authored file]
// Prompt summary: "derive which tasks & events are already scheduled for today; let Agenda broadcast them and
//   fall back to the same data source Agenda uses when the Agenda widget is not on the dashboard"
import { fetchDomainOrAllNotesTasks } from "util/all-notes-tasks";
import { calendarFetchDaysForDate, normalizeExternalCalendarEvents } from "util/calendar-utility";
import { formatDateKey, millisFromDateInput } from "util/date-utility";
import { logIfEnabled } from "util/log";

// Agenda broadcasts today's obligations on this event; proposed-agenda asks for them on the request event.
export const TODAY_OBLIGATIONS_EVENT = "dashboard:today-obligations";
export const TODAY_OBLIGATIONS_REQUEST_EVENT = "dashboard:today-obligations-request";

const OBLIGATIONS_RESPONSE_TIMEOUT_MS = 500;
const MS_PER_MINUTE = 60_000;

// ----------------------------------------------------------------------------------------------
// @desc Normalize today's open tasks and calendar events into obligation records sorted by start time.
//   Tasks contribute their startAt (or deadline); events contribute their start and start→end duration.
// @param {Array<object>} tasks - Open task objects scheduled today (startAt/deadline based). Anything that is not an
//   array, such as a host error envelope, contributes no tasks.
// @param {Array<object>} events - Calendar events (start/end may be Date or raw timestamps); non-arrays contribute none.
// @param {Date|string|null} currentDate - "Today" reference; defaults to now.
// @returns {Array<object>} Obligation records ({ durationMinutes, source, startMinutes, taskUuid, title }).
export function obligationsFromTasksAndEvents(tasks, events, currentDate) {
  const todayKey = formatDateKey(currentDate || new Date());
  const knownTasks = Array.isArray(tasks) ? tasks : [];
  const openTasks = knownTasks.filter(task => task && !task.completedAt && !task.dismissedAt);
  const tasksOnDate = openTasks.filter(task => _isOnDateKey(task.startAt || task.deadline, todayKey));
  const taskObligations = tasksOnDate.map(task => _obligationRecord({ durationMinutes: _taskDurationMinutes(task),
    source: "task", startMinutes: _minutesSinceMidnight(task.startAt || task.deadline), taskUuid: task.uuid || null,
    title: task.content }));
  const knownEvents = Array.isArray(events) ? events : [];
  const timedEvents = knownEvents.filter(event => event && !event.allDay);
  const eventsOnDate = timedEvents.filter(event => _isOnDateKey(event.start, todayKey));
  const eventObligations = eventsOnDate.map(event => _obligationRecord({ durationMinutes: _eventDurationMinutes(event),
    source: "event", startMinutes: _minutesSinceMidnight(event.start), title: event.title || "Calendar event" }));
  const presentObligations = [...taskObligations, ...eventObligations].filter(Boolean);
  const sortedObligations = presentObligations.sort((a, b) => a.startMinutes - b.startMinutes);
  return sortedObligations;
}

// ----------------------------------------------------------------------------------------------
// @desc Minutes since local midnight for a timestamp, or null when it can't be parsed.
// @param {Date|number|string|null} timestamp
// @returns {number|null}
function _minutesSinceMidnight(timestamp) {
  const millis = millisFromDateInput(timestamp);
  if (millis == null) return null;
  const date = new Date(millis);
  return date.getHours() * 60 + date.getMinutes();
}

// ----------------------------------------------------------------------------------------------
// @desc True when a timestamp falls on the given local date key (YYYY-MM-DD).
// @param {Date|number|string|null} timestamp
// @param {string} todayKey
// @returns {boolean}
function _isOnDateKey(timestamp, todayKey) {
  const millis = millisFromDateInput(timestamp);
  return millis != null && formatDateKey(new Date(millis)) === todayKey;
}

// ----------------------------------------------------------------------------------------------
// @desc Build a normalized obligation record (the immutable shape both Agenda's broadcast and the fallback
//   derivation share, and that the widget renders / the prompt lists).
// @param {object} fields - { durationMinutes, source, startMinutes, taskUuid, title }.
// @returns {object|null} Record, or null when it has no parseable start time or title.
// [Claude claude-opus-4-8 (1M context)] Task: shape a single today-obligation record
function _obligationRecord({ durationMinutes = null, source, startMinutes, taskUuid = null, title }) {
  const cleanTitle = String(title || "").replace(/\s+/g, " ").trim();
  if (startMinutes == null || !cleanTitle) return null;
  return { durationMinutes: durationMinutes || null, source, startMinutes, taskUuid, title: cleanTitle };
}

// ----------------------------------------------------------------------------------------------
// @desc Whole-minute duration of a scheduled task, from its startAt→endAt span (the fields Amplenote sets when a
//   task is scheduled), falling back to a numeric `duration` in seconds, or null when neither gives a length. Lets
//   a scheduled task occupy its whole span, so a suggestion is not placed beside a task that runs past its first hour.
// @param {object} task - Native Amplenote task object.
// @returns {number|null}
function _taskDurationMinutes(task) {
  const startMillis = millisFromDateInput(task?.startAt);
  const endMillis = millisFromDateInput(task?.endAt);
  if (startMillis != null && endMillis != null && endMillis > startMillis) return Math.round((endMillis - startMillis) / MS_PER_MINUTE);
  const seconds = task?.duration;
  if (typeof seconds !== "number" || seconds <= 0) return null;
  return Math.round(seconds / 60);
}

// ----------------------------------------------------------------------------------------------
// @desc Whole-minute duration of a calendar event from its start/end, or null when not derivable.
// @param {object} event
// @returns {number|null}
function _eventDurationMinutes(event) {
  const startMs = millisFromDateInput(event?.start);
  const endMs = millisFromDateInput(event?.end);
  if (startMs == null || endMs == null || endMs <= startMs) return null;
  return Math.round((endMs - startMs) / MS_PER_MINUTE);
}

// ----------------------------------------------------------------------------------------------
// @desc Fallback used when the Agenda widget is not on the dashboard: derive today's obligations directly
//   from the same app surfaces Agenda would (task-domain tasks + external calendar events).
// @param {object} app - Amplenote app bridge.
// @param {object} options - { calendarEvents, currentDate, domainUuid }.
// @returns {Promise<Array<object>>} Obligation records. Rejects when the tasks can't be read: planning around a day
//   that looks empty would place suggestions on top of tasks already scheduled. A failed calendar read is tolerated,
//   since external calendars are often unavailable.
// [Claude claude-opus-4-8 (1M context)] Task: derive today's obligations without the Agenda widget present
// [OpenAI GPT-5.5] Task: use dashboard-provided events for the actual Proposed Agenda target date
export async function deriveTodayObligations(app, { calendarEvents = null, currentDate = null, domainUuid = null } = {}) {
  const tasks = await fetchDomainOrAllNotesTasks(app, domainUuid);
  let events = [];
  if (Array.isArray(calendarEvents)) {
    events = normalizeExternalCalendarEvents(calendarEvents);
  } else {
    try {
      const days = calendarFetchDaysForDate(currentDate || new Date());
      const calendarOptions = domainUuid ? { days, taskDomainUUID: domainUuid } : { days };
      const raw = await app.getExternalCalendarEvents(calendarOptions);
      events = normalizeExternalCalendarEvents(raw);
    } catch (err) {
      logIfEnabled("[proposed-agenda] deriveTodayObligations: calendar fetch failed", err);
    }
  }
  const obligations = obligationsFromTasksAndEvents(tasks, events, currentDate);
  logIfEnabled("[proposed-agenda] deriveTodayObligations", { count: obligations.length, domainUuid });
  return obligations;
}

// ----------------------------------------------------------------------------------------------
// @desc Resolve today's obligations, preferring a live broadcast from the Agenda widget and falling back to
//   self-derivation when Agenda is absent. Dispatches a request event, waits briefly for Agenda's response,
//   and derives directly on timeout (or immediately when there is no window, e.g. under test). Agenda only ever
//   broadcasts its own today, so a reply for a different day than currentDate (the agenda planning tomorrow after
//   the afternoon cutoff, or Monday over a weekend) is set aside and the planned day is derived directly instead.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { calendarEvents, currentDate, domainUuid, timeoutMs }.
// @returns {Promise<Array<object>>} Obligation records; rejects as deriveTodayObligations does when the tasks can't be
//   read.
// [Claude claude-opus-4-8 (1M context)] Task: ask Agenda for today's obligations, else derive them ourselves
// [OpenAI GPT-5.5] Task: bypass today's broadcast when generating for a resolved non-today schedule date
export function requestTodayObligations(app, { calendarEvents = null, currentDate = null, domainUuid = null,
    timeoutMs = OBLIGATIONS_RESPONSE_TIMEOUT_MS } = {}) {
  if (Array.isArray(calendarEvents)) return deriveTodayObligations(app, { calendarEvents, currentDate, domainUuid });
  if (typeof window === "undefined" || !window.dispatchEvent) {
    return deriveTodayObligations(app, { currentDate, domainUuid });
  }
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = obligations => { if (settled) return; settled = true; cleanup(); resolve(obligations); };
    const fail = error => { if (settled) return; settled = true; cleanup(); reject(error); };
    const requestedDateKey = formatDateKey(currentDate || new Date());
    const onResponse = event => {
      if (event?.detail?.dateKey && event.detail.dateKey !== requestedDateKey) {
        clearTimeout(timer);
        deriveTodayObligations(app, { currentDate, domainUuid }).then(finish, fail);
        return;
      }
      finish(Array.isArray(event?.detail?.obligations) ? event.detail.obligations : []);
    };
    function cleanup() {
      window.removeEventListener(TODAY_OBLIGATIONS_EVENT, onResponse);
      clearTimeout(timer);
    }
    window.addEventListener(TODAY_OBLIGATIONS_EVENT, onResponse);
    const timer = setTimeout(() => {
      deriveTodayObligations(app, { currentDate, domainUuid }).then(finish, fail);
    }, timeoutMs);
    window.dispatchEvent(new CustomEvent(TODAY_OBLIGATIONS_REQUEST_EVENT));
  });
}
