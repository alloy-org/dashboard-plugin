// [Claude-authored file]
// Created: 2026-03-14 | Model: claude-4.6-opus-high-thinking
// Task: Goal Coach agentic analysis — suggests tasks aligned with quarterly/monthly goals
// Prompt summary: "Create a DreamTask widget with an agentic loop that analyzes tasks and suggests goal-aligned work"
import { extractMonthSectionContent, getUpcomingWeekMonday, formatWeekLabel, FULL_MONTH_NAMES } from "constants/quarters"
import { apiKeyBucketFromLlmProvider, apiKeyFromProvider, DASHBOARD_NOTE_TAG, devLlmOverride, hasProviderKey, SETTING_KEYS } from "constants/settings"
import { PROVIDER_DEFAULT_MODEL } from "constants/llm-providers"
import { llmPromptWithAmplenoteFallback } from "providers/fetch-ai-provider"
import { isAmplenoteLlmAvailable } from "providers/amplenote-llm"
import { contentWithoutCompletedProjects } from "plan-wizard/quarterly-plan-markdown"
import { pluginSettings } from "plugin-data"
import { combinedQuarterlyContent, loadEnabledQuarterlyPlans } from "dashboard/project-plan-quarter"
import { dreamSuggestionsFromProjects, recordShownTaskSuggestions } from "dashboard/suggestions/ranked-task-suggestions"
import { buildDayRecommendationContext } from "recommendation-context/day-recommendation-context"
import { recommendationInstructionsFromContext } from "recommendation-context/recommendation-instructions"
import { fetchDomainOrAllNotesTasks } from "util/all-notes-tasks"
import { logIfEnabled } from "util/log"
import { quarterlyPlanNoteName } from "util/quarterly-plan-notes"
import { activeTaskDomainInfo } from "util/task-domain-utility"

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MAX_TASKS_IN_PROMPT = 50;
const MAX_PREVIOUS_ANALYSIS_CHARS = 2000;
const MAX_QUARTERLY_CONTENT_CHARS = 3000;
const MAX_MONTHLY_CONTENT_CHARS = 1000;
const MAX_WEEKLY_CONTENT_CHARS = 1000;
const MAX_GOALS_SUMMARY_CHARS = 500;

// [Claude claude-4.6-opus-high-thinking] Task: extract magic numbers into named constants
// Prompt: "change magic numbers into constants"
const SECONDS_PER_DAY = 86400;
const EPOCH_SECONDS_THRESHOLD = 1e10;
const LLM_TIMEOUT_SECONDS = 60;
const MIN_SUGGESTION_REQUEST_COUNT = 3;
const ERROR_SNIPPET_MAX_CHARS = 200;
const HTTP_STATUS_UNAUTHORIZED = 401;
const HTTP_STATUS_FORBIDDEN = 403;
const RATING_MIN = 1;
const RATING_MAX = 10;
const RATING_DEFAULT = 5;
const SUPPLEMENTAL_TASK_RATING = 7;
const DEFAULT_VALIDATED_TASK_LIMIT = 5;
const EXISTING_TASK_MIN_RATIO = 0.5;
const MIN_TOP_TASKS = 3;
const RANK_IMPORTANT = 20;
const RANK_URGENT = 15;
const RANK_HIGH_SCORE = 15;
const RANK_MEDIUM_SCORE = 8;
const RANK_OVERDUE = 25;
const RANK_DUE_TOMORROW = 20;
const RANK_DUE_WITHIN_3_DAYS = 12;
const RANK_DUE_THIS_WEEK = 5;
const RANK_ALREADY_STARTED = 5;
const RANK_STARTING_TOMORROW = 3;
const RANK_SCORE_CAP = 15;
const SCORE_THRESHOLD_HIGH = 10;
const SCORE_THRESHOLD_MEDIUM = 5;
const DAYS_THRESHOLD_TOMORROW = 1;
const DAYS_THRESHOLD_SOON = 3;
const DAYS_THRESHOLD_WEEK = 7;
const SUGGESTION_ID_PREFIX = "sug";
const SUGGESTION_ID_RANDOM_MAX = 1_000_000;
const TOP_TASKS_RATIO = 0.1;

