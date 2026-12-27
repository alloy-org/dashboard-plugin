// The day-project selection, Jev and generative ranking, hour placement, and the project-note suggestion log.
import { dayProjectGroups, deadlineWithinComingWeek } from "dashboard/suggestions/day-project-candidates";
import QuarterProject from "quarter-project";
import DecisionsResponse from "providers/decisions-response";
import { generativeRankPrompt, rankedTasksFromCandidateIds, rankedTasksFromRatings, rankedTasksFromResponse,
  suggestionQuestions } from "dashboard/suggestions/suggestion-task-rank";
import { activitiesClearOfObligations, firstOpenSuggestionStart, goalCoachTaskPool, refillRejectedSuggestion, slotRankedTasks,
  suggestionHourAvailability, tasksNotRecentlySuggested } from "dashboard/suggestions/suggestion-task-slots";

const TUESDAY = new Date(2026, 9, 6, 15, 0, 0);

// ----------------------------------------------------------------------------------------------
// @desc A live project plus the tasks the quarterly project note already stored for it.
// @param {object} project - Fields that differ from a Tuesday Focus project.
// @param {Array<object>} [records] - Stored task records.
// @returns {object} { projects, storedRecords }, each holding one QuarterProject; the live one carries day evidence.
function projectsWithTasks(project = {}, records) {
  const base = new QuarterProject({ summary: "Automate GitClear enterprise pipeline", uuid: "project-1", blocksPerWeek: 1,
    paceEm: "oneSubstantialBlock", preferredWeekdays: ["tuesday"], priorityEm: "quarterFocus", ...project });
  base.setProgressEvidence(TUESDAY);
  const stored = new QuarterProject({ summary: base.summary, uuid: base.uuid,
    relatedTaskRecords: records || [{ matchScore: 8.6, taskText: "Sign up for GrokBot", taskUuid: "task-1" }],
    taskSuggestions: project.taskSuggestions || [] });
  return { projects: [base], storedRecords: [stored] };
}

