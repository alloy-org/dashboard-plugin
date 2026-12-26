// Tests for Suggested Actions: the tag catalog, tag-fit ratings and their hierarchy adjustment, candidate notes, the
// attention heuristics and widget placement, and a load that rates notes and stores what it learned.
import { jest } from "@jest/globals";
import DecisionsResponse from "providers/decisions-response";
import { DecisionsEndpoint } from "providers/decisions-endpoint";
import { shouldShowSuggestedActions, suggestionScore, suggestionsByScore,
  widgetScoreFromSuggestions } from "dashboard/suggested-actions/suggested-actions-score";
import { componentsWithSuggestedActions, rowStartIndexesFromComponents,
  widgetIdsKeepingSuggestedActions } from "dashboard/suggested-actions/suggested-actions-placement";
import { LAYOUT_PROFILES, WIDGET_REGISTRY } from "dashboard/layout-profiles";
import { applySuggestedTags, CHANGED_NOTES_ONLY_SUGGESTION_COUNT, CONFIDENT_SUGGESTION_LIMIT, displayExcerptFromContent, loadTagSuggestions, noteExcerptFromContent, openingMarkdownFromContent,
  openTaskCountFromContent, readStoredTagSuggestions, recordSuggestionsSeen } from "dashboard/suggested-actions/suggested-actions-service";
import { catalogTagsWithRecommendedTags, GENERALLY_RECOMMENDED_TAGS,
  RECOMMENDED_TAGS_CATALOG_LIMIT } from "dashboard/suggested-actions/recommended-tags";
import { noteContentFromSuggestedActionsState, SUGGESTED_ACTIONS_NOTE_NAME, suggestedActionsStateFromContent } from "dashboard/suggested-actions/suggested-actions-store";
import { lineageFromTag, tagCatalogFromNoteHandles } from "dashboard/suggested-actions/tag-catalog";
import { hierarchyAdjustedRatings, recommendationsForTaggedState, recommendedTagsFromRatings, tagFitRatingFromResponse,
  tagFitRequests } from "dashboard/suggested-actions/tag-fit-rating";
import { CANDIDATE_REASON, carriesFilingTag, findTagNoteCandidates, isEffectivelyUntagged, isRecentlyCreated,
  latestCreatedNoteUuid } from "dashboard/suggested-actions/tag-note-candidates";

const NOW = new Date("2026-12-23T12:00:00Z");
const DAY_MILLISECONDS = 86400000;

// ----------------------------------------------------------------------------------------------
// @desc An ISO timestamp some days before NOW.
// @param {number} days - Days before NOW.
// @returns {string} The timestamp.
function daysAgo(days) {
  return new Date(NOW.getTime() - days * DAY_MILLISECONDS).toISOString();
}

// ----------------------------------------------------------------------------------------------
// @desc A mock app holding notes in memory: findNote, createNote, getNoteContent, replaceNoteContent, and addNoteTag
//   act on the same notes, so the Suggested Actions data note round-trips.
// @param {Array<object>} notes - { content, created, name, tags, updated, uuid }.
// @param {object} [methods] - Extra or replacement app methods.
// @returns {object} The app, with its notes map as `notes`.
function memoryApp(notes = [], methods = {}) {
  const notesByUuid = new Map(notes.map(note => [note.uuid, { tags: [], ...note }]));
  let createdCount = 0;
  return {
    addNoteTag: jest.fn(async ({ uuid }, tag) => {
      notesByUuid.get(uuid).tags.push(tag);
      return true;
    }),
    createNote: jest.fn(async (name, tags) => {
      createdCount += 1;
      const uuid = `created-${ createdCount }`;
      notesByUuid.set(uuid, { content: "", name, tags: [...tags], uuid });
      return uuid;
    }),
    filterNotes: jest.fn(async () => []),
    findNote: jest.fn(async ({ name, uuid }) => {
      if (uuid) return notesByUuid.get(uuid) || null;
      return [...notesByUuid.values()].find(note => note.name === name) || null;
    }),
    getNoteContent: jest.fn(async ({ uuid }) => notesByUuid.get(uuid)?.content ?? ""),
    notes: notesByUuid,
    replaceNoteContent: jest.fn(async ({ uuid }, content) => {
      notesByUuid.get(uuid).content = content;
      return true;
    }),
    ...methods,
  };
}

// ----------------------------------------------------------------------------------------------
// @desc A memory app whose Suggested Actions data note holds a fresh catalog and the given pending suggestions, with a
//   note for each.
// @param {Array<object>} entries - { rating, tags = [], uuid }: each note's best tag rating and the tags it has; a
//   second recommendation rated 80 follows a best tag rated 90 or more.
// @param {object} [options] - { lastAnalyzedAt = null }: the stored time of the last completed analysis.
// @returns {object} The app.
function appWithPendingSuggestions(entries, { lastAnalyzedAt = null } = {}) {
  const ratedAt = NOW.toISOString();
  const tagSuggestions = Object.fromEntries(entries.map(({ rating, uuid }) => [uuid, { noteName: uuid, ratedAt,
    recommendations: rating >= 90 ? [{ rating, tag: "work" }, { rating: 80, tag: "health" }] : [{ rating, tag: "work" }],
    status: "pending" }]));
  const state = { lastAnalyzedAt, tagCatalog: { builtAt: ratedAt, tags: [{ exampleNoteNames: [], noteCount: 2, text: "work" }] },
    tagSuggestions, version: 1 };
  const notes = entries.map(({ tags = [], uuid }) => ({ name: uuid, tags, updated: ratedAt, uuid }));
  return memoryApp([...notes, { content: noteContentFromSuggestedActionsState(state), name: SUGGESTED_ACTIONS_NOTE_NAME, uuid: "data" }]);
}