// ----------------------------------------------------------------------------------------------
// Returns cached suggestions from today's note when undismissed count meets `minimumTaskCount`;
// otherwise loads the task domain and generates new suggestions via the configured LLM.
//
// @param {object} app - Amplenote app bridge.
// @param {object} [options={}]
// @param {Set<string>|null} [options.excludeUuids] - Task UUIDs omitted from LLM candidate selection.
// @param {{uuid: string}|null} [options.existingNoteHandle] - Pre-resolved note handle; skips a findNote call.
// @param {boolean} [options.forceRefresh=false] - Generate a new batch even when the note already holds enough cards,
//   as Reseed asks. The cards on the note are excluded from the new batch, and only those marked to be preserved are
//   carried into the result alongside it.
// @param {number} [options.minimumTaskCount=1] - Minimum undismissed suggestions before the cache is
//   considered sufficient; triggers LLM generation when the note falls below this count.
// @param {string} [options.noteName] - Name of today's Goal Coach note. Defaults to today's date label.
// @param {string|null} [options.providerEmOverride] - LLM provider enum (key of PROVIDER_DEFAULT_MODEL)
//   to use instead of the dashboard-level selection.
// @param {function|null} [options.rankingPreparer] - async ({ domainName, domainUuid, targetDate }) => void, called
//   before a generation that excludes nothing ranks the day, so the Dashboard's work queue can prepare the shared day
//   ranking that generation then reads from its store. It never throws. A generation excluding cards asks a different
//   question than the queue prepares, so it ranks the day itself.
// @returns {Promise<{tasks: object[], goalsSummary: string|null, cached: boolean, noteUUID: string,
//   defaultNoteUUID: string|null, shownUuids: string[]}|
//   {tasks: [], error: string, errorCode: string, noteUUID: string}>}
// [OpenAI GPT-5.6 Sol] Task: remove Goal Coach LLM attribution so the widget avoids unnecessary scrolling
export async function analyzeGoalCoachTasks(app, { excludeUuids, existingNoteHandle, forceRefresh = false,
    minimumTaskCount = 1, noteName = `Dashboard proposed tasks for ${new Date().toLocaleString([], { year: "numeric", month: "long", day: "numeric" })}`,
    providerEmOverride, rankingPreparer = null } = {}) {
  const minimumSuggestionCount = Math.max(1, parseInt(minimumTaskCount, 10) || 1);
  const excludeSet = excludeUuids instanceof Set ? excludeUuids : null;
  const now = new Date();
  const dayName = DAY_NAMES[now.getDay()];
  const monthName = FULL_MONTH_NAMES[now.getMonth()];
  const isWeekend = now.getDay() === 0 || now.getDay() === 6;
  // [Claude claude-opus-4.7] Task: surface analyzeGoalCoachTasks decision inputs and cached-path branch
  // Prompt: "add adequate debugging to understand why all of these failed"
  logIfEnabled('[goal-coach] analyzeGoalCoachTasks entry', { noteName, minimumSuggestionCount,
    excludeUuidsSize: excludeSet?.size ?? 0, forceRefresh, providerEmOverride: providerEmOverride ?? null,
    existingNoteHandleUuid: existingNoteHandle?.uuid ?? null });
  const foundNoteHandle = await _findGoalCoachNoteHandle(app, noteName, existingNoteHandle);
  // Nothing cached answers a forced refresh or a note not yet created, so every task is read while the note is made
  const taskContextRead = forceRefresh || !foundNoteHandle ? _loadTaskContext(app) : null;
  // Its failure surfaces where it is awaited, not as an unhandled rejection when the note fails first
  taskContextRead?.catch(() => {});
  const noteContext = await _resolveGoalCoachNoteContext(app, noteName, foundNoteHandle);

  const metadataUndismissed = noteContext.cached.tasks.filter(task => !_isTaskDismissed(task));
  logIfEnabled('[goal-coach] cached-note state', { noteUUID: noteContext.noteHandle?.uuid ?? null,
    existingContentLength: noteContext.existingContent?.length ?? 0,
    cachedTaskCount: noteContext.cached.tasks.length, metadataUndismissedCount: metadataUndismissed.length,
    minimumSuggestionCount });
  // Confirm Amplenote-side completion before trusting the daily note cache — a suggestion may still be
  // marked open in the Goal Coach note after the user checked it off elsewhere (or after a metadata write lag).
  const lightTaskContext = await _loadTaskContextForCachedTasks(app, noteContext.cached.tasks);
  const availableCachedTasks = _dedupeGoalCoachSuggestions(metadataUndismissed.filter(task =>
    !_isNativeTaskUnavailable(task, lightTaskContext.nativeTaskFromTaskUuid)));
  logIfEnabled('[goal-coach] cache availability after native completion check', { availableCachedCount: availableCachedTasks.length, minimumSuggestionCount, willUseCache: !forceRefresh && availableCachedTasks.length >= minimumSuggestionCount });
  if (!forceRefresh && availableCachedTasks.length >= minimumSuggestionCount) {
    return _buildCachedAnalyzeResult(noteContext, lightTaskContext);
  }
  // A forced refresh replaces the cards on screen, keeping only those the user asked to preserve.
  const carriedCachedTasks = forceRefresh ? availableCachedTasks.filter(task => task.preserveThroughTomorrow) : availableCachedTasks;
  const generationNoteContext = forceRefresh ? { ...noteContext, cached: { ...noteContext.cached, tasks: carriedCachedTasks } } : noteContext;

  const taskContext = await (taskContextRead || _loadTaskContext(app));
  // Keep still-open cached suggestions, but do not let the LLM re-propose those same Amplenote tasks —
  // otherwise fresh+cached combine produces duplicate cards for one UUID after a completion top-up.
  const availableCachedUuids = availableCachedTasks.map(task => task.uuid).filter(Boolean);
  const availableCachedIdeaIds = availableCachedTasks.filter(task => !task.uuid && task.ideaId).map(task => `idea:${ task.ideaId }`);
  // A card the user removed today stays out too, since a short ranking may otherwise refill with a recent suggestion
  const removedCachedTasks = noteContext.cached.tasks.filter(task => task.removedAt);
  const removedCachedUuids = removedCachedTasks.map(task => task.uuid).filter(Boolean);
  const generationExcludeSet = new Set([...(excludeSet || []), ...availableCachedUuids, ...availableCachedIdeaIds,
    ...removedCachedUuids]);
  const requestedSuggestionCount = Math.max(MIN_SUGGESTION_REQUEST_COUNT, minimumSuggestionCount - carriedCachedTasks.length);
  const candidateTasks = _filterCandidateTasks(taskContext.openTasks, generationExcludeSet);
  const rankingRequest = { domainName: taskContext.domainName, domainUuid: taskContext.domainUuid, excludeIds: generationExcludeSet,
    now, openTasks: taskContext.openTasks };
  const rankedDream = await _rankedDreamSuggestions(app, rankingRequest, rankingPreparer);
  if (rankedDream?.tasks?.length) {
    const shownTasks = _withSuggestionIds(rankedDream.tasks);
    const reserveTasks = _withSuggestionIds(rankedDream.reserveTasks);
    await _prependGeneratedSuggestionsToNote(app, noteContext.existingContent, null, noteContext.noteHandle,
      reserveTasks, shownTasks);
    const fresh = _buildFreshAnalyzeResult(generationNoteContext, taskContext, { enforcedTasks: shownTasks, goalsSummary: null });
    // Shown cards are picked by suggestion ID: an idea's card has no task UUID, and neither does an older invented card.
    const shownIds = new Set(shownTasks.map(task => task.suggestionId));
    const visibleTasks = fresh.tasks.filter(task => shownIds.has(task.suggestionId));
    if (visibleTasks.length) {
      await recordShownTaskSuggestions(app, { domainName: taskContext.domainName, domainUuid: taskContext.domainUuid,
        suggestions: visibleTasks, targetDate: now });
      return { ...fresh, reserveTasks, tasks: visibleTasks };
    }
  }
  const allowLegacyMigration = taskContext.domainName && taskContext.migrationDomainName
    && taskContext.domainName === taskContext.migrationDomainName;
  const { monthlyContent, planNames, quarterlyContent, weeklyContent } = await _loadEnabledPlanningContent(app,
    { allowLegacyMigration, monthName, now, taskContext });
  const previousAnalyses = noteContext.existingContent
    ? noteContext.existingContent.substring(0, MAX_PREVIOUS_ANALYSIS_CHARS)
    : null;
  const planningContext = { monthlyContent, previousAnalyses, quarterlyContent, weeklyContent };
  const recommendationContext = await buildDayRecommendationContext(app, { domainUuid: taskContext.domainUuid,
    targetDate: now });
  const dateHeading = _dateHeadingFromDate(now, dayName, monthName);

  const hasPlanningData = planningContext.quarterlyContent || planningContext.monthlyContent || planningContext.weeklyContent;
  if (!hasPlanningData && candidateTasks.length === 0) {
    logIfEnabled(`[goal-coach] No planning data error for ${ dateHeading }. planningContext is ${ planningContext } (keys ${ Object.keys(planningContext) }), candidateTasks length ${ candidateTasks.length }. Enabled plan notes: ${ planNames.join(', ') || 'none' }`);
    return {
      tasks: [],
      error: 'No planning data or tasks found to generate suggestions from. Populate your quarterly and/or monthly plan to receive AI-suggested tasks.',
      errorCode: 'no_planning_data',
      noteUUID: noteContext.noteHandle.uuid,
    };
  }

  const generationResult = await _generateSuggestionsFromLlm({
    app,
    candidateTasks,
    dateHeading,
    dayName,
    isWeekend,
    noteUuidFromTaskUuid: taskContext.noteUuidFromTaskUuid,
    providerEmOverride,
    planningContext,
    recommendationContext,
    requestedSuggestionCount,
  });

  if (generationResult.error) {
    return {
      tasks: [],
      error: generationResult.error,
      errorCode: generationResult.errorCode,
      errorDetail: generationResult.errorDetail,
      noteUUID: noteContext.noteHandle.uuid,
    };
  }

  await _prependGeneratedSuggestionsToNote(app, noteContext.existingContent, generationResult.goalsSummary,
      noteContext.noteHandle, null, generationResult.enforcedTasks);
  return _buildFreshAnalyzeResult(generationNoteContext, taskContext, generationResult);
}

// ----------------------------------------------------------------------------------------------
// @desc Rank Goal Coach's cards, answering from the day ranking store before waiting on anything. A ranking stored for
//   today, even one prepared before today's latest task changes, fills the cards at once; the Dashboard's maintenance
//   queue prepares the current ranking after the load settles, so a later generation reads that one. Only when nothing
//   stored can fill the cards does a generation excluding nothing wait for the queue to prepare the day, and then rank.
// @param {object} app - Amplenote app interface.
// @param {object} rankingRequest - { domainName, domainUuid, excludeIds, now, openTasks }, as
//   dreamSuggestionsFromProjects takes them.
// @param {function|null} rankingPreparer - async ({ domainName, domainUuid, surface, targetDate }) => { status }; never throws.
// @returns {Promise<object|null>} dreamSuggestionsFromProjects' result, or null when no ranker could answer.
async function _rankedDreamSuggestions(app, rankingRequest, rankingPreparer) {
  const storedDream = await dreamSuggestionsFromProjects(app, { ...rankingRequest, storedOnly: true });
  if (storedDream?.tasks?.length) return storedDream;
  if (rankingPreparer && !rankingRequest.excludeIds.size) {
    const { domainName, domainUuid, now } = rankingRequest;
    await rankingPreparer({ domainName, domainUuid, surface: "dreamTask", targetDate: now });
  }
  const rankedDream = await dreamSuggestionsFromProjects(app, rankingRequest);
  return rankedDream;
}


