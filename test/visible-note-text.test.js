// Tests for the visible-text measure: what a reader sees in a note once hidden sections, comments, footnote
// definitions, images, link targets, and markdown markers are set aside.
import { markdownWithoutHiddenSections, visibleCharacterCount, visibleNoteText } from "util/visible-note-text";

// A daily jot whose only content is its omitted "Completed tasks" section and the footnotes its tasks cite.
const HIDDEN_ONLY_JOT = "\\\n\n# Completed tasks<!-- {\"omit\":true} -->\n\n"
  + "- [x] How can we fold the [ROI stats into one page][^1] <!-- {\"uuid\":\"1b3e\",\"completedAt\":1797612468} -->\n\n"
  + "[^1]: [ROI stats into one page]()\n\n    ![](https://images.amplenote.com/a/025657ad.png)\n\n";

describe("visible note text", () => {
  it("finds nothing visible in a jot holding only hidden content", () => {
    expect(HIDDEN_ONLY_JOT.trim().length).toBeGreaterThan(200);
    expect(visibleNoteText(HIDDEN_ONLY_JOT)).toBe("");
    expect(visibleCharacterCount(HIDDEN_ONLY_JOT)).toBe(0);
  });

  it("keeps link and footnote labels, drops targets, comments, images, and markers", () => {
    const content = "# Plan\n- [ ] Call [Dana](https://example.com) <!-- {\"uuid\":\"x\"} -->\n**Bold** idea with [a note][^2] \\\n"
      + "![](https://images.amplenote.com/x.png)\n\n[^2]: [a note]()\n\n    Hidden footnote body";
    expect(visibleNoteText(content)).toBe("Plan Call Dana Bold idea with a note");
  });

  it("hides an omitted section only through the next heading of the same or a higher level", () => {
    const content = "Intro\n## Done<!-- {\"omit\":true} -->\n- [x] Old\n### Detail\nStill hidden\n## Next\nShown";
    expect(markdownWithoutHiddenSections(content)).toBe("Intro\n## Next\nShown");
    expect(visibleNoteText(content)).toBe("Intro Next Shown");
  });

  it("treats anything that is not a string as empty", () => {
    expect(visibleCharacterCount(null)).toBe(0);
    expect(markdownWithoutHiddenSections(undefined)).toBe("");
  });
});
