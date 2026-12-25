// Tests for the Suggested Actions widget: a stored suggestion is shown with its best tag selected, applied, and undone;
// rows are paged three to a page per cell of height, with Apply-all for the page shown; a row on screen for
// ten seconds is counted as seen once; and the dev seed gives the widget at least seven suggestions.
import { jest } from "@jest/globals";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { readStoredTagSuggestions } from "dashboard/suggested-actions/suggested-actions-service";
import { noteContentFromSuggestedActionsState, SUGGESTED_ACTIONS_NOTE_NAME } from "dashboard/suggested-actions/suggested-actions-store";
import { SAMPLE_NOTE_HANDLES } from "util/dev-sample-notes";
import { WidgetSizeContext } from "dashboard/widget-wrapper";
import { DEV_MINIMUM_TAG_SUGGESTIONS, seedDevTagSuggestions } from "util/dev-suggested-actions-seed";

const { default: SuggestedActionsWidget, defaultSelectedTags, relevanceBadgeColors, relevanceLabel, suggestionMetaText, tagBadgeDetails,
  tagChipTitle } = await import("dashboard/suggested-actions/suggested-actions");
const { pagerEntries } = await import("dashboard/widget-pager");

// ----------------------------------------------------------------------------------------------
// @desc A mock app whose Suggested Actions data note holds a fresh catalog and the given waiting suggestions, one note
//   per suggestion.
// @param {number} [noteCount=1] - Suggestions to store; the first is for "Launch notes".
// @param {object} [options] - { bestRating, firstRecommendations }: the first note's best tag rating, or its whole list
//   of recommendations; others rate 99 less their number.
// @returns {object} The app.
function appWithStoredSuggestions(noteCount = 1, { bestRating = null, firstRecommendations = null } = {}) {
  const now = new Date();
  const tagSuggestions = {};
  const notesByUuid = new Map();
  for (let index = 1; index <= noteCount; index += 1) {
    const noteName = index === 1 ? "Launch notes" : `Note ${ index }`;
    tagSuggestions[`note-${ index }`] = { contentLength: 300, excerpt: `Opening of ${ noteName }`, hasTasks: true, noteName,
      ratedAt: now.toISOString(), reasons: ["untagged"], recommendations: firstRecommendations && index === 1 ? firstRecommendations
        : bestRating && index === 1 ? [{ rating: bestRating, tag: "work/acme" }]
        : [{ rating: 99 - index, tag: "work/acme" }, { rating: 91, tag: "health" }],
      status: "pending", taskCount: 2 };
    notesByUuid.set(`note-${ index }`, { name: noteName, tags: [], updated: now.toISOString(), uuid: `note-${ index }` });
  }
  const state = { tagCatalog: { builtAt: now.toISOString(), tags: [{ exampleNoteNames: [], noteCount: 2, text: "work/acme" }] },
    tagSuggestions, version: 1 };
  notesByUuid.set("data", { content: noteContentFromSuggestedActionsState(state), name: SUGGESTED_ACTIONS_NOTE_NAME, uuid: "data" });
  return {
    addNoteTag: jest.fn(async () => true),
    filterNotes: jest.fn(async () => []),
    findNote: jest.fn(async ({ name, uuid }) => (uuid ? notesByUuid.get(uuid) : [...notesByUuid.values()].find(note => note.name === name)) || null),
    getNoteContent: jest.fn(async ({ uuid }) => notesByUuid.get(uuid)?.content ?? ""),
    getTaskDomains: jest.fn(async () => []),
    navigate: jest.fn(),
    removeNoteTag: jest.fn(async () => true),
    replaceNoteContent: jest.fn(async ({ uuid }, content) => { notesByUuid.get(uuid).content = content; return true; }),
  };
}

// ----------------------------------------------------------------------------------------------
// @desc Let pending promises and the state updates they cause settle.
// @returns {Promise<void>} Resolves after a macrotask.
async function settle() {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
}