describe("tag catalog", () => {
  it("counts each tag and its ancestors over the past 90 days, keeping five recent note names", () => {
    const handles = [
      ...Array.from({ length: 7 }, (_unused, index) => ({ name: `Launch ${ index }`, tags: ["work/acme"], updated: daysAgo(index + 1) })),
      { name: "Groceries", tags: ["home"], updated: daysAgo(2) },
      { name: "Old", tags: ["ancient"], updated: daysAgo(120) },
      { name: "Today", tags: ["daily-jots"], updated: daysAgo(0) },
      { name: "Dashboard data", tags: ["plugins/dashboard", "work"], updated: daysAgo(0) },
    ];
    const catalog = tagCatalogFromNoteHandles(handles, { now: NOW });
    expect(catalog.map(entry => entry.text)).toEqual(["work", "work/acme", "home"]);
    expect(catalog[1].noteCount).toBe(7);
    expect(catalog[1].exampleNoteNames).toEqual(["Launch 0", "Launch 1", "Launch 2", "Launch 3", "Launch 4"]);
  });

  it("lists a tag's lineage broadest first", () => {
    expect(lineageFromTag("work/acme/launch")).toEqual(["work", "work/acme", "work/acme/launch"]);
  });
});

describe("tag-fit rating", () => {
  it("lowers a parent by two points for each child that outscored it", () => {
    const adjusted = hierarchyAdjustedRatings([{ rating: 92, tag: "work" }, { rating: 95, tag: "work/acme" },
      { rating: 94, tag: "work/beta" }, { rating: 80, tag: "work/gamma" }]);
    expect(adjusted.find(entry => entry.tag === "work").adjustedRating).toBe(88);
    expect(adjusted.find(entry => entry.tag === "work/acme").adjustedRating).toBe(95);
  });

  it("offers the best tag plus up to three more rated 90 or above, never a parent beside its child", () => {
    const recommendations = recommendedTagsFromRatings([{ rating: 97, tag: "work" }, { rating: 96, tag: "work/acme" },
      { rating: 93, tag: "health" }, { rating: 91, tag: "reading" }, { rating: 90, tag: "travel" }, { rating: 85, tag: "home" }]);
    expect(recommendations).toEqual([{ modelRating: 96, rating: 96, tag: "work/acme" }, { modelRating: 93, rating: 93, tag: "health" },
      { modelRating: 91, rating: 91, tag: "reading" }, { modelRating: 90, rating: 90, tag: "travel" }]);
  });

  it("keeps the model's own rating beside the adjusted one, and marks a tag that does not exist yet", () => {
    const recommendations = recommendedTagsFromRatings([{ rating: 80, tag: "music" }, { rating: 85, tag: "music/jazz" },
      { isNewTag: true, rating: 92, tag: "recipes" }]);
    expect(recommendations).toEqual([{ isNewTag: true, modelRating: 92, rating: 92, tag: "recipes" }]);
    const parentOnly = recommendedTagsFromRatings([{ rating: 80, tag: "music" }, { rating: 85, tag: "music/jazz" }]);
    expect(hierarchyAdjustedRatings([{ rating: 80, tag: "music" }, { rating: 85, tag: "music/jazz" }])[0].adjustedRating).toBe(78);
    expect(parentOnly[0]).toEqual({ modelRating: 85, rating: 85, tag: "music/jazz" });
  });

  it("describes a recommended tag the user does not have yet instead of listing its notes", () => {
    const catalogTags = [{ description: "Recipes for foodies.", exampleNoteNames: [], isNewTag: true, noteCount: 0, text: "recipes" }];
    const [request] = tagFitRequests({ catalogTags, note: { excerpt: "", name: "Soup", tags: [] } });
    expect(request.questions.tag_0.instructions).toContain("Recipes for foodies.");
    expect(request.questions.tag_0.instructions).not.toContain("recently updated");
  });

  it("offers a tagged note only Confident tags it already has, and orders every note's tags by relevance", () => {
    const recommendations = [{ rating: 72, tag: "home" }, { isNewTag: true, rating: 96, tag: "recipes" }, { rating: 91, tag: "cooking" },
      { rating: 94, tag: "food" }];
    const taggedTags = recommendationsForTaggedState(recommendations, true).map(({ tag }) => tag);
    expect(taggedTags).toEqual(["food", "cooking"]);
    const untaggedTags = recommendationsForTaggedState(recommendations, false).map(({ tag }) => tag);
    expect(untaggedTags).toEqual(["recipes", "food", "cooking", "home"]);
  });

  it("counts a note filed only under daily-jots as not yet filed", () => {
    expect(carriesFilingTag([])).toBe(false);
    expect(carriesFilingTag(["daily-jots"])).toBe(false);
    expect(carriesFilingTag(["daily-jots", "work"])).toBe(true);
  });

  it("offers nothing when the best tag rates below 50", () => {
    expect(recommendedTagsFromRatings([{ rating: 40, tag: "work" }])).toEqual([]);
  });

  it("reads a probability-weighted rating, a step rating, and a fast-model rating", () => {
    const probabilities = [0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5];
    const decisionResponse = new DecisionsResponse({ answers: { tag_0: { probabilities, score: 10, type: "score" },
      tag_1: { score: 7, type: "score" } }, providerEm: "jev" });
    expect(tagFitRatingFromResponse(decisionResponse, "tag_0")).toBe(95);
    expect(tagFitRatingFromResponse(decisionResponse, "tag_1")).toBe(80);
    const generativeResponse = new DecisionsResponse({ answers: { tag_0: { score: 8, type: "score" } }, providerEm: "generative" });
    expect(tagFitRatingFromResponse(generativeResponse, "tag_0")).toBe(90);
  });

  it("leaves out tags the note carries and their ancestors, and batches the rest", () => {
    const catalogTags = ["work", "work/acme", "work/acme/launch", "home", "health"].map(text => ({ exampleNoteNames: [], noteCount: 1, text }));
    const requests = tagFitRequests({ batchSize: 2, catalogTags, note: { excerpt: "", name: "Plan", tags: ["work/acme"] } });
    const askedTags = requests.flatMap(request => [...request.tagsByQuestionName.values()]);
    expect(askedTags).toEqual(["work/acme/launch", "home", "health"]);
    expect(requests).toHaveLength(2);
  });
});

