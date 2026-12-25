// The pager widgets share under a paged list: a Previous chevron, the page numbers with the current one filled and the
// far ones elided, and a Next chevron. It is sized between a compact "1 / 2" indicator and full-size page buttons,
// large enough to hit easily without taking a list row's worth of height. A widget that pages from its header bar asks
// for the header tone, which is smaller and drawn in the header's text color. Renders nothing for a single page.
import "dashboard/styles/widget-pager.scss";

// Page numbers the pager shows at most before it elides the ones far from the current page.
const MAXIMUM_PAGE_NUMBERS_SHOWN = 5;

// ----------------------------------------------------------------------------------------------
// @desc The pages the pager names, as zero-based indexes, with null where a run of pages is elided. Up to
//   MAXIMUM_PAGE_NUMBERS_SHOWN pages are all named; past that the first, the last, and the current page with its
//   neighbors are.
// @param {number} pageIndex - The current page, from 0.
// @param {number} pageCount - Pages there are.
// @returns {Array<number|null>} Such as [0, null, 4, 5, 6, null, 9].
export function pagerEntries(pageIndex, pageCount) {
  const allIndexes = Array.from({ length: pageCount }, (_unused, index) => index);
  if (pageCount <= MAXIMUM_PAGE_NUMBERS_SHOWN) return allIndexes;
  const namedIndexes = allIndexes.filter(index => index === 0 || index === pageCount - 1 || Math.abs(index - pageIndex) <= 1);
  const entries = [];
  namedIndexes.forEach((index, position) => {
    const previousIndex = namedIndexes[position - 1];
    if (position > 0 && index - previousIndex === 2) entries.push(previousIndex + 1);
    else if (position > 0 && index - previousIndex > 2) entries.push(null);
    entries.push(index);
  });
  return entries;
}

// ----------------------------------------------------------------------------------------------
// @desc Page through a list: Previous, the page numbers, and Next.
// @param {object} props - An object with the following properties:
//   - {string} [label="Pages"] - The navigation's accessible name, such as "Suggestion pages"
//   - {function} onPageChange - (pageIndex) => void, given the zero-based page chosen
//   - {number} pageCount - Pages there are
//   - {number} pageIndex - The current page, from 0
//   - {string} [tone="body"] - "body" under a list, or "header" inside a widget's header bar
// @returns {JSX.Element|null} The pager, or null when there is only one page.
export default function WidgetPager({ label = "Pages", onPageChange, pageCount, pageIndex, tone = "body" }) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label={label} className={`widget-pager${ tone === "header" ? " widget-pager--header" : "" }`}>
      <button aria-label="Previous page" className="widget-pager-step" disabled={pageIndex === 0}
        onClick={() => onPageChange(pageIndex - 1)} title="Previous page" type="button">
        <PagerChevron direction="previous" />
      </button>
      {pagerEntries(pageIndex, pageCount).map((entry, entryIndex) => (entry === null ? (
        <span aria-hidden="true" className="widget-pager-gap" key={`gap-${ entryIndex }`}>…</span>
      ) : (
        <button aria-current={entry === pageIndex ? "page" : undefined} aria-label={`Page ${ entry + 1 }`}
          className={`widget-pager-number${ entry === pageIndex ? " widget-pager-number--current" : "" }`}
          key={entry} onClick={() => onPageChange(entry)} type="button">{entry + 1}</button>
      )))}
      <button aria-label="Next page" className="widget-pager-step" disabled={pageIndex >= pageCount - 1}
        onClick={() => onPageChange(pageIndex + 1)} title="Next page" type="button">
        <PagerChevron direction="next" />
      </button>
    </nav>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc A chevron for the Previous or Next button, drawn in the button's text color.
// @param {object} props - { direction }: "previous" or "next".
// @returns {JSX.Element} The icon.
function PagerChevron({ direction }) {
  const points = direction === "previous" ? "15 5 8 12 15 19" : "9 5 16 12 9 19";
  return (
    <svg aria-hidden="true" className="widget-pager-chevron" fill="none" height="16" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24" width="16">
      <polyline points={points} />
    </svg>
  );
}
