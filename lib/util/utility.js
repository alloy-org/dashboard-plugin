// Markdown used in dashboard previews and plain-text task labels.
import { marked, parseInline, TextRenderer } from "marked";
import { sanitizeDashboardHtml } from "util/sanitize-dashboard-html";

marked.use({ breaks: true, gfm: true });

// ----------------------------------------------------------------------------------------------
// @desc Expand Rich Footnotes before sanitizing so that their placeholders survive Markdown parsing
//   and the generated links are checked together with the surrounding markup.
// @param {string} text - Markdown section or full note.
// @param {Function} [expandFootnotes] - Replaces placeholders with their formatted links.
// @returns {string} Sanitized block HTML.
export function renderBlockMarkdown(text, expandFootnotes) {
  if (!text) return "";
  const html = marked.parse(text);
  return sanitizeDashboardHtml(expandFootnotes ? expandFootnotes(html) : html);
}

// ----------------------------------------------------------------------------------------------
// @desc Render inline content without a paragraph wrapper, checking any expanded footnotes last.
// @param {string} text - Markdown in a task or label.
// @param {Function} [expandFootnotes] - Replaces placeholders with their formatted links.
// @returns {string} Sanitized inline HTML.
export function renderMarkdown(text, expandFootnotes) {
  if (!text) return "";
  const html = marked.parseInline(text);
  return sanitizeDashboardHtml(expandFootnotes ? expandFootnotes(html) : html);
}

// ------------------------------------------------------------------------------------------
// [Claude claude-sonnet-4-6] Task: strip inline markdown formatting to produce plain text
// Prompt: "remove any markdown formatting from task text when prefilling DaySketch rows"
// @description Removes inline markdown syntax from a string, returning plain text.
//   Delegates standard GFM (bold, italic, code, strikethrough, links, images) to
//   marked's built-in TextRenderer. Pre-processes the two Amplenote-specific constructs
//   that marked doesn't know about: ==highlight== syntax and [^N] footnote references.
// @param {string} text - Raw markdown string
// @returns {string} Plain text with all inline formatting syntax removed
export function stripMarkdown(text) {
  if (!text) return "";
  const preprocessed = text
    .replace(/\[([^\]]+)\]\[\^?\d+\]/g, "$1")   // footnote ref links [text][^1] → text
    .replace(/\[\^[^\]]*\]/g, "")               // bare footnote markers [^1]
    .replace(/==([^=]+)==/g, "$1");             // Amplenote highlight ==text==
  return parseInline(preprocessed, { renderer: new TextRenderer() }).trim();
}