describe("generally recommended tags", () => {
  it("adds each recommended tag the catalog lacks under its name, an alternate name, or as an ancestor", () => {
    const catalogTags = ["biz", "me/journal", "recipes"].map(text => ({ exampleNoteNames: [], noteCount: 1, text }));
    const ratedTags = catalogTagsWithRecommendedTags(catalogTags);
    const addedTags = ratedTags.filter(entry => entry.isNewTag).map(entry => entry.text);
    expect(ratedTags.slice(0, 3)).toEqual(catalogTags);
    expect(addedTags).not.toEqual(expect.arrayContaining(["business"]));
    expect(addedTags).not.toContain("me");
    expect(addedTags).not.toContain("recipes");
    expect(addedTags).not.toContain("daily-jots");
    expect(addedTags).toHaveLength(GENERALLY_RECOMMENDED_TAGS.length - 3);
  });

  it("adds none once the catalog holds enough tags of the user's own", () => {
    const catalogTags = Array.from({ length: RECOMMENDED_TAGS_CATALOG_LIMIT }, (_unused, index) => ({ exampleNoteNames: [],
      noteCount: 1, text: `tag-${ index }` }));
    expect(catalogTagsWithRecommendedTags(catalogTags)).toBe(catalogTags);
  });
});

describe("candidate notes", () => {
  it("treats a note with only daily-jots as untagged unless it is the most recent jot", () => {
    expect(isEffectivelyUntagged({ tags: ["daily-jots"], uuid: "older-jot" }, "latest-jot")).toBe(true);
    expect(isEffectivelyUntagged({ tags: ["daily-jots"], uuid: "latest-jot" }, "latest-jot")).toBe(false);
    expect(isEffectivelyUntagged({ tags: ["work"], uuid: "plan" }, "latest-jot")).toBe(false);
  });

  it("picks the most recently created note, or the first when no creation time is readable", () => {
    expect(latestCreatedNoteUuid([{ created: daysAgo(5), uuid: "older" }, { created: daysAgo(1), uuid: "newer" }])).toBe("newer");
    expect(latestCreatedNoteUuid([{ uuid: "first" }, { uuid: "second" }])).toBe("first");
    expect(latestCreatedNoteUuid([])).toBeNull();
  });

  it("never offers tags to the most recent daily-jots note, even when it is outside a task domain", async () => {
    const jotHandles = [{ changed: daysAgo(1), created: daysAgo(3), name: "Older jot", tags: ["daily-jots"], uuid: "older-jot" },
      { changed: daysAgo(1), created: daysAgo(1), name: "Latest jot", tags: ["daily-jots"], uuid: "latest-jot" }];
    const filterNotes = jest.fn(async options => {
      if (options.group === "taskLists") return jotHandles;
      if (options.tag === "daily-jots") return jotHandles;
      return [];
    });
    const app = memoryApp([], { filterNotes, getTaskDomains: jest.fn(async () => [{ notes: [], uuid: "domain" }]) });
    const candidates = await findTagNoteCandidates(app, { now: NOW });
    const candidateUuids = candidates.map(candidate => candidate.noteHandle.uuid);
    expect(candidateUuids).toEqual(["older-jot"]);
  });

  it("finds untagged, out-of-domain, and frequently opened notes", async () => {
    const taskHandles = [{ changed: daysAgo(3), name: "Outside", tags: ["errands"], uuid: "outside" },
      { changed: daysAgo(3), name: "Auto-tagged", tags: ["todo"], uuid: "auto" },
      { changed: daysAgo(3), created: daysAgo(2), name: "Untagged task", tags: [], uuid: "untagged-task" }];
    const filterNotes = jest.fn(async (options, sortOrder) => {
      if (options.group === "taskLists") return taskHandles;
      if (options.group === "untagged") return [taskHandles[2], { created: daysAgo(4), name: "Long", tags: [], uuid: "long" },
        { created: daysAgo(4), name: "Short", tags: [], uuid: "short" }];
      if (sortOrder === "opened") return [{ name: "Favorite", tags: [], uuid: "favorite" }, { name: "Tagged once", tags: ["one"], uuid: "tagged-once" }];
      return [];
    });
    const app = memoryApp([{ content: "x".repeat(250), uuid: "long" }, { content: "brief", uuid: "short" }], { filterNotes,
      getNoteOpenCounts: jest.fn(async ({ uuid }) => ({ quarter: uuid === "favorite" ? 63 : 70 })),
      getTaskDomains: jest.fn(async () => [{ notes: [{ uuid: "untagged-task" }], uuid: "domain" }]) });
    const candidates = await findTagNoteCandidates(app, { now: NOW });
    const reasonsByUuid = Object.fromEntries(candidates.map(candidate => [candidate.noteHandle.uuid, candidate.reasons]));
    expect(reasonsByUuid).toEqual({ favorite: [CANDIDATE_REASON.frequentlyOpened], long: [CANDIDATE_REASON.untagged],
      outside: [CANDIDATE_REASON.outsideTaskDomain], "untagged-task": [CANDIDATE_REASON.untagged] });
    expect(candidates.find(candidate => candidate.noteHandle.uuid === "favorite").openCount).toBe(63);
  });

  it("measures an untagged note by the text a reader sees, passing over a jot whose content is all hidden", async () => {
    const hiddenJotContent = `\\\n\n# Completed tasks<!-- {"omit":true} -->\n\n- [x] ${ "Finish the quarterly review ".repeat(12) }`
      + `<!-- {"uuid":"t1","completedAt":1797612468} -->\n\n[^1]: [stats]()\n\n    ![](https://images.amplenote.com/a/b.png)\n`;
    const filterNotes = jest.fn(async options => (options.group === "untagged"
      ? [{ created: daysAgo(4), name: "Hidden only", tags: [], uuid: "hidden" }, { created: daysAgo(4), name: "Written", tags: [], uuid: "written" }]
      : []));
    const app = memoryApp([{ content: hiddenJotContent, uuid: "hidden" }, { content: `# Ideas\n\n${ "A sentence worth keeping. ".repeat(10) }`,
      uuid: "written" }], { filterNotes });
    expect(hiddenJotContent.trim().length).toBeGreaterThan(200);
    const candidates = await findTagNoteCandidates(app, { now: NOW });
    expect(candidates.map(candidate => candidate.noteHandle.uuid)).toEqual(["written"]);
  });

  it("considers only notes changed after changedSince when asked, without reading the others", async () => {
    const filterNotes = jest.fn(async options => (options.group === "untagged"
      ? [{ created: daysAgo(9), name: "Stale", tags: [], updated: daysAgo(5), uuid: "stale" },
        { created: daysAgo(9), name: "Fresh", tags: [], updated: daysAgo(1), uuid: "fresh" }]
      : []));
    const content = "x".repeat(250);
    const app = memoryApp([{ content, uuid: "stale" }, { content, uuid: "fresh" }], { filterNotes });
    const candidates = await findTagNoteCandidates(app, { changedSince: daysAgo(2), now: NOW });
    expect(candidates.map(candidate => candidate.noteHandle.uuid)).toEqual(["fresh"]);
    expect(app.getNoteContent).not.toHaveBeenCalledWith({ uuid: "stale" });
  });
});

