// Suggested Actions: contextual recommendations the user can act on in one click. Its first kind suggests tags for
// recently created, untagged, out-of-domain, or frequently opened notes, rated against the tags the user already
// files recent notes under.
import { useWidgetLoadedEvent } from "dashboard/dashboard-load-tracking";
import "dashboard/styles/suggested-actions.scss";
import { suggestionsByInterest } from "dashboard/suggested-actions/suggested-actions-interest";
import { applySuggestedTags, dismissTagSuggestion, loadTagSuggestionsOnce } from "dashboard/suggested-actions/suggested-actions-service";
import { CANDIDATE_REASON } from "dashboard/suggested-actions/tag-note-candidates";
import WidgetWrapper from "dashboard/widget-wrapper";
import { useCallback, useEffect, useRef, useState } from "react";
import { logIfEnabled } from "util/log";

const SUGGESTIONS_SHOWN_SHORT = 3;
const SUGGESTIONS_SHOWN_TALL = 6;

// ----------------------------------------------------------------------------------------------
// @desc Render the Suggested Actions widget: a list of notes, each offering the tags that fit it best, most deserving
//   of attention first. The suggestions the dashboard read when placing the widget are shown at once, and replaced
//   when the load that rates new notes finishes.
// @param {object} props - { app, gridHeightSize, initialSuggestions }.
// @returns {JSX.Element} The widget.
export default function SuggestedActionsWidget({ app, gridHeightSize = 1, initialSuggestions = null }) {
  const [reloadCount, setReloadCount] = useState(0);
  const [resolvedNoteUuids, setResolvedNoteUuids] = useState(() => new Set());
  const { error, progress, result } = useTagSuggestions(app, { initialSuggestions, reloadCount });
  useWidgetLoadedEvent("suggested-actions", result !== null && !error, !!error);
  const handleResolved = useCallback(noteUuid => setResolvedNoteUuids(previous => new Set(previous).add(noteUuid)), []);
  const reloadButton = (
    <button className="widget-header-action" onClick={() => setReloadCount(count => count + 1)} title="Look for more suggestions"
      type="button">↻ Refresh</button>
  );
  const shownCount = gridHeightSize >= 2 ? SUGGESTIONS_SHOWN_TALL : SUGGESTIONS_SHOWN_SHORT;
  return (
    <WidgetWrapper headerActions={reloadButton} widgetId="suggested-actions">
      <SuggestedActionsBody app={app} error={error} onResolved={handleResolved} progress={progress}
        resolvedNoteUuids={resolvedNoteUuids} result={result} shownCount={shownCount} />
    </WidgetWrapper>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc A label for why a note was chosen.
// @param {string} reason - A CANDIDATE_REASON value.
// @param {number|null} openCount - The note's open count this quarter, when it was read.
// @returns {string} The label.
export function reasonLabelFromReason(reason, openCount) {
  if (reason === CANDIDATE_REASON.frequentlyOpened) return `Opened ${ openCount ?? "50+" }× this quarter`;
  if (reason === CANDIDATE_REASON.outsideTaskDomain) return "Tasks outside your Task Domains";
  return "Untagged";
}

// ----------------------------------------------------------------------------------------------
// @desc The widget's body for each state: an error, loading with rating progress, a missing provider, no
//   suggestions, or the suggestion list.
// @param {object} props - { app, error, onResolved, progress, resolvedNoteUuids, result, shownCount }.
// @returns {JSX.Element} The body.
function SuggestedActionsBody({ app, error, onResolved, progress, resolvedNoteUuids, result, shownCount }) {
  if (error) return <p className="suggested-actions-message">{`Couldn't load suggestions: ${ error }`}</p>;
  if (result === null) {
    const progressText = progress ? ` Rating note ${ progress.ratedCount + 1 } of ${ progress.totalCount }…` : "";
    return <p className="suggested-actions-message">{`Looking for notes to tag…${ progressText }`}</p>;
  }
  const unresolvedSuggestions = result.suggestions.filter(suggestion => !resolvedNoteUuids.has(suggestion.noteUuid));
  const openSuggestions = suggestionsByInterest(unresolvedSuggestions);
  const shownSuggestions = openSuggestions.slice(0, shownCount);
  const footer = _footerText(result, openSuggestions.length - shownSuggestions.length);
  if (!shownSuggestions.length) {
    const emptyText = result.providerMissing
      ? "Add a Jev, OpenAI, or AI provider key in Dashboard settings to get tag suggestions."
      : "All caught up — no tag suggestions right now.";
    return <p className="suggested-actions-message">{[emptyText, footer].filter(Boolean).join(" ")}</p>;
  }
  return (
    <>
      <ul className="suggested-actions-list">
        {shownSuggestions.map(suggestion => (
          <TagSuggestionCard app={app} key={suggestion.noteUuid} onResolved={onResolved} suggestion={suggestion} />
        ))}
      </ul>
      {footer ? <p className="suggested-actions-footer">{footer}</p> : null}
    </>
  );
}

// ----------------------------------------------------------------------------------------------
// @desc One note's tag suggestion: the note, why it was chosen, and its recommended tags as toggles, the best-rated
//   one selected, with Apply and Dismiss.
// @param {object} props - { app, onResolved, suggestion }.
// @returns {JSX.Element} The list item.
function TagSuggestionCard({ app, onResolved, suggestion }) {
  const { noteName, noteUuid, openCount, reasons, recommendations } = suggestion;
  const [selectedTags, setSelectedTags] = useState(() => new Set([recommendations[0].tag]));
  const [busyAction, setBusyAction] = useState(null);
  const [actionError, setActionError] = useState(null);
  const toggleTag = tag => setSelectedTags(previous => {
    const next = new Set(previous);
    if (next.has(tag)) next.delete(tag); else next.add(tag);
    return next;
  });
  const runAction = async (actionName, action) => {
    setBusyAction(actionName);
    setActionError(null);
    try {
      await action();
      onResolved(noteUuid);
    } catch (caughtError) {
      logIfEnabled(`[SuggestedActions] ${ actionName } failed`, caughtError);
      setActionError(caughtError?.message || String(caughtError));
      setBusyAction(null);
    }
  };
  const handleApply = () => runAction("apply", () => applySuggestedTags(app, { noteUuid, tags: [...selectedTags] }));
  const handleDismiss = () => runAction("dismiss", () => dismissTagSuggestion(app, noteUuid));
  return (
    <li className="suggested-actions-item">
      <div className="suggested-actions-heading">
        <button className="suggested-actions-note-link" onClick={() => app.navigate(`https://www.amplenote.com/notes/${ noteUuid }`)}
          title={`Open "${ noteName }"`} type="button">{noteName}</button>
        <span className="suggested-actions-reason">{reasons.map(reason => reasonLabelFromReason(reason, openCount)).join(" · ")}</span>
      </div>
      <div className="suggested-actions-tag-row">
        {recommendations.map(({ rating, tag }) => (
          <label className={`suggested-actions-tag-chip${ selectedTags.has(tag) ? " suggested-actions-tag-chip--selected" : "" }`}
            key={tag} title={`Fit rating ${ rating } of 100`}>
            <input checked={selectedTags.has(tag)} disabled={!!busyAction} onChange={() => toggleTag(tag)} type="checkbox" />
            <span className="suggested-actions-tag-name">{tag}</span>
            <span className="suggested-actions-tag-rating">{rating}</span>
          </label>
        ))}
      </div>
      <div className="suggested-actions-buttons">
        <button className="suggested-actions-apply-button" disabled={!!busyAction || !selectedTags.size} onClick={handleApply}
          type="button">{busyAction === "apply" ? "Tagging…" : `Apply ${ selectedTags.size === 1 ? "tag" : "tags" }`}</button>
        <button className="suggested-actions-dismiss-button" disabled={!!busyAction} onClick={handleDismiss} type="button">Dismiss</button>
        {actionError ? <span className="suggested-actions-error">{actionError}</span> : null}
      </div>
    </li>
  );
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
// @desc The line under the list: how many more suggestions are waiting, how many notes are still to be rated, and a
//   rating failure.
// @param {object} result - The loaded { ratingError, unratedCount }.
// @param {number} hiddenCount - Suggestions waiting beyond those shown.
// @returns {string} The text, or an empty string when there is nothing to say.
function _footerText({ ratingError, unratedCount }, hiddenCount) {
  const parts = [];
  if (hiddenCount > 0) parts.push(`${ hiddenCount } more waiting.`);
  if (unratedCount > 0) parts.push(`${ unratedCount } more note${ unratedCount === 1 ? "" : "s" } to rate on the next refresh.`);
  if (ratingError) parts.push(`Rating stopped: ${ ratingError }`);
  return parts.join(" ");
}