describe("SuggestedActionsWidget", () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("shows the stored suggestion with its best tag selected, applies it, and undoes it", async () => {
    const app = appWithStoredSuggestions();
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    expect(container.textContent).toContain("Launch notes");
    expect(container.textContent).toContain("Opening of Launch notes");
    expect(container.textContent).toContain("Found 1 note you might want to tag for improved browsing");
    const checkboxes = [...container.querySelectorAll(".suggested-actions-tag-chip input")];
    expect(checkboxes.map(checkbox => checkbox.checked)).toEqual([true, false]);
    expect(container.querySelector(".suggested-actions-apply-button").textContent).toBe("Apply tagacme");

    await act(async () => { checkboxes[1].click(); });
    expect(container.querySelector(".suggested-actions-apply-button").textContent).toBe("Apply 2 tagsacme +1");
    await act(async () => { container.querySelectorAll(".suggested-actions-tag-chip input")[1].click(); });

    await act(async () => { container.querySelector(".suggested-actions-apply-button").click(); });
    await settle();
    expect(app.addNoteTag).toHaveBeenCalledWith({ uuid: "note-1" }, "work/acme");
    expect(app.addNoteTag).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".suggested-actions-applied-tags").textContent).toBe("Tagged work/acme");

    await act(async () => { container.querySelector(".suggested-actions-undo-button").click(); });
    await settle();
    expect(app.removeNoteTag).toHaveBeenCalledWith({ uuid: "note-1" }, "work/acme");
    expect(container.querySelector(".suggested-actions-apply-button")).not.toBeNull();
  });

  it("renders a note's opening from its markdown, reading it for a suggestion stored without it", async () => {
    const app = appWithStoredSuggestions(1);
    const getNoteContent = app.getNoteContent;
    app.getNoteContent = jest.fn(async ({ uuid }) => (uuid === "note-1" ? "# Launch notes\n**Ship** the _beta_" : getNoteContent({ uuid })));
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    const opening = container.querySelector(".suggested-actions-opening");
    expect(opening.querySelector("strong").textContent).toBe("Ship");
    expect(opening.querySelector("em").textContent).toBe("beta");
    expect(opening.textContent).not.toContain("Launch notes");
    await act(async () => { container.querySelector(".suggested-actions-apply-button").click(); });
    await settle();
  });

  it("shows three rows when they fit on one page", async () => {
    const app = appWithStoredSuggestions(3);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(3);
    expect(container.querySelector(".widget-pager")).toBeNull();
    // Applying a row ends the load this bundle shares, so the next test loads its own suggestions.
    await act(async () => { container.querySelector(".suggested-actions-apply-button").click(); });
    await settle();
  });

  it("pages the rows three at a time and applies every row on the page shown", async () => {
    const app = appWithStoredSuggestions(7);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(3);
    expect(container.querySelector(".suggested-actions-page-range").textContent).toBe("1–3 of 7");
    expect(container.querySelector('[aria-current="page"]').textContent).toBe("1");
    expect(container.textContent).toContain("Found 7 notes you might want to tag for improved browsing");

    await act(async () => { container.querySelector('[aria-label="Next page"]').click(); });
    expect(container.querySelector(".suggested-actions-page-range").textContent).toBe("4–6 of 7");
    expect(container.querySelector('[aria-current="page"]').textContent).toBe("2");
    expect(container.textContent).toContain("Note 4");

    const applyAllButton = container.querySelector(".suggested-actions-apply-all");
    expect(applyAllButton.textContent).toBe("Apply all 3 shown");
    await act(async () => { applyAllButton.click(); });
    await settle();
    expect(app.addNoteTag).toHaveBeenCalledTimes(3);
    expect(container.querySelectorAll(".suggested-actions-item--applied")).toHaveLength(3);
    expect(container.textContent).toContain("Found 4 notes you might want to tag for improved browsing");
  });

  it("shows three rows per cell of height, so six on a page when the widget is two cells tall", async () => {
    const app = appWithStoredSuggestions(8);
    const tallWidget = createElement(WidgetSizeContext.Provider, { value: { gridHeightSize: 2, gridWidthSize: 4 } },
      createElement(SuggestedActionsWidget, { app }));
    await act(async () => { root.render(tallWidget); });
    await settle();
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(6);
    expect(container.querySelector(".suggested-actions-page-range").textContent).toBe("1–6 of 8");
    // Applying a row ends the load this bundle shares, so the next test loads its own suggestions.
    await act(async () => { container.querySelector(".suggested-actions-apply-button").click(); });
    await settle();
  });

  it("counts the rows on screen as seen once, after ten seconds", async () => {
    jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    try {
      const app = appWithStoredSuggestions(2);
      await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
      await act(async () => { await jest.advanceTimersByTimeAsync(0); });
      const writesBefore = app.replaceNoteContent.mock.calls.length;
      await act(async () => { await jest.advanceTimersByTimeAsync(9000); });
      expect(app.replaceNoteContent.mock.calls.length).toBe(writesBefore);
      await act(async () => { await jest.advanceTimersByTimeAsync(1500); });
      expect(app.replaceNoteContent.mock.calls.length).toBe(writesBefore + 1);
      const storedSuggestions = await readStoredTagSuggestions(app);
      expect(storedSuggestions.map(suggestion => suggestion.seenCount)).toEqual([1, 1]);
      await act(async () => { await jest.advanceTimersByTimeAsync(20000); });
      expect(app.replaceNoteContent.mock.calls.length).toBe(writesBefore + 1);
      // Applying a row ends the load this bundle shares, so the next test loads its own suggestions.
      await act(async () => { container.querySelector(".suggested-actions-apply-button").click(); });
      await act(async () => { await jest.advanceTimersByTimeAsync(0); });
    } finally {
      jest.useRealTimers();
    }
  });

  it("marks a suggestion whose best tag rates under 90 as a best guess with an outlined Apply", async () => {
    const app = appWithStoredSuggestions(1, { bestRating: 74 });
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    expect(container.textContent).toContain("Found 1 note with a possible tag");
    // The catalog holds work/acme on two notes, so its badge shows that count rather than the relevance.
    expect(container.querySelector(".suggested-actions-tag-rating").textContent).toBe("2 · best guess");
    expect(container.querySelector(".suggested-actions-apply-button--tentative")).not.toBeNull();
  });

  it("says why each note was chosen in the line under its opening", () => {
    const now = new Date(2026, 11, 23, 12);
    const monday = new Date(2026, 11, 21, 9).toISOString();
    const untagged = { noteTags: [], noteUpdatedAt: now.toISOString(), reasons: ["untagged"], taskCount: 6 };
    expect(suggestionMetaText(untagged, now)).toBe("No tags · 6 tasks · updated today");
    expect(suggestionMetaText({ ...untagged, contentLength: 410, noteUpdatedAt: monday, taskCount: 0 }, now))
      .toBe("No tags · 410 characters · updated Monday");
    expect(suggestionMetaText({ noteTags: ["daily-jots"], noteUpdatedAt: monday, reasons: ["untagged"], taskCount: 1 }, now))
      .toBe("1 task · updated Monday");
    expect(suggestionMetaText({ noteTags: ["alloy"], openCount: 52, reasons: ["frequently-opened"], taskCount: 0 }, now))
      .toBe("Opened 52 times in 3 months");
    expect(suggestionMetaText({ noteTags: ["work/ai"], reasons: ["outside-task-domain"], taskCount: 5 }, now))
      .toBe("5 tasks outside your task domains");
  });

  it("names every page up to five, and elides the far ones past that", () => {
    expect(pagerEntries(0, 2)).toEqual([0, 1]);
    expect(pagerEntries(0, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(pagerEntries(5, 10)).toEqual([0, null, 4, 5, 6, null, 9]);
    expect(pagerEntries(2, 10)).toEqual([0, 1, 2, 3, null, 9]);
  });
});

