// Suggested Actions: contextual recommendations the user can act on in one click. Its first kind suggests tags for
// recently created, untagged, out-of-domain, or frequently opened notes, rated against the tags the user already
// files recent notes under. A band under the header counts the notes and applies every row shown. Each row shows a
// note with the tags it already has, the tags that fit it as toggles with the best one selected (unless applying it
// would create a new tag), and an Apply button; an applied row stays in place with an Undo until the next load. Rows are
// ordered by score and paged, three to a page per cell of height the user gave the widget (six when it is two cells
// tall), with the shared pager in the footer. Under each note's name its opening is rendered as markdown, clipped to
// two lines. Each tag shows how many notes carry it, on a badge whose color runs from yellow to deep green with its
// relevance; hovering the badge explains both at once. A row that stays on screen for ten seconds
// while the dashboard is visible is counted as seen once per load, which lowers its score on later loads.
import { useWidgetLoadedEvent } from "dashboard/dashboard-load-tracking";
import DashboardTippy from "dashboard/dashboard-tooltip-tippy";
import "dashboard/styles/suggested-actions.scss";
import { SEEN_DWELL_MILLISECONDS, suggestionsByScore } from "dashboard/suggested-actions/suggested-actions-score";
import { applySuggestedTags, dismissTagSuggestion, loadTagSuggestionsOnce, recordSuggestionsSeen,
  undoAppliedTags } from "dashboard/suggested-actions/suggested-actions-service";
import { ADDITIONAL_TAG_MINIMUM_RATING } from "dashboard/suggested-actions/tag-fit-rating";
import { CANDIDATE_REASON } from "dashboard/suggested-actions/tag-note-candidates";
import WidgetPager from "dashboard/widget-pager";
import WidgetWrapper, { WidgetSizeContext } from "dashboard/widget-wrapper";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { amplenoteMarkdownRenderBlock } from "util/amplenote-markdown-render";
import { logIfEnabled } from "util/log";

// Rows on a page per cell of height the widget has. The rows are compact enough for a page to fit its cell; should one
// run taller, the list scrolls rather than dropping a row from the page.
export const SUGGESTIONS_PER_CELL_HEIGHT = 3;
const DAY_MILLISECONDS = 86400000;
const NOTE_STATUS = Object.freeze({ applied: "applied", applying: "applying", dismissed: "dismissed", dismissing: "dismissing", undoing: "undoing" });
const BUSY_STATUSES = new Set([NOTE_STATUS.applying, NOTE_STATUS.dismissing, NOTE_STATUS.undoing]);
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// The words for how well a tag fits, by the lowest relevance each applies from, following the rating rubric's steps.
const RELEVANCE_LABELS = [[95, "Exact match"], [90, "Excellent match"], [80, "Strong match"], [70, "Good match"], [60, "Fair match"],
  [0, "Weak match"]];
