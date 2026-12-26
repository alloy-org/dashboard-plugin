// Suggested Actions: contextual recommendations the user can act on in one click. Its first kind suggests tags for
// recently created, untagged, out-of-domain, or frequently opened notes, rated against the tags the user already
// files recent notes under. A band under the header counts the notes and dismisses or applies every row shown, with a
// menu beside each for every suggestion on every page once there are three or more. Each row shows a note with the tags
// it already has (or an amber "No tags" callout beside its name when it has none), the tags that fit it as toggles, most relevant first, with the best one selected (unless applying it
// would create a new tag), and an Apply button; a note already filed under a tag is offered only Confident tags the user
// already has; an applied row stays in place with an Undo until the next load. Rows are ordered by score
// and paged, three to a page in a one-cell widget and six in a two-cell one, with the shared pager in the footer. Under
// each note's name its opening is rendered as markdown, clipped to two lines. Each tag carries a word for how confident
// the rater is that it fits (Confident, Prospective, or Maybe?) on a badge whose color runs from yellow to deep green
// with its relevance, and hovering the badge explains the score; a tag on three or more notes says how many beneath its
// name. A row that stays on screen for ten seconds while the dashboard is visible is counted as seen once per load,
// which lowers its score on later loads. Dismissing a row collapses it out of the list before the rows below move up,
// and its offered tags are never suggested for that note again; a note that had a tag applied is offered no more. While the first suggestions load, a spinner says it is exploring untagged
// notes; a widget the user has just added that finds nothing explains when it will show again, and that it otherwise
// hides itself.
import { useWidgetLoadedEvent } from "dashboard/dashboard-load-tracking";
import DashboardTippy from "dashboard/dashboard-tooltip-tippy";
import "dashboard/styles/suggested-actions.scss";
import { SEEN_DWELL_MILLISECONDS, suggestionsByScore } from "dashboard/suggested-actions/suggested-actions-score";
import { applySuggestedTagsToNotes, dismissTagSuggestions, loadTagSuggestionsOnce, recordSuggestionsSeen,
  undoAppliedTags } from "dashboard/suggested-actions/suggested-actions-service";
import { ADDITIONAL_TAG_MINIMUM_RATING, CONFIDENT_MINIMUM_RATING, PROSPECTIVE_MINIMUM_RATING } from "dashboard/suggested-actions/tag-fit-rating";
import { CANDIDATE_REASON } from "dashboard/suggested-actions/tag-note-candidates";
import WidgetPager from "dashboard/widget-pager";
import WidgetWrapper, { WidgetSizeContext } from "dashboard/widget-wrapper";
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { amplenoteMarkdownRenderBlock } from "util/amplenote-markdown-render";
import { logIfEnabled } from "util/log";

// Rows on a page of a one-cell widget, and the rows each further cell of height adds: a two-cell widget shows six,
// leaving the summary and footer bands their room. Should a page run taller than its cells, the list scrolls rather
// than dropping a row.
const SUGGESTIONS_ON_ONE_CELL_PAGE = 3;
const SUGGESTIONS_ADDED_PER_CELL = 3;
const DAY_MILLISECONDS = 86400000;
// How long a dismissed row takes to collapse; it leaves the list once the collapse and the write have both finished.
// Matches $suggested-actions-collapse-duration in the stylesheet.
// How long an applied row shows its confirmation, with a bar counting down, before it collapses out of the list.
export const APPLIED_ROW_COUNTDOWN_MILLISECONDS = 5000;
export const ROW_COLLAPSE_MILLISECONDS = 280;
const NOTE_STATUS = Object.freeze({ applied: "applied", applying: "applying", dismissed: "dismissed", dismissing: "dismissing",
  retired: "retired", retiring: "retiring", undoing: "undoing" });
// Statuses of a row that has left the list, and of an applied row still on its way out.
const GONE_STATUSES = new Set([NOTE_STATUS.dismissed, NOTE_STATUS.retired]);
const APPLIED_STATUSES = new Set([NOTE_STATUS.applied, NOTE_STATUS.retiring, NOTE_STATUS.undoing]);
const BUSY_STATUSES = new Set([NOTE_STATUS.applying, NOTE_STATUS.dismissing, NOTE_STATUS.undoing]);
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// The words for how well a tag fits, by the lowest relevance each applies from, following the rating rubric's steps.
const RELEVANCE_LABELS = [[95, "Exact match"], [90, "Excellent match"], [80, "Strong match"], [70, "Good match"], [60, "Fair match"],
  [0, "Weak match"]];