describe("dev tag suggestion seed", () => {
  it("gives the dev dashboard at least seven waiting suggestions for sample notes", async () => {
    const notesByUuid = new Map();
    const sampleHandles = Object.values(SAMPLE_NOTE_HANDLES).flat();
    const app = {
      createNote: jest.fn(async name => { notesByUuid.set("data", { content: "", name, uuid: "data" }); return "data"; }),
      findNote: jest.fn(async ({ name, uuid }) => (uuid ? sampleHandles.find(handle => handle.uuid === uuid) || notesByUuid.get(uuid)
        : [...notesByUuid.values()].find(note => note.name === name)) || null),
      getNoteContent: jest.fn(async ({ uuid }) => notesByUuid.get(uuid)?.content ?? ""),
      replaceNoteContent: jest.fn(async ({ uuid }, content) => { notesByUuid.get(uuid).content = content; return true; }),
    };
    expect(await seedDevTagSuggestions(app)).toBeGreaterThanOrEqual(DEV_MINIMUM_TAG_SUGGESTIONS);
    const suggestions = await readStoredTagSuggestions(app);
    expect(suggestions.length).toBeGreaterThanOrEqual(DEV_MINIMUM_TAG_SUGGESTIONS);
    expect(suggestions.find(suggestion => suggestion.noteUuid === "note-suggest-1")).toMatchObject({ taskCount: 6 });
    expect(await seedDevTagSuggestions(app)).toBe(0);
  });
});

