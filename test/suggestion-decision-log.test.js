// Tests for the tag suggestion decision log: bullets parse into the applied notes and each note's rejected tags, an
// undone bullet cancels the applied bullets before it, and appends create the note once and then only add lines.
import { jest } from "@jest/globals";
import { appendSuggestionDecisions, decisionLineFromDecision, readSuggestionDecisions, SUGGESTION_DECISION,
  suggestionDecisionsFromContent } from "dashboard/suggested-actions/suggestion-decision-log";

describe("suggestion decision log", () => {
  it("formats a decision as one bullet", () => {
    const line = decisionLineFromDecision({ date: new Date("2026-12-24T15:00:00Z"), kind: SUGGESTION_DECISION.rejected, noteUuid: "abc",
      tags: ["work/acme", "health"] });
    expect(line).toBe("- 2026-12-24 rejected abc work/acme health");
  });

  it("reads applied notes and rejected tags, honoring undo order, repeats, and escaped characters", () => {
    const content = ["Intro paragraph that is not a decision.", "", "- 2026-12-01 applied note-1 work/acme",
      "- 2026-12-02 undone note-1", "- 2026-12-03 applied note-2 health", "- 2026-12-03 applied note-2 health",
      "- 2026-12-04 rejected note-3 work/acme", "- 2026-12-05 rejected note-3 my\\_tag health"].join("\n");
    const { appliedNoteUuids, rejectedTagsByNoteUuid } = suggestionDecisionsFromContent(content);
    expect([...appliedNoteUuids]).toEqual(["note-2"]);
    expect([...rejectedTagsByNoteUuid.get("note-3")]).toEqual(["work/acme", "my_tag", "health"]);
  });

  it("creates the note on the first append and only appends after that", async () => {
    const notes = new Map();
    const app = {
      createNote: jest.fn(async name => { notes.set("log", { content: "", name }); return "log"; }),
      findNote: jest.fn(async ({ name }) => ([...notes.entries()].find(([, note]) => note.name === name) ? { uuid: "log" } : null)),
      getNoteContent: jest.fn(async ({ uuid }) => notes.get(uuid)?.content ?? ""),
      insertNoteContent: jest.fn(async ({ uuid }, content, options) => {
        expect(options).toEqual({ atEnd: true });
        const note = notes.get(uuid);
        note.content = note.content ? `${ note.content }\n${ content }` : content;
      }),
    };
    const date = new Date("2026-12-24T12:00:00Z");
    await Promise.all([appendSuggestionDecisions(app, [{ kind: SUGGESTION_DECISION.rejected, noteUuid: "n1", tags: ["a"] }], date),
      appendSuggestionDecisions(app, [{ kind: SUGGESTION_DECISION.applied, noteUuid: "n2", tags: ["b"] }], date)]);
    expect(app.createNote).toHaveBeenCalledTimes(1);
    expect(app.insertNoteContent).toHaveBeenCalledTimes(2);
    const decisions = await readSuggestionDecisions(app);
    expect([...decisions.appliedNoteUuids]).toEqual(["n2"]);
    expect([...decisions.rejectedTagsByNoteUuid.get("n1")]).toEqual(["a"]);
  });

  it("treats a missing note or failed read as no decisions", async () => {
    const decisions = await readSuggestionDecisions({ findNote: jest.fn(async () => { throw new Error("offline"); }) });
    expect(decisions.appliedNoteUuids.size).toBe(0);
  });
});