describe("note creation window", () => {
  it("counts a note created within 90 days, or at an unknown time, as recent", () => {
    expect(isRecentlyCreated({ created: daysAgo(89) }, NOW)).toBe(true);
    expect(isRecentlyCreated({ created: daysAgo(91) }, NOW)).toBe(false);
    expect(isRecentlyCreated({}, NOW)).toBe(true);
  });

  it("offers no note created more than 90 days ago, whatever made it a candidate", async () => {
    const taskHandles = [{ changed: daysAgo(3), created: daysAgo(200), name: "Old outside", tags: ["errands"], uuid: "old-outside" },
      { changed: daysAgo(3), created: daysAgo(30), name: "New outside", tags: ["errands"], uuid: "new-outside" }];
    const filterNotes = jest.fn(async (options, sortOrder) => {
      if (options.group === "taskLists") return taskHandles;
      if (sortOrder === "opened") return [{ created: daysAgo(400), name: "Old favorite", tags: [], uuid: "old-favorite" },
        { created: daysAgo(10), name: "New favorite", tags: [], uuid: "new-favorite" }];
      return [];
    });
    const app = memoryApp([], { filterNotes, getNoteOpenCounts: jest.fn(async () => ({ quarter: 80 })),
      getTaskDomains: jest.fn(async () => [{ notes: [], uuid: "domain" }]) });
    const candidates = await findTagNoteCandidates(app, { now: NOW });
    const candidateUuids = candidates.map(candidate => candidate.noteHandle.uuid).sort();
    expect(candidateUuids).toEqual(["new-favorite", "new-outside"]);
  });
});

