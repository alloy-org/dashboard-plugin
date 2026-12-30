import "dashboard/styles/amplenote-markdown-render.scss";
import tippy from "tippy.js";
import { sanitizeDashboardHtml } from "util/sanitize-dashboard-html";
import { renderBlockMarkdown, renderMarkdown } from "util/utility";

const FOOTNOTE_REF_RE = /\[([^\]]+)\]\[\^?(\d+)\]/g;
const FOOTNOTE_DEF_RE = /\s*\[\^?(\d+)\][.:]\s*/;
const FOOTNOTE_IMAGE_RE = /^!\[([^\]]*)\]\(([^)]+)\)/;
const FOOTNOTE_LINK_RE = /^\[([^\]]*)\]\(([^)]*)\)/;

const VIDEO_URL_RE = /\.(mp4|webm|ogg)(\?|$)/i;
const YOUTUBE_RE = /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/;
const VIMEO_RE = /vimeo\.com\/(\d+)/;

// ----------------------------------------------------------------------------------------------
// @desc Note HTML can also carry footnote metadata, so only accept the shapes used by the popup.
// @param {object} data - Decoded footnote metadata.
// @returns {boolean} Whether the popup can safely iterate the text and media.
function isFootnoteData(data) {
  const validMedia = media => typeof media?.url === "string" && typeof media.alt === "string";
  return typeof data?.url === "string" && typeof data.description === "string"
    && Array.isArray(data.text) && data.text.every(line => typeof line === "string")
    && Array.isArray(data.images) && data.images.every(validMedia)
    && Array.isArray(data.videos) && data.videos.every(validMedia);
}

function isVideoUrl(url) {
  return VIDEO_URL_RE.test(url) || YOUTUBE_RE.test(url) || VIMEO_RE.test(url);
}

function escapeAttr(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ------------------------------------------------------------------------
// [Claude] Task: classify a single footnote-definition body line as link, image/video, or text
// Prompt: "implement rich footnotes with icons and tippy popups showing text, images, video, URL"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
function parseFootnoteLine(line, footnote) {
  const imageMatch = line.match(FOOTNOTE_IMAGE_RE);
  if (imageMatch) {
    const url = imageMatch[2];
    if (isVideoUrl(url)) {
      footnote.videos.push({ alt: imageMatch[1], url });
    } else {
      footnote.images.push({ alt: imageMatch[1], url });
    }
    return;
  }

  const linkMatch = line.match(FOOTNOTE_LINK_RE);
  if (linkMatch) {
    if (!footnote.description && !footnote.url) {
      footnote.description = linkMatch[1] || '';
      footnote.url = linkMatch[2] || '';
    } else {
      footnote.text.push(line);
    }
    return;
  }

  if (line) footnote.text.push(line);
}

// ------------------------------------------------------------------------
// [Claude] Task: split markdown at the first footnote definition; everything after is footnote data
// Prompt: "footnote def can have leading spaces; all content after the match is footnote body"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
function parseFootnotes(markdown) {
  const firstDef = markdown.match(FOOTNOTE_DEF_RE);
  if (!firstDef) {
    return { footnotes: {}, cleanedMarkdown: markdown };
  }

  const cleanedMarkdown = markdown.substring(0, firstDef.index).trimEnd();
  const footnotePart = markdown.substring(firstDef.index);

  const footnotes = {};
  const defRe = new RegExp(FOOTNOTE_DEF_RE.source, 'g');
  let prevId = null;
  let prevEnd = 0;
  let match;

  while ((match = defRe.exec(footnotePart)) !== null) {
    if (prevId !== null) {
      footnotes[prevId] = parseFootnoteBody(footnotePart.substring(prevEnd, match.index));
    }
    prevId = match[1];
    prevEnd = match.index + match[0].length;
  }

  if (prevId !== null) {
    footnotes[prevId] = parseFootnoteBody(footnotePart.substring(prevEnd));
  }

  return { footnotes, cleanedMarkdown };
}

// ------------------------------------------------------------------------
function parseFootnoteBody(body) {
  const fn = { description: '', url: '', images: [], videos: [], text: [] };
  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    if (trimmed) parseFootnoteLine(trimmed, fn);
  }
  return fn;
}

// ------------------------------------------------------------------------
function getIndicatorIcons(fn) {
  const icons = [];
  if (fn.images.length) icons.push({ cls: 'image', title: 'Contains image', symbol: '🖼' });
  if (fn.videos.length) icons.push({ cls: 'video', title: 'Contains video', symbol: '🎬' });
  if (!fn.images.length && !fn.videos.length) {
    if (fn.url) icons.push({ cls: 'url', title: 'Contains link', symbol: '🔗' });
    else if (fn.description || fn.text.length) icons.push({ cls: 'text', title: 'Contains details', symbol: '📝' });
  }
  return icons;
}