describe("day project candidates", () => {
  // ----------------------------------------------------------------------------------------------
  // @desc A weekday affinity and a Focus priority both belong in the rationale, with the stored task nested under it.
  it("includes a project scheduled for today and describes why", () => {
    const { projects, storedRecords } = projectsWithTasks();
    const [group] = dayProjectGroups({ now: TUESDAY, projects, storedRecords });
    expect(group.summary).toBe("Automate GitClear enterprise pipeline");
    expect(group.rationale).toContain("This project is scheduled for Tuesdays and today is Tuesday.");
    expect(group.rationale).toContain("The user picked this as a 'Focus' emphasis for the current quarter.");
    expect(group.emphasizedWeekday).toBe("Tuesday");
    expect(group.taskCandidates).toEqual([expect.objectContaining({ minutesSinceRecommended: null, score: 8.6,
      text: "Sign up for GrokBot", uuid: "task-1" })]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Current project-note tasks compete with saved tasks, and Important survives the limit and ranking state.
  it("includes current Important tasks even before background association", () => {
    const records = Array.from({ length: 8 }, (_, index) => ({ matchScore: 10, taskText: `Stored ${ index }`,
      taskUuid: `stored-${ index }` }));
    const context = projectsWithTasks({ primaryNoteUuid: "project-note" }, records);
    const openTasks = [{ important: true, noteUuid: "project-note", taskText: "Ship the fix", taskUuid: "important" },
      { completedAt: 123, noteUuid: "project-note", taskText: "Finished", taskUuid: "finished" },
      { noteUuid: "project-note", scheduledOnTarget: true, taskText: "Scheduled", taskUuid: "scheduled" }];
    const [group] = dayProjectGroups({ now: TUESDAY, openTasks, ...context });
    expect(group.taskCandidates).toHaveLength(8);
    expect(group.taskCandidates[0]).toMatchObject({ important: true, text: "Ship the fix", uuid: "important" });
    expect(group.taskCandidates.some(task => ["finished", "scheduled"].includes(task.uuid))).toBe(false);
    const { listed, questions, state } = suggestionQuestions([group]);
    expect(state.projects[group.summary].taskCandidates[0].userPriority).toBe('[User deemed "Important"]');
    expect(JSON.stringify(questions.task_1)).toContain("explicit user priority");
    expect(generativeRankPrompt(state)).toContain("strong relevance evidence");
    const ranked = rankedTasksFromResponse(listed, new DecisionsResponse({ answers: { task_1: { score: 9, type: "score" },
      task_2: { score: 7, type: "score" } }, providerEm: "jev" }));
    expect(slotRankedTasks(ranked, {}).activities[0]).toMatchObject({ isExisting: true, taskUuid: "important" });
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Keep warm with no weekday still qualifies, and says how many of its tasks were finished this week.
  it("includes a cadence with no weekday and reports this week's completions", () => {
    const { projects, storedRecords } = projectsWithTasks({ paceEm: "oneSubstantialBlock", preferredWeekdays: [],
      priorityEm: "stayWarm", summary: "Bolster iPad Differentiation" });
    const [group] = dayProjectGroups({ now: TUESDAY, projects, storedRecords });
    expect(group.rationale).toContain("User chose to work on this once per week without a day of week specified.");
    expect(group.emphasizedWeekday).toBeNull();
    expect(group.rationale).toContain("They have finished zero tasks from this project so far this week.");
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A deadline inside the coming week qualifies even when today is not one of the project's weekdays.
  it("includes a project whose deadline is in the coming week and skips one pinned to another day", () => {
    const due = projectsWithTasks({ deadlineOn: "2026-10-08", preferredWeekdays: ["wednesday"], uuid: "due" });
    const later = projectsWithTasks({ deadlineOn: "2026-11-01", preferredWeekdays: ["wednesday"], summary: "Later",
      uuid: "later" });
    const groups = dayProjectGroups({ now: TUESDAY, projects: [...due.projects, ...later.projects],
      storedRecords: [...due.storedRecords, ...later.storedRecords] });
    expect(groups.map(group => group.projectUuid)).toEqual(["due"]);
    expect(groups[0].rationale).toContain("within the coming week");
    expect(deadlineWithinComingWeek("2026-10-13", TUESDAY)).toBe(true);
    expect(deadlineWithinComingWeek("2026-10-14", TUESDAY)).toBe(false);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc minutesSinceRecommended is how long ago the project note says the task was shown.
  it("reports how long ago a stored task was suggested", () => {
    const suggestedAt = new Date(TUESDAY.getTime() - 90 * 60 * 1000).toISOString();
    const { projects, storedRecords } = projectsWithTasks({ taskSuggestions: [{ suggestedAt, taskUuid: "task-1" }] });
    const [group] = dayProjectGroups({ now: TUESDAY, projects, storedRecords });
    expect(group.taskCandidates[0].minutesSinceRecommended).toBe(90);
  });
});

describe("suggestion ranking", () => {
  const groups = dayProjectGroups({ now: TUESDAY, ...projectsWithTasks() });

  // ----------------------------------------------------------------------------------------------
  // @desc The state Jev sees nests each task under its project rationale.
  it("nests task candidates under the project rationale", () => {
    const { state } = suggestionQuestions(groups);
    expect(state.projects["Automate GitClear enterprise pipeline"].taskCandidates[0]).toEqual({ candidateId: "task:task-1",
      kind: "existing task", minutesSinceRecommended: null, score: 8.6, text: "Sign up for GrokBot" });
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Jev's zero-indexed score becomes a 1–10 rating.
  it("orders Jev score answers from highest to lowest", () => {
    const { listed } = suggestionQuestions(groups);
    const ranked = rankedTasksFromResponse(listed, new DecisionsResponse({ answers: { task_1: { score: 7.6, type: "score" } },
      providerEm: "jev" }));
    expect(ranked[0]).toEqual(expect.objectContaining({ emphasizedWeekday: "Tuesday", rating: 8.6, taskUuid: "task-1" }));
    expect(slotRankedTasks(ranked).activities[0].emphasizedWeekday).toBe("Tuesday");
  });

  // ----------------------------------------------------------------------------------------------
  // @desc The generative model is asked for a stack-ranked candidate ID list, and that order is kept; a bare task UUID
  //   from an older reply still names its task.
  it("keeps the generative model's stack rank and drops unknown candidates", () => {
    const { listed, state } = suggestionQuestions(groups);
    expect(generativeRankPrompt(state)).toContain('"rankedCandidateIds"');
    const second = { ...listed[0], candidate: { ...listed[0].candidate, candidateId: "task:task-2", text: "Second",
      uuid: "task-2" } };
    const ranked = rankedTasksFromCandidateIds([listed[0], second], ["task:task-2", "missing", "task-1"]);
    expect(ranked.map(task => task.taskUuid)).toEqual(["task-2", "task-1"]);
    expect(ranked[0].rating).toBeGreaterThan(ranked[1].rating);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A task matching several projects is asked about and slotted once, so the day offers it in only one hour.
  it("lists and slots a task shared by several projects once", () => {
    const sharedGroups = ["project-1", "project-2", "project-3"].map((uuid, index) => ({ ...groups[0], projectUuid: uuid,
      summary: `Project ${ index + 1 }` }));
    const { listed, questions } = suggestionQuestions(sharedGroups);
    expect(listed).toHaveLength(1);
    expect(Object.keys(questions)).toEqual(["task_1"]);
    const ranked = rankedTasksFromResponse(listed, new DecisionsResponse({ answers: { task_1: { score: 7.6, type: "score" } },
      providerEm: "jev" }));
    const slottedTaskUuids = slotRankedTasks(ranked).activities.map(activity => activity.taskUuid);
    expect(slottedTaskUuids).toEqual(["task-1"]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A ranking stored while a shared task was listed once per project rebuilds with that task only once.
  it("ignores repeated ratings of one candidate in a stored ranking", () => {
    const { listed } = suggestionQuestions(groups);
    const ranked = rankedTasksFromRatings(listed, [["task:task-1", 9], ["task:task-1", 9], ["task:task-1", 8]]);
    expect(ranked.map(task => task.taskUuid)).toEqual(["task-1"]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Goal Coach will not repeat a suggestion from the past three days.
  it("drops tasks suggested within the past three days", () => {
    const fresh = { minutesSinceRecommended: null, taskUuid: "new" };
    const recent = { minutesSinceRecommended: 60, taskUuid: "recent" };
    const old = { minutesSinceRecommended: 3 * 24 * 60, taskUuid: "old" };
    expect(tasksNotRecentlySuggested([fresh, recent, old]).map(task => task.taskUuid)).toEqual(["new", "old"]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc When too few candidates are fresh to fill Goal Coach's cards, the least recently suggested fill in after them.
  it("fills Goal Coach's cards with the least recently suggested tasks when too few are fresh", () => {
    const fresh = { minutesSinceRecommended: null, taskUuid: "new" };
    const hourAgo = { minutesSinceRecommended: 60, taskUuid: "hour-ago" };
    const dayAgo = { minutesSinceRecommended: 24 * 60, taskUuid: "day-ago" };
    expect(goalCoachTaskPool([hourAgo, fresh, dayAgo]).map(task => task.taskUuid)).toEqual(["new", "day-ago", "hour-ago"]);
    const secondFresh = { minutesSinceRecommended: null, taskUuid: "also-new" };
    expect(goalCoachTaskPool([hourAgo, fresh, secondFresh]).map(task => task.taskUuid)).toEqual(["new", "also-new"]);
  });
});

describe("suggestion slots", () => {
  const longTask = { durationMinutes: 90, rationale: "First", taskText: "Long", taskUuid: "long" };
  const nextTask = { durationMinutes: 30, rationale: "Second", taskText: "Next", taskUuid: "next" };
  const spare = { durationMinutes: 30, rationale: "Third", taskText: "Spare", taskUuid: "spare" };

  // ----------------------------------------------------------------------------------------------
  // @desc An hour within 30 minutes of an obligation is skipped, and a task's duration pushes the next hour out.
  it("skips occupied hours and honors the placed task's duration", () => {
    const { activities } = slotRankedTasks([longTask, nextTask], { obligations: [{ durationMinutes: 30, startMinutes: 9 * 60 }] });
    expect(activities.map(activity => activity.startTime)).toEqual(["10:00", "12:00"]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Rejecting a placed task offers the next ranked task in the freed hour.
  it("fills a rejected slot with the next highest task", () => {
    const refill = refillRejectedSuggestion({ activities: [], obligations: [{ durationMinutes: 30, startMinutes: 9 * 60 }],
      preferredStartMinutes: 10 * 60, reserveTasks: [spare] });
    expect(refill.placed.taskUuid).toBe("spare");
    expect(refill.placed.startTime).toBe("10:00");
    expect(refill.reserveTasks).toEqual([]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Late in the day, a dismissed morning hour is not refilled in place: the replacement takes the next hour
  //   after now instead.
  it("passes over a preferred start that has already passed today", () => {
    const refill = refillRejectedSuggestion({ activities: [], nowMinutes: 15 * 60 + 10, obligations: [],
      preferredStartMinutes: 10 * 60, reserveTasks: [spare] });
    expect(refill.placed.startTime).toBe("16:00");
  });

  // ----------------------------------------------------------------------------------------------
  // @desc With no hour left before the end of the working day, a dismissed morning hour stays empty.
  it("places nothing when the only open start is a preferred start that has passed", () => {
    const refill = refillRejectedSuggestion({ activities: [], nowMinutes: 17 * 60 + 10, obligations: [],
      preferredStartMinutes: 10 * 60, reserveTasks: [spare] });
    expect(refill.placed).toBeNull();
    expect(refill.reserveTasks).toEqual([spare]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A suggestion under a newly scheduled event moves to the next free hour; one clear of it keeps its time.
  it("moves a suggestion that overlaps an obligation and leaves the others in place", () => {
    const covered = { durationMinutes: 60, startMinutes: 9 * 60, startTime: "09:00", title: "Covered" };
    const clear = { durationMinutes: 30, startMinutes: 14 * 60, startTime: "14:00", title: "Clear" };
    const meeting = { durationMinutes: 60, startMinutes: 9 * 60 + 30 };
    const placement = activitiesClearOfObligations([covered, clear], { obligations: [meeting] });
    expect(placement.activities.map(activity => [activity.title, activity.startTime])).toEqual([["Covered", "11:00"],
      ["Clear", "14:00"]]);
    expect(placement).toMatchObject({ droppedCount: 0, movedCount: 1 });
  });

  // ----------------------------------------------------------------------------------------------
  // @desc With the rest of the working day taken, an overlapping suggestion is dropped rather than left on the event.
  it("drops an overlapping suggestion when no free hour remains", () => {
    const covered = { durationMinutes: 60, startMinutes: 16 * 60, startTime: "16:00", title: "Covered" };
    const lateMeeting = { durationMinutes: 120, startMinutes: 16 * 60 };
    const placement = activitiesClearOfObligations([covered], { nowMinutes: 15 * 60 + 30, obligations: [lateMeeting] });
    expect(placement.activities).toEqual([]);
    expect(placement.droppedCount).toBe(1);
  });
});

describe("suggestion hour availability", () => {
  // ----------------------------------------------------------------------------------------------
  // @desc Today after 16:00 leaves only 17:00 as a candidate, and a cached morning suggestion is reported on a
  //   closed hour. A task obligation with no duration is logged as an assumed half hour.
  it("closes hours before now and names the obligation that blocks the one hour left", () => {
    const availability = suggestionHourAvailability({
      activities: [{ durationMinutes: 30, startMinutes: 9 * 60, startTime: "09:00" }],
      nowMinutes: 16 * 60 + 19,
      obligations: [{ source: "task", startMinutes: 17 * 60, title: "Standup" }],
    });
    expect(availability.earliestStart).toBe("17:00");
    expect(availability.openHours).toEqual([]);
    expect(availability.occupied).toEqual(["17:00-17:30 (task, duration assumed) Standup"]);
    expect(availability.placedOnClosedHour).toEqual([{ reason: "beforeNow", startTime: "09:00" }]);
    expect(availability.eventObligationCount).toBe(0);
    expect(availability.taskObligationCount).toBe(1);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc A future day starts at 09:00. A one-hour event also closes the following hour, because placement
  //   keeps 30 minutes of space after an obligation.
  it("keeps a future day open except the hours an event and its buffer close", () => {
    const availability = suggestionHourAvailability({ nowMinutes: null,
      obligations: [{ durationMinutes: 60, source: "event", startMinutes: 10 * 60, title: "Planning" }] });
    expect(availability.earliestStart).toBe("09:00");
    expect(availability.openHours).toEqual(["09:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"]);
    expect(availability.closedHours.filter(entry => entry.reason === "occupied").map(entry => entry.hour))
      .toEqual(["10:00", "11:00"]);
    expect(availability.eventObligationCount).toBe(1);
    expect(availability.isCrowdedDay).toBe(false);
    expect(availability.largestFreeBlock).toEqual({ end: "18:00", minutes: 420, start: "11:00" });
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Three events spaced so every on-the-hour start sits within 30 minutes of one would close the whole day; as a
  //   crowded day it offers the half hours beside them instead, and suggestions are placed there.
  it("offers half-hour starts with no buffer on a day with three or more obligations", () => {
    const obligations = [{ durationMinutes: 150, source: "event", startMinutes: 9 * 60 + 30, title: "Morning block" },
      { durationMinutes: 150, source: "event", startMinutes: 12 * 60 + 30, title: "Midday block" },
      { durationMinutes: 150, source: "event", startMinutes: 15 * 60 + 30, title: "Afternoon block" }];
    const availability = suggestionHourAvailability({ nowMinutes: null, obligations });
    expect(availability.isCrowdedDay).toBe(true);
    expect(availability.openHours).toEqual(["09:00", "12:00", "15:00"]);
    expect(availability.largestFreeBlock).toEqual({ end: "09:30", minutes: 30, start: "09:00" });
    const { activities, reserveTasks } = slotRankedTasks([nextTaskOf("a"), nextTaskOf("b"), nextTaskOf("c"), nextTaskOf("d")],
      { obligations });
    expect(activities.map(activity => activity.startTime)).toEqual(["09:00", "12:00", "15:00"]);
    expect(reserveTasks.map(task => task.taskUuid)).toEqual(["d"]);
    expect(firstOpenSuggestionStart({ activities, obligations })).toBeNull();
  });
});

// ----------------------------------------------------------------------------------------------
// @desc A half-hour ranked task with the given UUID.
// @param {string} taskUuid - The task's UUID, also used as its text.
// @returns {object}
function nextTaskOf(taskUuid) {
  return { durationMinutes: 30, rationale: "Fits", taskText: taskUuid, taskUuid };
}

describe("project suggestion log", () => {
  // ----------------------------------------------------------------------------------------------
  // @desc A legacy log heading is read back from a section, and rewriting the section drops it.
  it("reads legacy log headings and drops them when the section is rewritten", () => {
    const markdown = new QuarterProject({ summary: "Launch", uuid: "project-1" }).toStoreSection()
      + "\n### task-1 suggested\n- task-1 — 2026-10-06T15:00:00.000Z\n- task-1 — 2026-10-06T18:00:00.000Z\n";
    const legacy = QuarterProject.fromStoreSection(markdown);
    expect(legacy.taskSuggestions).toEqual([{ suggestedAt: "2026-10-06T15:00:00.000Z", taskUuid: "task-1" },
      { suggestedAt: "2026-10-06T18:00:00.000Z", taskUuid: "task-1" }]);
    expect(legacy.toStoreSection()).not.toContain("### task-1 suggested");
  });
});