// ---------------------------------------------------------------------------------------------
// [Claude] Task: compute a stable date heading string for the LLM prompt context
// Prompt: "refactor analyzeDreamTasks into named helper methods"
// Date: 2026-03-24 | Model: gpt-5.3-codex
// Build a user-readable date heading (e.g., "Tuesday March 24, 2026").
//
// @param {Date} now - Current date/time.
// @param {string} dayName - Weekday name from DAY_NAMES.
// @param {string} monthName - Month name from FULL_MONTH_NAMES.
// @returns {string} Formatted date heading.
function _dateHeadingFromDate(now, dayName, monthName) {
  return `${dayName} ${monthName} ${now.getDate()}, ${now.getFullYear()}`;
}

// ----------------------------------------------------------------------------------------------
// @desc Load and parse the date-specific Goal Coach note, creating it when it was not found. A note just created is
//   empty, so its content is not read back.
// @param {object} app - Amplenote app interface.
// @param {string} noteName - Target note name for today's suggestions.
// @param {object|null} foundNoteHandle - { uuid } from _findGoalCoachNoteHandle, or null to create the note.
// @returns {Promise<object>} { cached, existingContent, noteHandle }.
async function _resolveGoalCoachNoteContext(app, noteName, foundNoteHandle) {
  const noteHandle = foundNoteHandle || await _createGoalCoachNote(app, noteName);
  const rawContent = foundNoteHandle ? await app.getNoteContent({ uuid: noteHandle.uuid }) : "";
  // Normalize CRLF from note store so cached task + attribution parsing is stable
  const existingContent = typeof rawContent === "string" ? rawContent.replace(/\r\n/g, "\n") : "";
  return {
    noteHandle,
    existingContent,
    cached: _parseCachedTasks(existingContent),
  };
}

// ----------------------------------------------------------------------------------------------
// @desc Find the date-specific Goal Coach note tagged for dashboard usage, without creating it.
// @param {object} app - Amplenote app interface.
// @param {string} noteName - Target note name for today's suggestions.
// @param {object|null} existingNoteHandle - Optional pre-fetched note handle.
// @returns {Promise<object|null>} Note handle with `uuid`, or null when the note does not exist yet.
async function _findGoalCoachNoteHandle(app, noteName, existingNoteHandle) {
  if (existingNoteHandle?.uuid) {
    return { uuid: existingNoteHandle.uuid };
  }
  // Rebuild as a bare { uuid }: a findNote handle does not survive the embed's postMessage bridge as a
  //   writable reference, and the host answers such a write with an unearned true. See doc/code_conventions.md.
  const foundHandle = await app.findNote({ name: noteName, tags: [DASHBOARD_NOTE_TAG] });
  if (!foundHandle?.uuid) return null;
  logIfEnabled('[goal-coach] _findGoalCoachNoteHandle: findNote located', foundHandle.uuid, 'for', noteName);
  return { uuid: foundHandle.uuid };
}

// ----------------------------------------------------------------------------------------------
// @desc Create the date-specific Goal Coach note, archived and tagged for dashboard usage.
// @param {object} app - Amplenote app interface.
// @param {string} noteName - Target note name for today's suggestions.
// @returns {Promise<object>} Note handle with `uuid`.
async function _createGoalCoachNote(app, noteName) {
  const uuid = await app.createNote(noteName, [DASHBOARD_NOTE_TAG], { archive: true });
  logIfEnabled(`[goal-coach] Created daily note "${noteName}" with uuid ${uuid}`);
  return { uuid };
}

// ----------------------------------------------------------------------------------------------
// @desc Read the plan of every quarter whose Quarterly Planning checkbox is enabled today. The quarterly content
//   combines those plans, minus projects marked Complete; the month and week sections come from the first enabled
//   plan that has them, so an unchecked quarter contributes nothing at all.
// @param {object} app - Amplenote app bridge.
// @param {object} options - An object with the following properties:
//   - {boolean} allowLegacyMigration - Passed through to resolveQuarterlyPlanNote
//   - {string} monthName - Full name of the current month, e.g. "September"
//   - {Date} now - Clock the suggestions are generated for
//   - {object} taskContext - Output of _loadTaskContext, carrying domainName and domainUuid
// @returns {Promise<object>} An object with the following properties:
//   - {string|null} monthlyContent - This month's section, when an enabled plan has one
//   - {Array<string>} planNames - Names of the enabled quarters' plan notes, for logging
//   - {string|null} quarterlyContent - Combined enabled plans, or null when none has content
//   - {string|null} weeklyContent - The upcoming week's section, when an enabled plan has one
async function _loadEnabledPlanningContent(app, { allowLegacyMigration, monthName, now, taskContext }) {
  const planQuarters = await loadEnabledQuarterlyPlans(app, { allowLegacyMigration, domainName: taskContext.domainName,
    domainUuid: taskContext.domainUuid, targetDate: now });
  const planNames = planQuarters.map(plan => quarterlyPlanNoteName(taskContext.domainName, plan.label));
  const plansWithContent = planQuarters.filter(plan => plan.planContent);
  // A project marked Complete keeps its block in the note, but it is no longer a source of suggestions.
  const plans = plansWithContent.map(plan => ({ content: contentWithoutCompletedProjects(plan.planContent),
    label: plan.label, planContent: plan.planContent }));
  const weekLabel = formatWeekLabel(getUpcomingWeekMonday());
  const sectionFromPlans = sectionName => plans.map(plan => extractMonthSectionContent(plan.planContent, sectionName))
    .find(Boolean) || null;
  if (plans.length === 0) logIfEnabled(`[goal-coach] No enabled plan note has content (checked: ${ planNames.join(", ") || "none" })`);
  return { monthlyContent: sectionFromPlans(monthName), planNames, quarterlyContent: combinedQuarterlyContent(plans),
    weeklyContent: sectionFromPlans(weekLabel) };
}

// ----------------------------------------------------------------------------------------------
// Fetches only the specific tasks referenced by cached suggestions via getTask, skipping the
// expensive getTaskDomainTasks call used in the full generation path.
async function _loadTaskContextForCachedTasks(app, cachedTasks) {
  const uuids = cachedTasks.filter(t => t.uuid && !_isTaskDismissed(t)).map(t => t.uuid);
  const fetched = (await Promise.all(uuids.map(uuid => app.getTask(uuid).catch(() => null)))).filter(Boolean);
  const nativeTaskFromTaskUuid = _nativeTaskFromTaskUuidMap(fetched);
  const noteUuidFromTaskUuid = _noteUuidFromTaskUuidMap(fetched);
  const noteNameFromNoteUuid = await _noteNameFromNoteUuidMap(app, fetched);
  return { nativeTaskFromTaskUuid, noteNameFromNoteUuid, noteUuidFromTaskUuid, defaultNoteUUID: null };
}