// ------------------------------------------------------------------------
// [Claude] Task: build the tippy popup HTML for a single rich footnote
// Prompt: "implement rich footnotes with icons and tippy popups showing text, images, video, URL"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
function buildPopupHtml(fn) {
  const parts = ['<div class="rich-footnote-popup">'];

  if (fn.url) {
    parts.push(
      '<div class="rich-footnote-popup-url">' +
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>' +
      '<polyline points="15 3 21 3 21 9"/>' +
      '<line x1="10" y1="14" x2="21" y2="3"/>' +
      '</svg>' +
      `<a href="${escapeAttr(fn.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(fn.url)}</a>` +
      '</div>'
    );
  }

  if (fn.description) {
    parts.push(`<div class="rich-footnote-popup-text">${escapeHtml(fn.description)}</div>`);
  }

  for (const t of fn.text) {
    parts.push(`<div class="rich-footnote-popup-text">${escapeHtml(t)}</div>`);
  }

  for (const img of fn.images) {
    parts.push(
      '<div class="rich-footnote-popup-media">' +
      `<img src="${escapeAttr(img.url)}" alt="${escapeAttr(img.alt)}" loading="lazy"/>` +
      '</div>'
    );
  }

  for (const vid of fn.videos) {
    const ytMatch = vid.url.match(YOUTUBE_RE);
    const vimeoMatch = vid.url.match(VIMEO_RE);
    if (ytMatch) {
      parts.push(
        '<div class="rich-footnote-popup-media">' +
        `<iframe src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allowfullscreen></iframe>` +
        '</div>'
      );
    } else if (vimeoMatch) {
      parts.push(
        '<div class="rich-footnote-popup-media">' +
        `<iframe src="https://player.vimeo.com/video/${vimeoMatch[1]}" frameborder="0" allowfullscreen></iframe>` +
        '</div>'
      );
    } else {
      parts.push(
        '<div class="rich-footnote-popup-media">' +
        `<video src="${escapeAttr(vid.url)}" controls></video>` +
        '</div>'
      );
    }
  }

  parts.push(
    '<div class="rich-footnote-popup-actions">' +
    '<button class="rich-footnote-popup-close" type="button">CLOSE</button>' +
    '</div>'
  );

  parts.push('</div>');
  return parts.join('');
}

function buildEnhancedLink(renderedText, fn) {
  const icons = getIndicatorIcons(fn);
  const popupData = encodeURIComponent(JSON.stringify({
    url: fn.url,
    description: fn.description,
    text: fn.text,
    images: fn.images,
    videos: fn.videos,
  }));

  const href = fn.url || '#';
  const iconHtml = icons.map(i =>
    `<span class="rich-footnote-indicator rich-footnote-indicator--${i.cls}" title="${i.title}">${i.symbol}</span>`
  ).join('');

  return '<div class="rich-footnote-wrap">' +
    `<a class="rich-footnote-link" href="${escapeAttr(href)}" ` +
    `data-rich-footnote="${popupData}" ` +
    `target="_blank" rel="noopener noreferrer">${renderedText}</a>` +
    iconHtml +
    '</div>';
}

// ------------------------------------------------------------------------
// [Claude] Task: drop-in replacement for renderMarkdown that handles Amplenote Rich Footnotes
// Prompt: "implement rich footnotes with icons and tippy popups showing text, images, video, URL"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
// Process markdown that may contain Amplenote Rich Footnotes.
// Footnote references `[text][^N]` are turned into links with content-type
// indicator icons. Call {@link attachFootnotePopups} on the containing DOM
// element after inserting the returned HTML to wire up the tippy popups.
//
// @param {string} markdown - Raw markdown, potentially with `[^N]:` definitions
// @returns {string} HTML string ready for `dangerouslySetInnerHTML`
export function amplenoteMarkdownRender(markdown) {
  return renderWithRichFootnotes(markdown, renderMarkdown);
}

