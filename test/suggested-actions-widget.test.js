// Tests for the Suggested Actions widget: a stored suggestion is shown with its best tag selected, applied, and undone;
// rows are paged three to a page in one cell and six in two, with Dismiss-all and Apply-all for the page shown and a
// menu for every page; a dismissed row collapses before it leaves, an applied row counts down five seconds (paused on hover) before it does, and dismissing or applying appends to the decision log; a row on screen for ten seconds is counted as seen once; and the dev seed gives the widget at
// least seven suggestions. While loading it says it is exploring untagged notes, and scans beside the count while a load
// runs behind suggestions already shown; a widget just added that finds nothing
// says when it will show; and the visibility hook shows a widget the user adds during the visit.
import { jest } from "@jest/globals";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { readStoredTagSuggestions } from "dashboard/suggested-actions/suggested-actions-service";
import { noteContentFromSuggestedActionsState, SUGGESTED_ACTIONS_NOTE_NAME } from "dashboard/suggested-actions/suggested-actions-store";
import { SAMPLE_NOTE_HANDLES } from "util/dev-sample-notes";
import { WidgetSizeContext } from "dashboard/widget-wrapper";
import { DEV_MINIMUM_TAG_SUGGESTIONS, seedDevTagSuggestions } from "util/dev-suggested-actions-seed";
import { SUGGESTION_DECISION_LOG_NOTE_NAME } from "dashboard/suggested-actions/suggestion-decision-log";

const { APPLIED_ROW_COUNTDOWN_MILLISECONDS, confidenceLabel, default: SuggestedActionsWidget, defaultSelectedTags, relevanceBadgeColors, relevanceLabel, ROW_COLLAPSE_MILLISECONDS,
  suggestionMetaText, suggestionsPerPage, tagBadgeDetails, tagChipTitle } = await import("dashboard/suggested-actions/suggested-actions");
const { pagerEntries } = await import("dashboard/widget-pager");
const { default: useSuggestedActionsVisibility } = await import("hooks/use-suggested-actions-visibility");

