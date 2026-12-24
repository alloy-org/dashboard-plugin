// Tests for Suggested Actions: the tag catalog, tag-fit ratings and their hierarchy adjustment, candidate notes, the
// attention heuristics and widget placement, and a load that rates notes and stores what it learned.
import { jest } from "@jest/globals";
import DecisionsResponse from "providers/decisions-response";
import { DecisionsEndpoint } from "providers/decisions-endpoint";
import { PREDICTED_INTEREST, predictedInterestEmFromSuggestion, predictedInterestEmFromSuggestions,
  suggestionsByInterest } from "dashboard/suggested-actions/suggested-actions-interest";
import { componentsWithSuggestedActions, rowStartIndexesFromComponents } from "dashboard/suggested-actions/suggested-actions-placement";
import { applySuggestedTags, displayExcerptFromContent, loadTagSuggestions, noteExcerptFromContent,
  openTaskCountFromContent } from "dashboard/suggested-actions/suggested-actions-service";
import { catalogTagsWithRecommendedTags, GENERALLY_RECOMMENDED_TAGS,
  RECOMMENDED_TAGS_CATALOG_LIMIT } from "dashboard/suggested-actions/recommended-tags";
import { SUGGESTED_ACTIONS_NOTE_NAME, suggestedActionsStateFromContent } from "dashboard/suggested-actions/suggested-actions-store";
import { lineageFromTag, tagCatalogFromNoteHandles } from "dashboard/suggested-actions/tag-catalog";
import { hierarchyAdjustedRatings, recommendedTagsFromRatings, tagFitRatingFromResponse,
  tagFitRequests } from "dashboard/suggested-actions/tag-fit-rating";