// [Claude] Task: centralize task-domain loading and mapping context for Goal Coach output
// Prompt: "refactor analyzeDreamTasks into named helper methods"
// Date: 2026-03-24 | Model: gpt-5.3-codex
// Gather task-domain context used for candidate selection and task navigation. The All Notes fallback leaves
// out notes tagged starter-notes while it reads each note.
//
// @param {object} app - Amplenote app interface.
// @returns {Promise<object>} Open tasks, UUID→note mapping, and default note UUID.
async function _loadTaskContext(app) {
  const { domainName, domainUuid, migrationDomainName } = await activeTaskDomainInfo(app);
  const fetchedTasks = await fetchDomainOrAllNotesTasks(app, domainUuid);
  const allTasks = Array.isArray(fetchedTasks) ? fetchedTasks : [];
  const openTasks = allTasks.filter(task => !task.completedAt && !task.dismissedAt);
  logIfEnabled(`[goal-coach] Found ${openTasks.length} open tasks from ${ domainUuid ? `domain ${ domainUuid } (${ domainName })` : "all notes (couldn't find a domainUuid)" }`);
  const noteNameFromNoteUuid = await _noteNameFromNoteUuidMap(app, openTasks);
  // Include completed/dismissed tasks in the native map so cache filtering can see their closed state.
  const nativeTaskFromTaskUuid = _nativeTaskFromTaskUuidMap(allTasks);
  const noteUuidFromTaskUuid = _noteUuidFromTaskUuidMap(openTasks);
  const defaultNoteUUID = _findBusiestNoteUUID(allTasks);
  logIfEnabled(`[goal-coach] Default note for new tasks: ${defaultNoteUUID}`);
  return { allTasks, defaultNoteUUID, domainName, domainUuid, migrationDomainName, nativeTaskFromTaskUuid,
    noteNameFromNoteUuid, noteUuidFromTaskUuid, openTasks };
}

// ----------------------------------------------------------------------------------------------
// @desc Resolve human-readable note titles for each note UUID referenced by open tasks (task fields, then findNote).
// [Claude claude-opus-4-6] Task: map note UUID → title for Goal Coach source-note badge
// Prompt: "show first 15 characters of the note in which the task is located (existing tasks)"
async function _noteNameFromNoteUuidMap(app, openTasks) {
  const noteUuids = new Set();
  for (const t of openTasks) {
    if (t.noteUUID) noteUuids.add(t.noteUUID);
  }
  const map = new Map();
  for (const t of openTasks) {
    if (!t.noteUUID) continue;
    const fromTask = (t.noteName || t.noteTitle || "").trim();
    if (fromTask) map.set(t.noteUUID, fromTask);
  }
  await Promise.all(
    [...noteUuids].map(async (uuid) => {
      if (map.has(uuid)) return;
      try {
        const handle = await app.findNote({ uuid });
        if (handle?.name) map.set(uuid, handle.name);
      } catch (err) {
        logIfEnabled("[goal-coach] findNote({ uuid }) failed:", uuid, err);
      }
    }),
  );
  return map;
}

// ----------------------------------------------------------------------------------------------
// @desc Build a lookup map from task UUID to owning note UUID.
// @param {Array<object>} tasks - Open tasks from the active task domain.
// @returns {Map<string, string>} Task UUID → note UUID map.
function _noteUuidFromTaskUuidMap(tasks) {
  const uuidMap = new Map();
  for (const task of tasks) {
    if (task.uuid && task.noteUUID) uuidMap.set(task.uuid, task.noteUUID);
  }
  return uuidMap;
}

// ----------------------------------------------------------------------------------------------
// @desc Build a lookup map from task UUID to the native Amplenote task object.
// @param {Array<object>} tasks - Open native tasks from the active task domain.
// @returns {Map<string, object>} Task UUID → native Amplenote task map.
// [OpenAI GPT-5.5] Task: pass native Amplenote task data through Goal Coach suggestions
// Prompt: "ensure DreamTask render can tell whether the native Amplenote task already has startAt"
function _nativeTaskFromTaskUuidMap(tasks) {
  const taskMap = new Map();
  for (const task of tasks) {
    if (task.uuid) taskMap.set(task.uuid, task);
  }
  return taskMap;
}

// ----------------------------------------------------------------------------------------------
// Caller already verified undismissedCount >= minimumSuggestionCount before invoking.
// [OpenAI GPT-5.6 Sol] Task: remove Goal Coach LLM attribution so the widget avoids unnecessary scrolling
function _buildCachedAnalyzeResult(noteContext, taskContext) {
  logIfEnabled(`[goal-coach] Using ${noteContext.cached.tasks.length} cached daily suggestions from note`);
  const { nativeTaskFromTaskUuid, noteNameFromNoteUuid, noteUuidFromTaskUuid } = taskContext;
  const availableTasks = noteContext.cached.tasks
    .filter(task => !_isTaskDismissed(task) && !_isNativeTaskUnavailable(task, nativeTaskFromTaskUuid));
  const tasks = _dedupeGoalCoachSuggestions(availableTasks)
    .map(goalCoachTask => _enrichGoalCoachTaskWithTaskContext(_ensureSuggestionId(goalCoachTask), {
      nativeTaskFromTaskUuid, noteNameFromNoteUuid, noteUuidFromTaskUuid,
    }));
  return { cached: true, defaultNoteUUID: taskContext.defaultNoteUUID, goalsSummary: noteContext.cached.goalsSummary,
    noteUUID: noteContext.noteHandle.uuid, reserveTasks: noteContext.cached.reserveTasks || [], shownUuids: [], tasks };
}

// Enrich a Goal Coach suggestion with noteUUID/isExisting/native task metadata.
//
// @param {object} goalCoachTask - Goal Coach suggestion item.
// @param {Map<string, string>} noteNameFromNoteUuid - Note UUID → note title for badge.
// @param {Map<string, object>} nativeTaskFromTaskUuid - Task UUID → native Amplenote task.
// @param {Map<string, string>} noteUuidFromTaskUuid - Task UUID → note UUID.
// @returns {object} Enriched Goal Coach suggestion.
// [Claude claude-opus-4-6] Task: add source note title for existing-task note badge
// Prompt: "show note title in the existing-task badge and rely on CSS truncation"
// [OpenAI GPT-5.5] Task: pass native Amplenote task data through Goal Coach suggestions
// Prompt: "ensure DreamTask render can tell whether the native Amplenote task already has startAt"
function _enrichGoalCoachTaskWithTaskContext(goalCoachTask, { nativeTaskFromTaskUuid, noteNameFromNoteUuid,
    noteUuidFromTaskUuid }) {
  const nativeTask = goalCoachTask.uuid ? (nativeTaskFromTaskUuid.get(goalCoachTask.uuid) || null) : null;
  const noteUUID = goalCoachTask.uuid ? (noteUuidFromTaskUuid.get(goalCoachTask.uuid) || null) : null;
  const isExisting = goalCoachTask.isExisting !== undefined ? goalCoachTask.isExisting : !!goalCoachTask.uuid;
  const sourceNoteName = noteUUID && noteNameFromNoteUuid
    ? (noteNameFromNoteUuid.get(noteUUID) || null)
    : null;
  return {
    ...goalCoachTask,
    noteUUID,
    isExisting,
    nativeTask,
    sourceNoteName,
  };
}

// Apply seen-UUID exclusion filtering to open tasks.
//
// @param {Array<object>} openTasks - Open tasks from active task domain.
// @param {Set<string>|null} excludeUuids - UUIDs that should be excluded.
// @returns {Array<object>} Candidate tasks to score and submit to LLM.
function _filterCandidateTasks(openTasks, excludeUuids) {
  const candidateTasks = excludeUuids && excludeUuids.size > 0
    ? openTasks.filter(task => !excludeUuids.has(task.uuid))
    : openTasks;
  logIfEnabled(`[goal-coach] After exclusion: ${candidateTasks.length} candidate tasks (${openTasks.length - candidateTasks.length} excluded)`);
  return candidateTasks;
}

