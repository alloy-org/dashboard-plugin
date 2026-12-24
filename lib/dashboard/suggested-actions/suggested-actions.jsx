// Suggested Actions: contextual recommendations the user can act on in one click. Its first kind suggests tags for
// recently created, untagged, out-of-domain, or frequently opened notes, rated against the tags the user already
// files recent notes under. Each row shows a note, the tags that fit it as toggles with the best one selected, and an
// Apply button; an applied row stays in place with an Undo until the next load. Rows are paged, as many to a page as
// the widget's height fits.
import { useWidgetLoadedEvent } from "dashboard/dashboard-load-tracking";
import "dashboard/styles/suggested-actions.scss";
import { suggestionsByInterest } from "dashboard/suggested-actions/suggested-actions-interest";
import { applySuggestedTags, dismissTagSuggestion, loadTagSuggestionsOnce,
  undoAppliedTags } from "dashboard/suggested-actions/suggested-actions-service";
import { CANDIDATE_REASON } from "dashboard/suggested-actions/tag-note-candidates";
import WidgetWrapper from "dashboard/widget-wrapper";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { logIfEnabled } from "util/log";

// Rows on a page before the widget has measured how many fit, and on a phone, where the widget grows to its content.
export const DEFAULT_PAGE_SIZE = 3;
const DAILY_JOTS_TAG = "daily-jots";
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
  const orderedSuggestions = useMemo(() => suggestionsByInterest(result?.suggestions || []), [result]);
  const { noteStates, runNoteAction } = useNoteStates(reloadCount);
  const { selectedTagsFor, toggleTag } = useSelectedTags(reloadCount);
  const statusFor = suggestion => noteStates[suggestion.noteUuid]?.status || null;
  const visibleSuggestions = orderedSuggestions.filter(suggestion => statusFor(suggestion) !== NOTE_STATUS.dismissed);
  const openCount = visibleSuggestions.filter(suggestion => statusFor(suggestion) !== NOTE_STATUS.applied).length;
  const listRef = useRef(null);
  const pageSize = useFittingPageSize(listRef, visibleSuggestions.length);
  const [pageIndex, setPageIndex] = useState(0);
  const pageCount = Math.max(1, Math.ceil(visibleSuggestions.length / pageSize));
  const shownPageIndex = Math.min(pageIndex, pageCount - 1);
  const shownSuggestions = visibleSuggestions.slice(shownPageIndex * pageSize, (shownPageIndex + 1) * pageSize);
  const shownOpenSuggestions = shownSuggestions.filter(suggestion => !statusFor(suggestion));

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

  const headerActions = shownOpenSuggestions.length >= 2 ? (
    <button className="widget-header-action suggested-actions-apply-all" onClick={applyAllShown} type="button">
      {`Apply all ${ shownOpenSuggestions.length } shown`}
    </button>
  ) : null;
  const subtitle = result && openCount ? `${ openCount } note${ openCount === 1 ? "" : "s" } could use a tag` : "";
  return (
    <WidgetWrapper headerActions={headerActions} subtitle={subtitle} widgetId="suggested-actions">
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
        <SuggestedActionsFooter onPageChange={setPageIndex} onRefresh={() => setReloadCount(count => count + 1)}
          pageCount={pageCount} pageIndex={shownPageIndex} result={result} />
      ) : null}
    </WidgetWrapper>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc The line under a note's name: its tags, its open tasks, how often it was opened when that is why it was
