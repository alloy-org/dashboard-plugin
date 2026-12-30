import createDOMPurify from "dompurify";

const DASHBOARD_POLICY = {
  ALLOW_DATA_ATTR: false,
  ALLOWED_ATTR: [
    "align", "alt", "checked", "class", "colspan", "controls", "data-completedat", "data-crossed-out-at",
    "data-dismissedat", "data-rich-footnote", "disabled", "height", "href", "loading", "role", "rowspan",
    "src", "start", "style", "title", "type", "width",
  ],
  ALLOWED_TAGS: [
    "a", "abbr", "audio", "b", "blockquote", "br", "caption", "code", "col", "colgroup", "dd", "del",
    "details", "div", "dl", "dt", "em", "h1", "h2", "h3", "h4", "h5", "h6", "hr", "i", "img", "input",
    "ins", "kbd", "li", "mark", "ol", "p", "pre", "s", "small", "source", "span", "strike", "strong",
    "sub", "summary", "sup", "table", "tbody", "td", "tfoot", "th", "thead", "tr", "u", "ul", "video", "wbr",
  ],
};
const FOOTNOTE_POLICY = {
  ...DASHBOARD_POLICY,
  ADD_ATTR: [
    "allowfullscreen", "d", "fill", "points", "stroke", "stroke-linecap", "stroke-linejoin",
    "stroke-width", "viewBox", "x1", "x2", "y1", "y2",
  ],
  ADD_TAGS: [ "button", "iframe", "line", "path", "polyline", "svg" ],
};
const FOOTNOTE_VIDEO = /^https:\/\/(?:www\.youtube\.com\/embed\/[\w-]+|player\.vimeo\.com\/video\/\d+)$/;
const PROJECT_SWATCH = /^background: var\(--dashboard-color-category-\d+\)$/;
const purifier = createDOMPurify();

if (purifier.isSupported) purifier.addHook("afterSanitizeAttributes", restrictElement);

// ----------------------------------------------------------------------------------------------
// @desc Only generated project swatches need inline CSS. Previews must not offer editable controls,
//   and popup video frames must use one of the two canonical player URLs.
// @param {Element} element - Element after DOMPurify has checked its attributes and URLs.
function restrictElement(element) {
  if (element.hasAttribute("style") && !PROJECT_SWATCH.test(element.getAttribute("style"))) {
    element.removeAttribute("style");
  }
  if (element.localName === "a" && element.hasAttribute("href")) {
    element.setAttribute("target", "_blank");
    element.setAttribute("rel", "noopener noreferrer");
  }
  if (element.localName === "input") {
    if (element.getAttribute("type") !== "checkbox") element.remove();
    else element.setAttribute("disabled", "");
  }
  if (element.localName === "iframe" && !FOOTNOTE_VIDEO.test(element.getAttribute("src"))) element.remove();
}

// ----------------------------------------------------------------------------------------------
// @desc Clean the completed markup. DOMPurify passes input through on unsupported platforms, where
//   an empty preview is safer than rendering the original string.
// @param {string} html - Final HTML, including any generated links and wrappers.
// @param {object} [options] - Rendering context.
// @param {boolean} [options.footnotePopup] - Whether the popup's close button, external link icon and video are needed.
// @returns {string} HTML for insertion into the dashboard.
export function sanitizeDashboardHtml(html, { footnotePopup = false } = {}) {
  if (!purifier.isSupported || typeof html !== "string" || !html) return "";
  return purifier.sanitize(html, footnotePopup ? FOOTNOTE_POLICY : DASHBOARD_POLICY);
}
