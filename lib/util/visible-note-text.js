// Measure the part of a note's markdown that the reader actually sees in the editor. A note's markdown carries a good
// deal the editor hides: sections whose heading is marked {"omit":true} (such as the "Completed tasks" section a daily
// jot collects), task metadata comments, footnote definitions (shown only in their popup), image URLs, link targets,
// and lone "\" lines that stand for blank paragraphs. A note holding only those looks empty, so anything that judges a
// note by its size should measure this text instead of the raw markdown. Host-compatible: no React, DOM, or markdown
// library, so services on either side of the plugin boundary may use it.
import { parsedRichFootnotes } from "util/amplenote-rich-footnotes";

const HEADING_PATTERN = /^\s*(#{1,6})\s/;
const HIDDEN_HEADING_PATTERN = /<!--\s*\{[^}]*"omit"\s*:\s*true[^}]*\}\s*-->/;
const BLANK_PARAGRAPH_PATTERN = /^\s*\\\s*$/;
// List bullets, task checkboxes, numbered items, heading hashes, and quote markers at the start of a line.
const LINE_MARKER_PATTERN = /^\s*(?:[-*+]\s+(?:\[[ xX]?\]\s*)?|\d+[.)]\s+|#{1,6}\s+|>\s*)/gm;

// ----------------------------------------------------------------------------------------------
// @desc Remove every section whose heading carries an {"omit":true} comment, through the next heading of the same or a
//   higher level, and turn lone "\" lines (Amplenote's blank paragraphs) into empty lines. The rest of the markdown,
//   comments and footnotes included, is left as it was, so a caller that renders the result keeps working.
// @param {string|null} content - Note markdown.
// @returns {string} The markdown without hidden sections; "" for anything that is not a string.
export function markdownWithoutHiddenSections(content) {
  if (typeof content !== "string") return "";
  const keptLines = [];
  let hiddenLevel = null;
  for (const line of content.split("\n")) {
    const headingMatch = line.match(HEADING_PATTERN);
    const headingLevel = headingMatch ? headingMatch[1].length : null;
    if (hiddenLevel !== null && headingLevel !== null && headingLevel <= hiddenLevel) hiddenLevel = null;
    if (hiddenLevel === null && headingLevel !== null && HIDDEN_HEADING_PATTERN.test(line)) hiddenLevel = headingLevel;
    if (hiddenLevel !== null) continue;
    keptLines.push(BLANK_PARAGRAPH_PATTERN.test(line) ? "" : line);
  }
  return keptLines.join("\n");
}

// ----------------------------------------------------------------------------------------------
// @desc The text a reader sees in a note, as plain text: hidden sections, footnote definitions, comments, images, and
//   link targets are removed, as are line markers (bullets, checkboxes, heading hashes), inline formatting markers,
//   hard-break backslashes, and backslash escapes. Runs of whitespace collapse to one space.
// @param {string|null} content - Note markdown.
// @returns {string} Visible text; "" when the note shows nothing.
export function visibleNoteText(content) {
  const shownMarkdown = markdownWithoutHiddenSections(content);
  const { body } = parsedRichFootnotes(shownMarkdown);
  const withoutComments = body.replace(/<!--[\s\S]*?-->/g, " ");
  const withoutImages = withoutComments.replace(/!\[[^\]]*\]\([^)]*\)(?:\{[^}]*\})?/g, " ");
  const withFootnoteLabels = withoutImages.replace(/\[([^\]]*)\]\[\^[^\]]*\]/g, "$1").replace(/\[\^[^\]]*\]/g, "");
  const withLinkText = withFootnoteLabels.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  const withoutLineMarkers = withLinkText.replace(LINE_MARKER_PATTERN, "");
  const withoutFormatting = withoutLineMarkers.replace(/\*\*|__|~~|==|`/g, "");
  const withoutHardBreaks = withoutFormatting.replace(/\\$/gm, "");
  const unescapedText = withoutHardBreaks.replace(/\\([\\`*_{}[\]()#+\-.!|~=<>])/g, "$1");
  const visibleText = unescapedText.replace(/\s+/g, " ").trim();
  return visibleText;
}

// ----------------------------------------------------------------------------------------------
// @desc How many characters a reader sees in a note (see visibleNoteText).
// @param {string|null} content - Note markdown.
// @returns {number} The visible text's length; 0 for a note that shows nothing or content that is not a string.
export function visibleCharacterCount(content) {
  return visibleNoteText(content).length;
}