import { CANDIDATE_REASON, findTagNoteCandidates, isEffectivelyUntagged } from "dashboard/suggested-actions/tag-note-candidates";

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
  it("treats a note with only daily-jots as untagged unless it is today's jot", () => {
    expect(isEffectivelyUntagged({ name: "December 20th, 2026", tags: ["daily-jots"] }, "December 23rd, 2026")).toBe(true);
    expect(isEffectivelyUntagged({ name: "December 23rd, 2026", tags: ["daily-jots"] }, "December 23rd, 2026")).toBe(false);
    expect(isEffectivelyUntagged({ name: "Plan", tags: ["work"] }, "December 23rd, 2026")).toBe(false);
  });

  it("finds untagged, out-of-domain, and frequently opened notes", async () => {
    const taskHandles = [{ changed: daysAgo(3), name: "Outside", tags: ["errands"], uuid: "outside" },
      { changed: daysAgo(3), name: "Auto-tagged", tags: ["todo"], uuid: "auto" },
      { changed: daysAgo(3), created: daysAgo(2), name: "Untagged task", tags: [], uuid: "untagged-task" }];
    const filterNotes = jest.fn(async (options, sortOrder) => {
      if (options.group === "taskLists") return taskHandles;
      if (options.group === "untagged") return [taskHandles[2], { created: daysAgo(4), name: "Long", tags: [], uuid: "long" },
        { created: daysAgo(4), name: "Short", tags: [], uuid: "short" }];
      if (sortOrder === "opened") return [{ name: "Favorite", tags: ["one"], uuid: "favorite" }, { name: "Busy", tags: ["a", "b"], uuid: "busy" }];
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
});

describe("attention and placement", () => {
  const highSuggestion = { contentLength: 0, hasTasks: true, noteTags: ["daily-jots"], noteUpdatedAt: daysAgo(2),
    recommendations: [{ rating: 94, tag: "work" }] };

  it("predicts high, medium, low, and none", () => {
    expect(predictedInterestEmFromSuggestion(highSuggestion, { now: NOW })).toBe(PREDICTED_INTEREST.high);
    expect(predictedInterestEmFromSuggestion({ ...highSuggestion, noteTags: ["home"] }, { now: NOW })).toBe(PREDICTED_INTEREST.medium);
    expect(predictedInterestEmFromSuggestion({ ...highSuggestion, noteUpdatedAt: daysAgo(10) }, { now: NOW })).toBe(PREDICTED_INTEREST.medium);
    expect(predictedInterestEmFromSuggestion({ ...highSuggestion, recommendations: [{ rating: 72, tag: "work" }] }, { now: NOW }))
      .toBe(PREDICTED_INTEREST.low);
    expect(predictedInterestEmFromSuggestions([], { now: NOW })).toBe(PREDICTED_INTEREST.none);
  });

  it("orders suggestions by attention, then rating", () => {
    const lowSuggestion = { ...highSuggestion, noteUuid: "low", recommendations: [{ rating: 80, tag: "x" }] };
    const ordered = suggestionsByInterest([lowSuggestion, { ...highSuggestion, noteUuid: "high" }], { now: NOW });
    expect(ordered.map(suggestion => suggestion.noteUuid)).toEqual(["high", "low"]);
  });

  it("places the full-width widget on a row start: under Quarterly Goals, two widgets lower, or last", () => {
    const specLayout = ["planning", "agenda", "goal-coach", "day-sketch", "widget-5", "widget-6"].map(widgetId => ({ gridWidthSize: 2, widgetId }));
    const placedIds = (components, interest) => componentsWithSuggestedActions(components, interest).map(component => component.widgetId);
    expect(placedIds(specLayout, PREDICTED_INTEREST.high).indexOf("suggested-actions")).toBe(2);
    expect(placedIds(specLayout, PREDICTED_INTEREST.medium).indexOf("suggested-actions")).toBe(4);
    expect(placedIds(specLayout, PREDICTED_INTEREST.low).indexOf("suggested-actions")).toBe(6);
    expect(componentsWithSuggestedActions(specLayout, PREDICTED_INTEREST.high)[2]).toMatchObject({ gridHeightSize: 1, gridWidthSize: 4 });

    const oneCellLayout = ["agenda", "quotes", "planning", "mood", "calendar"].map(widgetId => ({ widgetId }));
    expect(placedIds(oneCellLayout, PREDICTED_INTEREST.high)).toEqual(["agenda", "quotes", "planning", "mood", "suggested-actions", "calendar"]);
    const withoutGoals = [{ widgetId: "agenda" }, { widgetId: "suggested-actions" }, { widgetId: "quotes" }, { widgetId: "mood" }];
    expect(placedIds(withoutGoals, PREDICTED_INTEREST.high)).toEqual(["agenda", "quotes", "mood", "suggested-actions"]);
    expect(placedIds(withoutGoals, PREDICTED_INTEREST.none)).toEqual(["agenda", "quotes", "mood"]);
  });

  it("finds where grid rows start, wrapping a widget too wide for the rest of its row", () => {
    const components = [{ gridWidthSize: 3 }, { gridWidthSize: 2 }, { gridWidthSize: 2 }, { gridWidthSize: 4 }];
    expect(rowStartIndexesFromComponents(components)).toEqual([0, 1, 3, 4]);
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
    expect(loaded.suggestions[0].recommendations).toEqual([{ modelRating: 100, rating: 100, tag: "work/acme" }]);
    expect(loaded.suggestions[0]).toMatchObject({ excerpt: "Draft the launch email", taskCount: 1 });
    expect(predictedInterestEmFromSuggestions(loaded.suggestions, { now: NOW })).toBe(PREDICTED_INTEREST.high);

    await applySuggestedTags(app, { noteUuid: "note-1", tags: ["work/acme"] });
    expect(app.notes.get("note-1").tags).toEqual(["work/acme"]);
    const dataNote = [...app.notes.values()].find(note => note.name === SUGGESTED_ACTIONS_NOTE_NAME);
    expect(suggestedActionsStateFromContent(dataNote.content).tagSuggestions["note-1"].status).toBe("applied");

    const reloaded = await loadTagSuggestions(app, { candidateFinder, catalogReader, endpointFactory: async () => endpoint, now: NOW });
    expect(reloaded.suggestions).toEqual([]);
    expect(catalogReader).toHaveBeenCalledTimes(1);
  });

  it("reduces a note's opening to plain text", () => {
    const excerpt = noteExcerptFromContent("# Plan\n- [ ] Call [Dana](https://example.com) <!-- {\"uuid\":\"x\"} -->\n**Bold** idea");
    expect(excerpt).toBe("Plan Call Dana Bold idea");
    expect(displayExcerptFromContent("# Plan\nCall Dana", "Plan")).toBe("Call Dana");
    expect(openTaskCountFromContent("- [ ] One\n  - [ ] Two\n- [x] Done\n- Not a task")).toBe(2);
  });
});