// ------------------------------------------------------------------------
// @desc Block-level counterpart to amplenoteMarkdownRender, for a whole note rather than the single
//   line of a task or tooltip: headings, lists, tables, and code fences become their own elements, and
//   Rich Footnotes are handled identically. As with the inline version, call attachFootnotePopups on
//   the container after inserting the HTML to give the footnote links their popups.
// @param {string} markdown - Raw markdown, potentially with `[^N]:` footnote definitions.
// @returns {string} HTML string ready for `dangerouslySetInnerHTML`.
// [Claude claude-opus-5 (1M context)] Task: render a full note's markdown, footnotes included
// Prompt: "Ensure that there is a note available to display that includes Rich Footnote content"
export function amplenoteMarkdownRenderBlock(markdown) {
  return renderWithRichFootnotes(markdown, renderBlockMarkdown);
}

// ------------------------------------------------------------------------
// @desc Render markdown with the given marked entry point, replacing every `[text][^N]` reference
//   whose definition exists with a footnote link. References become HTML comments before the markdown
//   is rendered, so neither renderer can mangle a half-built link, and are swapped for the finished
//   links afterwards.
// @param {string} markdown - Raw markdown, potentially with `[^N]:` footnote definitions.
// @param {Function} renderer - renderMarkdown (inline) or renderBlockMarkdown (block-level).
// @returns {string} HTML string.
// [Claude claude-opus-5 (1M context)] Task: share footnote handling between the two render depths
// Prompt: "Ensure that there is a note available to display that includes Rich Footnote content"
function renderWithRichFootnotes(markdown, renderer) {
  if (!markdown) return "";

  const { footnotes, cleanedMarkdown } = parseFootnotes(markdown);

  if (Object.keys(footnotes).length === 0) {
    return renderer(markdown);
  }

  const placeholders = [];

  const withPlaceholders = cleanedMarkdown.replace(FOOTNOTE_REF_RE, (match, text, fnId) => {
    if (!footnotes[fnId]) return match;
    const idx = placeholders.length;
    placeholders.push({ text, fnId });
    return `<!--FNREF:${idx}-->`;
  });

  return renderer(withPlaceholders, html => html.replace(/<!--FNREF:(\d+)-->/g, (match, index) => {
    const placeholder = placeholders[index];
    if (!placeholder) return "";
    const { fnId, text } = placeholder;
    return buildEnhancedLink(renderMarkdown(text), footnotes[fnId]);
  }));
}

// ------------------------------------------------------------------------
// [Claude] Task: attach tippy popups to rendered rich-footnote links inside a DOM container
// Prompt: "first click opens popup; second click while popup is open navigates to URL"
// Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
/**
 * Attach tippy popups to every `.rich-footnote-link[data-rich-footnote]`
 * element inside the given container. Must be called after the HTML from
 * {@link amplenoteMarkdownRender} has been inserted into the DOM.
 *
 * For footnotes with rich content (description, text, images, or video):
 *   - First click → open popup, prevent navigation.
 *   - Second click while popup is already visible → navigate to the URL.
 * For footnotes that have only a URL (no extra content), the link navigates normally.
 *
 * @param {HTMLElement} containerEl - Parent element that contains the rendered links
 */
export function attachFootnotePopups(containerEl) {
  if (!containerEl) return;

  const links = containerEl.querySelectorAll('.rich-footnote-link[data-rich-footnote]');
  for (const link of links) {
    if (link._tippyRichFootnote) continue;

    let data;
    try {
      data = JSON.parse(decodeURIComponent(link.dataset.richFootnote));
    } catch {
      continue;
    }

    if (!isFootnoteData(data)) continue;
    const hasRichContent = !!(
      data.description ||
      data.text?.length ||
      data.images?.length ||
      data.videos?.length
    );

    // URL-only footnotes: leave the link to navigate naturally.
    if (!hasRichContent) continue;

    const popupHtml = sanitizeDashboardHtml(buildPopupHtml(data), { footnotePopup: true });

    const instance = tippy(link, {
      content: popupHtml,
      allowHTML: true,
      interactive: true,
      trigger: 'manual',
      placement: 'bottom-start',
      theme: 'rich-footnote',
      maxWidth: 420,
      arrow: true,
      duration: [150, 100],
      appendTo: () => document.body,
      onShown() {
        const closeBtn = instance.popper.querySelector('.rich-footnote-popup-close');
        if (closeBtn) {
          closeBtn.addEventListener('click', () => instance.hide(), { once: true });
        }
      },
    });

    link._tippyRichFootnote = instance;

    // [Claude] Task: first click opens popup; second click navigates if popup already visible
    // Prompt: "first click opens popup; second click while popup is open navigates to URL"
    // Date: 2026-03-14 | Model: claude-4.6-opus-high-thinking
    link.addEventListener('click', (e) => {
      if (instance.state.isVisible) {
        // Popup already open — let the browser navigate to the href.
        instance.hide();
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      instance.show();
    });
  }
}