// The word for how confident the rater is that a tag fits, by the lowest relevance each applies from.
const CONFIDENCE_LABELS = [[CONFIDENT_MINIMUM_RATING, "Confident"], [PROSPECTIVE_MINIMUM_RATING, "Prospective"], [0, "Maybe?"]];
// Notes a tag must be on before its chip says, under its name, how many use it.
const USAGE_LINE_MINIMUM_NOTES = 3;
// Open suggestions there must be before the bulk actions offer a menu that reaches every page.
const ALL_PAGES_MENU_MINIMUM_SUGGESTIONS = 3;
// The relevance at which a badge is at its palest yellow, and the one at which it reaches its deepest green.
const RELEVANCE_COLOR_LOWEST = 50;
const RELEVANCE_COLOR_HIGHEST = 100;

// ----------------------------------------------------------------------------------------------
// @desc Render the Suggested Actions widget. The suggestions the dashboard read when placing the widget are shown at
//   once, and replaced when the load that rates new notes finishes.
// @param {object} props - { app, initialSuggestions, isNewlyAdded }: isNewlyAdded is true when the user added the
//   widget to the layout during this visit, so an empty result explains when it shows rather than only saying so.
// @returns {JSX.Element} The widget.
export default function SuggestedActionsWidget({ app, initialSuggestions = null, isNewlyAdded = false }) {
  const [reloadCount, setReloadCount] = useState(0);
  const { error, isLoading, progress, result } = useTagSuggestions(app, { initialSuggestions, reloadCount });
  useWidgetLoadedEvent("suggested-actions", result !== null && !error, !!error);
  const orderedSuggestions = useMemo(() => suggestionsByScore(result?.suggestions || []), [result]);
  const { noteStates, runNoteAction, runNotesAction } = useNoteStates(reloadCount);
  const { selectedTagsFor, toggleTag } = useSelectedTags(reloadCount);
  const statusFor = suggestion => noteStates[suggestion.noteUuid]?.status || null;
  const visibleSuggestions = orderedSuggestions.filter(suggestion => !GONE_STATUSES.has(statusFor(suggestion)));
  const openSuggestions = visibleSuggestions.filter(suggestion => ![NOTE_STATUS.applied, NOTE_STATUS.retiring].includes(statusFor(suggestion)));
  const cellSizing = useContext(WidgetSizeContext);
  const pageSize = suggestionsPerPage(cellSizing?.gridHeightSize);
  const [pageIndex, setPageIndex] = useState(0);
  const pageCount = Math.max(1, Math.ceil(visibleSuggestions.length / pageSize));
  const shownPageIndex = Math.min(pageIndex, pageCount - 1);
  const shownSuggestions = visibleSuggestions.slice(shownPageIndex * pageSize, (shownPageIndex + 1) * pageSize);
  const shownOpenSuggestions = shownSuggestions.filter(suggestion => !statusFor(suggestion));
  const idleSuggestions = openSuggestions.filter(suggestion => !statusFor(suggestion));
  useSeenSuggestionCounting(app, shownOpenSuggestions.map(suggestion => suggestion.noteUuid));

  const applySuggestions = useCallback(suggestions => {
    const tagEntries = suggestions.map(suggestion => [suggestion.noteUuid, _orderedSelectedTags(suggestion, selectedTagsFor(suggestion))]);
    const tagsByNoteUuid = new Map(tagEntries.filter(([, tags]) => tags.length));
    if (!tagsByNoteUuid.size) return Promise.resolve();
    return runNotesAction([...tagsByNoteUuid.keys()], NOTE_STATUS.applying, async () => {
      const outcomes = await applySuggestedTagsToNotes(app, tagsByNoteUuid);
      const stateEntries = Object.entries(outcomes).map(([noteUuid, outcome]) => [noteUuid,
        outcome.error ? outcome : { appliedTags: outcome.appliedTags, status: NOTE_STATUS.applied }]);
      return Object.fromEntries(stateEntries);
    });
  }, [app, runNotesAction, selectedTagsFor]);
  const dismissSuggestions = useCallback(suggestions => {
    const noteUuids = suggestions.map(suggestion => suggestion.noteUuid);
    if (!noteUuids.length) return Promise.resolve();
    const offeredTagEntries = suggestions.map(suggestion => [suggestion.noteUuid, suggestion.recommendations.map(({ tag }) => tag)]);
    return runNotesAction(noteUuids, NOTE_STATUS.dismissing, async () => {
      const collapse = new Promise(resolve => window.setTimeout(resolve, ROW_COLLAPSE_MILLISECONDS));
      await Promise.all([dismissTagSuggestions(app, new Map(offeredTagEntries)), collapse]);
      const stateEntries = noteUuids.map(noteUuid => [noteUuid, { status: NOTE_STATUS.dismissed }]);
      return Object.fromEntries(stateEntries);
    });
  }, [app, runNotesAction]);
  const applySuggestion = useCallback(suggestion => applySuggestions([suggestion]), [applySuggestions]);
  const dismissSuggestion = useCallback(suggestion => dismissSuggestions([suggestion]), [dismissSuggestions]);
  const retireAppliedSuggestion = useCallback(suggestion => runNoteAction(suggestion.noteUuid, NOTE_STATUS.retiring, async () => {
    await new Promise(resolve => window.setTimeout(resolve, ROW_COLLAPSE_MILLISECONDS));
    return { status: NOTE_STATUS.retired };
  }), [runNoteAction]);
  const undoSuggestion = useCallback((suggestion, appliedTags) => runNoteAction(suggestion.noteUuid, NOTE_STATUS.undoing, async () => {
    await undoAppliedTags(app, { noteUuid: suggestion.noteUuid, tags: appliedTags });
    return null;
  }), [app, runNoteAction]);
  const hasSelectedTags = suggestion => _orderedSelectedTags(suggestion, selectedTagsFor(suggestion)).length > 0;
  const applicableShownSuggestions = shownOpenSuggestions.filter(hasSelectedTags);
  const applicableSuggestions = idleSuggestions.filter(hasSelectedTags);
  const applyAction = { allCount: applicableSuggestions.length, onAll: () => applySuggestions(applicableSuggestions),
    onShown: () => applySuggestions(applicableShownSuggestions), shownCount: applicableShownSuggestions.length };
  const dismissAction = { allCount: idleSuggestions.length, onAll: () => dismissSuggestions(idleSuggestions),
    onShown: () => dismissSuggestions(shownOpenSuggestions), shownCount: shownOpenSuggestions.length };
  const isAnyRowBusy = visibleSuggestions.some(suggestion => BUSY_STATUSES.has(statusFor(suggestion)));

  const refresh = () => setReloadCount(count => count + 1);
  return (
    <WidgetWrapper subtitle="" widgetId="suggested-actions">
      {result ? (
        <SuggestedActionsSummary applyAction={applyAction} dismissAction={dismissAction}
          isBestGuessOnly={openSuggestions.length > 0 && openSuggestions.every(_isBestGuess)} isBusy={isAnyRowBusy} isSearching={isLoading}
          offersAllPages={idleSuggestions.length >= ALL_PAGES_MENU_MINIMUM_SUGGESTIONS} onRefresh={refresh}
          openCount={openSuggestions.length} progress={progress} ratingError={result.ratingError} unratedCount={result.unratedCount} />
      ) : null}
      {error || result === null || !visibleSuggestions.length ? (
        <SuggestedActionsMessage error={error} isNewlyAdded={isNewlyAdded} progress={progress} result={result} />
      ) : (
        <ul className="suggested-actions-list">
          {shownSuggestions.map(suggestion => (
            <TagSuggestionRow app={app} key={suggestion.noteUuid} noteState={noteStates[suggestion.noteUuid] || null}
              onApply={applySuggestion} onCountdownElapsed={retireAppliedSuggestion} onDismiss={dismissSuggestion} onToggleTag={toggleTag}
              onUndo={undoSuggestion}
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
// @desc How many rows a page shows for the widget's height: three in one cell, and three more for each cell added.
// @param {number|string|undefined} gridHeightSize - The cells of height the user gave the widget.
// @returns {number} Rows on a page, such as 6 for two cells.
export function suggestionsPerPage(gridHeightSize) {
  const cellCount = Math.max(1, Number(gridHeightSize) || 1);
  return SUGGESTIONS_ON_ONE_CELL_PAGE + (cellCount - 1) * SUGGESTIONS_ADDED_PER_CELL;
}

// ----------------------------------------------------------------------------------------------
// @desc The word for how confident the rater is that a tag fits a note, from its relevance.
// @param {number} rating - The tag's 0–100 relevance.
// @returns {string} "Confident", "Prospective", or "Maybe?".
export function confidenceLabel(rating) {
  const [, label] = CONFIDENCE_LABELS.find(([lowestRating]) => rating >= lowestRating);
  return label;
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
//   recorded reason) reads its open tasks or, without tasks, its length, then when it was last updated; whether it has
//   tags is shown beside its name instead. Otherwise a frequently opened note reads how often it was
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
  const parts = [];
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
// @desc What a tag's chip shows and explains: the confidence word on its badge; the badge's explanation, which leads
//   with the 0–100 score behind the word and the scale the words follow, then how many notes carry the tag (or that
//   applying it creates the tag); and the line under the tag's name once three or more notes carry it.
// @param {object} recommendation - { isNewTag, noteCount, rating, tag }; noteCount is absent when the catalog does
//   not hold the tag.
// @returns {object} { badgeText, tooltipHtml, usageText }: usageText is "" when the chip shows no usage line.
export function tagBadgeDetails({ isNewTag, noteCount, rating, tag }) {
  const badgeText = confidenceLabel(rating);
  const escapedTag = _escapedHtml(tag);
  const scoreHtml = `<strong>${ badgeText }</strong> · the tag rater scored <code>${ escapedTag }</code> ${ rating } of 100 for this `
    + `note (${ relevanceLabel(rating) }).`;
  const scaleHtml = `Confident is ${ ADDITIONAL_TAG_MINIMUM_RATING }+, Prospective ${ PROSPECTIVE_MINIMUM_RATING }–${
    ADDITIONAL_TAG_MINIMUM_RATING - 1 }, Maybe? under ${ PROSPECTIVE_MINIMUM_RATING }.`;
  const isCounted = !isNewTag && noteCount > 0;
  const countHtml = isNewTag ? "You don't have this tag yet: applying it creates it."
    : isCounted ? `It's on ${ noteCount } note${ noteCount === 1 ? "" : "s" } you updated in the past 90 days.` : "";
  const tooltipParts = [scoreHtml, scaleHtml, countHtml].filter(Boolean);
  const tooltipHtml = tooltipParts.map(part => `<div>${ part }</div>`).join("");
  const usageText = isCounted && noteCount >= USAGE_LINE_MINIMUM_NOTES ? `Used by ${ noteCount } notes` : "";
  return { badgeText, tooltipHtml, usageText };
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
// @desc The widget's place-holding message: an error; a spinner while it explores untagged notes, with the rating's
//   progress once it starts; a missing provider; or nothing left to suggest. A widget just added to the layout that
//   finds nothing says it will show on later visits once it finds notes a tag would help, and that it otherwise hides.
// @param {object} props - { error, isNewlyAdded, progress, result }.
// @returns {JSX.Element} The message.
function SuggestedActionsMessage({ error, isNewlyAdded, progress, result }) {
  if (result === null && !error) {
    const progressText = progress ? `Rating note ${ progress.ratedCount + 1 } of ${ progress.totalCount }…` : "";
    return (
      <div aria-live="polite" className="suggested-actions-message suggested-actions-message--loading" role="status">
        <span aria-hidden="true" className="suggested-actions-spinner" />
        <div className="suggested-actions-message-text">
          <p>Exploring untagged notes…</p>
          {progressText ? <p className="suggested-actions-message-detail">{progressText}</p> : null}
        </div>
      </div>
    );
  }
  let paragraphs;
  if (error) paragraphs = [`Couldn't load suggestions: ${ error }`];
  else if (result.providerMissing) paragraphs = ["Add a Jev, OpenAI, or AI provider key in Dashboard settings to get tag suggestions."];
  else if (isNewlyAdded) {
    paragraphs = ["No tag suggestions turned up in this pass. Suggested Actions will show on future visits when it finds notes that "
      + "seem like they would benefit from a tag.", "Otherwise, it hides itself, so it only takes up room when it has something to suggest."];
  } else paragraphs = ["All caught up — no tag suggestions right now."];
  return (
    <div className="suggested-actions-message">
      {paragraphs.map(paragraph => <p key={paragraph}>{paragraph}</p>)}
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc The band under the header: how many notes were found to tag, or have only a possible tag when every open
//   suggestion is a best guess, followed while more notes are being looked through by a searching indicator, then a
//   failed rating's message, a Refresh button whose hover says how many notes are still to rate, then Dismiss all and Apply all for the open rows on this page, each with a menu reaching every page once
//   there are enough open suggestions.
// @param {object} props - { applyAction, dismissAction, isBestGuessOnly, isBusy, isSearching, offersAllPages, onRefresh,
//   openCount, progress, ratingError, unratedCount }: each action is { allCount, onAll, onShown, shownCount }, as
//   SummaryBulkAction takes it; progress is the running load's { ratedCount, totalCount }, or null before it rates.
// @returns {JSX.Element} The band.
function SuggestedActionsSummary({ applyAction, dismissAction, isBestGuessOnly, isBusy, isSearching, offersAllPages, onRefresh, openCount,
  progress, ratingError, unratedCount }) {
  const notesText = `${ openCount } note${ openCount === 1 ? "" : "s" }`;
  const countText = !openCount ? "No notes waiting for a tag" : isBestGuessOnly ? `Found ${ notesText } with a possible tag`
    : `Found ${ notesText } you might want to tag for improved browsing`;
  const refreshTitle = unratedCount > 0 ? `Look for more suggestions (${ unratedCount } more note${ unratedCount === 1 ? "" : "s" } to rate)`
    : "Look for more suggestions";
  return (
    <div className="suggested-actions-summary">
      <span className="suggested-actions-summary-count">
        {countText}
        {isSearching ? <SearchingIndicator progress={progress} /> : null}
      </span>
      {ratingError ? <span className="suggested-actions-rating-error" title={ratingError}>Rating stopped: {ratingError}</span> : null}
      <button aria-label="Refresh suggestions" className="suggested-actions-refresh-button" onClick={onRefresh}
        title={refreshTitle} type="button"><RefreshIcon /></button>
      <SummaryBulkAction action={dismissAction} isBusy={isBusy} offersAllPages={offersAllPages} verb="Dismiss" />
      <SummaryBulkAction action={applyAction} isBusy={isBusy} offersAllPages={offersAllPages} verb="Apply" />
    </div>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc Shown after the count while more notes are being looked through: three tag-shaped marks lighting in turn like
//   a scanner, and once rating starts, how far it has got ("3 of 12").
// @param {object} props - { progress }: the running load's { ratedCount, totalCount }, or null before it rates.
// @returns {JSX.Element} The indicator.
function SearchingIndicator({ progress }) {
  const progressText = progress?.totalCount ? `${ Math.min(progress.ratedCount + 1, progress.totalCount) } of ${ progress.totalCount }` : "";
  const label = progressText ? `Looking for more notes to tag: rating ${ progressText }` : "Looking for more notes to tag";
  return (
    <span aria-label={label} className="suggested-actions-searching-indicator" role="status" title={label}>
      <span aria-hidden="true" className="suggested-actions-searching-marks">
        <span className="suggested-actions-searching-mark" />
        <span className="suggested-actions-searching-mark" />
        <span className="suggested-actions-searching-mark" />
      </span>
      <span aria-hidden="true" className="suggested-actions-searching-text">{progressText ? `searching · ${ progressText }` : "searching"}</span>
    </span>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc One bulk action in the summary band: a link acting on the open rows of this page ("Apply all 3 shown") when
//   two or more are open, and a ▾ beside it opening a menu that acts on every open suggestion on every page, when
//   offered and when that reaches more rows than this page has. The menu closes on a choice, Escape, or a press outside.
// @param {object} props - { action, isBusy, offersAllPages, verb }: action is { allCount, onAll, onShown, shownCount },
//   the rows each reaches and the handler for each; verb is "Apply" or "Dismiss".
// @returns {JSX.Element|null} The action, or null when there is nothing for it to act on in bulk.
function SummaryBulkAction({ action, isBusy, offersAllPages, verb }) {
  const { allCount, onAll, onShown, shownCount } = action;
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const anchorRef = useRef(null);
  useEffect(() => {
    if (!isMenuOpen) return undefined;
    const closeOnOutsidePress = event => {
      if (!anchorRef.current?.contains(event.target)) setIsMenuOpen(false);
    };
    const closeOnEscape = event => {
      if (event.key === "Escape") setIsMenuOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isMenuOpen]);
  const showsShown = shownCount >= 2;
  const showsMenu = offersAllPages && allCount > shownCount;
  if (!showsShown && !showsMenu) return null;
  const actionClassName = `suggested-actions-bulk-action suggested-actions-bulk-action--${ verb.toLowerCase() }`;
  const chooseAll = () => {
    setIsMenuOpen(false);
    onAll();
  };
  return (
    <span className={actionClassName} ref={anchorRef}>
      {showsShown ? (
        <button className={`suggested-actions-bulk-button suggested-actions-${ verb.toLowerCase() }-all`} disabled={isBusy}
          onClick={onShown} type="button">{`${ verb } all ${ shownCount } shown`}</button>
      ) : null}
      {showsMenu ? (
        <button aria-expanded={isMenuOpen} aria-haspopup="menu" aria-label={`More ways to ${ verb.toLowerCase() }`}
          className="suggested-actions-bulk-menu-toggle" disabled={isBusy} onClick={() => setIsMenuOpen(isOpen => !isOpen)}
          type="button">{showsShown ? "" : `${ verb } `}▾</button>
      ) : null}
      {showsMenu && isMenuOpen ? (
        <span className="suggested-actions-bulk-menu" role="menu">
          <button className="suggested-actions-bulk-menu-item" onClick={chooseAll} role="menuitem" type="button">
            {`${ verb } all ${ allCount } suggestion${ allCount === 1 ? "" : "s" }`}</button>
        </span>
      ) : null}
    </span>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc The Refresh button's circular-arrow icon, drawn in the button's text color and centered in it.
// @returns {JSX.Element} The icon.
function RefreshIcon() {
  return (
    <svg aria-hidden="true" className="suggested-actions-refresh-icon" fill="none" height="18" stroke="currentColor"
      strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.2" viewBox="0 0 24 24" width="18">
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <polyline points="20 4 20 11 13 11" />
    </svg>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc A recommended tag as a toggle: a check when selected, a + for a tag that does not exist yet, and a #
//   otherwise. Beside the mark, the tag's parents in regular weight and its own name in bold, which shows its relevance
//   on a lingering hover; a "new tag" badge when applying it creates the tag; and a badge with the rater's confidence,
//   colored by relevance and explained by a tooltip the moment it is hovered. A tag on three or more notes says how
//   many on a small line beneath.
// @param {object} props - { isDisabled, isSelected, onToggle, recommendation }: recommendation is
//   { isNewTag, modelRating, noteCount, rating, tag }.
// @returns {JSX.Element} The chip.
function TagChip({ isDisabled, isSelected, onToggle, recommendation }) {
  const { isNewTag, rating, tag } = recommendation;
  const { leaf, parentPath } = _tagParts(tag);
  const unselectedMark = isNewTag ? "+" : "#";
  const chipClassName = `suggested-actions-tag-chip${ isSelected ? " suggested-actions-tag-chip--selected" : "" }${
    isNewTag ? " suggested-actions-tag-chip--new" : "" }`;
  const { badgeText, tooltipHtml, usageText } = tagBadgeDetails(recommendation);
  return (
    <label className={chipClassName}>
      <input checked={isSelected} className="suggested-actions-tag-input" disabled={isDisabled} onChange={onToggle} type="checkbox" />
      <span aria-hidden="true" className="suggested-actions-tag-mark">{isSelected ? "✓" : unselectedMark}</span>
      <span className="suggested-actions-tag-body">
        <span className="suggested-actions-tag-heading">
          <span className="suggested-actions-tag-name" title={tagChipTitle(recommendation)}>{parentPath}<strong>{leaf}</strong></span>
          {isNewTag ? <span className="suggested-actions-new-tag-badge">new tag</span> : null}
          <DashboardTippy content={tooltipHtml} delay={0} placement="top">
            <span className="suggested-actions-tag-confidence" style={relevanceBadgeColors(rating)}>{badgeText}</span>
          </DashboardTippy>
        </span>
        {usageText ? <span className="suggested-actions-tag-usage">{usageText}</span> : null}
      </span>
    </label>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc The opening of a note under its name, rendered as markdown and clipped to one line, ending in an ellipsis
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
// @desc The callout beside the name of a note that has no tags: a tag outline and "No tags" on an amber, dashed badge,
//   so the reason the note was chosen reads at a glance.
// @returns {JSX.Element} The badge.
function NoTagsCallout() {
  return (
    <span className="suggested-actions-no-tags-callout">
      <svg aria-hidden="true" className="suggested-actions-no-tags-icon" fill="none" height="13" stroke="currentColor" strokeLinejoin="round"
        strokeWidth="2.2" viewBox="0 0 24 24" width="13">
        <path d="M3 12.6V4a1 1 0 0 1 1-1h8.6a1 1 0 0 1 .7.3l7.4 7.4a1 1 0 0 1 0 1.4l-8.6 8.6a1 1 0 0 1-1.4 0l-7.4-7.4a1 1 0 0 1-.3-.7z" />
        <circle cx="7.5" cy="7.5" fill="currentColor" r="1.4" stroke="none" />
      </svg>
      No tags
    </span>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc One note's suggestion: the note's name with the tags it has, its opening and a summary line, its recommended tags as toggles, Apply,
//   and Dismiss. The Apply button names only how many tags it applies; with every tag unselected it becomes a Dismiss
//   button that does what the × does. Once applied, the row becomes a confirmation with Undo and a bar counting down
//   APPLIED_ROW_COUNTDOWN_MILLISECONDS, paused while the pointer or focus is on the row, after which onCountdownElapsed
//   retires it. While it is being dismissed or retired the row collapses: its height is pinned to what it measures,
//   then released to zero so the stylesheet's transition can run, and it is restored should the dismissal fail.
// @param {object} props - { app, noteState, onApply, onCountdownElapsed, onDismiss, onToggleTag, onUndo, selectedTags, suggestion }.
// @returns {JSX.Element} The list item.
function TagSuggestionRow({ app, noteState, onApply, onCountdownElapsed, onDismiss, onToggleTag, onUndo, selectedTags, suggestion }) {
  const { excerpt, noteName, noteTags = [], noteUuid, openingMarkdown, recommendations } = suggestion;
  const status = noteState?.status || null;
  const isBusy = BUSY_STATUSES.has(status);
  const isCollapsing = status === NOTE_STATUS.dismissing || status === NOTE_STATUS.retiring;
  const countdown = usePausableCountdown(status === NOTE_STATUS.applied, APPLIED_ROW_COUNTDOWN_MILLISECONDS, () => onCountdownElapsed(suggestion));
  const rowRef = useRef(null);
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    if (!isCollapsing) {
      row.style.maxHeight = "";
      return;
    }
    row.style.maxHeight = `${ row.offsetHeight }px`;
    row.getBoundingClientRect();
    row.style.maxHeight = "0px";
  }, [isCollapsing]);
  const errorText = noteState?.error ? <p className="suggested-actions-error">{noteState.error}</p> : null;
  if (APPLIED_STATUSES.has(status)) {
    const appliedTags = noteState.appliedTags || [];
    const appliedClassName = `suggested-actions-item suggested-actions-item--applied${ isCollapsing ? " suggested-actions-item--collapsing" : "" }`;
    const countdownClassName = `suggested-actions-countdown-bar${ countdown.isPaused ? " suggested-actions-countdown-bar--paused" : "" }`;
    return (
      <li aria-hidden={isCollapsing || undefined} className={appliedClassName} onBlur={countdown.resume} onFocus={countdown.pause}
        onMouseEnter={countdown.pause} onMouseLeave={countdown.resume} ref={rowRef}>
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
        {status === NOTE_STATUS.applied ? (
          <span aria-hidden="true" className={countdownClassName} style={{ animationDuration: `${ APPLIED_ROW_COUNTDOWN_MILLISECONDS }ms` }} />
        ) : null}
      </li>
    );
  }
  const orderedTags = _orderedSelectedTags(suggestion, selectedTags);
  const isBestGuess = _isBestGuess(suggestion);
  const isDismissAction = orderedTags.length === 0;
  const tagCountLabel = orderedTags.length > 1 ? `Apply ${ orderedTags.length } tags` : "Apply tag";
  const idleLabel = isDismissAction ? "Dismiss" : tagCountLabel;
  const applyLabel = status === NOTE_STATUS.applying ? "Tagging…" : idleLabel;
  const actionModifier = isDismissAction ? " suggested-actions-apply-button--dismiss" : isBestGuess ? " suggested-actions-apply-button--tentative" : "";
  const onActionClick = () => (isDismissAction ? onDismiss(suggestion) : onApply(suggestion));
  return (
    <li aria-hidden={isCollapsing || undefined} className={`suggested-actions-item${ isCollapsing ? " suggested-actions-item--collapsing" : "" }`}
      ref={rowRef}>
      <div className="suggested-actions-note">
        <div className="suggested-actions-note-heading">
          <button className="suggested-actions-note-link" onClick={() => app.navigate(`https://www.amplenote.com/notes/${ noteUuid }`)}
            title={`Open "${ noteName }"`} type="button">{noteName}</button>
          {noteTags.length ? noteTags.map(tag => <code className="suggested-actions-note-tag" key={tag}>{tag}</code>) : <NoTagsCallout />}
        </div>
        <NoteOpening excerpt={excerpt} openingMarkdown={openingMarkdown} />
        <p className="suggested-actions-meta">{suggestionMetaText(suggestion)}</p>
      </div>
      <div aria-label={`Tags for ${ noteName }`} className="suggested-actions-tag-list" role="group">
        {recommendations.map(recommendation => (
          <TagChip isDisabled={isBusy} isSelected={selectedTags.has(recommendation.tag)}
            key={recommendation.tag} onToggle={() => onToggleTag(suggestion, recommendation.tag)} recommendation={recommendation} />
        ))}
      </div>
      <button className={`suggested-actions-apply-button${ actionModifier }`} disabled={isBusy} onClick={onActionClick}
        title={isDismissAction ? "No tags selected: don't suggest tags for this note again" : undefined} type="button">
        <span className="suggested-actions-apply-label">{applyLabel}</span>
      </button>
      <button aria-label={`Dismiss the suggestion for ${ noteName }`} className="suggested-actions-dismiss-button" disabled={isBusy}
        onClick={() => onDismiss(suggestion)} title="Don't suggest these tags for this note again" type="button">×</button>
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
// @desc A countdown that runs while isActive, calls onElapsed once it reaches zero, and can be paused and resumed,
//   keeping the time left. It starts over from the full duration each time it becomes active.
// @param {boolean} isActive - Whether the countdown should run.
// @param {number} durationMilliseconds - The full countdown.
// @param {function} onElapsed - Called when the countdown reaches zero.
// @returns {object} { isPaused, pause, resume }.
function usePausableCountdown(isActive, durationMilliseconds, onElapsed) {
  const [isPaused, setIsPaused] = useState(false);
  const remainingRef = useRef(durationMilliseconds);
  const onElapsedRef = useRef(onElapsed);
  onElapsedRef.current = onElapsed;
  useEffect(() => {
    if (!isActive) {
      remainingRef.current = durationMilliseconds;
      return undefined;
    }
    if (isPaused) return undefined;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => onElapsedRef.current(), remainingRef.current);
    return () => {
      window.clearTimeout(timer);
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAt));
    };
  }, [durationMilliseconds, isActive, isPaused]);
  const pause = useCallback(() => setIsPaused(true), []);
  const resume = useCallback(() => setIsPaused(false), []);
  return { isPaused, pause, resume };
}

// ----------------------------------------------------------------------------------------------
// @desc Each note's in-progress or finished action, and runners that record it, for one note or several at once.
//   Cleared when the widget reloads.
// @param {number} reloadCount - Bumped by Refresh.
// @returns {object} { noteStates, runNoteAction, runNotesAction }: noteStates maps a note UUID to
//   { appliedTags, error, status }. runNotesAction(noteUuids, busyStatus, action) sets busyStatus on each note, awaits
//   action, which resolves to each note's next state, and stores each one: null clears the note's state, and
//   { error } restores the earlier state with the error, as does action throwing, for every note.
//   runNoteAction(noteUuid, busyStatus, action) does the same for one note whose action resolves to its next state.
function useNoteStates(reloadCount) {
  const [noteStates, setNoteStates] = useState({});
  const noteStatesRef = useRef(noteStates);
  noteStatesRef.current = noteStates;
  useEffect(() => setNoteStates({}), [reloadCount]);
  const runNotesAction = useCallback(async (noteUuids, busyStatus, action) => {
    const previousStates = Object.fromEntries(noteUuids.map(noteUuid => [noteUuid, noteStatesRef.current[noteUuid] || null]));
    setNoteStates(states => {
      const busyStates = { ...states };
      noteUuids.forEach(noteUuid => { busyStates[noteUuid] = { ...previousStates[noteUuid], error: null, status: busyStatus }; });
      return busyStates;
    });
    let nextStates;
    try {
      nextStates = await action();
    } catch (caughtError) {
      logIfEnabled(`[SuggestedActions] ${ busyStatus } failed`, caughtError);
      const message = caughtError?.message || String(caughtError);
      nextStates = Object.fromEntries(noteUuids.map(noteUuid => [noteUuid, { error: message }]));
    }
    setNoteStates(states => {
      const settledStates = { ...states };
      noteUuids.forEach(noteUuid => {
        const nextState = nextStates[noteUuid] || null;
        const previousState = previousStates[noteUuid];
        delete settledStates[noteUuid];
        if (nextState?.error) settledStates[noteUuid] = { ...previousState, error: nextState.error, status: previousState?.status || null };
        else if (nextState) settledStates[noteUuid] = nextState;
      });
      return settledStates;
    });
  }, []);
  const runNoteAction = useCallback((noteUuid, busyStatus, action) => runNotesAction([noteUuid], busyStatus, async () => {
    const nextState = await action();
    return { [noteUuid]: nextState };
  }), [runNotesAction]);
  return { noteStates, runNoteAction, runNotesAction };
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
// @returns {object} { error, isLoading, progress, result }: result is null while there is nothing to show yet, and
//   isLoading is true while a load runs, including one behind suggestions already on screen.
function useTagSuggestions(app, { initialSuggestions, reloadCount }) {
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [progress, setProgress] = useState(null);
  const [result, setResult] = useState(() => (initialSuggestions?.length ? _initialResult(initialSuggestions) : null));
  const shownResultRef = useRef(result);
  shownResultRef.current = result;
  useEffect(() => {
    let isActive = true;
    setError(null);
    setIsLoading(true);
    setProgress(null);
    if (reloadCount > 0) setResult(null);
    loadTagSuggestionsOnce(app, { onProgress: nextProgress => isActive && setProgress(nextProgress), reload: reloadCount > 0 })
      .then(loaded => {
        if (isActive) setResult(loaded);
      }).catch(caughtError => {
        if (!isActive) return;
        logIfEnabled("[SuggestedActions] load failed", caughtError);
        if (!shownResultRef.current) setError(caughtError?.message || String(caughtError));
      }).finally(() => {
        if (isActive) setIsLoading(false);
      });
    return () => { isActive = false; };
  }, [app, reloadCount]);
  return { error, isLoading, progress, result };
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
