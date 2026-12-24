// Suggested Actions: contextual recommendations the user can act on in one click. Its first kind suggests tags for
// recently created, untagged, out-of-domain, or frequently opened notes, rated against the tags the user already
// files recent notes under. A band under the header counts the notes and applies every row shown. Each row shows a
// note with the tags it already has, the tags that fit it as toggles with the best one selected (unless applying it
// would create a new tag), and an Apply button; an applied row stays in place with an Undo until the next load. Rows are
// ordered by score and paged, three to a page per cell of height the user gave the widget (six when it is two cells
// tall), fewer when its height fits fewer, with numbered pages in the footer. A row that stays on screen for ten seconds
// while the dashboard is visible is counted as seen once per load, which lowers its score on later loads.
import { useWidgetLoadedEvent } from "dashboard/dashboard-load-tracking";
import "dashboard/styles/suggested-actions.scss";
import { SEEN_DWELL_MILLISECONDS, suggestionsByScore } from "dashboard/suggested-actions/suggested-actions-score";
import { applySuggestedTags, dismissTagSuggestion, loadTagSuggestionsOnce, recordSuggestionsSeen,
  undoAppliedTags } from "dashboard/suggested-actions/suggested-actions-service";
import { ADDITIONAL_TAG_MINIMUM_RATING } from "dashboard/suggested-actions/tag-fit-rating";
import { CANDIDATE_REASON } from "dashboard/suggested-actions/tag-note-candidates";
import WidgetWrapper, { WidgetSizeContext } from "dashboard/widget-wrapper";
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { logIfEnabled } from "util/log";