// The relevance at which a badge is at its palest yellow, and the one at which it reaches its deepest green.
const RELEVANCE_COLOR_LOWEST = 50;
const RELEVANCE_COLOR_HIGHEST = 100;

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
  const cellSizing = useContext(WidgetSizeContext);
  const pageSize = SUGGESTIONS_PER_CELL_HEIGHT * Math.max(1, Number(cellSizing?.gridHeightSize) || 1);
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
          onRefresh={refresh} openCount={openSuggestions.length} ratingError={result.ratingError} unratedCount={result.unratedCount} />
      ) : null}
      {error || result === null || !visibleSuggestions.length ? (
        <SuggestedActionsMessage error={error} progress={progress} result={result} />
      ) : (
        <ul className="suggested-actions-list">
          {shownSuggestions.map(suggestion => (
            <TagSuggestionRow app={app} key={suggestion.noteUuid} noteState={noteStates[suggestion.noteUuid] || null}
              onApply={applySuggestion} onDismiss={dismissSuggestion} onToggleTag={toggleTag} onUndo={undoSuggestion}
              selectedTags={selectedTagsFor(suggestion)} suggestion={suggestion} />
          ))}
        </ul>
      )}
      {result ? (
        <SuggestedActionsFooter itemCount={visibleSuggestions.length} onPageChange={setPageIndex} pageCount={pageCount}
          pageIndex={shownPageIndex} pageSize={pageSize} />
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
// @desc The words for how well a tag fits a note, from its relevance.
// @param {number} rating - The tag's 0–100 relevance.
// @returns {string} Such as "Strong match".
export function relevanceLabel(rating) {
  const [, label] = RELEVANCE_LABELS.find(([lowestRating]) => rating >= lowestRating);
  return label;
}

// ----------------------------------------------------------------------------------------------
// @desc The colors of a tag's badge, by its relevance: pale yellow at RELEVANCE_COLOR_LOWEST and below, through green,
//   to a deep green at RELEVANCE_COLOR_HIGHEST, with white text once the fill is dark enough to need it.
// @param {number} rating - The tag's 0–100 relevance.
// @returns {object} { background, color }, as inline style values.
export function relevanceBadgeColors(rating) {
  const range = RELEVANCE_COLOR_HIGHEST - RELEVANCE_COLOR_LOWEST;
  const strength = Math.min(1, Math.max(0, (rating - RELEVANCE_COLOR_LOWEST) / range));
  const hue = Math.round(52 + strength * 88);
  const lightness = Math.round(80 - strength * 52);
  const background = `hsl(${ hue } 62% ${ lightness }%)`;
  const color = lightness < 52 ? "#ffffff" : "#1d2125";
  return { background, color };
}

// ----------------------------------------------------------------------------------------------
// @desc What a tag's badge shows and explains. With a count of the notes that carry the tag, the badge shows the count,
//   and its explanation leads with what the count is, then the relevance; a tag no note carries yet shows its relevance.
// @param {object} recommendation - { isNewTag, noteCount, rating, tag }; noteCount is absent when the catalog does
//   not hold the tag.
// @returns {object} { badgeText, tooltipHtml }: badgeText is the number shown, tooltipHtml the hover explanation.
export function tagBadgeDetails({ isNewTag, noteCount, rating, tag }) {
  const relevanceHtml = `<strong>Relevance: ${ rating } of 100</strong> · ${ relevanceLabel(rating) }`;
  const escapedTag = _escapedHtml(tag);
  if (!isNewTag && noteCount > 0) {
    const countHtml = `<strong>${ noteCount }</strong> note${ noteCount === 1 ? "" : "s" } you updated in the past 90 days `
      + `${ noteCount === 1 ? "is" : "are" } tagged <code>${ escapedTag }</code>.`;
    return { badgeText: String(noteCount), tooltipHtml: `<div>${ countHtml }</div><div>${ relevanceHtml }</div>` };
  }
  const explanationHtml = isNewTag ? `You don't have <code>${ escapedTag }</code> yet, so the number is how well it fits this note.`
    : `The number is how well <code>${ escapedTag }</code> fits this note.`;
  return { badgeText: String(rating), tooltipHtml: `<div>${ explanationHtml }</div><div>${ relevanceHtml }</div>` };
}

// ----------------------------------------------------------------------------------------------
// @desc The bar under the list when there is more than one page: the rows shown out of all of them ("1–3 of 5") and
//   the shared pager.
// @param {object} props - { itemCount, onPageChange, pageCount, pageIndex, pageSize }.
// @returns {JSX.Element|null} The footer, or null for a single page.
function SuggestedActionsFooter({ itemCount, onPageChange, pageCount, pageIndex, pageSize }) {
  if (pageCount <= 1) return null;
  const firstShown = pageIndex * pageSize + 1;
  const lastShown = Math.min(itemCount, firstShown + pageSize - 1);
  const rangeText = firstShown === lastShown ? `${ firstShown } of ${ itemCount }` : `${ firstShown }–${ lastShown } of ${ itemCount }`;
  return (
    <div className="suggested-actions-footer">
      <span className="suggested-actions-page-range">{rangeText}</span>
      <WidgetPager label="Suggestion pages" onPageChange={onPageChange} pageCount={pageCount} pageIndex={pageIndex} />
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
// @desc The band under the header: how many notes were found to tag, or have only a possible tag when every open
//   suggestion is a best guess, a failed rating's message, a Refresh button whose hover says how many notes are still
//   to rate, and Apply all for the rows on this page when two or more are open.
// @param {object} props - { applyAllCount, isBestGuessOnly, onApplyAll, onRefresh, openCount, ratingError,
//   unratedCount }: applyAllCount is 0 to hide Apply all.
// @returns {JSX.Element} The band.
function SuggestedActionsSummary({ applyAllCount, isBestGuessOnly, onApplyAll, onRefresh, openCount, ratingError, unratedCount }) {
  const notesText = `${ openCount } note${ openCount === 1 ? "" : "s" }`;
  const countText = !openCount ? "No notes waiting for a tag" : isBestGuessOnly ? `Found ${ notesText } with a possible tag`
    : `Found ${ notesText } you might want to tag for improved browsing`;
  const refreshTitle = unratedCount > 0 ? `Look for more suggestions (${ unratedCount } more note${ unratedCount === 1 ? "" : "s" } to rate)`
    : "Look for more suggestions";
  return (
    <div className="suggested-actions-summary">
      <span className="suggested-actions-summary-count">{countText}</span>
      {ratingError ? <span className="suggested-actions-rating-error" title={ratingError}>Rating stopped: {ratingError}</span> : null}
      <button aria-label="Refresh suggestions" className="suggested-actions-refresh-button" onClick={onRefresh}
        title={refreshTitle} type="button">↻</button>
      {applyAllCount ? (
        <button className="suggested-actions-apply-all" onClick={onApplyAll} type="button">{`Apply all ${ applyAllCount } shown`}</button>
      ) : null}
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc A recommended tag as a toggle: a check when selected, a + for a tag that does not exist yet, and a #
//   otherwise; the tag's parents in regular weight and its own name in bold, which shows its relevance on a lingering
//   hover; a "new tag" badge when applying it creates the tag; then a badge with how many notes carry the tag (or its
//   relevance, for a tag no note carries), colored by relevance, marked as a best guess when no tag fit the note well,
//   and explained by a tooltip the moment it is hovered.
// @param {object} props - { isBestGuess, isDisabled, isSelected, onToggle, recommendation }: recommendation is
//   { isNewTag, modelRating, noteCount, rating, tag }.
// @returns {JSX.Element} The chip.
function TagChip({ isBestGuess, isDisabled, isSelected, onToggle, recommendation }) {
  const { isNewTag, rating, tag } = recommendation;
  const { leaf, parentPath } = _tagParts(tag);
  const unselectedMark = isNewTag ? "+" : "#";
  const chipClassName = `suggested-actions-tag-chip${ isSelected ? " suggested-actions-tag-chip--selected" : "" }${
    isNewTag ? " suggested-actions-tag-chip--new" : "" }`;
  const { badgeText, tooltipHtml } = tagBadgeDetails(recommendation);
  return (
    <label className={chipClassName}>
      <input checked={isSelected} className="suggested-actions-tag-input" disabled={isDisabled} onChange={onToggle} type="checkbox" />
      <span aria-hidden="true" className="suggested-actions-tag-mark">{isSelected ? "✓" : unselectedMark}</span>
      <span className="suggested-actions-tag-name" title={tagChipTitle(recommendation)}>{parentPath}<strong>{leaf}</strong></span>
      {isNewTag ? <span className="suggested-actions-new-tag-badge">new tag</span> : null}
      <DashboardTippy content={tooltipHtml} delay={0} placement="top">
        <span className="suggested-actions-tag-rating" style={relevanceBadgeColors(rating)}>
          {isBestGuess ? `${ badgeText } · best guess` : badgeText}
        </span>
      </DashboardTippy>
    </label>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc The opening of a note under its name, rendered as markdown and clipped to two lines, ending in an ellipsis
//   where the text allows it (a table, say, is simply cut off at that height). It is a preview only: its links and footnotes are not interactive, the note's name being the link. A
//   suggestion whose markdown could not be read shows its plain-text excerpt instead.
// @param {object} props - { excerpt, openingMarkdown }: the plain-text excerpt, and the opening's markdown.
// @returns {JSX.Element|null} The opening, or null when the note has none.
function NoteOpening({ excerpt, openingMarkdown }) {
  const html = useMemo(() => amplenoteMarkdownRenderBlock(openingMarkdown || excerpt || ""), [excerpt, openingMarkdown]);
  if (!html.trim()) return null;
  return <div aria-hidden="true" className="suggested-actions-opening" dangerouslySetInnerHTML={{ __html: html }} />;
}

// ----------------------------------------------------------------------------------------------
// @desc One note's suggestion: the note's name with the tags it has, its opening and a summary line, its recommended tags as toggles, Apply,
//   and Dismiss. Once applied, the row becomes a confirmation with Undo.
// @param {object} props - { app, noteState, onApply, onDismiss, onToggleTag, onUndo, selectedTags, suggestion }.
// @returns {JSX.Element} The list item.
function TagSuggestionRow({ app, noteState, onApply, onDismiss, onToggleTag, onUndo, selectedTags, suggestion }) {
  const { excerpt, noteName, noteTags = [], noteUuid, openingMarkdown, recommendations } = suggestion;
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
        <NoteOpening excerpt={excerpt} openingMarkdown={openingMarkdown} />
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
// @desc Text made safe to place in HTML.
// @param {string} text - Any text, such as a tag.
// @returns {string} The text with &, <, >, and " escaped.
function _escapedHtml(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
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
