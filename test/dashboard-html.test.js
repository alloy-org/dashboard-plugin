// Exercise rendered Markdown, Rich Footnotes and both tooltip paths with real Tippy DOM nodes.
import { jest } from "@jest/globals";
import { act, createElement, useEffect } from "react";
import { createRoot } from "react-dom/client";

const realTippy = jest.requireActual("../node_modules/tippy.js/dist/tippy.cjs.js").default;
await jest.unstable_mockModule("tippy.js", () => ({ default: realTippy }));

const { default: DashboardTippy, useCanvasTippy } = await import("dashboard/dashboard-tooltip-tippy");
const { amplenoteMarkdownRender, amplenoteMarkdownRenderBlock, attachFootnotePopups } = await import("util/amplenote-markdown-render");
const { renderBlockMarkdown, renderMarkdown } = await import("util/utility");
const { buildTooltipHTML } = await import("victory-value");

// ----------------------------------------------------------------------------------------------
// @desc Mount the same manual tooltip used by Victory Value without requiring a canvas context.
// @param {object} props - The assembled tooltip HTML.
// @returns {null} Tippy mounts the popup on the document body.
function ChartTooltip({ html }) {
  const { show } = useCanvasTippy();
  useEffect(() => { show(html, 0, 0); }, [ html ]);
  return null;
}

// ----------------------------------------------------------------------------------------------
// @desc Inspect actual parsed elements, including attributes normalized by the browser.
// @param {string} html - Output of the renderer under test.
// @returns {HTMLElement} Detached preview.
function previewFromHtml(html) {
  const preview = document.createElement("div");
  preview.innerHTML = html;
  return preview;
}

describe("Dashboard HTML", () => {
  it.each([ renderMarkdown, renderBlockMarkdown, amplenoteMarkdownRender, amplenoteMarkdownRenderBlock ])(
    "keeps formatted links but removes active markup in %p",
    render => {
      const markdown = '[**Docs**](https://example.org/help "Help") ~~old~~ <img alt="Chart" onerror=""> '
        + '<a href="javascript:" onclick="">invalid</a><iframe></iframe><svg></svg><style></style>';
      const preview = previewFromHtml(render(markdown));
      const link = preview.querySelector("a");
      expect(link.href).toBe("https://example.org/help");
      expect(link.title).toBe("Help");
      expect(link.target).toBe("_blank");
      expect(link.rel).toBe("noopener noreferrer");
      expect(link.querySelector("strong").textContent).toBe("Docs");
      expect(preview.querySelector("del").textContent).toBe("old");
      expect(preview.querySelector("img").alt).toBe("Chart");
      expect(preview.querySelectorAll("a[href]")).toHaveLength(1);
      expect(preview.querySelector("iframe, svg, style, [onclick], [onerror]")).toBeNull();
    },
  );

  it("preserves GFM lists, checkboxes, tables, headings, and literal markup in code", () => {
    const markdown = "# Weekly plan\n\n- [x] Done\n\n| Day |\n| --- |\n| Mon |\n\n```html\n<em>literal</em>\n```";
    const preview = previewFromHtml(renderBlockMarkdown(markdown));
    expect(preview.querySelector("h1").textContent).toBe("Weekly plan");
    const checkbox = preview.querySelector('li input[type="checkbox"]');
    expect(checkbox.checked && checkbox.disabled).toBe(true);
    expect(preview.querySelector("td").textContent).toBe("Mon");
    expect(preview.querySelector("pre code").textContent.trim()).toBe("<em>literal</em>");
    expect(preview.querySelector("em")).toBeNull();
  });

  it("retains formatted Rich Footnotes, an image, videos and the close button", () => {
    const markdown = "[**Demo**][^1]\n\n[^1]: [Details](https://example.org)\nMore text\n"
      + "![Chart](https://example.org/chart.png)\n![Clip](https://example.org/demo.mp4)\n"
      + "![Video](https://youtu.be/abcdefghijk)\n![Video](https://vimeo.com/123456)";
    const preview = previewFromHtml(amplenoteMarkdownRenderBlock(markdown));
    attachFootnotePopups(preview);
    const link = preview.querySelector(".rich-footnote-link");
    expect(link.querySelector("strong").textContent).toBe("Demo");
    expect(link.href).toBe("https://example.org/");
    const popup = link._tippyRichFootnote.popper;
    expect(popup.querySelector(".rich-footnote-popup-url a").href).toBe(link.href);
    expect(popup.textContent).toContain("Details");
    expect(popup.textContent).toContain("More text");
    expect(popup.querySelector("img").alt).toBe("Chart");
    expect(popup.querySelector("video").controls).toBe(true);
    expect(Array.from(popup.querySelectorAll("iframe"), frame => frame.src)).toEqual([
      "https://www.youtube.com/embed/abcdefghijk",
      "https://player.vimeo.com/video/123456",
    ]);
    expect(popup.querySelector("button.rich-footnote-popup-close")).not.toBeNull();
    link._tippyRichFootnote.destroy();
  });

  it("opens a detailed footnote on the first click and leaves a URL-only reference as a normal link", () => {
    const markdown = "[Details][^1] [Site][^2]\n\n[^1]: [First line](https://example.org/one)\nSecond line\n"
      + "[^2]: [](https://example.org/two)";
    const preview = previewFromHtml(amplenoteMarkdownRender(markdown));
    document.body.appendChild(preview);
    attachFootnotePopups(preview);
    const [ details, site ] = preview.querySelectorAll(".rich-footnote-link");
    try {
      const click = new MouseEvent("click", { bubbles: true, cancelable: true });
      details.dispatchEvent(click);
      expect(click.defaultPrevented).toBe(true);
      expect(details._tippyRichFootnote.state.isVisible).toBe(true);
      expect(details._tippyRichFootnote.popper.textContent).toContain("Second line");
      expect(site._tippyRichFootnote).toBeUndefined();
      expect(site.href).toBe("https://example.org/two");
    } finally {
      details._tippyRichFootnote?.destroy();
      preview.remove();
    }
  });

  it("checks URLs in expanded Rich Footnotes and again when building the popup", () => {
    const markdown = '[Read][^1]\n\n[^1]: [Details](javascript:)\n![image](javascript:)\n<img onerror="">';
    const preview = previewFromHtml(amplenoteMarkdownRender(markdown));
    const link = preview.querySelector(".rich-footnote-link");
    expect(link.hasAttribute("href")).toBe(false);
    attachFootnotePopups(preview);
    const popup = link._tippyRichFootnote.popper;
    expect(popup.textContent).toContain("Details");
    expect(popup.querySelector("[href], [src], [onerror]")).toBeNull();
    link._tippyRichFootnote.destroy();
  });

  it("ignores unrecognized footnote metadata without interrupting other links", () => {
    const preview = previewFromHtml('<a class="rich-footnote-link" data-rich-footnote="null">Missing</a>');
    attachFootnotePopups(preview);
    expect(preview.querySelector("a")._tippyRichFootnote).toBeUndefined();
  });
});

