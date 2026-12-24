// Tests for the Suggested Actions widget: it shows a stored tag suggestion and applies the selected tag.
import { jest } from "@jest/globals";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { noteContentFromSuggestedActionsState, SUGGESTED_ACTIONS_NOTE_NAME } from "dashboard/suggested-actions/suggested-actions-store";

const { default: SuggestedActionsWidget } = await import("dashboard/suggested-actions/suggested-actions");

// ----------------------------------------------------------------------------------------------
// @desc A mock app whose Suggested Actions data note holds a fresh catalog and one waiting suggestion for "Launch notes".
// @returns {object} The app.
function appWithStoredSuggestion() {
  const now = new Date();
  const state = { tagCatalog: { builtAt: now.toISOString(), tags: [{ exampleNoteNames: [], noteCount: 2, text: "work/acme" }] },
    tagSuggestions: { "note-1": { contentLength: 300, hasTasks: true, noteName: "Launch notes", ratedAt: now.toISOString(),
      reasons: ["untagged"], recommendations: [{ rating: 96, tag: "work/acme" }, { rating: 91, tag: "health" }], status: "pending" } },
    version: 1 };
  const notesByUuid = new Map([["data", { content: noteContentFromSuggestedActionsState(state), name: SUGGESTED_ACTIONS_NOTE_NAME, uuid: "data" }],
    ["note-1", { name: "Launch notes", tags: [], updated: now.toISOString(), uuid: "note-1" }]]);
  return {
    addNoteTag: jest.fn(async () => true),
    filterNotes: jest.fn(async () => []),
    findNote: jest.fn(async ({ name, uuid }) => (uuid ? notesByUuid.get(uuid) : [...notesByUuid.values()].find(note => note.name === name)) || null),
    getNoteContent: jest.fn(async ({ uuid }) => notesByUuid.get(uuid)?.content ?? ""),
    getTaskDomains: jest.fn(async () => []),
    navigate: jest.fn(),
    replaceNoteContent: jest.fn(async ({ uuid }, content) => { notesByUuid.get(uuid).content = content; return true; }),
  };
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

  it("shows the stored suggestion with its best tag selected, and applies it", async () => {
    const app = appWithStoredSuggestion();
    await act(async () => { root.render(createElement(SuggestedActionsWidget, { app })); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
    expect(container.textContent).toContain("Launch notes");
    const checkboxes = [...container.querySelectorAll(".suggested-actions-tag-chip input")];
    expect(checkboxes.map(checkbox => checkbox.checked)).toEqual([true, false]);

    const applyButton = container.querySelector(".suggested-actions-apply-button");
    await act(async () => { applyButton.click(); });
    expect(app.addNoteTag).toHaveBeenCalledWith({ uuid: "note-1" }, "work/acme");
    expect(container.textContent).toContain("All caught up");
  });
});