// ----------------------------------------------------------------------------------------------
// @desc A mock app whose Suggested Actions data note holds a fresh catalog and the given waiting suggestions, one note
//   per suggestion. It creates notes and appends to them, so the decision log can be written and read back.
// @param {number} [noteCount=1] - Suggestions to store; the first is for "Launch notes".
// @param {object} [options] - { bestRating, decisionLog, firstRecommendations }: the first note's best tag rating, or its
//   whole list of recommendations (others rate 99 less their number); and the decision log's markdown, when it exists.
// @returns {object} The app.
function appWithStoredSuggestions(noteCount = 1, { bestRating = null, decisionLog = null, firstRecommendations = null } = {}) {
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
  if (decisionLog !== null) notesByUuid.set("decisions", { content: decisionLog, name: SUGGESTION_DECISION_LOG_NOTE_NAME, uuid: "decisions" });
  return {
    addNoteTag: jest.fn(async () => true),
    createNote: jest.fn(async name => {
      notesByUuid.set("decisions", { content: "", name, uuid: "decisions" });
      return "decisions";
    }),
    filterNotes: jest.fn(async () => []),
    findNote: jest.fn(async ({ name, uuid }) => (uuid ? notesByUuid.get(uuid) : [...notesByUuid.values()].find(note => note.name === name)) || null),
    getNoteContent: jest.fn(async ({ uuid }) => notesByUuid.get(uuid)?.content ?? ""),
    getTaskDomains: jest.fn(async () => []),
    insertNoteContent: jest.fn(async ({ uuid }, content) => {
      const note = notesByUuid.get(uuid);
      note.content = note.content ? `${ note.content }\n${ content }` : content;
    }),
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
    expect(container.querySelector(".suggested-actions-apply-button").textContent).toBe("Apply tag");

    await act(async () => { checkboxes[1].click(); });
    expect(container.querySelector(".suggested-actions-apply-button").textContent).toBe("Apply 2 tags");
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
    const body = '# Launch notes\n**Ship** the _beta_ <img onerror="">';
    app.getNoteContent = jest.fn(async ({ uuid }) => (uuid === "note-1" ? body : getNoteContent({ uuid })));
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    const opening = container.querySelector(".suggested-actions-opening");
    expect(opening.querySelector("[onerror]")).toBeNull();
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

  it("dismisses every open row on the page shown in one write", async () => {
    const app = appWithStoredSuggestions(5);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    const dismissAllButton = container.querySelector(".suggested-actions-dismiss-all");
    expect(dismissAllButton.textContent).toBe("Dismiss all 3 shown");
    const writesBefore = app.replaceNoteContent.mock.calls.length;
    await act(async () => { dismissAllButton.click(); });
    await settle();
    expect(container.querySelectorAll(".suggested-actions-item--collapsing")).toHaveLength(3);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, ROW_COLLAPSE_MILLISECONDS)); });
    expect(app.replaceNoteContent.mock.calls.length).toBe(writesBefore + 1);
    expect(app.insertNoteContent).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(2);
    expect(container.textContent).toContain("Found 2 notes");
    const storedSuggestions = await readStoredTagSuggestions(app);
    expect(storedSuggestions.map(suggestion => suggestion.noteUuid).sort()).toEqual(["note-4", "note-5"]);
  });

  it("collapses a row dismissed with its × and records the tags it offered as rejected", async () => {
    const app = appWithStoredSuggestions(2);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    const firstRow = container.querySelector(".suggested-actions-item");
    await act(async () => { firstRow.querySelector(".suggested-actions-dismiss-button").click(); });
    expect(firstRow.classList.contains("suggested-actions-item--collapsing")).toBe(true);
    expect(firstRow.style.maxHeight).toBe("0px");
    await settle();
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(2);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, ROW_COLLAPSE_MILLISECONDS)); });
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(1);
    const logContent = await app.getNoteContent({ uuid: "decisions" });
    expect(logContent).toMatch(/^- \d{4}-\d{2}-\d{2} rejected note-1 work\/acme health$/m);
  });

  it("counts an applied row down for five seconds, pausing while hovered, then collapses it out of the list", async () => {
    const app = appWithStoredSuggestions(2);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    const firstRow = container.querySelector(".suggested-actions-item");
    jest.useFakeTimers();
    try {
      await act(async () => { firstRow.querySelector(".suggested-actions-apply-button").click(); });
      await act(async () => { await jest.advanceTimersByTimeAsync(0); });
      expect(firstRow.querySelector(".suggested-actions-countdown-bar").style.animationDuration).toBe(`${ APPLIED_ROW_COUNTDOWN_MILLISECONDS }ms`);
      await act(async () => { await jest.advanceTimersByTimeAsync(APPLIED_ROW_COUNTDOWN_MILLISECONDS - 1000); });
      await act(async () => { firstRow.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, relatedTarget: null })); });
      expect(firstRow.querySelector(".suggested-actions-countdown-bar--paused")).not.toBeNull();
      await act(async () => { await jest.advanceTimersByTimeAsync(APPLIED_ROW_COUNTDOWN_MILLISECONDS * 2); });
      expect(firstRow.classList.contains("suggested-actions-item--collapsing")).toBe(false);
      await act(async () => { firstRow.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body })); });
      await act(async () => { await jest.advanceTimersByTimeAsync(999); });
      expect(firstRow.classList.contains("suggested-actions-item--collapsing")).toBe(false);
      await act(async () => { await jest.advanceTimersByTimeAsync(1); });
      expect(firstRow.classList.contains("suggested-actions-item--collapsing")).toBe(true);
      expect(firstRow.querySelector(".suggested-actions-countdown-bar")).toBeNull();
      await act(async () => { await jest.advanceTimersByTimeAsync(ROW_COLLAPSE_MILLISECONDS); });
    } finally {
      jest.useRealTimers();
    }
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(1);
    expect(container.querySelector(".suggested-actions-item--applied")).toBeNull();
  });

  it("turns Apply into Dismiss when every tag on a row is unselected, and dismisses the row from it", async () => {
    const app = appWithStoredSuggestions(2);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    const firstRow = container.querySelector(".suggested-actions-item");
    await act(async () => { firstRow.querySelector(".suggested-actions-tag-chip input").click(); });
    const actionButton = firstRow.querySelector(".suggested-actions-apply-button");
    expect(actionButton.textContent).toBe("Dismiss");
    expect(actionButton.disabled).toBe(false);
    expect(actionButton.classList.contains("suggested-actions-apply-button--dismiss")).toBe(true);
    await act(async () => { actionButton.click(); });
    expect(firstRow.classList.contains("suggested-actions-item--collapsing")).toBe(true);
    await settle();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, ROW_COLLAPSE_MILLISECONDS)); });
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(1);
    expect(app.addNoteTag).not.toHaveBeenCalled();
    const logContent = await app.getNoteContent({ uuid: "decisions" });
    expect(logContent).toMatch(/^- \d{4}-\d{2}-\d{2} rejected note-1 work\/acme health$/m);
  });

  it("records an applied note in the decision log, and an undo after it", async () => {
    const app = appWithStoredSuggestions(1);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    await act(async () => { container.querySelector(".suggested-actions-apply-button").click(); });
    await settle();
    expect(await app.getNoteContent({ uuid: "decisions" })).toMatch(/^- \S+ applied note-1 work\/acme$/m);
    await act(async () => { container.querySelector(".suggested-actions-undo-button").click(); });
    await settle();
    expect(await app.getNoteContent({ uuid: "decisions" })).toMatch(/^- \S+ undone note-1$/m);
  });

  it("leaves out notes the decision log says were tagged, and tags it says were rejected", async () => {
    const decisionLog = "- 2026-12-01 applied note-1 work/acme\n- 2026-12-02 rejected note-2 health";
    const app = appWithStoredSuggestions(3, { decisionLog });
    const suggestions = await readStoredTagSuggestions(app);
    const tagsByNoteUuid = Object.fromEntries(suggestions.map(suggestion => [suggestion.noteUuid, suggestion.recommendations.map(({ tag }) => tag)]));
    expect(tagsByNoteUuid).toEqual({ "note-2": ["work/acme"], "note-3": ["work/acme", "health"] });
  });

  it("applies every suggestion on every page from the Apply menu", async () => {
    const app = appWithStoredSuggestions(7);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    const applyAction = container.querySelector(".suggested-actions-bulk-action--apply");
    const toggle = applyAction.querySelector(".suggested-actions-bulk-menu-toggle");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await act(async () => { toggle.click(); });
    const menuItem = applyAction.querySelector('[role="menuitem"]');
    expect(menuItem.textContent).toBe("Apply all 7 suggestions");
    const writesBefore = app.replaceNoteContent.mock.calls.length;
    await act(async () => { menuItem.click(); });
    await settle();
    expect(app.addNoteTag).toHaveBeenCalledTimes(7);
    expect(app.replaceNoteContent.mock.calls.length).toBe(writesBefore + 1);
    expect(container.querySelector('[role="menu"]')).toBeNull();
    expect(container.querySelectorAll(".suggested-actions-item--applied")).toHaveLength(3);
    expect(container.textContent).toContain("No notes waiting for a tag");
  });

  it("offers no all-pages menu when every open row is on the page shown", async () => {
    const app = appWithStoredSuggestions(3);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    expect(container.querySelector(".suggested-actions-apply-all").textContent).toBe("Apply all 3 shown");
    expect(container.querySelector(".suggested-actions-bulk-menu-toggle")).toBeNull();
    await act(async () => { container.querySelector(".suggested-actions-apply-button").click(); });
    await settle();
  });

  it("shows six rows on a page when the widget is two cells tall", async () => {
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
    expect(container.querySelector(".suggested-actions-tag-confidence").textContent).toBe("Prospective");
    // The catalog holds work/acme on only two notes, too few for the usage line.
    expect(container.querySelector(".suggested-actions-tag-usage")).toBeNull();
    expect(container.querySelector(".suggested-actions-apply-button--tentative")).not.toBeNull();
  });

  it("says why each note was chosen in the line under its opening", () => {
    const now = new Date(2026, 11, 23, 12);
    const monday = new Date(2026, 11, 21, 9).toISOString();
    const untagged = { noteTags: [], noteUpdatedAt: now.toISOString(), reasons: ["untagged"], taskCount: 6 };
    expect(suggestionMetaText(untagged, now)).toBe("6 tasks · updated today");
    expect(suggestionMetaText({ ...untagged, contentLength: 410, noteUpdatedAt: monday, taskCount: 0 }, now))
      .toBe("410 characters · updated Monday");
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

  // Last in this group: it ends with the empty load still shared, which a later test would otherwise join.
  it("scans beside the count while it looks for more notes behind the suggestions shown, and calls out a note with no tags", async () => {
    const app = appWithStoredSuggestions(1);
    const initialSuggestions = [{ excerpt: "Opening", noteName: "Earlier note", noteTags: [], noteUuid: "earlier",
      reasons: ["untagged"], recommendations: [{ rating: 95, tag: "work/acme" }] }];
    act(() => { root.render(createElement(SuggestedActionsWidget, { app, initialSuggestions })); });
    const indicator = container.querySelector(".suggested-actions-summary-count .suggested-actions-searching-indicator");
    expect(indicator.getAttribute("aria-label")).toBe("Looking for more notes to tag");
    expect(container.querySelectorAll(".suggested-actions-searching-mark")).toHaveLength(3);
    expect(container.querySelector(".suggested-actions-note-heading .suggested-actions-no-tags-callout").textContent).toBe("No tags");
    await settle();
    expect(container.querySelector(".suggested-actions-searching-indicator")).toBeNull();
  });

  it("explores untagged notes with a spinner, then explains when a just-added widget will show", async () => {
    const app = appWithStoredSuggestions(0);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app, isNewlyAdded: true })); });
    await settle();
    // Refresh starts a load of this app's suggestions rather than joining one an earlier test left behind.
    act(() => { container.querySelector(".suggested-actions-refresh-button").click(); });
    expect(container.querySelector(".suggested-actions-spinner")).not.toBeNull();
    expect(container.textContent).toContain("Exploring untagged notes…");
    await settle();
    expect(container.querySelector(".suggested-actions-spinner")).toBeNull();
    const paragraphs = [...container.querySelectorAll(".suggested-actions-message p")].map(paragraph => paragraph.textContent);
    expect(paragraphs).toEqual(["No tag suggestions turned up in this pass. Suggested Actions will show on future visits when it finds "
      + "notes that seem like they would benefit from a tag.", "Otherwise, it hides itself, so it only takes up room when it has something to suggest."]);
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

  it("badges a tag with the rater's confidence, explaining the score, and notes the usage of a well-used tag", () => {
    const counted = tagBadgeDetails({ noteCount: 14, rating: 93, tag: "work/content" });
    expect(counted.badgeText).toBe("Confident");
    expect(counted.tooltipHtml).toContain("<strong>Confident</strong> · the tag rater scored <code>work/content</code> 93 of 100");
    expect(counted.tooltipHtml).toContain("Excellent match");
    expect(counted.tooltipHtml).toContain("Confident is 90+, Prospective 70–89, Maybe? under 70.");
    expect(counted.tooltipHtml).toContain("It's on 14 notes you updated in the past 90 days.");
    expect(counted.usageText).toBe("Used by 14 notes");
    const newTag = tagBadgeDetails({ isNewTag: true, noteCount: 0, rating: 81, tag: "recipes<b>" });
    expect(newTag.badgeText).toBe("Prospective");
    expect(newTag.tooltipHtml).toContain("<code>recipes&lt;b&gt;</code>");
    expect(newTag.tooltipHtml).toContain("applying it creates it");
    expect(newTag.usageText).toBe("");
    expect(tagBadgeDetails({ noteCount: 2, rating: 64, tag: "health" })).toMatchObject({ badgeText: "Maybe?", usageText: "" });
  });

  it("names the confidence by rating, and pages three rows in one cell and six in two", () => {
    expect([100, 90, 89, 70, 69, 40].map(confidenceLabel)).toEqual(["Confident", "Confident", "Prospective", "Prospective", "Maybe?",
      "Maybe?"]);
    expect([undefined, 1, 2, "2", 3].map(suggestionsPerPage)).toEqual([3, 3, 6, 6, 9]);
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

describe("useSuggestedActionsVisibility", () => {
  // ----------------------------------------------------------------------------------------------
  // @desc Render the hook with the given layout state, recording what it returns on each render.
  // @param {object} props - { app, isInLayout, isLayoutKnown, seen }: seen collects each render's result.
  // @returns {null} Nothing visible.
  function VisibilityProbe({ app, isInLayout, isLayoutKnown, seen }) {
    seen.push(useSuggestedActionsVisibility(app, { isInLayout, isLayoutKnown }));
    return null;
  }

  it("shows a widget the user adds to the layout during the visit, but not one already there that scores too low", async () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const app = appWithStoredSuggestions(0);
    const seen = [];
    const render = async props => { await act(async () => { root.render(createElement(VisibilityProbe, { app, seen, ...props })); }); };
    await render({ isInLayout: false, isLayoutKnown: false });
    await settle();
    expect(seen.at(-1)).toMatchObject({ isAddedThisSession: false, isShown: false });
    // The layout arriving with the widget in it is not an addition.
    await render({ isInLayout: true, isLayoutKnown: true });
    expect(seen.at(-1)).toMatchObject({ isAddedThisSession: false, isShown: false });
    await render({ isInLayout: false, isLayoutKnown: true });
    await render({ isInLayout: true, isLayoutKnown: true });
    expect(seen.at(-1)).toMatchObject({ isAddedThisSession: true, isShown: true });
    act(() => root.unmount());
  });
});