// [Claude] Task: isolate LLM request/validation path for Goal Coach generation
// Prompt: "refactor analyzeDreamTasks into named helper methods"
// Date: 2026-03-24 | Model: gpt-5.3-codex
// Build prompt, call LLM, and normalize generated tasks.
//
// @param {object} params - Prompt inputs and generation options.
// @returns {Promise<object>} Generated tasks/goals summary or an error payload.
async function _generateSuggestionsFromLlm(params) {
  const {
    app,
    candidateTasks,
    dateHeading,
    dayName,
    isWeekend,
    noteUuidFromTaskUuid,
    providerEmOverride,
    planningContext,
    recommendationContext,
    requestedSuggestionCount,
  } = params;
  const configuredProviderEm = providerEmOverride || pluginSettings()[SETTING_KEYS.LLM_PROVIDER_MODEL];
  const hasConfiguredProvider = !!configuredProviderEm && configuredProviderEm !== 'none';

  if (!hasConfiguredProvider) {
    const amplenoteLlmAvailable = await isAmplenoteLlmAvailable(app);
    logIfEnabled('[goal-coach] no provider configured — checking for the plugin LLM license', { amplenoteLlmAvailable });
    if (!amplenoteLlmAvailable) {
      return {
        error: 'No AI provider configured. Please select a provider in the plugin settings.',
        errorCode: 'no_provider_configured',
      };
    }
  }
  const topTasks = _rankAndSelectTopTasks(candidateTasks);
  const taskJsonObjects = topTasks.map(task => _buildTaskJsonObject(task));
  logIfEnabled(`[goal-coach] Selected ${taskJsonObjects.length} top tasks from ${candidateTasks.length} candidate tasks for LLM analysis`);
  const prompt = _buildPrompt({
    dateHeading, dayName, isWeekend, taskJsonObjects,
    quarterlyContent: planningContext.quarterlyContent,
    monthlyContent: planningContext.monthlyContent,
    weeklyContent: planningContext.weeklyContent,
    previousAnalyses: planningContext.previousAnalyses,
    openTaskCount: candidateTasks.length,
    recommendationContext,
    requestedSuggestionCount,
  });
  let result;
  const llmStart = performance.now();
  try {
    logIfEnabled("[goal-coach] Sending prompt to LLM, length:", prompt.length);
    const { aiModel, apiKey, jsonResponse, timeoutSeconds } = _buildLlmOptions(providerEmOverride);
    result = await llmPromptWithAmplenoteFallback(app, prompt, { aiModel, apiKey, jsonResponse, source: "dream-task", timeoutSeconds });
    // [Claude claude-opus-4.7] Task: log shape of LLM response so we can tell which fallback ran
    // Prompt: "add adequate debugging to understand why all of these failed"
    logIfEnabled('[goal-coach] llmPromptWithAmplenoteFallback returned', { durationMs: Number((performance.now() - llmStart).toFixed(1)), resultType: result === null ? 'null' : typeof result,
      resultIsArray: Array.isArray(result), hasTasksField: !!(result && typeof result === 'object' && 'tasks' in result), tasksLength: Array.isArray(result?.tasks) ? result.tasks.length : null,
      goalsSummaryPresent: !!(result && typeof result === 'object' && result.goalsSummary), });
  } catch (error) {
    console.error("[goal-coach] LLM prompt", prompt, "call failed", error);
    logIfEnabled('[goal-coach] llmPromptWithAmplenoteFallback threw', { durationMs: Number((performance.now() - llmStart).toFixed(1)), status: error?.response?.status, message: error?.message });
    const status = error.response?.status;
    if (status === HTTP_STATUS_UNAUTHORIZED || status === HTTP_STATUS_FORBIDDEN) {
      return {
        error: 'The API key appears to be invalid or unauthorized.',
        errorCode: 'invalid_api_key',
      };
    }
    return {
      error: `LLM request failed (${error.message || 'unknown error'}). Please try again later.`,
      errorCode: 'llm_error',
      errorDetail: error.message || null,
    };
  }
  if (!result || !result.tasks) {
    logIfEnabled("[goal-coach] LLM returned invalid response:", result);
    const snippet = result ? JSON.stringify(result).substring(0, ERROR_SNIPPET_MAX_CHARS) : 'empty response';
    return {
      error: 'Unable to process the AI provider\'s response into task suggestions.',
      errorCode: 'parse_error',
      errorDetail: snippet,
    };
  }
  const validUuids = new Set(candidateTasks.map(t => t.uuid).filter(Boolean));
  const validated = _validateTasks(result.tasks, validUuids, requestedSuggestionCount);
  const enforcedTasks = _withSuggestionIds(_enforceExistingTaskMinimum(noteUuidFromTaskUuid, validated, topTasks));
  const goalsSummary = _validateGoalsSummary(result.goalsSummary);
  return {
    enforcedTasks,
    goalsSummary,
  };
}

// Construct LLM request options, including dev-token override behavior.
//
// @param {object} app - App bridge (reads LLM provider from settings).
// @returns {object} Options object for llmPrompt.
// [Claude claude-opus-4-8 (1M context)] Task: honor any provider's dev token (first available), not just OpenAI
// Prompt: "dev environment isn't showing suggestions in spite of having GROK_AI_ACCESS_TOKEN present"
function _buildLlmOptions(providerEmOverride = null) {
  const settings = pluginSettings();
  const llmOptions = { jsonResponse: true, timeoutSeconds: LLM_TIMEOUT_SECONDS };
  const overrideProviderEm = providerEmOverride;
  if (overrideProviderEm) {
    const overrideModel = PROVIDER_DEFAULT_MODEL[overrideProviderEm] || null;
    const overrideApiSetting = apiKeyFromProvider(overrideProviderEm);
    const overrideApiKey = overrideApiSetting ? (settings?.[overrideApiSetting] || "").trim() : "";
    if (overrideModel && hasProviderKey(settings, overrideProviderEm)) {
      llmOptions.aiModel = overrideModel;
      llmOptions.apiKey = overrideApiKey;
      return llmOptions;
    }
  }
  const providerEm = settings[SETTING_KEYS.LLM_PROVIDER_MODEL];
  const dashboardBucket = apiKeyBucketFromLlmProvider(providerEm);
  const devOverride = devLlmOverride(PROVIDER_DEFAULT_MODEL);
  if (devOverride) {
    llmOptions.aiModel = devOverride.model;
    llmOptions.apiKey = devOverride.apiKey;
    logIfEnabled(`[goal-coach] Dev mode: using ${devOverride.provider} dev token (model ${devOverride.model})`);
  } else if (providerEm && PROVIDER_DEFAULT_MODEL[providerEm]) {
    llmOptions.aiModel = PROVIDER_DEFAULT_MODEL[providerEm];
    const apiSetting = apiKeyFromProvider(dashboardBucket);
    if (apiSetting) {
      const apiKey = (settings[apiSetting] || "").trim();
      if (apiKey) llmOptions.apiKey = apiKey;
    }
    logIfEnabled("[goal-coach] _buildLlmOptions resolved provider:", providerEm, "→ model:", llmOptions.aiModel);
  }
  return llmOptions;
}

// Prepend the latest generated batch to the persisted daily Goal Coach note.
//
// @param {object} app - Amplenote app interface.
// @param {string} existingContent - Existing note markdown.
// @param {string|null} goalsSummary - Goals summary text.
// @param {object} noteHandle - Note handle to update.
// @param {Array<object>|null} reserveTasks - Suggestions held back until one is rejected.
// @param {Array<object>} tasks - Newly generated tasks.
// @returns {Promise<void>}
async function _prependGeneratedSuggestionsToNote(app, existingContent, goalsSummary, noteHandle, reserveTasks, tasks) {
  const suggestionBatchHeading = `Goal Coach suggestions generated ${(new Date()).toLocaleString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })}`;
  const entryContent = _formatTasksForNote(suggestionBatchHeading, goalsSummary, reserveTasks, tasks);
  const noteContent = _prependToNoteContent(entryContent, existingContent);
  try {
    await app.replaceNoteContent(noteHandle, noteContent);
    logIfEnabled("[goal-coach] Prepended generated suggestions to daily note");
  } catch (error) {
    logIfEnabled("[goal-coach] Failed to write to daily note:", error);
  }
}

