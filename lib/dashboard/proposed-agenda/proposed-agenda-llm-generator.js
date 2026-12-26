// [Claude claude-opus-4-8 (1M context)-authored file]
// Prompt summary: "collect the detail needed for the proposed-agenda LLM prompt (today's obligations + chosen
//   provider/priority), initiate generation, and apply a generated agenda (schedule / approve / dismiss),
//   broadcasting a task-update so the Agenda widget refreshes with newly scheduled tasks"
import { DASHBOARD_TASKS_UPDATED_EVENT } from "hooks/use-dashboard-task-updates";
import { IDEA_STATUSES } from "dashboard/project-tasks/project-idea-records";
import { PROPOSED_TASK_STATUS, proposedTaskKey, updateProposedTaskStatuses } from "dashboard/proposed-agenda/proposed-agenda-archive";
import { agendaDecisionsFromRows, recordAgendaDecisions } from "dashboard/proposed-agenda/proposed-agenda-decision-log";
import { existingAgendaNoteTasks } from "dashboard/proposed-agenda/proposed-agenda-note";
import { obligationsFromTasksAndEvents, requestTodayObligations } from "dashboard/proposed-agenda/proposed-agenda-obligations";
import { activitiesWithReceivedBenefits, generateProposedAgendaRange, mergedRangeGeneration,
  proposedAgendaDaysInRange } from "dashboard/proposed-agenda/proposed-agenda-range";
import { approveProposedAgenda, resolveProposedAgendaDate, scheduleProposedActivity } from "dashboard/proposed-agenda/proposed-agenda-service";
import { recordSuggestedIdeaDecisions } from "dashboard/suggestions/ranked-task-suggestions";
import { dateFromDateInput, localMidnightFromDateInput } from "util/date-utility";
import { logIfEnabled } from "util/log";
import { snapDashboardAction } from "util/plausible";

// ----------------------------------------------------------------------------------------------
// @desc Shared activity-key implementation used by both rendered rows and persisted records.
// @type {Function}
export const activityKey = proposedTaskKey;

// ----------------------------------------------------------------------------------------------
// @desc Approve every still-pending proposed activity, mark them all scheduled, broadcast a task-update so
//   the Agenda widget refreshes, persist the "scheduled" status onto the archived record, and summarize.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { defaultNoteUuid, dismissedKeys, llmDateRecord, proposed, scheduledKeys, setApproving,
//   setScheduledKeys }.
// @returns {Promise<void>}
// [Claude claude-opus-4-8 (1M context)] Task: approve all pending proposed activities at once
export async function approveAllProposed(app, { defaultNoteUuid, dismissedKeys, llmDateRecord, proposed, scheduledKeys,
    setApproving, setScheduledKeys }) {
  const pending = proposed.filter(a => !scheduledKeys.has(activityKey(a)) && !dismissedKeys.has(activityKey(a)));
  if (pending.length === 0) return;
  setApproving(true);
  try {
    const { failed, scheduled } = await approveProposedAgenda(app, pending, defaultNoteUuid);
    setScheduledKeys(previous => _withKeys(previous, pending.map(activityKey)));
    if (scheduled > 0) _broadcastTaskUpdate();
    await recordProposedRowStatuses(app, llmDateRecord, pending, PROPOSED_TASK_STATUS.SCHEDULED);
    await app.alert(failed > 0
      ? `Scheduled ${ scheduled } activities; ${ failed } could not be scheduled.`
      : `Scheduled all ${ scheduled } activities.`);
  } finally {
    setApproving(false);
  }
}