describe("tag chips", () => {
  it("states the relevance on hover, with the model's rating when the hierarchy adjustment changed it", () => {
    expect(tagChipTitle({ modelRating: 78, rating: 78, tag: "music" })).toBe("music · Relevance: 78 of 100");
    expect(tagChipTitle({ modelRating: 80, rating: 76, tag: "music" }))
      .toBe("music · Relevance: 76 of 100 (decision model rated 80; 4 off for a better-rated sub-tag)");
    expect(tagChipTitle({ rating: 70, tag: "music" })).toBe("music · Relevance: 70 of 100");
  });

  it("shows how many notes carry a tag, explaining the count and the relevance, or the relevance for a tag without notes", () => {
    const counted = tagBadgeDetails({ noteCount: 14, rating: 93, tag: "work/content" });
    expect(counted.badgeText).toBe("14");
    expect(counted.tooltipHtml).toContain("<strong>14</strong> notes you updated in the past 90 days are tagged <code>work/content</code>");
    expect(counted.tooltipHtml).toContain("Relevance: 93 of 100</strong> · Excellent match");
    const newTag = tagBadgeDetails({ isNewTag: true, noteCount: 0, rating: 81, tag: "recipes<b>" });
    expect(newTag.badgeText).toBe("81");
    expect(newTag.tooltipHtml).toContain("<code>recipes&lt;b&gt;</code>");
    expect(newTag.tooltipHtml).toContain("Strong match");
    expect(tagBadgeDetails({ rating: 64, tag: "health" }).badgeText).toBe("64");
  });

  it("labels relevance in words, and colors it from pale yellow to deep green", () => {
    expect([100, 95, 90, 85, 72, 60, 40].map(relevanceLabel)).toEqual(["Exact match", "Exact match", "Excellent match", "Strong match",
      "Good match", "Fair match", "Weak match"]);
    expect(relevanceBadgeColors(40)).toEqual({ background: "hsl(52 62% 80%)", color: "#1d2125" });
    expect(relevanceBadgeColors(100)).toEqual({ background: "hsl(140 62% 28%)", color: "#ffffff" });
    expect(tagChipTitle({ isNewTag: true, modelRating: 90, rating: 90, tag: "recipes" })).toContain("creates this new tag");
  });

  it("starts with the best tag selected, unless applying it would create a new tag", () => {
    expect([...defaultSelectedTags({ recommendations: [{ rating: 95, tag: "work" }, { rating: 91, tag: "health" }] })]).toEqual(["work"]);
    expect([...defaultSelectedTags({ recommendations: [{ isNewTag: true, rating: 95, tag: "recipes" },
      { rating: 91, tag: "health" }] })]).toEqual([]);
  });

  it("badges a new tag and leaves it unchecked", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    const firstRecommendations = [{ isNewTag: true, modelRating: 92, rating: 92, tag: "recipes" }];
    const app = appWithStoredSuggestions(1, { firstRecommendations });
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    // Refresh starts a load of this app's suggestions rather than joining one an earlier test left behind.
    await act(async () => { container.querySelector(".suggested-actions-refresh-button").click(); });
    await settle();
    const chip = container.querySelector(".suggested-actions-tag-chip--new");
    expect(chip.textContent).toContain("new tag");
    expect(chip.querySelector("input").checked).toBe(false);
    expect(chip.querySelector(".suggested-actions-tag-name").getAttribute("title")).toContain("Relevance: 92 of 100");
    act(() => root.unmount());
    container.remove();
  });
});