// Build final analyze response after successful generation/prepend.
//
// @param {object} noteContext - Existing note context.
// @param {object} taskContext - Task mapping/default-note context.
// @param {object} generationResult - LLM generation result.
// @returns {object} Standard Goal Coach analyze response payload.
function _buildFreshAnalyzeResult(noteContext, taskContext, generationResult) {
  const shownUuids = generationResult.enforcedTasks.filter(task => task.uuid).map(task => task.uuid);
  const { nativeTaskFromTaskUuid, noteNameFromNoteUuid, noteUuidFromTaskUuid } = taskContext;
  // Prefer freshly generated suggestions, then older undismissed cache entries; collapse same Amplenote
  // task / same title so a top-up after Complete cannot surface two cards for one task.
  const availableCombined = [...generationResult.enforcedTasks, ...noteContext.cached.tasks]
    .filter(task => !_isTaskDismissed(task) && !_isNativeTaskUnavailable(task, nativeTaskFromTaskUuid));
  const combinedTasks = _dedupeGoalCoachSuggestions(availableCombined)
    .map(goalCoachTask => _enrichGoalCoachTaskWithTaskContext(_ensureSuggestionId(goalCoachTask), {
      nativeTaskFromTaskUuid, noteNameFromNoteUuid, noteUuidFromTaskUuid,
    }));
  return {
    tasks: combinedTasks,
    goalsSummary: generationResult.goalsSummary,
    cached: false,
    noteUUID: noteContext.noteHandle.uuid,
    defaultNoteUUID: taskContext.defaultNoteUUID,
    shownUuids,
  };
}

// ----------------------------------------------------------------------------------------------
// @desc Keep the first suggestion for each Amplenote task UUID and each normalized title so combined
//   fresh+cached (or duplicate LLM) batches never render the same work twice.
// @param {Array<object>} tasks - Goal Coach suggestion objects.
// @returns {Array<object>}
// [Cursor Grok 4.5] Task: dedupe Goal Coach suggestions after completion top-up
// Prompt: "dream-task-service returned two of the same task after I marked one task completed"
function _dedupeGoalCoachSuggestions(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) return [];
  const seenUuids = new Set();
  const seenTitles = new Set();
  const dedupedTasks = [];
  for (const task of tasks) {
    const taskUuid = task?.uuid || null;
    const titleKey = typeof task?.title === "string" ? task.title.trim().toLowerCase() : "";
    if (taskUuid && seenUuids.has(taskUuid)) continue;
    if (titleKey && seenTitles.has(titleKey)) continue;
    if (taskUuid) seenUuids.add(taskUuid);
    if (titleKey) seenTitles.add(titleKey);
    dedupedTasks.push(task);
  }
  return dedupedTasks;
}

// ----------------------------------------------------------------------------------------------
// @desc True when a suggestion points at an Amplenote task that is completed, dismissed, or gone.
//   Invented suggestions (no uuid) are never closed by native state — only Goal Coach metadata applies.
// @param {object} goalCoachTask - Cached or generated Goal Coach suggestion.
// @param {Map<string, object>|null|undefined} nativeTaskFromTaskUuid - Task UUID → native task.
// @returns {boolean}
function _isNativeTaskUnavailable(goalCoachTask, nativeTaskFromTaskUuid) {
  if (!goalCoachTask?.uuid) return false;
  if (!(nativeTaskFromTaskUuid instanceof Map)) return false;
  const nativeTask = nativeTaskFromTaskUuid.get(goalCoachTask.uuid);
  if (!nativeTask) return true;
  return nativeTask.completedAt || nativeTask.dismissedAt;
}

function _isTaskDismissed(task) {
  return !!(task?.completedAt || task?.removedAt);
}

function _ensureSuggestionId(task) {
  return task?.suggestionId ? task : { ...task, suggestionId: _newSuggestionId() };
}

// [Claude] Task: prepend newly-generated suggestion block ahead of historical entries
// Prompt: "reseed and resize should prepend new suggestions while keeping previous suggestions lower"
// Date: 2026-03-24 | Model: gpt-5.3-codex
function _prependToNoteContent(entryContent, existingContent) {
  if (!existingContent || !existingContent.trim()) return entryContent;
  return `${entryContent}\n${existingContent.trim()}\n`;
}

// ---------------------------------------------------------------------------
// [Claude] Task: find the note with the most tasks for inserting invented tasks
// Prompt: "clicking on a non-existing task should create it in the note with the most tasks"
// Date: 2026-03-16 | Model: claude-4.6-opus-high-thinking
function _findBusiestNoteUUID(tasks) {
  const countByNote = {};
  for (const task of tasks) {
    if (task.noteUUID) {
      countByNote[task.noteUUID] = (countByNote[task.noteUUID] || 0) + 1;
    }
  }
  let maxCount = 0;
  let busiestUUID = null;
  for (const [uuid, count] of Object.entries(countByNote)) {
    if (count > maxCount) {
      maxCount = count;
      busiestUUID = uuid;
    }
  }
  return busiestUUID;
}

// [Claude] Task: parse goals summary and task entries from cached note section
// Prompt: "begin the date's content by summarizing quarter/month/week goals before the task list"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
// [Claude] Task: parse cached tasks including optional UUID metadata for existing tasks
// Prompt: "at least 50% of suggested tasks should be existing tasks from getTaskDomainTasks"
// Date: 2026-03-16 | Model: claude-4.6-opus-high-thinking
function _parseCachedTasks(sectionContent) {
  const tasks = [];
  const taskRegex = /### \d+\.\s+(.+?)\s+\(Rating:\s*(\d+)\/10\)\n([\s\S]*?)(?=\n### |\n---|$)/g;
  let regexMatch;
  while ((regexMatch = taskRegex.exec(sectionContent)) !== null) {
    const body = regexMatch[3];
    const uuidMatch = body.match(/<!-- task:(\S+) -->/) || body.match(/\*\[task:([^\]]+)\]\*/);
    const suggestionIdMatch = body.match(/<!-- suggestion:(\S+) -->/);
    const ideaMatch = body.match(/<!-- idea:(\S+) project:(\S+) -->/);
    const preserveThroughTomorrow = /<!-- dream-preserve:through-tomorrow -->/.test(body);
    const completedAtMatch = body.match(/<!-- dream-completed-at:([^\n]+) -->/);
    const removedAtMatch = body.match(/<!-- dream-removed-at:([^\n]+) -->/);
    const uuid = uuidMatch ? uuidMatch[1] : null;
    const suggestionId = suggestionIdMatch ? suggestionIdMatch[1] : null;
    const explanation = body
      .replace(/<!-- task:\S+ -->\n?/g, '')
      .replace(/<!-- suggestion:\S+ -->\n?/g, '')
      .replace(/<!-- idea:\S+ project:\S+ -->\n?/g, '')
      .replace(/<!-- dream-preserve:through-tomorrow -->\n?/g, '')
      .replace(/<!-- dream-completed-at:[^\n]+ -->\n?/g, '')
      .replace(/<!-- dream-removed-at:[^\n]+ -->\n?/g, '')
      .replace(/\*\[task:[^\]]+\]\*\n?/g, '')
      .trim();
    tasks.push({
      title: regexMatch[1].trim(),
      rating: parseInt(regexMatch[2], 10),
      uuid,
      suggestionId,
      ideaId: ideaMatch ? ideaMatch[1] : null,
      projectUuid: ideaMatch ? ideaMatch[2] : null,
      isExisting: !!uuid,
      preserveThroughTomorrow,
      completedAt: completedAtMatch ? completedAtMatch[1].trim() : null,
      removedAt: removedAtMatch ? removedAtMatch[1].trim() : null,
      explanation,
    });
  }

  let goalsSummary = null;
  const firstTaskIndex = sectionContent.search(/### \d+\./);
  if (firstTaskIndex > 0) {
    const preamble = sectionContent.substring(0, firstTaskIndex).trim();
    const summaryMatch = preamble.match(/\*\*Your goals this quarter\/month\/week:\*\*\s*([\s\S]*)/);
    if (summaryMatch) {
      goalsSummary = summaryMatch[1].trim();
    }
  }

  const reserveMatch = sectionContent.match(/<!-- suggestion-reserves:([\s\S]*?) -->/);
  let reserveTasks = [];
  if (reserveMatch) {
    try {
      const parsed = JSON.parse(reserveMatch[1]);
      if (Array.isArray(parsed)) reserveTasks = parsed.filter(task => task?.title && (task?.uuid || task?.ideaId));
    } catch (_error) { reserveTasks = []; }
  }
  return { goalsSummary, reserveTasks, tasks };
}