// ----------------------------------------------------------------------------------------------
// @desc Merge obligations with visible proposals and sort the rows by day and start time.
// @param {Array<object>} obligations - Today's already-scheduled tasks/events.
// @param {Array<object>} proposed - LLM-proposed activities.
// @param {Set<string>} dismissedKeys - Keys of proposed activities the user dismissed.
// @param {object} [options] - { fallbackMidnightSeconds, hidePastBeforeMinutes, hidePastOnMidnightSeconds }.
//   - {number|null} fallbackMidnightSeconds - Day used to order rows that carry no targetMidnightSeconds (cached
//     records predating it), so they still sort against the range's other days rather than sinking to the front.
//   - {number|null} hidePastBeforeMinutes - Minutes-since-midnight before which proposed rows are hidden as "in
//     the past" (null for a future day, where nothing has elapsed yet).
//   - {number|null} hidePastOnMidnightSeconds - Restrict that hiding to a single day (today) when the agenda
//     spans a range; null applies it to every row, which is the single-day behavior.
//   A proposal that is already on the calendar as an obligation (typically because the user scheduled it, so the
//   restored "scheduled" proposal and the real task both arrive) is left out in favor of the obligation, which
//   reflects the task as it now stands.
// @returns {Array<object>} Rows ({ ...record, isObligation }) sorted ascending by day, then by startMinutes.
export function mergedAgendaRows(obligations, proposed, dismissedKeys, { fallbackMidnightSeconds = null,
    hidePastBeforeMinutes = null, hidePastOnMidnightSeconds = null } = {}) {
  const obligationRows = (obligations || []).map(o => ({ ...o, isObligation: true }));
  const undismissedProposed = (proposed || []).filter(a => !dismissedKeys.has(activityKey(a)));
  const unscheduledProposed = undismissedProposed.filter(a => !_matchesObligation(a, obligationRows));
  const visibleProposed = unscheduledProposed.filter(a => !_isElapsedRow(a, hidePastBeforeMinutes, hidePastOnMidnightSeconds));
  const proposedRows = visibleProposed.map(a => ({ ...a, isObligation: false }));
  const sortSeconds = row => (row.targetMidnightSeconds ?? fallbackMidnightSeconds ?? 0) + row.startMinutes * 60;
  return [...obligationRows, ...proposedRows].sort((a, b) => sortSeconds(a) - sortSeconds(b));
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a proposed activity is the same task as one of the day's task obligations. Proposals that reused an
//   existing task match by task uuid; proposals that created a new task when scheduled (project steps, ideas, new
//   tasks) carry no uuid of that task, so they match by whitespace-normalized title. Rows from different days of a
//   range never match.
// @param {object} activity - Proposed activity record.
// @param {Array<object>} obligationRows - Obligation records for the visible day or range.
// @returns {boolean}
function _matchesObligation(activity, obligationRows) {
  const activityTitle = _normalizedTitle(activity.title);
  return obligationRows.some(obligation => {
    if (obligation.source === "event") return false;
    const differentDay = activity.targetMidnightSeconds && obligation.targetMidnightSeconds
      && activity.targetMidnightSeconds !== obligation.targetMidnightSeconds;
    if (differentDay) return false;
    if (activity.taskUuid && obligation.taskUuid === activity.taskUuid) return true;
    return Boolean(activityTitle) && _normalizedTitle(obligation.title) === activityTitle;
  });
}

// ----------------------------------------------------------------------------------------------
// @desc Collapse whitespace and case so a proposal title and the content of the task it created compare equal.
// @param {string} title - Activity or task title.
// @returns {string}
function _normalizedTitle(title) {
  return String(title || "").replace(/\s+/g, " ").trim().toLowerCase();
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a proposed row starts before the cutoff on the day to which that cutoff applies.
// @param {object} row - Proposed activity record.
// @param {number|null} hidePastBeforeMinutes - Minutes-since-midnight cutoff, or null for no cutoff.
// @param {number|null} hidePastOnMidnightSeconds - The single day the cutoff applies to, or null for all days.
// @returns {boolean}
function _isElapsedRow(row, hidePastBeforeMinutes, hidePastOnMidnightSeconds) {
  if (hidePastBeforeMinutes == null) return false;
  if (hidePastOnMidnightSeconds != null && row.targetMidnightSeconds !== hidePastOnMidnightSeconds) return false;
  return row.startMinutes < hidePastBeforeMinutes;
}

// ----------------------------------------------------------------------------------------------
// @desc Persist row statuses to the appropriate per-day archive records, best-effort.
// @param {object} app - Amplenote app bridge.
// @param {object|null} llmDateRecord - { date, domainName, domainUuid, priorityKey, providerEm } identity; its
//   `date` is the fallback day for rows carrying no targetMidnightSeconds.
// @param {Array<object>} rows - Obligation/proposed-activity records whose status should change.
// @param {string} scheduledEm - One of PROPOSED_TASK_STATUS.
// @returns {Promise<void>}
// [Claude claude-opus-5[1m]] Task: write schedule/dismiss decisions to the right day's record across a range
// [Claude claude-opus-5[1m]] Task: append every real status transition to the archived approve/reject log
// Prompt: "keep a record of the past suggestions that the user has approved and rejected"
// [OpenAI GPT-5.6] Task: inline the single-use low-level status writer
export async function recordProposedRowStatuses(app, llmDateRecord, rows, scheduledEm) {
  if (!llmDateRecord?.date || !llmDateRecord?.domainName || !llmDateRecord?.providerEm || !(rows?.length)) return;
  const keysByDayMillis = new Map();
  for (const row of rows) {
    const dayMillis = row.targetMidnightSeconds ? row.targetMidnightSeconds * 1000
      : dateFromDateInput(llmDateRecord.date).getTime();
    if (!keysByDayMillis.has(dayMillis)) keysByDayMillis.set(dayMillis, []);
    keysByDayMillis.get(dayMillis).push(activityKey(row));
  }
  const changedKeys = new Set();
  for (const [dayMillis, activityKeys] of keysByDayMillis) {
    const dayChangedKeys = await updateProposedTaskStatuses(app, { activityKeys, date: new Date(dayMillis),
      domainName: llmDateRecord.domainName, domainUuid: llmDateRecord.domainUuid,
      priorityKey: llmDateRecord.priorityKey, providerEm: llmDateRecord.providerEm, scheduledEm }).catch(
      error => logIfEnabled("[proposed-agenda] failed to persist task status", error?.message));
    (dayChangedKeys || []).forEach(key => changedKeys.add(key));
  }
  // Only rows whose stored status actually moved are logged, so re-affirming a decision cannot duplicate a row.
  const decidedRows = rows.filter(row => changedKeys.has(activityKey(row)));
  const decisions = agendaDecisionsFromRows(decidedRows, { priorityKey: llmDateRecord.priorityKey, scheduledEm });
  await recordAgendaDecisions(app, { decisions, domainName: llmDateRecord.domainName });
  if (scheduledEm === PROPOSED_TASK_STATUS.DISMISSED) await _recordDismissedIdeas(app, llmDateRecord, decidedRows);
}

// ----------------------------------------------------------------------------------------------
// @desc Use the same working day for the startup preview, date picker and subsequent generation, even when
//   the Dashboard supplied midnight and the current clock is already past the afternoon cutoff.
// @param {Date|string|number|null} currentDate - Reference day supplied by the Dashboard.
// @param {Date} [now] - Current local clock.
// @returns {Date} Target working day at local midnight.
export function defaultProposedAgendaDate(currentDate, now = new Date()) {
  const reference = currentDate ? dateFromDateInput(currentDate) : now;
  const date = new Date(reference.getFullYear(), reference.getMonth(), reference.getDate(), now.getHours(), now.getMinutes(), now.getSeconds());
  return resolveProposedAgendaDate(date);
}

// ----------------------------------------------------------------------------------------------
// @desc Resolve obligations, generate each requested day, merge the results, and update widget state.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { calendarEvents, calendarPending, currentDate, dateRange, domainName, domainUuid,
//   forceRegenerate, priorityKey, providerEm, rankingPreparer } plus setters; calendarPending means calendarEvents is
//   empty because the Dashboard's events have not arrived, and the caller will generate again once they do; refining
//   means this is that second generation, which keeps the provisional agenda on screen rather than showing the loading
//   state while the day is refined; record-identity setters capture the resolved domain/provider used
//   by persistence. rankingPreparer, from the Dashboard's work queue, prepares a day's shared ranking before a cache
//   miss ranks it. An explicitDate bypasses automatic date rollover and generates that day in place; it does
//   not write or open the day's agenda note, because choosing a date is a request to view the day rather than
//   to save it. Saving stays with the widget's Accept-agenda action. A freshly generated day is shown as soon as its
//   tasks are placed, with the ranker's reason; each benefit sentence replaces that reason when the provider returns it.
// @returns {Promise<void>} Resolves once every generated day's benefit sentences have been applied.
export async function runProposedAgendaGeneration(app, { calendarEvents = null, calendarPending = false, currentDate,
    dateRange = null, domainName, domainUuid, explicitDate = null, forceRegenerate = false, isCurrentGeneration = () => true,
    priorityKey, providerEm, rankingPreparer = null, refining = false, setApproving, setAttribution,
    setDateLabel, setDismissedKeys, setError, setIsFutureDay, setLoading, setObligations, setProjectNotice, setProposed,
    setRecordDomainName, setRecordDomainUuid, setRecordProviderEm, setReserveTasks, setScheduledKeys }) {
  if (!refining) {
    setLoading(true);
    setScheduledKeys(new Set());
    setDismissedKeys(new Set());
  }
  setError(null);
  setApproving(false);
  if (setProjectNotice) setProjectNotice(null);
  let pendingRationales = [];
  try {
    const now = new Date();
    const rangeDays = proposedAgendaDaysInRange(dateRange, { now });
    const days = explicitDate ? [localMidnightFromDateInput(explicitDate)]
      : rangeDays.length > 0 ? rangeDays : [defaultProposedAgendaDate(currentDate, now)];
    const agendaNoteTasks = explicitDate ? await existingAgendaNoteTasks(app, { domainName, targetDate: days[0] }) : [];
    // ------------------------------------------------------------------------------------------
    // @desc Include fixed tasks already in the dated note even when the note is outside the active Task Domain.
    // @param {Date} day - Day whose obligations are being collected.
    const obligationsForDay = async day => {
      const obligations = await requestTodayObligations(app, { calendarEvents, currentDate: day, domainUuid });
      const noteObligations = obligationsFromTasksAndEvents(agendaNoteTasks, [], day);
      const knownUuids = new Set(obligations.map(row => row.taskUuid).filter(Boolean));
      return [...obligations, ...noteObligations.filter(row => !knownUuids.has(row.taskUuid))];
    };
    // A chosen date reads its own cache record like any other day (loadCachedProposedAgenda keys on date plus
    // domain/priority), so stepping back to an already-generated day is instant instead of re-billing
    // the LLM. Regenerating stays explicit, via the widget's Generate suggestions button.
    const resultSetters = { setAttribution, setDateLabel, setDismissedKeys, setIsFutureDay, setObligations, setProposed,
      setRecordDomainName, setRecordDomainUuid, setRecordProviderEm, setReserveTasks, setScheduledKeys };
    // A cached day waiting on a fresh schedule shows the suggestions it still holds, rather than the loading state.
    const onProvisionalDay = (provisionalDay, dayResultsSoFar) => {
      if (!isCurrentGeneration()) return;
      _applyMergedGeneration(mergedRangeGeneration([...dayResultsSoFar, provisionalDay]), resultSetters);
      setLoading(false);
    };
    const dayResults = await generateProposedAgendaRange(app, { calendarEvents, calendarPending, days, domainName, domainUuid,
      deferBenefitRationales: true, forceRegenerate, obligationsForDay, onProvisionalDay, priorityKey,
      providerEmOverride: providerEm || null, rankingPreparer });
    const result = mergedRangeGeneration(dayResults);
    const deferredDays = dayResults.filter(dayResult => dayResult.benefitRationales);
    pendingRationales = deferredDays.map(dayResult => dayResult.benefitRationales);
    if (!isCurrentGeneration()) return;
    const untimedSuggestions = dayResults.flatMap(day => day.unscheduledProjects || []);
    if (setProjectNotice && untimedSuggestions.length) {
      const titles = untimedSuggestions.map(suggestion => suggestion.title).join("; ");
      setProjectNotice(`These projects need attention, but have no free calendar slot: ${ titles }`);
    }
    if (result.error) {
      setObligations(result.obligations);
      setError({ error: result.error, errorCode: result.errorCode });
      setProposed([]);
    } else {
      _applyMergedGeneration(result, resultSetters);
      const generatedDays = dayResults.filter(dayResult => !dayResult.error && !dayResult.fromCache);
      if (generatedDays.length > 0) {
        snapDashboardAction("generateProposedAgenda", { count: result.activities?.length || 0, dayCount: days.length });
      }
    }
  } finally {
    setLoading(false);
  }
  await _applyDeferredBenefits(pendingRationales, { isCurrentGeneration, setProposed, setReserveTasks });
}

// ----------------------------------------------------------------------------------------------
// @desc Copy each deferred day's benefit sentences onto the rows already on screen, matched by suggestion identity so
//   rows dismissed or refilled while the provider was writing still receive the right sentence.
// @param {Array<Promise<object>>} pendingRationales - generateProposedAgenda benefitRationales promises; none reject.
// @param {object} options - { isCurrentGeneration, setProposed, setReserveTasks }.
// @returns {Promise<void>}
async function _applyDeferredBenefits(pendingRationales, { isCurrentGeneration, setProposed, setReserveTasks }) {
  await Promise.all(pendingRationales.map(async benefitRationales => {
    const explainedDay = await benefitRationales;
    if (!isCurrentGeneration()) return;
    setProposed(previous => activitiesWithReceivedBenefits(previous, explainedDay));
    if (setReserveTasks) setReserveTasks(previous => activitiesWithReceivedBenefits(previous, explainedDay));
  }));
}

// ----------------------------------------------------------------------------------------------
// @desc Put a successful merged range generation into widget state.
// @param {object} result - mergedRangeGeneration's payload, without an error.
// @param {object} setters - { setAttribution, setDateLabel, setDismissedKeys, setIsFutureDay, setObligations, setProposed,
//   setRecordDomainName, setRecordDomainUuid, setRecordProviderEm, setReserveTasks, setScheduledKeys }; the optional ones
//   may be absent.
function _applyMergedGeneration(result, { setAttribution, setDateLabel, setDismissedKeys, setIsFutureDay, setObligations,
    setProposed, setRecordDomainName, setRecordDomainUuid, setRecordProviderEm, setReserveTasks, setScheduledKeys }) {
  setObligations(result.obligations);
  setProposed(result.activities);
  setDateLabel(result.dateLabel);
  setAttribution(result.attribution);
  if (setIsFutureDay) setIsFutureDay(result.isFutureDay);
  if (setRecordDomainName) setRecordDomainName(result.domainName);
  if (setRecordDomainUuid) setRecordDomainUuid(result.domainUuid);
  if (setRecordProviderEm) setRecordProviderEm(result.providerEm || null);
  if (result.scheduledKeys?.length) setScheduledKeys(new Set(result.scheduledKeys));
  if (result.dismissedKeys?.length) setDismissedKeys(new Set(result.dismissedKeys));
  if (setReserveTasks) setReserveTasks(result.reserveTasks || []);
}

// ----------------------------------------------------------------------------------------------
// @desc Schedule one proposed activity, mark its key scheduled on success, and broadcast a task-update so the
//   Agenda widget refreshes with the newly scheduled task; alerts on failure.
// @param {object} app - Amplenote app bridge.
// @param {object} activity - Proposed activity to schedule.
// @param {string|null} defaultNoteUuid - Fallback note for newly-created activities.
// @param {Function} setScheduledKeys - State setter for scheduled keys.
// @param {object|null} [llmDateRecord] - { date, priorityKey, providerEm } so the "scheduled" status is persisted.
// @returns {Promise<void>}
// [Claude claude-opus-4-8 (1M context)] Task: schedule a single proposed activity + notify Agenda
export async function scheduleProposedRow(app, activity, defaultNoteUuid, setScheduledKeys, llmDateRecord = null) {
  const result = await scheduleProposedActivity(app, activity, defaultNoteUuid);
  if (!result.taskUuid) {
    await app.alert("Could not schedule this activity. Please try again or schedule it manually.");
    return;
  }
  setScheduledKeys(previous => _withKeys(previous, [activityKey(activity)]));
  _broadcastTaskUpdate({ content: activity.title, noteUUID: result.noteUuid || activity.noteUuid || null,
    startAt: result.startAt, taskUuid: result.taskUuid });
  await recordProposedRowStatuses(app, llmDateRecord, [activity], PROPOSED_TASK_STATUS.SCHEDULED);
}

// ----------------------------------------------------------------------------------------------
// @desc Dispatch the shared dashboard task-update event so listeners (the Agenda widget via the dashboard's
//   useDashboardTaskUpdates hook) re-pull the task domain and show the newly scheduled task. No-op off-DOM.
// @param {object} [detail={}] - { content, noteUUID, startAt, taskUuid } for the scheduled task.
// [Claude claude-opus-4-8 (1M context)] Task: notify Agenda that the schedule changed
// Prompt: "send an event that agenda has changed ... updates it with the newly scheduled event/tasks"
function _broadcastTaskUpdate(detail = {}) {
  if (typeof window === "undefined" || !window.dispatchEvent) return;
  window.dispatchEvent(new CustomEvent(DASHBOARD_TASKS_UPDATED_EVENT, { detail }));
}

// ----------------------------------------------------------------------------------------------
// @desc Dismiss the generated ideas among rows the user just turned down, on the projects holding them, so the same
//   idea is not offered again. Accepted ideas are recorded where they are scheduled, since that is where their task is
//   created.
// @param {object} app - Amplenote app bridge.
// @param {object} llmDateRecord - { date, domainName, domainUuid } identity of the agenda.
// @param {Array<object>} rows - Rows whose stored status just moved to dismissed.
// @returns {Promise<void>}
async function _recordDismissedIdeas(app, llmDateRecord, rows) {
  const ideaRows = rows.filter(row => row.ideaId && row.projectUuid && !row.isExisting);
  if (!ideaRows.length) return;
  const decisions = ideaRows.map(row => ({ acceptedTaskUuid: null, ideaId: row.ideaId, projectUuid: row.projectUuid,
    status: IDEA_STATUSES.dismissed }));
  const firstRow = ideaRows[0];
  const targetDate = firstRow.targetMidnightSeconds ? new Date(firstRow.targetMidnightSeconds * 1000)
    : dateFromDateInput(llmDateRecord.date);
  await recordSuggestedIdeaDecisions(app, { decisions, domainName: llmDateRecord.domainName,
    domainUuid: llmDateRecord.domainUuid, targetDate });
}

// ----------------------------------------------------------------------------------------------
// @desc Add keys to a set immutably (for setState updaters).
// @param {Set<string>} previous
// @param {Array<string>} keys
// @returns {Set<string>}
function _withKeys(previous, keys) {
  const next = new Set(previous);
  keys.forEach(key => next.add(key));
  return next;
}