//   chosen, and when it was last updated.
// @param {object} suggestion - { hasTasks, noteTags, noteUpdatedAt, openCount, reasons, taskCount }.
// @param {Date} [now=new Date()] - The time "today" is measured from.
// @returns {string} Parts joined with " · ".
export function suggestionMetaText(suggestion, now = new Date()) {
  const noteTags = suggestion.noteTags || [];
  const subjectTags = noteTags.filter(tag => tag !== DAILY_JOTS_TAG && !tag.startsWith(`${ DAILY_JOTS_TAG }/`));
  const tagText = noteTags.length === 0 ? "No tags" : subjectTags.length === 0 ? "Only daily-jots" : `Tagged ${ subjectTags.join(", ") }`;
  const parts = [tagText];
  if (suggestion.taskCount > 0) parts.push(`${ suggestion.taskCount } task${ suggestion.taskCount === 1 ? "" : "s" }`);
  else if (suggestion.taskCount == null && suggestion.hasTasks) parts.push("has tasks");
  if ((suggestion.reasons || []).includes(CANDIDATE_REASON.frequentlyOpened)) parts.push(`opened ${ suggestion.openCount ?? "50+" }× this quarter`);
  const updatedText = _updatedText(suggestion.noteUpdatedAt, now);
  if (updatedText) parts.push(updatedText);
  return parts.join(" · ");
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
// @desc The bar under the list: what is still to rate or failed, a Refresh button, and the pager when there is more
//   than one page.
// @param {object} props - { onPageChange, onRefresh, pageCount, pageIndex, result }.
// @returns {JSX.Element} The footer.
function SuggestedActionsFooter({ onPageChange, onRefresh, pageCount, pageIndex, result }) {
  const statusParts = [];
  if (result.unratedCount > 0) statusParts.push(`${ result.unratedCount } more note${ result.unratedCount === 1 ? "" : "s" } to rate on refresh.`);
  if (result.ratingError) statusParts.push(`Rating stopped: ${ result.ratingError }`);
  return (
    <div className="suggested-actions-footer">
      <span className="suggested-actions-footer-status" title={statusParts.join(" ")}>{statusParts.join(" ")}</span>
      <button className="suggested-actions-refresh-button" onClick={onRefresh} title="Look for more suggestions" type="button">↻ Refresh</button>
      {pageCount > 1 ? (
        <nav aria-label="Suggestion pages" className="suggested-actions-pager">
          <button aria-label="Previous page" className="suggested-actions-page-button" disabled={pageIndex === 0}
            onClick={() => onPageChange(pageIndex - 1)} type="button">‹</button>
          <span className="suggested-actions-page-label">{`${ pageIndex + 1 } of ${ pageCount }`}</span>
          <button aria-label="Next page" className="suggested-actions-page-button" disabled={pageIndex >= pageCount - 1}
            onClick={() => onPageChange(pageIndex + 1)} type="button">›</button>
        </nav>
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc One note's suggestion: the note with its opening and a summary line, its recommended tags as toggles, Apply,
//   and Dismiss. Once applied, the row becomes a confirmation with Undo.
// @param {object} props - { app, noteState, onApply, onDismiss, onToggleTag, onUndo, selectedTags, suggestion }.
// @returns {JSX.Element} The list item.
function TagSuggestionRow({ app, noteState, onApply, onDismiss, onToggleTag, onUndo, selectedTags, suggestion }) {
  const { excerpt, noteName, noteUuid, recommendations } = suggestion;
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
          <span className="suggested-actions-applied-tags">{`Tagged ${ appliedTags.join(", ") }`}</span>
        </div>
        <button className="suggested-actions-undo-button" disabled={isBusy} onClick={() => onUndo(suggestion, appliedTags)} type="button">
          {status === NOTE_STATUS.undoing ? "Undoing…" : "Undo"}</button>
        {errorText}
      </li>
    );
  }
  const orderedTags = _orderedSelectedTags(suggestion, selectedTags);
  const leafNames = orderedTags.map(tag => _tagParts(tag).leaf);
  const applyDetail = leafNames.length > 1 ? `${ leafNames[0] } +${ leafNames.length - 1 }` : leafNames[0] || "Choose a tag";
  const applyLabel = status === NOTE_STATUS.applying ? "Tagging…" : orderedTags.length > 1 ? `Apply ${ orderedTags.length } tags` : "Apply tag";
  return (
    <li className="suggested-actions-item">
      <div className="suggested-actions-note">
        <button className="suggested-actions-note-link" onClick={() => app.navigate(`https://www.amplenote.com/notes/${ noteUuid }`)}
          title={`Open "${ noteName }"`} type="button">{noteName}</button>
        {excerpt ? <p className="suggested-actions-excerpt">{excerpt}</p> : null}
        <p className="suggested-actions-meta">{suggestionMetaText(suggestion)}</p>
      </div>
      <div aria-label={`Tags for ${ noteName }`} className="suggested-actions-tag-list" role="group">
        {recommendations.map(({ rating, tag }) => (
          <TagChip isDisabled={isBusy} isSelected={selectedTags.has(tag)} key={tag} onToggle={() => onToggleTag(suggestion, tag)}
            rating={rating} tag={tag} />
        ))}
      </div>
      <button className="suggested-actions-apply-button" disabled={isBusy || !orderedTags.length} onClick={() => onApply(suggestion)}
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
// @desc A recommended tag as a toggle: a check when selected and a # otherwise, the tag's parents in regular weight
//   and its own name in bold, then its fit rating.
// @param {object} props - { isDisabled, isSelected, onToggle, rating, tag }.
// @returns {JSX.Element} The chip.
function TagChip({ isDisabled, isSelected, onToggle, rating, tag }) {
  const { leaf, parentPath } = _tagParts(tag);
  return (
    <label className={`suggested-actions-tag-chip${ isSelected ? " suggested-actions-tag-chip--selected" : "" }`}
      title={`${ tag }: fit rating ${ rating } of 100`}>
      <input checked={isSelected} className="suggested-actions-tag-input" disabled={isDisabled} onChange={onToggle} type="checkbox" />
      <span aria-hidden="true" className="suggested-actions-tag-mark">{isSelected ? "✓" : "#"}</span>
      <span className="suggested-actions-tag-name">{parentPath}<strong>{leaf}</strong></span>
      <span className="suggested-actions-tag-rating">{rating}</span>
    </label>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc How many rows fit on a page. Starting from DEFAULT_PAGE_SIZE, a page that overflows the list loses a row,
//   and a page with room for its tallest row again gains one, below the smallest size that has overflowed. A change
//   of width forgets that bound and starts again from the default. A list as tall as its content, as on a phone,
//   never overflows or has room, so it keeps the default.
// @param {object} listRef - Ref to the list element.
// @param {number} itemCount - Rows there are to page through.
// @returns {number} Rows per page, at least 1.
function useFittingPageSize(listRef, itemCount) {
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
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
    if (hasRoom && itemCount > pageSize && pageSize + 1 < overflowSizeRef.current) setPageSize(pageSize + 1);
  });
  const hasList = itemCount > 0;
  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver !== "function") return undefined;
    let lastWidth = list.clientWidth;
    const observer = new ResizeObserver(() => {
      if (list.clientWidth === lastWidth) return;
      lastWidth = list.clientWidth;
      overflowSizeRef.current = Infinity;
      setPageSize(DEFAULT_PAGE_SIZE);
      setMeasureCount(count => count + 1);
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [hasList, listRef]);
  return pageSize;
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
  const selectedTagsFor = useCallback(suggestion => selectedTagsByNote[suggestion.noteUuid] || _defaultSelectedTags(suggestion),
    [selectedTagsByNote]);
  const toggleTag = useCallback((suggestion, tag) => setSelectedTagsByNote(selections => {
    const nextTags = new Set(selections[suggestion.noteUuid] || _defaultSelectedTags(suggestion));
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
// @desc The tags a row starts with selected: its best-rated tag.
// @param {object} suggestion - { recommendations }, best first.
// @returns {Set<string>} The selection.
function _defaultSelectedTags(suggestion) {
  const topTags = suggestion.recommendations.slice(0, 1).map(({ tag }) => tag);
  return new Set(topTags);
}

// ----------------------------------------------------------------------------------------------
// @desc The result shown before the first load finishes, from the suggestions the dashboard already read.
// @param {Array<object>} suggestions - Stored suggestions.
// @returns {object} A result in loadTagSuggestions' shape.
function _initialResult(suggestions) {
  return { providerMissing: false, ratingError: null, suggestions, unratedCount: 0 };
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