describe("Dashboard tooltips", () => {
  let container, root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it("sanitizes both initial and updated HTML, preserving plain-text mode", async () => {
    for (const label of [ "First", "Next" ]) {
      const content = `<b onclick="">${ label }</b><iframe></iframe>`;
      await act(async () => root.render(createElement(DashboardTippy, { content }, "Hover")));
      const popup = container.firstChild._tippy.popper;
      expect(popup.querySelector("b").textContent).toBe(label);
      expect(popup.querySelector("[onclick], iframe")).toBeNull();
    }
    const props = { allowHTML: false, content: "<b>literal</b>" };
    await act(async () => root.render(createElement(DashboardTippy, props, "Hover")));
    expect(container.firstChild._tippy.popper.textContent).toBe("<b>literal</b>");
  });

  it("preserves project colors without allowing arbitrary styles in a tooltip", async () => {
    const swatch = "background: var(--dashboard-color-category-1)";
    const content = `<span style="${ swatch }">Project</span><span style="position:fixed">Task</span>`;
    await act(async () => root.render(createElement(DashboardTippy, { content }, "Hover")));
    const popup = container.firstChild._tippy.popper;
    const [ project, task ] = popup.querySelectorAll(".tippy-content span");
    expect(project.getAttribute("style")).toBe(swatch);
    expect(task.hasAttribute("style")).toBe(false);
  });

  it("cleans the complete Victory Value tooltip, including metadata outside the task Markdown", async () => {
    const date = "2025-01-01";
    const task = { content: '**Walk** <img onerror="">', victoryValue: '<em onclick="">4</em>' };
    const html = buildTooltipHTML(0, [ { date } ], { [date]: [ task ] }, []);
    await act(async () => root.render(createElement(ChartTooltip, { html })));
    const popup = document.querySelector(".tippy-content");
    expect(popup.querySelector("strong").textContent).toBe("Walk");
    expect(popup.querySelector(".dashboard-tooltip-row-value em").textContent).toBe("4");
    expect(popup.querySelector("[onclick], [onerror]")).toBeNull();
  });
});
