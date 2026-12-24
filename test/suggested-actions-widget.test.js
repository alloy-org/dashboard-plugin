// Tests for the Suggested Actions widget: a stored suggestion is shown with its best tag selected, applied, and undone;
// rows are paged with Apply-all for the page shown; and the dev seed gives the widget at least seven suggestions.
import { jest } from "@jest/globals";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { readStoredTagSuggestions } from "dashboard/suggested-actions/suggested-actions-service";
import { noteContentFromSuggestedActionsState, SUGGESTED_ACTIONS_NOTE_NAME } from "dashboard/suggested-actions/suggested-actions-store";
import { SAMPLE_NOTE_HANDLES } from "util/dev-sample-notes";
import { DEV_MINIMUM_TAG_SUGGESTIONS, seedDevTagSuggestions } from "util/dev-suggested-actions-seed";

const { default: SuggestedActionsWidget, suggestionMetaText } = await import("dashboard/suggested-actions/suggested-actions");

// ----------------------------------------------------------------------------------------------
// @desc A mock app whose Suggested Actions data note holds a fresh catalog and the given waiting suggestions, one note
//   per suggestion.
// @param {number} [noteCount=1] - Suggestions to store; the first is for "Launch notes".
// @returns {object} The app.
function appWithStoredSuggestions(noteCount = 1) {
  const now = new Date();
  const tagSuggestions = {};
  const notesByUuid = new Map();
  for (let index = 1; index <= noteCount; index += 1) {
    const noteName = index === 1 ? "Launch notes" : `Note ${ index }`;
    tagSuggestions[`note-${ index }`] = { contentLength: 300, excerpt: `Opening of ${ noteName }`, hasTasks: true, noteName,
      ratedAt: now.toISOString(), reasons: ["untagged"], recommendations: [{ rating: 99 - index, tag: "work/acme" }, { rating: 91, tag: "health" }],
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
    expect(container.textContent).toContain("1 note could use a tag");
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
    expect(container.textContent).toContain("Tagged work/acme");

    await act(async () => { container.querySelector(".suggested-actions-undo-button").click(); });
    await settle();
    expect(app.removeNoteTag).toHaveBeenCalledWith({ uuid: "note-1" }, "work/acme");
    expect(container.querySelector(".suggested-actions-apply-button")).not.toBeNull();
  });

  it("pages the rows and applies every row on the page shown", async () => {
    const app = appWithStoredSuggestions(7);
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await settle();
    expect(container.querySelectorAll(".suggested-actions-item")).toHaveLength(3);
    expect(container.querySelector(".suggested-actions-page-label").textContent).toBe("1 of 3");
    expect(container.textContent).toContain("7 notes could use a tag");

    await act(async () => { container.querySelector('[aria-label="Next page"]').click(); });
    expect(container.querySelector(".suggested-actions-page-label").textContent).toBe("2 of 3");
    expect(container.textContent).toContain("Note 4");

    const applyAllButton = container.querySelector(".suggested-actions-apply-all");
    expect(applyAllButton.textContent).toBe("Apply all 3 shown");
    await act(async () => { applyAllButton.click(); });
    await settle();
    expect(app.addNoteTag).toHaveBeenCalledTimes(3);
    expect(container.querySelectorAll(".suggested-actions-item--applied")).toHaveLength(3);
    expect(container.textContent).toContain("4 notes could use a tag");
  });

  it("summarizes a note's tags, tasks, and last update", () => {
    const now = new Date(2026, 11, 23, 12);
    const monday = new Date(2026, 11, 21, 9).toISOString();
    expect(suggestionMetaText({ noteTags: [], noteUpdatedAt: now.toISOString(), taskCount: 6 }, now)).toBe("No tags · 6 tasks · updated today");
    expect(suggestionMetaText({ noteTags: ["daily-jots"], noteUpdatedAt: monday, taskCount: 1 }, now)).toBe("Only daily-jots · 1 task · updated Monday");
    expect(suggestionMetaText({ noteTags: ["personal"], openCount: 64, reasons: ["frequently-opened"], taskCount: 0 }, now))
      .toBe("Tagged personal · opened 64× this quarter");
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