// Page numbers the pager shows at most before it elides the ones far from the current page.
const MAXIMUM_PAGE_NUMBERS_SHOWN = 5;
// Rows on a page per cell of height the widget has: the most a page holds, before the widget has measured how many
// fit, and on a phone, where the widget grows to its content.
export const SUGGESTIONS_PER_CELL_HEIGHT = 3;
const DAY_MILLISECONDS = 86400000;
const NOTE_STATUS = Object.freeze({ applied: "applied", applying: "applying", dismissed: "dismissed", dismissing: "dismissing", undoing: "undoing" });
const BUSY_STATUSES = new Set([NOTE_STATUS.applying, NOTE_STATUS.dismissing, NOTE_STATUS.undoing]);
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// ----------------------------------------------------------------------------------------------
// @desc Render the Suggested Actions widget. The suggestions the dashboard read when placing the widget are shown at
//   once, and replaced when the load that rates new notes finishes.
// @param {object} props - { app, initialSuggestions }.
// @returns {JSX.Element} The widget.
export default function SuggestedActionsWidget({ app, initialSuggestions = null }) {
  const [reloadCount, setReloadCount] = useState(0);
  const { error, progress, result } = useTagSuggestions(app, { initialSuggestions, reloadCount });
  useWidgetLoadedEvent("suggested-actions", result !== null && !error, !!error);
  const orderedSuggestions = useMemo(() => suggestionsByScore(result?.suggestions || []), [result]);
  const { noteStates, runNoteAction } = useNoteStates(reloadCount);
  const { selectedTagsFor, toggleTag } = useSelectedTags(reloadCount);
  const statusFor = suggestion => noteStates[suggestion.noteUuid]?.status || null;
  const visibleSuggestions = orderedSuggestions.filter(suggestion => statusFor(suggestion) !== NOTE_STATUS.dismissed);
  const openSuggestions = visibleSuggestions.filter(suggestion => statusFor(suggestion) !== NOTE_STATUS.applied);
  const listRef = useRef(null);
  const cellSizing = useContext(WidgetSizeContext);
  const maximumPageSize = SUGGESTIONS_PER_CELL_HEIGHT * Math.max(1, Number(cellSizing?.gridHeightSize) || 1);
  const pageSize = useFittingPageSize(listRef, visibleSuggestions.length, maximumPageSize);
  const [pageIndex, setPageIndex] = useState(0);
  const pageCount = Math.max(1, Math.ceil(visibleSuggestions.length / pageSize));
  const shownPageIndex = Math.min(pageIndex, pageCount - 1);
  const shownSuggestions = visibleSuggestions.slice(shownPageIndex * pageSize, (shownPageIndex + 1) * pageSize);
  const shownOpenSuggestions = shownSuggestions.filter(suggestion => !statusFor(suggestion));
  useSeenSuggestionCounting(app, shownOpenSuggestions.map(suggestion => suggestion.noteUuid));

  const applySuggestion = useCallback(suggestion => {
    const tags = _orderedSelectedTags(suggestion, selectedTagsFor(suggestion));
    if (!tags.length) return Promise.resolve();
    return runNoteAction(suggestion.noteUuid, NOTE_STATUS.applying, async () => {
      const { appliedTags } = await applySuggestedTags(app, { noteUuid: suggestion.noteUuid, tags });
      return { appliedTags, status: NOTE_STATUS.applied };
    });
  }, [app, runNoteAction, selectedTagsFor]);
  const dismissSuggestion = useCallback(suggestion => runNoteAction(suggestion.noteUuid, NOTE_STATUS.dismissing, async () => {
    await dismissTagSuggestion(app, suggestion.noteUuid);
    return { status: NOTE_STATUS.dismissed };
  }), [app, runNoteAction]);
  const undoSuggestion = useCallback((suggestion, appliedTags) => runNoteAction(suggestion.noteUuid, NOTE_STATUS.undoing, async () => {
    await undoAppliedTags(app, { noteUuid: suggestion.noteUuid, tags: appliedTags });
    return null;
  }), [app, runNoteAction]);
  const applyAllShown = async () => {
    for (const suggestion of shownOpenSuggestions) await applySuggestion(suggestion);
  };

  const refresh = () => setReloadCount(count => count + 1);
  return (
    <WidgetWrapper subtitle="" widgetId="suggested-actions">
      {result ? (
        <SuggestedActionsSummary applyAllCount={shownOpenSuggestions.length >= 2 ? shownOpenSuggestions.length : 0}
          isBestGuessOnly={openSuggestions.length > 0 && openSuggestions.every(_isBestGuess)} onApplyAll={applyAllShown}
          onRefresh={refresh} openCount={openSuggestions.length} />
      ) : null}
      {error || result === null || !visibleSuggestions.length ? (
        <SuggestedActionsMessage error={error} progress={progress} result={result} />
      ) : (
        <ul className="suggested-actions-list" ref={listRef}>
          {shownSuggestions.map(suggestion => (
            <TagSuggestionRow app={app} key={suggestion.noteUuid} noteState={noteStates[suggestion.noteUuid] || null}
              onApply={applySuggestion} onDismiss={dismissSuggestion} onToggleTag={toggleTag} onUndo={undoSuggestion}
              selectedTags={selectedTagsFor(suggestion)} suggestion={suggestion} />
          ))}
        </ul>
      )}
      {result ? (
        <SuggestedActionsFooter itemCount={visibleSuggestions.length} onPageChange={setPageIndex} pageCount={pageCount}
          pageIndex={shownPageIndex} pageSize={pageSize} result={result} />
      ) : null}
    </WidgetWrapper>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc The tags a row starts with selected: its best-rated tag, unless applying that tag would create it. A new tag is
//   only ever applied by the user checking it.
// @param {object} suggestion - { recommendations }, best first.
// @returns {Set<string>} The selection, empty when the best-rated tag is new.
export function defaultSelectedTags(suggestion) {
  const topRecommendations = suggestion.recommendations.slice(0, 1);
  const existingTopRecommendations = topRecommendations.filter(recommendation => !recommendation.isNewTag);
  const topTags = existingTopRecommendations.map(({ tag }) => tag);
  return new Set(topTags);
}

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
// @desc The line under a note's opening, saying why it was chosen. A note chosen as untagged (or chosen for no
//   recorded reason) reads "No tags" when it has none (the tags it has sit beside its name), then its open tasks or,
//   without tasks, its length, then when it was last updated. Otherwise a frequently opened note reads how often it was
//   opened, and a note with tasks outside every task domain reads how many.
// @param {object} suggestion - { contentLength, hasTasks, noteTags, noteUpdatedAt, openCount, reasons, taskCount }.
// @param {Date} [now=new Date()] - The time "today" is measured from.
// @returns {string} Parts joined with " · ".
export function suggestionMetaText(suggestion, now = new Date()) {
  const reasons = suggestion.reasons || [];
  const taskCount = suggestion.taskCount;
  const tasksText = taskCount > 0 ? `${ taskCount } task${ taskCount === 1 ? "" : "s" }` : taskCount == null && suggestion.hasTasks ? "has tasks" : "";
  if (!reasons.includes(CANDIDATE_REASON.untagged)) {
    if (reasons.includes(CANDIDATE_REASON.frequentlyOpened)) return `Opened ${ suggestion.openCount ?? "50+" } times in 3 months`;
    if (reasons.includes(CANDIDATE_REASON.outsideTaskDomain)) return `${ tasksText || "Tasks" } outside your task domains`;
  }
  const parts = (suggestion.noteTags || []).length ? [] : ["No tags"];
  if (tasksText) parts.push(tasksText);
  else if (suggestion.contentLength > 0) parts.push(`${ suggestion.contentLength.toLocaleString() } characters`);
  const updatedText = _updatedText(suggestion.noteUpdatedAt, now);
  if (updatedText) parts.push(updatedText);
  return parts.join(" · ");
}

// ----------------------------------------------------------------------------------------------
// @desc The hover text of a recommended tag: its 0–100 relevance, the model's own rating when the hierarchy adjustment
//   changed it, and whether applying it creates the tag.
// @param {object} recommendation - { isNewTag, modelRating, rating, tag }; modelRating is absent on a suggestion
//   stored before it was recorded.
// @returns {string} Such as "music · Relevance: 76 of 100 (decision model rated 78; 2 off for a better-rated sub-tag)".
export function tagChipTitle({ isNewTag, modelRating, rating, tag }) {
  const adjustment = Number.isFinite(modelRating) && modelRating !== rating
    ? ` (decision model rated ${ modelRating }; ${ modelRating - rating } off for a better-rated sub-tag)` : "";
  const newTagText = isNewTag ? " · Applying it creates this new tag" : "";
  return `${ tag } · Relevance: ${ rating } of 100${ adjustment }${ newTagText }`;
}

// ----------------------------------------------------------------------------------------------
// @desc A chevron for the pager's Previous or Next button, drawn in the button's text color.
// @param {object} props - { direction }: "previous" or "next".
// @returns {JSX.Element} The icon.
function PagerChevron({ direction }) {
  const points = direction === "previous" ? "15 5 8 12 15 19" : "9 5 16 12 9 19";
  return (
    <svg aria-hidden="true" className="suggested-actions-page-chevron" fill="none" height="22" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24" width="22">
      <polyline points={points} />
    </svg>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc The bar under the list: what is still to rate or failed, and, when there is more than one page, the rows
//   shown out of all of them ("1–3 of 5"), Previous, the page numbers with the current one filled, and Next. Renders
//   nothing when it has neither.
// @param {object} props - { itemCount, onPageChange, pageCount, pageIndex, pageSize, result }.
// @returns {JSX.Element|null} The footer.
function SuggestedActionsFooter({ itemCount, onPageChange, pageCount, pageIndex, pageSize, result }) {
  const statusParts = [];
  if (result.unratedCount > 0) statusParts.push(`${ result.unratedCount } more note${ result.unratedCount === 1 ? "" : "s" } to rate on refresh.`);
  if (result.ratingError) statusParts.push(`Rating stopped: ${ result.ratingError }`);
  const statusText = statusParts.join(" ");
  if (!statusText && pageCount <= 1) return null;
  const firstShown = pageIndex * pageSize + 1;
  const lastShown = Math.min(itemCount, firstShown + pageSize - 1);
  const rangeText = firstShown === lastShown ? `${ firstShown } of ${ itemCount }` : `${ firstShown }–${ lastShown } of ${ itemCount }`;
  return (
    <div className="suggested-actions-footer">
      {statusText ? <p className="suggested-actions-footer-status" title={statusText}>{statusText}</p> : null}
      {pageCount > 1 ? <span className="suggested-actions-page-range">{rangeText}</span> : null}
      {pageCount > 1 ? (
        <nav aria-label="Suggestion pages" className="suggested-actions-pager">
          <button aria-label="Previous page" className="suggested-actions-page-step" disabled={pageIndex === 0}
            onClick={() => onPageChange(pageIndex - 1)} type="button">
            <PagerChevron direction="previous" /><span className="suggested-actions-page-step-label">Previous</span>
          </button>
          <span className="suggested-actions-page-numbers">
            {pagerEntries(pageIndex, pageCount).map((entry, entryIndex) => (entry === null ? (
              <span aria-hidden="true" className="suggested-actions-page-gap" key={`gap-${ entryIndex }`}>…</span>
            ) : (
              <button aria-current={entry === pageIndex ? "page" : undefined} aria-label={`Page ${ entry + 1 }`}
                className={`suggested-actions-page-number${ entry === pageIndex ? " suggested-actions-page-number--current" : "" }`}
                key={entry} onClick={() => onPageChange(entry)} type="button">{entry + 1}</button>
            )))}
          </span>
          <button aria-label="Next page" className="suggested-actions-page-step" disabled={pageIndex >= pageCount - 1}
            onClick={() => onPageChange(pageIndex + 1)} type="button">
            <span className="suggested-actions-page-step-label">Next</span><PagerChevron direction="next" />
          </button>
        </nav>
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc The widget's place-holding message: an error, loading with rating progress, a missing provider, or nothing
//   left to suggest.
// @param {object} props - { error, progress, result }.
// @returns {JSX.Element} The message.
function SuggestedActionsMessage({ error, progress, result }) {
  let text;
  if (error) text = `Couldn't load suggestions: ${ error }`;
  else if (result === null) text = `Looking for notes to tag…${ progress ? ` Rating note ${ progress.ratedCount + 1 } of ${ progress.totalCount }…` : "" }`;
  else if (result.providerMissing) text = "Add a Jev, OpenAI, or AI provider key in Dashboard settings to get tag suggestions.";
  else text = "All caught up — no tag suggestions right now.";
  return <p className="suggested-actions-message">{text}</p>;
}

// ----------------------------------------------------------------------------------------------
// @desc The band under the header: how many notes could use a tag, or have only a possible one when every open
//   suggestion is a best guess, a Refresh button, and Apply all for the rows on this page when two or more are open.
// @param {object} props - { applyAllCount, isBestGuessOnly, onApplyAll, onRefresh, openCount }: applyAllCount is 0 to
//   hide Apply all.
// @returns {JSX.Element} The band.
function SuggestedActionsSummary({ applyAllCount, isBestGuessOnly, onApplyAll, onRefresh, openCount }) {
  const notesText = `${ openCount } note${ openCount === 1 ? "" : "s" }`;
  const countText = !openCount ? "No notes waiting for a tag" : isBestGuessOnly ? `${ notesText } with a possible tag` : `${ notesText } could use a tag`;
  return (
    <div className="suggested-actions-summary">
      <span className="suggested-actions-summary-count">{countText}</span>
      <button aria-label="Refresh suggestions" className="suggested-actions-refresh-button" onClick={onRefresh}
        title="Look for more suggestions" type="button">↻</button>
      {applyAllCount ? (
        <button className="suggested-actions-apply-all" onClick={onApplyAll} type="button">{`Apply all ${ applyAllCount } shown`}</button>
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc A recommended tag as a toggle: a check when selected, a + for a tag that does not exist yet, and a #
//   otherwise; the tag's parents in regular weight and its own name in bold; a "new tag" badge when applying it creates
//   the tag; then its fit rating, marked as a best guess when no tag fit the note well. Hovering shows the relevance.
// @param {object} props - { isBestGuess, isDisabled, isSelected, onToggle, recommendation }: recommendation is
//   { isNewTag, modelRating, rating, tag }.
// @returns {JSX.Element} The chip.
function TagChip({ isBestGuess, isDisabled, isSelected, onToggle, recommendation }) {
  const { isNewTag, rating, tag } = recommendation;
  const { leaf, parentPath } = _tagParts(tag);
  const unselectedMark = isNewTag ? "+" : "#";
  const chipClassName = `suggested-actions-tag-chip${ isSelected ? " suggested-actions-tag-chip--selected" : "" }${
    isNewTag ? " suggested-actions-tag-chip--new" : "" }`;
  return (
    <label className={chipClassName} title={tagChipTitle(recommendation)}>
      <input checked={isSelected} className="suggested-actions-tag-input" disabled={isDisabled} onChange={onToggle} type="checkbox" />
      <span aria-hidden="true" className="suggested-actions-tag-mark">{isSelected ? "✓" : unselectedMark}</span>
      <span className="suggested-actions-tag-name">{parentPath}<strong>{leaf}</strong></span>
      {isNewTag ? <span className="suggested-actions-new-tag-badge">new tag</span> : null}
      <span className="suggested-actions-tag-rating">{isBestGuess ? `${ rating } · best guess` : rating}</span>
    </label>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc One note's suggestion: the note's name with the tags it has, its opening and a summary line, its recommended tags as toggles, Apply,
//   and Dismiss. Once applied, the row becomes a confirmation with Undo.
// @param {object} props - { app, noteState, onApply, onDismiss, onToggleTag, onUndo, selectedTags, suggestion }.
// @returns {JSX.Element} The list item.
function TagSuggestionRow({ app, noteState, onApply, onDismiss, onToggleTag, onUndo, selectedTags, suggestion }) {
  const { excerpt, noteName, noteTags = [], noteUuid, recommendations } = suggestion;
  const status = noteState?.status || null;
  const isBusy = BUSY_STATUSES.has(status);
  const errorText = noteState?.error ? <p className="suggested-actions-error">{noteState.error}</p> : null;
  if (status === NOTE_STATUS.applied || status === NOTE_STATUS.undoing) {
    const appliedTags = noteState.appliedTags || [];
    return (
      <li className="suggested-actions-item suggested-actions-item--applied">
        <span aria-hidden="true" className="suggested-actions-applied-mark">✓</span>
        <div className="suggested-actions-applied-summary">
          <strong className="suggested-actions-applied-name">{noteName}</strong>
          <span className="suggested-actions-applied-tags">
            Tagged {appliedTags.map(tag => <code className="suggested-actions-note-tag" key={tag}>{tag}</code>)}
          </span>
        </div>
        <button className="suggested-actions-undo-button" disabled={isBusy} onClick={() => onUndo(suggestion, appliedTags)} type="button">
          {status === NOTE_STATUS.undoing ? "Undoing…" : "Undo"}</button>
        {errorText}
      </li>
    );
  }
  const orderedTags = _orderedSelectedTags(suggestion, selectedTags);
  const isBestGuess = _isBestGuess(suggestion);
  const leafNames = orderedTags.map(tag => _tagParts(tag).leaf);
  const applyDetail = leafNames.length > 1 ? `${ leafNames[0] } +${ leafNames.length - 1 }` : leafNames[0] || "to apply";
  const tagCountLabel = orderedTags.length > 1 ? `Apply ${ orderedTags.length } tags` : orderedTags.length ? "Apply tag" : "Pick a tag";
  const applyLabel = status === NOTE_STATUS.applying ? "Tagging…" : tagCountLabel;
  return (
    <li className="suggested-actions-item">
      <div className="suggested-actions-note">
        <div className="suggested-actions-note-heading">
          <button className="suggested-actions-note-link" onClick={() => app.navigate(`https://www.amplenote.com/notes/${ noteUuid }`)}
            title={`Open "${ noteName }"`} type="button">{noteName}</button>
          {noteTags.map(tag => <code className="suggested-actions-note-tag" key={tag}>{tag}</code>)}
        </div>
        {excerpt ? <p className="suggested-actions-excerpt">{excerpt}</p> : null}
        <p className="suggested-actions-meta">{suggestionMetaText(suggestion)}</p>
      </div>
      <div aria-label={`Tags for ${ noteName }`} className="suggested-actions-tag-list" role="group">
        {recommendations.map(recommendation => (
          <TagChip isBestGuess={isBestGuess} isDisabled={isBusy} isSelected={selectedTags.has(recommendation.tag)}
            key={recommendation.tag} onToggle={() => onToggleTag(suggestion, recommendation.tag)} recommendation={recommendation} />
        ))}
      </div>
      <button className={`suggested-actions-apply-button${ isBestGuess ? " suggested-actions-apply-button--tentative" : "" }`} disabled={isBusy || !orderedTags.length} onClick={() => onApply(suggestion)}
        type="button">
        <span className="suggested-actions-apply-label">{applyLabel}</span>
        <span className="suggested-actions-apply-detail">{applyDetail}</span>
      </button>
      <button aria-label={`Dismiss the suggestion for ${ noteName }`} className="suggested-actions-dismiss-button" disabled={isBusy}
        onClick={() => onDismiss(suggestion)} title="Don't suggest tags for this note again" type="button">×</button>
      {errorText}
    </li>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc How many rows fit on a page, up to a maximum. Starting from the maximum, a page that overflows the list loses
//   a row, and a page with room for its tallest row again gains one, below the smallest size that has overflowed and
//   never past the maximum. A change of width or of the maximum forgets that bound and starts again from the maximum.
//   A list as tall as its content, as on a phone, never overflows or has room, so it keeps the maximum.
// @param {object} listRef - Ref to the list element.
// @param {number} itemCount - Rows there are to page through.
// @param {number} maximumPageSize - The most rows a page may hold.
// @returns {number} Rows per page, at least 1.
function useFittingPageSize(listRef, itemCount, maximumPageSize) {
  const [fittedPageSize, setPageSize] = useState(maximumPageSize);
  const pageSize = Math.min(fittedPageSize, maximumPageSize);
  const [, setMeasureCount] = useState(0);
  const overflowSizeRef = useRef(Infinity);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const rows = [...list.children];
    const tallestRowHeight = Math.max(0, ...rows.map(row => row.offsetHeight));
    if (!tallestRowHeight) return;
    if (list.scrollHeight > list.clientHeight + 1) {
      if (pageSize > 1) {
        overflowSizeRef.current = pageSize;
        setPageSize(pageSize - 1);
      }
      return;
    }
    const usedHeight = rows.reduce((sum, row) => sum + row.offsetHeight, 0);
    const hasRoom = list.clientHeight - usedHeight >= tallestRowHeight;
    const canGrow = itemCount > pageSize && pageSize < maximumPageSize && pageSize + 1 < overflowSizeRef.current;
    if (hasRoom && canGrow) setPageSize(pageSize + 1);
  });
  const hasList = itemCount > 0;
  useEffect(() => {
    overflowSizeRef.current = Infinity;
    setPageSize(maximumPageSize);
  }, [maximumPageSize]);
  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver !== "function") return undefined;
    let lastWidth = list.clientWidth;
    const observer = new ResizeObserver(() => {
      if (list.clientWidth === lastWidth) return;
      lastWidth = list.clientWidth;
      overflowSizeRef.current = Infinity;
      setPageSize(maximumPageSize);
      setMeasureCount(count => count + 1);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [hasList, listRef, maximumPageSize]);
  return pageSize;
}

// ----------------------------------------------------------------------------------------------
// @desc Count the rows on screen as seen once they have stayed there for SEEN_DWELL_MILLISECONDS while the dashboard
//   is visible. Each note is counted at most once per load, and the rows counted together are written in one update.
//   Changing page, or the dashboard being hidden, restarts the wait for the rows not yet counted.
// @param {object} app - Amplenote app bridge.
// @param {Array<string>} shownNoteUuids - The notes of the open rows on screen.
function useSeenSuggestionCounting(app, shownNoteUuids) {
  const countedNoteUuidsRef = useRef(new Set());
  const shownNoteUuidsKey = shownNoteUuids.join("|");
  useEffect(() => {
    const candidateNoteUuids = shownNoteUuidsKey ? shownNoteUuidsKey.split("|") : [];
    if (!candidateNoteUuids.some(noteUuid => !countedNoteUuidsRef.current.has(noteUuid))) return undefined;
    let dwellTimer = null;
    const countSeen = () => {
      if (document.hidden) return;
      const seenNoteUuids = candidateNoteUuids.filter(noteUuid => !countedNoteUuidsRef.current.has(noteUuid));
      if (!seenNoteUuids.length) return;
      seenNoteUuids.forEach(noteUuid => countedNoteUuidsRef.current.add(noteUuid));
      recordSuggestionsSeen(app, seenNoteUuids).catch(error => logIfEnabled("[SuggestedActions] could not record seen rows", error?.message));
    };
    const startDwell = () => {
      window.clearTimeout(dwellTimer);
      dwellTimer = window.setTimeout(countSeen, SEEN_DWELL_MILLISECONDS);
    };
    const handleVisibilityChange = () => (document.hidden ? window.clearTimeout(dwellTimer) : startDwell());
    if (!document.hidden) startDwell();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearTimeout(dwellTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [app, shownNoteUuidsKey]);
}

// ----------------------------------------------------------------------------------------------
// @desc Each note's in-progress or finished action, and a runner that records it. Cleared when the widget reloads.
// @param {number} reloadCount - Bumped by Refresh.
// @returns {object} { noteStates, runNoteAction }: noteStates maps a note UUID to { appliedTags, error, status };
//   runNoteAction(noteUuid, busyStatus, action) sets busyStatus, awaits action, and stores the state it resolves to,
//   or clears the note's state when it resolves to null, or restores the earlier state with the error when it throws.
function useNoteStates(reloadCount) {
  const [noteStates, setNoteStates] = useState({});
  const noteStatesRef = useRef(noteStates);
  noteStatesRef.current = noteStates;
  useEffect(() => setNoteStates({}), [reloadCount]);
  const runNoteAction = useCallback(async (noteUuid, busyStatus, action) => {
    const previousState = noteStatesRef.current[noteUuid] || null;
    setNoteStates(states => ({ ...states, [noteUuid]: { ...previousState, error: null, status: busyStatus } }));
    try {
      const nextState = await action();
      setNoteStates(states => {
        const otherStates = { ...states };
        delete otherStates[noteUuid];
        return nextState ? { ...otherStates, [noteUuid]: nextState } : otherStates;
      });
    } catch (caughtError) {
      logIfEnabled(`[SuggestedActions] ${ busyStatus } failed`, caughtError);
      const message = caughtError?.message || String(caughtError);
      setNoteStates(states => ({ ...states, [noteUuid]: { ...previousState, error: message, status: previousState?.status || null } }));
    }
  }, []);
  return { noteStates, runNoteAction };
}

// ----------------------------------------------------------------------------------------------
// @desc The tags the user has selected on each row; a row starts with its best-rated tag selected. Cleared when the
//   widget reloads.
// @param {number} reloadCount - Bumped by Refresh.
// @returns {object} { selectedTagsFor(suggestion) => Set, toggleTag(suggestion, tag) }.
function useSelectedTags(reloadCount) {
  const [selectedTagsByNote, setSelectedTagsByNote] = useState({});
  useEffect(() => setSelectedTagsByNote({}), [reloadCount]);
  const selectedTagsFor = useCallback(suggestion => selectedTagsByNote[suggestion.noteUuid] || defaultSelectedTags(suggestion),
    [selectedTagsByNote]);
  const toggleTag = useCallback((suggestion, tag) => setSelectedTagsByNote(selections => {
    const nextTags = new Set(selections[suggestion.noteUuid] || defaultSelectedTags(suggestion));
    if (nextTags.has(tag)) nextTags.delete(tag); else nextTags.add(tag);
    return { ...selections, [suggestion.noteUuid]: nextTags };
  }), []);
  return { selectedTagsFor, toggleTag };
}

// ----------------------------------------------------------------------------------------------
// @desc Load the suggestions, joining a load already in flight, and starting a new one when reloadCount changes.
//   The initial suggestions are shown while the first load runs; a failed load keeps them on screen.
// @param {object} app - Amplenote app bridge.
// @param {object} options - { initialSuggestions, reloadCount }; reloadCount is bumped by the Refresh button.
// @returns {object} { error, progress, result }: result is null while there is nothing to show yet.
function useTagSuggestions(app, { initialSuggestions, reloadCount }) {
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(() => (initialSuggestions?.length ? _initialResult(initialSuggestions) : null));
  const shownResultRef = useRef(result);
  shownResultRef.current = result;
  useEffect(() => {
    let isActive = true;
    setError(null);
    setProgress(null);
    if (reloadCount > 0) setResult(null);
    loadTagSuggestionsOnce(app, { onProgress: nextProgress => isActive && setProgress(nextProgress), reload: reloadCount > 0 })
      .then(loaded => {
        if (isActive) setResult(loaded);
      }).catch(caughtError => {
        if (!isActive) return;
        logIfEnabled("[SuggestedActions] load failed", caughtError);
        if (!shownResultRef.current) setError(caughtError?.message || String(caughtError));
      });
    return () => { isActive = false; };
  }, [app, reloadCount]);
  return { error, progress, result };
}

// ----------------------------------------------------------------------------------------------
// @desc The result shown before the first load finishes, from the suggestions the dashboard already read.
// @param {Array<object>} suggestions - Stored suggestions.
// @returns {object} A result in loadTagSuggestions' shape.
function _initialResult(suggestions) {
  return { providerMissing: false, ratingError: null, suggestions, unratedCount: 0 };
}

// ----------------------------------------------------------------------------------------------
// @desc Whether a suggestion is only a best guess: its best tag rates below the rating extra tags must reach, so the
//   widget offers that one tag alone and asks for a second look before applying it.
// @param {object} suggestion - { recommendations }, best first.
// @returns {boolean} True when the best rating is under ADDITIONAL_TAG_MINIMUM_RATING.
function _isBestGuess(suggestion) {
  const bestRating = suggestion.recommendations[0]?.rating ?? 0;
  return bestRating < ADDITIONAL_TAG_MINIMUM_RATING;
}

// ----------------------------------------------------------------------------------------------
// @desc A row's selected tags in the order they are recommended, best first.
// @param {object} suggestion - { recommendations }.
// @param {Set<string>} selectedTags - The selected tags.
// @returns {Array<string>} The selected tags.
function _orderedSelectedTags(suggestion, selectedTags) {
  const recommendedTags = suggestion.recommendations.map(({ tag }) => tag);
  const orderedTags = recommendedTags.filter(tag => selectedTags.has(tag));
  return orderedTags;
}

// ----------------------------------------------------------------------------------------------
// @desc Split a tag into its parents, with the trailing slash, and its own name.
// @param {string} tag - A tag such as "work/acme/launch".
// @returns {object} { leaf, parentPath }: "launch" and "work/acme/".
function _tagParts(tag) {
  const slashIndex = tag.lastIndexOf("/");
  return { leaf: tag.slice(slashIndex + 1), parentPath: tag.slice(0, slashIndex + 1) };
}

// ----------------------------------------------------------------------------------------------
// @desc When a note was last updated, in words: today, yesterday, a weekday within the past week, or a date.
// @param {string|number|null} updatedAt - The note's update time.
// @param {Date} now - The time "today" is measured from.
// @returns {string} Such as "updated Monday", or an empty string when the time is unknown.
function _updatedText(updatedAt, now) {
  const updatedDate = new Date(typeof updatedAt === "number" ? updatedAt : Date.parse(updatedAt));
  if (Number.isNaN(updatedDate.getTime())) return "";
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfUpdatedDay = new Date(updatedDate.getFullYear(), updatedDate.getMonth(), updatedDate.getDate()).getTime();
  const daysAgo = Math.round((startOfToday - startOfUpdatedDay) / DAY_MILLISECONDS);
  if (daysAgo <= 0) return "updated today";
  if (daysAgo === 1) return "updated yesterday";
  if (daysAgo < 7) return `updated ${ WEEKDAY_NAMES[updatedDate.getDay()] }`;
  return `updated ${ updatedDate.toLocaleDateString(undefined, { day: "numeric", month: "short" }) }`;
}