describe("score and visibility", () => {
  const freshSuggestion = { noteUpdatedAt: NOW.toISOString(), recommendations: [{ rating: 90, tag: "work" }], seenCount: 0 };

  it("starts from the best rating, losing 10 per counted showing and 3 per day since the note was updated", () => {
    expect(suggestionScore(freshSuggestion, { now: NOW })).toBe(90);
    expect(suggestionScore({ ...freshSuggestion, seenCount: 2 }, { now: NOW })).toBe(70);
    expect(suggestionScore({ ...freshSuggestion, noteUpdatedAt: daysAgo(5) }, { now: NOW })).toBe(75);
    expect(suggestionScore({ ...freshSuggestion, noteUpdatedAt: daysAgo(40), seenCount: 3 }, { now: NOW })).toBe(0);
    expect(suggestionScore({ ...freshSuggestion, noteUpdatedAt: null }, { now: NOW })).toBe(90);
  });

  it("shows the widget when its three best suggestions add up to 100 or more", () => {
    const weakSuggestion = { ...freshSuggestion, noteUpdatedAt: daysAgo(20) };
    expect(widgetScoreFromSuggestions([freshSuggestion, weakSuggestion, weakSuggestion, weakSuggestion], { now: NOW })).toBe(150);
    expect(shouldShowSuggestedActions([freshSuggestion, weakSuggestion], { now: NOW })).toBe(true);
    expect(shouldShowSuggestedActions([freshSuggestion], { now: NOW })).toBe(false);
    expect(shouldShowSuggestedActions([{ ...freshSuggestion, seenCount: 5 }, { ...freshSuggestion, seenCount: 5 }], { now: NOW })).toBe(false);
    expect(shouldShowSuggestedActions([], { now: NOW })).toBe(false);
  });

  it("orders suggestions by score, so a seen suggestion falls below a fresh one", () => {
    const seenSuggestion = { ...freshSuggestion, noteUuid: "seen", recommendations: [{ rating: 95, tag: "work" }], seenCount: 2 };
    const ordered = suggestionsByScore([seenSuggestion, { ...freshSuggestion, noteUuid: "fresh" }], { now: NOW });
    expect(ordered.map(suggestion => suggestion.noteUuid)).toEqual(["fresh", "seen"]);
  });

  it("orders by confidence tier first, so a stale Confident suggestion stays above fresh less confident ones", () => {
    const staleConfident = { noteUpdatedAt: daysAgo(10), noteUuid: "stale-confident", recommendations: [{ rating: 95, tag: "work" }], seenCount: 1 };
    const freshProspective = { ...freshSuggestion, noteUuid: "fresh-prospective", recommendations: [{ rating: 85, tag: "work" }] };
    const freshMaybe = { ...freshSuggestion, noteUuid: "fresh-maybe", recommendations: [{ rating: 65, tag: "work" }] };
    const freshConfident = { ...freshSuggestion, noteUuid: "fresh-confident" };
    const ordered = suggestionsByScore([freshMaybe, freshProspective, staleConfident, freshConfident], { now: NOW });
    expect(ordered.map(suggestion => suggestion.noteUuid)).toEqual(["fresh-confident", "stale-confident", "fresh-prospective", "fresh-maybe"]);
  });

  it("leaves out a stored suggestion for a note created more than 90 days ago", async () => {
    const ratedAt = NOW.toISOString();
    const pending = { hasTasks: true, ratedAt, reasons: [CANDIDATE_REASON.untagged], recommendations: [{ rating: 95, tag: "work" }],
      status: "pending" };
    const storedState = { tagCatalog: null, tagSuggestions: { old: pending, recent: pending }, version: 1 };
    const app = memoryApp([{ content: noteContentFromSuggestedActionsState(storedState), name: SUGGESTED_ACTIONS_NOTE_NAME, uuid: "data" },
      { created: daysAgo(120), name: "Old", uuid: "old" }, { created: daysAgo(20), name: "Recent", uuid: "recent" }]);
    const suggestions = await readStoredTagSuggestions(app, { now: NOW });
    expect(suggestions.map(suggestion => suggestion.noteUuid)).toEqual(["recent"]);
  });

  it("reads a tagged note's stored suggestion without its new or Prospective tags", async () => {
    const ratedAt = new Date().toISOString();
    const pending = recommendations => ({ ratedAt, reasons: [CANDIDATE_REASON.frequentlyOpened], recommendations, status: "pending" });
    const storedState = { tagCatalog: null, version: 1, tagSuggestions: {
      tagged: pending([{ isNewTag: true, rating: 97, tag: "recipes" }, { rating: 92, tag: "cooking" }, { rating: 95, tag: "food" }]),
      taggedWeak: pending([{ rating: 85, tag: "cooking" }]),
      untagged: pending([{ rating: 80, tag: "cooking" }, { rating: 85, tag: "food" }]) } };
    const app = memoryApp([{ content: noteContentFromSuggestedActionsState(storedState), name: SUGGESTED_ACTIONS_NOTE_NAME, uuid: "data" },
      { name: "Soup", tags: ["home"], uuid: "tagged" }, { name: "Stew", tags: ["home"], uuid: "taggedWeak" },
      { name: "Bread", tags: [], uuid: "untagged" }]);
    const suggestions = await readStoredTagSuggestions(app);
    const tagsByNoteUuid = Object.fromEntries(suggestions.map(suggestion => [suggestion.noteUuid, suggestion.recommendations.map(({ tag }) => tag)]));
    expect(tagsByNoteUuid).toEqual({ tagged: ["food", "cooking"], untagged: ["food", "cooking"] });
  });

  it("counts a showing of each seen note's suggestion in one write", async () => {
    const ratedAt = new Date().toISOString();
    const storedState = { tagCatalog: null, tagSuggestions: { first: { ratedAt, recommendations: [], seenCount: 1 },
      second: { ratedAt, recommendations: [] } }, version: 1 };
    const app = memoryApp([{ content: noteContentFromSuggestedActionsState(storedState), name: SUGGESTED_ACTIONS_NOTE_NAME, uuid: "data" }]);
    const state = await recordSuggestionsSeen(app, ["first", "second", "missing"]);
    expect(state.tagSuggestions.first.seenCount).toBe(2);
    expect(state.tagSuggestions.second.seenCount).toBe(1);
    expect(state.tagSuggestions.missing).toBeUndefined();
    expect(app.replaceNoteContent).toHaveBeenCalledTimes(1);
  });
});