// ----------------------------------------------------------------------------------------------
// @desc Put a reserve task on the daily note after the user rejects one, and rewrite the reserve comment
//   so the next load offers whatever is still held back.
// @param {object} app - Amplenote app interface.
// @param {string} noteUuid - Today's Goal Coach note.
// @param {Array<object>} remainingReserves - Reserves still held back.
// @param {object} task - The reserve card now being shown.
// @returns {Promise<void>}
export async function promoteGoalCoachReserve(app, noteUuid, remainingReserves, task) {
  if (!noteUuid || !task?.title) return;
  const existing = await app.getNoteContent({ uuid: noteUuid });
  const existingContent = typeof existing === "string" ? existing : "";
  const withoutReserves = existingContent.replace(/<!-- suggestion-reserves:[\s\S]*? -->\n?/, "");
  const suggestionBatchHeading = `Goal Coach suggestions generated ${ (new Date()).toLocaleString([], { hour: "2-digit",
    minute: "2-digit", second: "2-digit" }) }`;
  const entryContent = _formatTasksForNote(suggestionBatchHeading, null, remainingReserves, [_ensureSuggestionId(task)]);
  await app.replaceNoteContent({ uuid: noteUuid }, _prependToNoteContent(entryContent, withoutReserves));
}

// ---------------------------------------------------------------------------
// [Claude] Task: validate LLM task results and mark existing tasks by UUID
// Prompt: "at least 50% of suggested tasks should be existing tasks from getTaskDomainTasks"
// Date: 2026-03-16 | Model: claude-4.6-opus-high-thinking
function _validateTasks(tasks, validUuids, maxTaskCount = DEFAULT_VALIDATED_TASK_LIMIT) {
  if (!Array.isArray(tasks)) return [];
  const normalizedTasks = tasks
    .filter(task => task && typeof task.title === 'string' && task.title.trim().length > 0)
    .map(task => {
      const uuid = task.uuid && validUuids && validUuids.has(task.uuid) ? task.uuid : null;
      return {
        title: String(task.title).trim(),
        explanation: String(task.explanation || '').trim(),
        rating: Math.min(RATING_MAX, Math.max(RATING_MIN, parseInt(task.rating, 10) || RATING_DEFAULT)),
        uuid,
        isExisting: !!uuid,
      };
    });
  const dedupedTasks = _dedupeGoalCoachSuggestions(normalizedTasks);
  return dedupedTasks.slice(0, Math.max(1, maxTaskCount));
}

// ---------------------------------------------------------------------------
// [Claude gpt-5.3-codex] Task: assign stable suggestion IDs used by per-card metadata actions
// Prompt: "add preserve/complete/remove links and store metadata in the note used for persistence"
function _withSuggestionIds(tasks) {
  return tasks.map(task => ({ ...task, suggestionId: task.suggestionId || _newSuggestionId() }));
}

function _newSuggestionId() {
  const randomSuffix = Math.floor(Math.random() * SUGGESTION_ID_RANDOM_MAX).toString(36).padStart(4, "0");
  return `${SUGGESTION_ID_PREFIX}-${Date.now().toString(36)}-${randomSuffix}`;
}


// ---------------------------------------------------------------------------
function _validateGoalsSummary(summary) {
  if (!summary || typeof summary !== 'string') return null;
  const trimmed = summary.trim();
  if (!trimmed) return null;
  return trimmed.substring(0, MAX_GOALS_SUMMARY_CHARS);
}

// ---------------------------------------------------------------------------
// [Claude] Task: ensure at least 50% of suggested tasks are existing tasks from the task domain
// Prompt: "at least 50% of suggested tasks should be existing tasks from getTaskDomainTasks"
// Date: 2026-03-16 | Model: claude-4.6-opus-high-thinking
function _enforceExistingTaskMinimum(noteUuidFromTaskUuid, tasks, topTasks) {
  const existingCount = tasks.filter(t => t.isExisting).length;
  const requiredExisting = Math.ceil(tasks.length * EXISTING_TASK_MIN_RATIO);

  if (existingCount >= requiredExisting) {
    return tasks.map(t => ({
      ...t,
      noteUUID: t.uuid ? (noteUuidFromTaskUuid.get(t.uuid) || null) : null,
    }));
  }

  const usedUuids = new Set(tasks.filter(t => t.uuid).map(t => t.uuid));
  const supplementalTasks = topTasks
    .filter(t => t.uuid && !usedUuids.has(t.uuid))
    .slice(0, requiredExisting - existingCount)
    .map(t => ({
      title: t.content || 'Untitled task',
      explanation: 'Highly-ranked task from your task list that aligns with your current priorities.',
      rating: SUPPLEMENTAL_TASK_RATING,
      uuid: t.uuid,
      isExisting: true,
      noteUUID: noteUuidFromTaskUuid.get(t.uuid) || null,
    }));

  const result = [...tasks].map(t => ({
    ...t,
    noteUUID: t.uuid ? (noteUuidFromTaskUuid.get(t.uuid) || null) : null,
  }));

  const inventedIndices = result
    .map((t, i) => ({ index: i, rating: t.rating, isExisting: t.isExisting }))
    .filter(entry => !entry.isExisting)
    .sort((a, b) => a.rating - b.rating);

  for (let i = 0; i < supplementalTasks.length && i < inventedIndices.length; i++) {
    result[inventedIndices[i].index] = supplementalTasks[i];
  }

  return result;
}

// ---------------------------------------------------------------------------
// [Claude] Task: rank open tasks by urgency/importance/score/deadline to select top candidates for LLM
// Prompt: "consider all task attributes, send top 10% or 50 (whichever smaller) as JSON to LLM"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
function _rankAndSelectTopTasks(openTasks) {
  const scored = openTasks.map(task => {
    let rank = 0;
    const taskScore = task.score ?? task.victoryValue ?? 0;

    if (task.important) rank += RANK_IMPORTANT;
    if (task.urgent) rank += RANK_URGENT;
    if (taskScore > SCORE_THRESHOLD_HIGH) rank += RANK_HIGH_SCORE;
    else if (taskScore > SCORE_THRESHOLD_MEDIUM) rank += RANK_MEDIUM_SCORE;

    if (task.deadline) {
      const nowSeconds = Date.now() / 1000;
      const deadlineSeconds = task.deadline < EPOCH_SECONDS_THRESHOLD ? task.deadline : task.deadline / 1000;
      const daysUntil = (deadlineSeconds - nowSeconds) / SECONDS_PER_DAY;
      if (daysUntil < 0) rank += RANK_OVERDUE;
      else if (daysUntil <= DAYS_THRESHOLD_TOMORROW) rank += RANK_DUE_TOMORROW;
      else if (daysUntil <= DAYS_THRESHOLD_SOON) rank += RANK_DUE_WITHIN_3_DAYS;
      else if (daysUntil <= DAYS_THRESHOLD_WEEK) rank += RANK_DUE_THIS_WEEK;
    }

    if (task.startAt) {
      const nowSeconds = Date.now() / 1000;
      const startSeconds = task.startAt < EPOCH_SECONDS_THRESHOLD ? task.startAt : task.startAt / 1000;
      if (startSeconds <= nowSeconds) rank += RANK_ALREADY_STARTED;
      else if ((startSeconds - nowSeconds) / SECONDS_PER_DAY <= DAYS_THRESHOLD_TOMORROW) rank += RANK_STARTING_TOMORROW;
    }

    rank += Math.min(taskScore, RANK_SCORE_CAP);

    return { task, rank };
  });

  scored.sort((first, second) => second.rank - first.rank);
  const limit = Math.min(Math.ceil(openTasks.length * TOP_TASKS_RATIO), MAX_TASKS_IN_PROMPT);
  return scored.slice(0, Math.max(limit, MIN_TOP_TASKS)).map(scoredEntry => scoredEntry.task);
}