describe("placement", () => {
  // ----------------------------------------------------------------------------------------------
  // @desc Place the supplied widgets with their saved widths and report their order on the dashboard.
  // @param {string[]} widgetIds - The saved widget order.
  // @param {number[]} widths - Column counts in the same order.
  // @param {boolean|null} isShown - Whether Suggested Actions is visible on this load.
  // @returns {string[]} The visible widget ids.
  const placedIds = (widgetIds, widths, isShown = true) => {
    const components = widgetIds.map((widgetId, index) => ({ gridWidthSize: widths[index], widgetId }));
    const placedComponents = componentsWithSuggestedActions(components, isShown);
    return placedComponents.map(component => component.widgetId);
  };

  // ----------------------------------------------------------------------------------------------
  // @desc A full row remains the default when the saved layout omits the width or contains an unsupported value.
  it("shows the widget full width where the user put it when that starts a row, and leaves it out when hidden", () => {
    const widgetIds = ["planning", "agenda", "suggested-actions", "quotes"];
    expect(placedIds(widgetIds, [2, 2, 4, 2])).toEqual(widgetIds);
    expect(placedIds(widgetIds, [2, 2, 4, 2], false)).toEqual(["planning", "agenda", "quotes"]);
    expect(placedIds(widgetIds, [2, 2, 4, 2], null)).toEqual(["planning", "agenda", "quotes"]);
    expect(placedIds(["planning", "agenda"], [2, 2])).toEqual(["planning", "agenda"]);
    for (const gridWidthSize of [undefined, 1, 3]) {
      const placed = componentsWithSuggestedActions([{ gridWidthSize, widgetId: "suggested-actions" }], true);
      expect(placed[0]).toMatchObject({ gridHeightSize: 1, gridWidthSize: 4, widgetId: "suggested-actions" });
    }
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Two-column placement should share a row without moving later widgets ahead of Suggested Actions.
  it("keeps a two-column widget in its saved slot beside another two-column widget", () => {
    const widgetIds = ["planning", "suggested-actions", "agenda"];
    expect(placedIds(widgetIds, [2, 2, 2])).toEqual(widgetIds);
    expect(placedIds(widgetIds, [2, 2, 2], false)).toEqual(["planning", "agenda"]);
    const saved = { gridHeightSize: 2, gridWidthSize: 2, settings: { example: true }, widgetId: "suggested-actions" };
    expect(componentsWithSuggestedActions([saved], true)).toEqual([saved]);
  });

  it("completes a partly filled row with the next widgets that fit before placing the widget", () => {
    expect(placedIds(["planning", "suggested-actions", "agenda", "quotes"], [2, 4, 2, 2])).toEqual(["planning", "agenda", "suggested-actions", "quotes"]);
    expect(placedIds(["planning", "suggested-actions", "mood", "agenda", "calendar"], [2, 4, 1, 2, 1]))
      .toEqual(["planning", "mood", "calendar", "suggested-actions", "agenda"]);
  });

  it("moves to the next row start when the next widgets cannot complete the row", () => {
    expect(placedIds(["mood", "suggested-actions", "agenda", "quotes", "planning", "calendar"], [1, 4, 2, 2, 2, 1]))
      .toEqual(["mood", "agenda", "suggested-actions", "quotes", "planning", "calendar"]);
    expect(placedIds(["planning", "suggested-actions", "day-sketch", "peak-hours", "quotes"], [2, 4, 4, 4, 4]))
      .toEqual(["planning", "suggested-actions", "day-sketch", "peak-hours", "quotes"]);
  });

  it("keeps the widget in the layout when a drag saves while it is hidden", () => {
    const storedComponents = ["planning", "agenda", "suggested-actions", "quotes"].map(widgetId => ({ widgetId }));
    expect(widgetIdsKeepingSuggestedActions(["agenda", "planning", "quotes"], storedComponents))
      .toEqual(["agenda", "planning", "suggested-actions", "quotes"]);
    expect(widgetIdsKeepingSuggestedActions(["suggested-actions", "agenda"], storedComponents)).toEqual(["suggested-actions", "agenda"]);
    expect(widgetIdsKeepingSuggestedActions(["agenda"], [{ widgetId: "agenda" }])).toEqual(["agenda"]);
  });

  it("finds where grid rows start, wrapping a widget too wide for the rest of its row", () => {
    const components = [{ gridWidthSize: 3 }, { gridWidthSize: 2 }, { gridWidthSize: 2 }, { gridWidthSize: 4 }];
    expect(rowStartIndexesFromComponents(components)).toEqual([0, 1, 3, 4]);
  });

  // ----------------------------------------------------------------------------------------------
  // @desc Keep the registry default and all preset layouts full width.
  it("defaults to four columns in the registry and in the third slot of every profile", () => {
    const registryEntry = WIDGET_REGISTRY.find(widget => widget.widgetId === "suggested-actions");
    expect(registryEntry).toMatchObject({ defaultGridWidthSize: 4, maxHorizontalTiles: 4, minHorizontalTiles: 2 });
    expect(WIDGET_REGISTRY.filter(widget => !widget.debugOnly).map(widget => widget.widgetId).indexOf("suggested-actions")).toBe(2);
    LAYOUT_PROFILES.forEach(profile => {
      expect(profile.widgets[2]).toEqual({ gridWidthSize: 4, widgetId: "suggested-actions" });
      expect(profile.widgets.slice(0, 2).map(widget => widget.gridWidthSize)).toEqual([2, 2]);
    });
  });
});

describe("loading and applying suggestions", () => {
  it("rates a new note, stores its suggestion, and applies the chosen tag", async () => {
    const app = memoryApp([{ content: "- [ ] Draft the launch email <!-- {\"uuid\":\"t1\"} -->", name: "Launch notes", tags: [],
      updated: daysAgo(1), uuid: "note-1" }]);
    const catalogReader = jest.fn(async () => ({ builtAt: NOW.toISOString(), tags: [{ exampleNoteNames: ["Launch plan"], noteCount: 4,
      text: "work" }, { exampleNoteNames: ["Acme launch"], noteCount: 3, text: "work/acme" }] }));
    const candidateFinder = jest.fn(async () => [{ content: null, hasTasks: true, noteHandle: { name: "Launch notes", tags: [],
      updated: daysAgo(1), uuid: "note-1" }, openCount: null, reasons: [CANDIDATE_REASON.untagged] }]);
    const scoresByTag = { work: 9, "work/acme": 10 };
    const endpoint = DecisionsEndpoint.fromRequester(async ({ questions }) => {
      const answers = Object.fromEntries(Object.entries(questions).map(([name, question]) => [name,
        { score: scoresByTag[question.instructions.match(/tag "([^"]+)"/)[1]], type: "score" }]));
      return { answers };
    });
    const loaded = await loadTagSuggestions(app, { candidateFinder, catalogReader, endpointFactory: async () => endpoint, now: NOW });
    expect(loaded.suggestions).toHaveLength(1);
    expect(loaded.suggestions[0].recommendations).toEqual([{ modelRating: 100, noteCount: 3, rating: 100, tag: "work/acme" }]);
    expect(loaded.suggestions[0]).toMatchObject({ excerpt: "Draft the launch email", taskCount: 1 });
    expect(loaded.suggestions[0].seenCount).toBe(0);

    await applySuggestedTags(app, { noteUuid: "note-1", tags: ["work/acme"] });
    expect(app.notes.get("note-1").tags).toEqual(["work/acme"]);
    const dataNote = [...app.notes.values()].find(note => note.name === SUGGESTED_ACTIONS_NOTE_NAME);
    expect(suggestedActionsStateFromContent(dataNote.content).tagSuggestions["note-1"].status).toBe("applied");

    const reloaded = await loadTagSuggestions(app, { candidateFinder, catalogReader, endpointFactory: async () => endpoint, now: NOW });
    expect(reloaded.suggestions).toEqual([]);
    expect(catalogReader).toHaveBeenCalledTimes(1);
  });

  it("looks for no more notes once the Confident limit is waiting", async () => {
    const entries = Array.from({ length: CONFIDENT_SUGGESTION_LIMIT }, (_unused, index) => ({ rating: 95, uuid: `confident-${ index }` }));
    const app = appWithPendingSuggestions([...entries, { rating: 60, uuid: "maybe" }]);
    const candidateFinder = jest.fn(async () => []);
    const endpointFactory = jest.fn(async () => null);
    const loaded = await loadTagSuggestions(app, { candidateFinder, endpointFactory, now: NOW });
    expect(candidateFinder).not.toHaveBeenCalled();
    expect(endpointFactory).not.toHaveBeenCalled();
    expect(loaded.suggestions).toHaveLength(CONFIDENT_SUGGESTION_LIMIT + 1);
    expect(loaded.unratedCount).toBe(0);
  });

  it("asks only for notes changed since the last analysis once enough suggestions are waiting, then records the analysis", async () => {
    const lastAnalyzedAt = daysAgo(3);
    const entries = Array.from({ length: CHANGED_NOTES_ONLY_SUGGESTION_COUNT }, (_unused, index) => ({ rating: 80, uuid: `maybe-${ index }` }));
    const app = appWithPendingSuggestions(entries, { lastAnalyzedAt });
    const candidateFinder = jest.fn(async () => []);
    const endpoint = DecisionsEndpoint.fromRequester(async () => ({ answers: {} }));
    await loadTagSuggestions(app, { candidateFinder, endpointFactory: async () => endpoint, now: NOW });
    expect(candidateFinder).toHaveBeenCalledWith(app, { changedSince: lastAnalyzedAt, now: NOW });
    const dataNote = [...app.notes.values()].find(note => note.name === SUGGESTED_ACTIONS_NOTE_NAME);
    expect(suggestedActionsStateFromContent(dataNote.content).lastAnalyzedAt).toBe(NOW.toISOString());
  });

  it("considers every note while fewer suggestions are waiting, and records no analysis when nothing can rate", async () => {
    const lastAnalyzedAt = daysAgo(3);
    const app = appWithPendingSuggestions([{ rating: 80, uuid: "maybe" }], { lastAnalyzedAt });
    const candidateFinder = jest.fn(async () => [{ content: "- [ ] Plan", hasTasks: true, noteHandle: { name: "Plan", tags: [],
      updated: daysAgo(1), uuid: "plan" }, openCount: null, reasons: [CANDIDATE_REASON.untagged] }]);
    const loaded = await loadTagSuggestions(app, { candidateFinder, endpointFactory: async () => null, now: NOW });
    expect(candidateFinder).toHaveBeenCalledWith(app, { changedSince: null, now: NOW });
    expect(loaded.providerMissing).toBe(true);
    const dataNote = [...app.notes.values()].find(note => note.name === SUGGESTED_ACTIONS_NOTE_NAME);
    expect(suggestedActionsStateFromContent(dataNote.content).lastAnalyzedAt).toBe(lastAnalyzedAt);
  });

  it("measures a suggestion stored before visible size was kept, once, and leaves out an untagged note that shows nothing", async () => {
    const ratedAt = NOW.toISOString();
    const legacy = { contentLength: 838, hasTasks: false, openingMarkdown: "\\", ratedAt, reasons: [CANDIDATE_REASON.untagged],
      recommendations: [{ rating: 95, tag: "work" }], status: "pending", taskCount: 0 };
    const storedState = { tagCatalog: null, tagSuggestions: { empty: legacy, written: { ...legacy, openingMarkdown: undefined } }, version: 1 };
    const hiddenOnly = `\\\n\n# Completed tasks<!-- {"omit":true} -->\n\n- [x] ${ "Review the plan ".repeat(30) }`;
    const app = memoryApp([{ content: noteContentFromSuggestedActionsState(storedState), name: SUGGESTED_ACTIONS_NOTE_NAME, uuid: "data" },
      { content: hiddenOnly, created: daysAgo(8), name: "December 18th, 2026", tags: ["daily-jots"], uuid: "empty" },
      { content: `\\\n${ "Notes from the vendor call. ".repeat(10) }`, created: daysAgo(8), name: "Vendor call", uuid: "written" }]);
    const suggestions = await readStoredTagSuggestions(app, { now: NOW });
    expect(suggestions.map(suggestion => suggestion.noteUuid)).toEqual(["written"]);
    expect(suggestions[0].contentLength).toBe(279);
    expect(suggestions[0].openingMarkdown.startsWith("Notes from the vendor call.")).toBe(true);
    const dataNote = app.notes.get("data");
    const storedSuggestions = suggestedActionsStateFromContent(dataNote.content).tagSuggestions;
    expect(storedSuggestions.empty.visibleContentLength).toBe(0);
    app.getNoteContent.mockClear();
    await readStoredTagSuggestions(app, { now: NOW });
    expect(app.getNoteContent).toHaveBeenCalledTimes(1);
  });

  it("stops rating as soon as new notes bring the Confident suggestions to the limit", async () => {
    const entries = Array.from({ length: CONFIDENT_SUGGESTION_LIMIT - 1 }, (_unused, index) => ({ rating: 95, uuid: `confident-${ index }` }));
    const app = appWithPendingSuggestions(entries);
    const candidateUuids = ["new-1", "new-2", "new-3"];
    candidateUuids.forEach(uuid => app.notes.set(uuid, { content: "Plans", name: uuid, tags: [], updated: NOW.toISOString(), uuid }));
    const candidateFinder = jest.fn(async () => candidateUuids.map(uuid => ({ content: "Plans", hasTasks: true,
      noteHandle: { name: uuid, tags: [], updated: NOW.toISOString(), uuid }, openCount: null, reasons: [CANDIDATE_REASON.untagged] })));
    const requester = jest.fn(async ({ questions }) => ({ answers: Object.fromEntries(Object.keys(questions).map(name => [name, { score: 10, type: "score" }])) }));
    const endpoint = DecisionsEndpoint.fromRequester(requester);
    const loaded = await loadTagSuggestions(app, { candidateFinder, endpointFactory: async () => endpoint, now: NOW });
    expect(requester).toHaveBeenCalledTimes(1);
    expect(loaded.suggestions.map(suggestion => suggestion.noteUuid)).toContain("new-1");
    expect(loaded.suggestions.map(suggestion => suggestion.noteUuid)).not.toContain("new-2");
    expect(loaded.unratedCount).toBe(0);
  });

  it("offers a note that already has a tag only Confident tags, treating daily-jots as no tag", async () => {
    const app = appWithPendingSuggestions([{ rating: 95, tags: ["home"], uuid: "tagged-confident" },
      { rating: 80, tags: ["home"], uuid: "tagged-prospective" }, { rating: 80, tags: ["daily-jots"], uuid: "jot-prospective" },
      { rating: 95, uuid: "untagged-confident" }]);
    const suggestions = await readStoredTagSuggestions(app);
    const tagsByNote = Object.fromEntries(suggestions.map(suggestion => [suggestion.noteUuid, suggestion.recommendations.map(({ tag }) => tag)]));
    expect(tagsByNote).toEqual({ "jot-prospective": ["work"], "tagged-confident": ["work"], "untagged-confident": ["work", "health"] });
  });

  it("reduces a note's opening to plain text", () => {
    const excerpt = noteExcerptFromContent("# Plan\n- [ ] Call [Dana](https://example.com) <!-- {\"uuid\":\"x\"} -->\n**Bold** idea");
    expect(excerpt).toBe("Plan Call Dana Bold idea");
    expect(displayExcerptFromContent("# Plan\nCall Dana", "Plan")).toBe("Call Dana");
    expect(openTaskCountFromContent("- [ ] One\n  - [ ] Two\n- [x] Done\n- Not a task")).toBe(2);
  });

  it("keeps a note's opening as markdown, without its name heading, task comments, or images", () => {
    const content = "\n# Plan\n## Goals\n- [ ] **Call** Dana <!-- {\"uuid\":\"x\"} -->\n![chart](https://example.com/a.png){\"width\":10}\nNext";
    expect(openingMarkdownFromContent(content, "Plan")).toBe("## Goals\n- [ ] **Call** Dana \n\nNext");
    expect(openingMarkdownFromContent("# Other\nText", "Plan")).toBe("# Other\nText");
    expect(openingMarkdownFromContent(null, "Plan")).toBe("");
    const longLines = Array.from({ length: 30 }, (_unused, index) => `Line ${ index } ${ "x".repeat(60) }`).join("\n");
    expect(openingMarkdownFromContent(longLines, "Plan").split("\n")).toHaveLength(6);
  });
});