// ---------------------------------------------------------------------------
// [Claude] Task: build a JSON representation of a task for LLM evaluation per Amplenote task type
// Prompt: "send a JSON for each task to the LLM — https://www.amplenote.com/help/developing_amplenote_plugins/appendix_i#task"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
// [Claude] Task: expand abbreviated variable/method names for clarity
// Date: 2026-03-14
function _buildTaskJsonObject(task) {
  const taskJsonObject = { content: task.content, uuid: task.uuid };
  if (task.noteUUID) taskJsonObject.noteUuid = task.noteUUID;
  if (task.important) taskJsonObject.important = true;
  if (task.urgent) taskJsonObject.urgent = true;
  const score = task.score ?? task.victoryValue;
  if (score != null) taskJsonObject.score = score;
  if (task.deadline) {
    taskJsonObject.deadline = task.deadline;
    taskJsonObject.deadlineFormatted = new Date(task.deadline < EPOCH_SECONDS_THRESHOLD ? task.deadline * 1000 : task.deadline)
      .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }
  if (task.startAt) {
    taskJsonObject.startAt = task.startAt;
    taskJsonObject.startAtFormatted = new Date(task.startAt < EPOCH_SECONDS_THRESHOLD ? task.startAt * 1000 : task.startAt)
      .toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  }
  if (task.hideUntil) {
    taskJsonObject.hiddenUntilFormatted = new Date(task.hideUntil < EPOCH_SECONDS_THRESHOLD ? task.hideUntil * 1000 : task.hideUntil)
      .toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  if (task.isRepeating) taskJsonObject.isRepeating = true;
  return taskJsonObject;
}

// ---------------------------------------------------------------------------
function _buildPrompt({ dateHeading, dayName, isWeekend, taskJsonObjects,
    quarterlyContent, monthlyContent, weeklyContent, previousAnalyses, openTaskCount, recommendationContext,
    requestedSuggestionCount }) {
  let prompt = `You are a productivity coach analyzing a user's task list and goals to suggest the most impactful tasks for today.

Today is ${dateHeading}.`;

  if (isWeekend) {
    prompt += `\nIt is ${dayName} — a weekend day. Lean toward creative, exploratory, or enjoyable tasks that still advance the user's goals. Fun side-projects, learning, and reflection are great weekend picks.`;
  } else {
    prompt += `\nIt is ${dayName} — a weekday. Prioritize high-impact, goal-advancing work that moves important projects forward.`;
  }

  if (quarterlyContent) {
    prompt += `\n\n## User's Quarterly Plan\n${quarterlyContent.substring(0, MAX_QUARTERLY_CONTENT_CHARS)}`;
  } else {
    prompt += `\n\n## User's Quarterly Plan\nNo quarterly plan found.`;
  }

  if (monthlyContent) {
    prompt += `\n\n## User's Monthly Focus\n${monthlyContent.substring(0, MAX_MONTHLY_CONTENT_CHARS)}`;
  }

  if (weeklyContent) {
    prompt += `\n\n## User's Weekly Plan\n${weeklyContent.substring(0, MAX_WEEKLY_CONTENT_CHARS)}`;
  }

  if (previousAnalyses) {
    prompt += `\n\n## Previous Task Suggestions This Month (avoid repeating these verbatim)\n${previousAnalyses}`;
  }

  prompt += recommendationInstructionsFromContext(recommendationContext, { allowInventedTravelActivities: true });

  prompt += `\n\n## Top Candidate Tasks (${openTaskCount} open total, ${taskJsonObjects.length} highest-ranked shown as JSON)\n`;
  if (taskJsonObjects.length > 0) {
    prompt += `Each task object follows the Amplenote task type schema. The "score" field reflects how long the task has been accumulating value — higher scores indicate tasks that have been waiting longer or are overdue. Tasks marked "important" or "urgent" deserve special consideration.\n\n`;
    prompt += taskJsonObjects.map(task => JSON.stringify(task)).join('\n');
  } else {
    prompt += 'No open tasks found.';
  }

  prompt += `

Your response must include two parts:

1. **goalsSummary**: A concise summary of the user's known goals for this quarter, month, and week. Write at least one sentence per time horizon that has content available (quarter, month, week). Maximum 5 sentences and ${MAX_GOALS_SUMMARY_CHARS} characters total. If a time horizon has no plan, note that briefly. This summary captures the essence of what the user is seeking to accomplish in the near term.

2. **tasks**: exactly ${requestedSuggestionCount} tasks that are especially well-aligned with those goals. **At least half of the tasks MUST be existing tasks chosen from the candidate list above** — include their exact "uuid" from the JSON objects. The remaining tasks should be your own invented suggestions inspired by the user's quarterly, monthly, and weekly goals and appropriate for ${dayName}. For each task provide:
   - A clear, actionable task title (for existing tasks, you may rephrase the content for clarity)
   - A 2-3 sentence explanation of why this task deserves attention today, referencing specific goals and the day of the week
   - A rating from 1-10 for how relevant and impactful this task is right now
   - "uuid": the exact UUID string from the candidate list if this is an existing task, or null if this is a new suggestion

Return ONLY valid JSON in this exact format (no markdown fences):
{"goalsSummary":"Summary of quarter/month/week goals...","tasks":[{"title":"Task title","explanation":"Why this task matters today...","rating":8,"uuid":"existing-task-uuid-or-null"}]}`;

  return prompt;
}

// ---------------------------------------------------------------------------
// [Claude] Task: format note content with goals summary preceding the task list
// [OpenAI GPT-5.6 Sol] Task: remove Goal Coach LLM attribution so the widget avoids unnecessary scrolling
function _formatTasksForNote(batchHeading, goalsSummary, reserveTasks, tasks) {
  let content = `## ${batchHeading}\n\n`;
  if (goalsSummary) {
    content += `**Your goals this quarter/month/week:**\n${goalsSummary}\n\n`;
  }
  tasks.forEach((task, index) => {
    content += `### ${index + 1}. ${task.title} (Rating: ${task.rating}/10)\n`;
    if (task.uuid) {
      content += `<!-- task:${task.uuid} -->\n`;
    }
    if (task.suggestionId) {
      content += `<!-- suggestion:${task.suggestionId} -->\n`;
    }
    if (task.ideaId && task.projectUuid && !task.uuid) {
      content += `<!-- idea:${ task.ideaId } project:${ task.projectUuid } -->\n`;
    }
    if (task.preserveThroughTomorrow) {
      content += "<!-- dream-preserve:through-tomorrow -->\n";
    }
    if (task.completedAt) {
      content += `<!-- dream-completed-at:${task.completedAt} -->\n`;
    }
    if (task.removedAt) {
      content += `<!-- dream-removed-at:${task.removedAt} -->\n`;
    }
    content += `${task.explanation}\n\n`;
  });
  content += '---\n\n';
  if (reserveTasks?.length) {
    const payload = reserveTasks.map(task => ({ explanation: task.explanation, ideaId: task.ideaId || null,
      isExisting: task.isExisting !== false && !task.ideaId, projectUuid: task.projectUuid || null, rating: task.rating,
      suggestionId: task.suggestionId || null, title: task.title, uuid: task.uuid || null }));
    content += `<!-- suggestion-reserves:${ JSON.stringify(payload) } -->\n`;
  }
  return content;
}
