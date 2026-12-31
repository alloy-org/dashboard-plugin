# AI Contributions Log

This file tracks all code authored or substantially modified by AI models in this
repository, FROM NEWEST TO OLDEST, per the standards defined in `CLAUDE.md`.

---

## 2026-12-31 — Remove the iOS slider shadow from the quarter timeline bars

**Model** Claude Opus 5.6

- `lib/dashboard/styles/plan-wizard.scss` clears `box-shadow` on the invisible range thumbs over each focus window bar. iOS WebKit gives slider thumbs a default shadow, which outlined them as separate end caps on iPad.

---

## 2026-12-26 — Keep widget settings popups on screen in the right column

**Model** Claude Opus 5.5

- `lib/dashboard/config-popup.jsx` now portals the centered modal to `document.body`. A grid cell's `transform` and `filter` made it the containing block for the `position: fixed` overlay, so Victory Value, Mood and other widgets in the right column centered their settings popup partly off screen. The `scrollTop`-anchored mode (Dashboard settings) still renders in place.

---

## 2026-12-26 — Preview saved Proposed Agenda suggestions during validation

**Model** GPT-6

- Added read-only, versioned lookup in `lib/dashboard/proposed-agenda/proposed-agenda-archive.js` and shared working-day selection in `lib/dashboard/proposed-agenda/proposed-agenda-llm-generator.js`.
- Updated `lib/dashboard/proposed-agenda/proposed-agenda.jsx` and `lib/dashboard/styles/proposed-agenda.scss` to show only upcoming pending titles and times while the calendar, obligations and recommendation context load. The validated result alone enables actions.
- Added `test/proposed-agenda-preview.test.js` for slow reads, refreshed results, domain changes, date rollover, failures and exclusions. Rebuilt `build/compiled.js`.

---

## 2026-12-26 — Let mounted widgets load their own Dashboard data

**Model** GPT-6

- Separated local initialization from domain discovery, plan preferences and widget reads in `lib/dashboard-init-service.js`, `lib/plugin.js`, `lib/task-domain-service.js`, and `lib/util/browser-dev-app.js`.
- Added `lib/hooks/use-dashboard-read.js`, `lib/hooks/use-dashboard-resources.js`, and `lib/hooks/use-planning-preferences.js` to coordinate foreground reads and deferred settings.
- Updated `lib/dashboard/dashboard.jsx`, `lib/dashboard/planning.jsx`, `lib/dashboard/dashboard-load-task-counts.js`, `lib/dashboard/proposed-agenda/task-domain-calendar-connection.js`, `lib/util/task-domain-utility.js`, and the completed tasks, task updates and external calendar hooks to share requests and isolate slow or failed data.
- Added `test/dashboard-progressive-load.test.js`, adapted `test/app.test.js` and `test/plugin.test.js`, and rebuilt `build/compiled.js`.

---

## 2026-12-26 — Render the saved grid before initialization and time Dashboard startup

**Model** GPT-6

- Added `lib/dashboard-startup.js` and `test/dashboard-startup.test.js` for safe layout data and early timing capture.
- Updated `lib/plugin.js`, `lib/embed-html.js`, `lib/dashboard/dashboard-load.jsx`, `lib/dashboard/dashboard.jsx`, `lib/dashboard/styles/dashboard.scss`, and `lib/hooks/use-dashboard-work-queue.js` to display the saved shell, time the bridge and distinguish layout, visible content and maintenance.
- Updated `test/app.test.js` for a pending initialization and rebuilt `build/compiled.js`.

---

## 2026-12-26 — Visible note size; Suggested Actions considers only changed notes once 10 suggestions wait

**Model:** Claude Opus 5.5
**Files created:**
- `lib/util/visible-note-text.js`: host-compatible `markdownWithoutHiddenSections`, `visibleNoteText`, `visibleCharacterCount`. A section whose heading carries `{"omit":true}` (a daily jot's "Completed tasks") is hidden through the next heading of the same or higher level; footnote definitions (via `parsedRichFootnotes`), comments, images, link targets, line and inline markers, hard-break backslashes and lone `\` lines are not counted.
- `test/visible-note-text.test.js`.

**Files modified:**
- `lib/dashboard/suggested-actions/tag-note-candidates.js`: the untagged 200-character minimum counts visible characters. `findTagNoteCandidates` takes `changedSince`; `_isOfferable` drops a note last changed at or before it, before content reads or open-count lookups.
- `lib/dashboard/suggested-actions/suggested-actions-store.js`: state gains `lastAnalyzedAt`.
- `lib/dashboard/suggested-actions/suggested-actions-service.js`: new `CHANGED_NOTES_ONLY_SUGGESTION_COUNT` (10). With that many suggestions waiting, the load passes `lastAnalyzedAt` as `changedSince`; a complete analysis (candidates sought, provider present, no rating error, not aborted) stores its start time. Ratings store `visibleContentLength` instead of the raw `contentLength`. The opening preview and display excerpt leave out hidden sections and `\` lines. `readStoredTagSuggestions` measures a suggestion stored without a visible size or opening once, writes it back (`_storeRemeasuredSuggestions`), and leaves out a note that qualified only as untagged, has no tasks, and shows under 200 characters (`_isVisiblyEmptyUntaggedSuggestion`).
- `lib/plan-wizard/stack-rank/person-evidence.js`: a linked note with no visible text gives no passage.
- `lib/util/dev-suggested-actions-seed.js`: seeds `visibleContentLength` and `openingMarkdown`.
- `test/suggested-actions.test.js`: hidden-only jot not a candidate, `changedSince` filtering, changed-only load and `lastAnalyzedAt`, one-time remeasure of stored suggestions; two fixtures given tasks so the visible-size rule keeps them.
- `build/compiled.js`: rebuilt.

---

## 2026-12-26 — Suggested Actions: "No tags" callout beside the note name, six rows in a two-cell widget

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggested-actions/suggested-actions.jsx`: new `NoTagsCallout`, an amber dashed badge with a tag icon shown beside the name of a note with no tags. `suggestionMetaText` no longer starts with "No tags". `SUGGESTIONS_ADDED_PER_CELL` goes from 2 to 3, so a two-cell widget pages six rows.
- `lib/dashboard/styles/suggested-actions.scss`: `.suggested-actions-no-tags-callout` and its icon.
- `test/suggested-actions-widget.test.js`: meta text without "No tags"; rows per page 3/6/9.

---

## 2026-12-26 — Suggested Actions: never offer tags to the most recent daily-jots note

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggested-actions/tag-note-candidates.js`: new `latestCreatedNoteUuid(handles)`. `findTagNoteCandidates` reads the daily-jots notes once, finds the newest by `created` (the first handle when none is readable), and drops it from every candidate kind, including outside-a-task-domain. `isEffectivelyUntagged` now takes that UUID in place of today's jot name, so yesterday's jot is also held back until a newer one exists.
- `test/suggested-actions.test.js`: `isEffectivelyUntagged` by UUID, `latestCreatedNoteUuid`, and the finder leaving out the latest jot.
- `build/compiled.js`: rebuilt.

---

## 2026-12-26 — Suggested Actions: no new tags for tagged notes, tags ordered by relevance, 90-day creation window

Rebased onto the Confident-limit work (`CONFIDENT_SUGGESTION_LIMIT`, 10), which this keeps in place of an earlier
nine-suggestion cap.

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggested-actions/tag-fit-rating.js`: new `recommendationsForTaggedState(recommendations, isTagged)`, the one place the tagged-note rule lives. A tagged note keeps only Confident (`CONFIDENT_MINIMUM_RATING`) tags the user already has, never a new tag. Every note's recommendations are sorted highest rating first.
- `lib/dashboard/suggested-actions/tag-note-candidates.js`: new `NOTE_CREATED_WINDOW_DAYS` (90), `isRecentlyCreated` and `carriesFilingTag`. `_isOfferable` rejects notes created more than 90 days ago for every candidate kind. A handle with no readable `created` still counts as recent.
- `lib/dashboard/suggested-actions/suggested-actions-service.js`:
  - `readStoredTagSuggestions` takes `now`, leaves out notes created more than 90 days ago, and uses `recommendationsForTaggedState` in place of the service's private `_recommendationsAllowedForNoteTags`, which is removed.
  - The Confident count toward the limit is taken from the tags the note would be shown.
- `lib/dashboard/suggested-actions/suggested-actions.jsx`: header comment.
- `test/suggested-actions.test.js`: the tagged-note rule, `carriesFilingTag`, and the creation window for candidates and stored suggestions.
- `build/compiled.js`: rebuilt.

---

## 2026-12-25 — Proposed Agenda: December 2026 default models; footer acts only on visible suggestions

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/constants/llm-providers.js`: `PROVIDER_DEFAULT_MODEL` now `claude-opus-5-6`, `claude-sonnet-5-6`, `deepseek-v4-pro`, `gemini-4-carbon`, `grok-4.7`, `gpt-6.2-astra`; `PROVIDER_FAST_MODEL` uses `claude-haiku-5-5` and `gpt-6.2-sol`; the new IDs are added to the per-provider token-limit tables, which `providerFromModel` needs to find them.
- `lib/dashboard/proposed-agenda/proposed-agenda.jsx`: `_visiblePendingProposals` counts only proposals shown as rows and not yet scheduled, so suggestions hidden for having started earlier today are no longer counted. Schedule all and Dismiss all act on that list and only appear when it is non-empty. Otherwise a Generate suggestions button (`onGenerateSuggestions`) calls `runGeneration({ forceRegenerate: true })`.
- `lib/dashboard/proposed-agenda/proposed-agenda-llm-generator.js`: removed the now-unused `pendingCount`.
- `lib/dashboard/styles/proposed-agenda.scss`: `.proposed-agenda-generate-suggestions` styled like Schedule all.
- `test/proposed-agenda-widget-range.test.js`: Generate-suggestions footer test. The window was pinned to 2026-12-07, which is now in the past, so it is now computed relative to today, three to four weeks ahead, clear of the fixture tasks.
- `test/fast-model-selection.test.js`: new fast/audit model IDs.
- `build/compiled.js`: rebuilt.

---

## 2026-12-25 — Suggested Actions: applied rows count down five seconds, then collapse

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggested-actions/suggested-actions.jsx`: `APPLIED_ROW_COUNTDOWN_MILLISECONDS` (5000); new `retiring`/`retired` note statuses; `usePausableCountdown` hook (keeps the time left across pauses, restarts when the row is applied again after a failed undo); an applied row shows a countdown bar, pauses on hover or focus, then `retireAppliedSuggestion` collapses it like a dismissed row and drops it from the list so later rows move up.
- `lib/dashboard/styles/suggested-actions.scss`: `.suggested-actions-countdown-bar`, a 3px success-colored bar along the applied row's bottom edge shrinking via `scaleX`, paused with `--paused`.
- `test/suggested-actions-widget.test.js`: fake-timer test for the countdown, hover pause, and collapse.
- `build/compiled.js`: rebuilt.

---

## 2026-12-25 — Suggested Actions: Confident limit, tier-first ordering, Confident-only tags for tagged notes

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggested-actions/tag-fit-rating.js`: `CONFIDENT_MINIMUM_RATING`, `PROSPECTIVE_MINIMUM_RATING` (moved from the widget), `CONFIDENCE_TIER`, `confidenceTierFromRating`, and `isConfidentSuggestion`.
- `lib/dashboard/suggested-actions/suggested-actions-score.js`: `suggestionsByScore` orders by the best tag's confidence tier first, then score, so seen or stale penalties never push a Confident row below a less confident one.
- `lib/dashboard/suggested-actions/suggested-actions-service.js`:
  - `CONFIDENT_SUGGESTION_LIMIT` (10): a load reads the waiting suggestions first and, when 10 are Confident, skips candidate finding and rating and reports `unratedCount` 0; otherwise `_rateCandidates` stops once newly rated notes reach the limit.
  - `readStoredTagSuggestions` keeps only Confident recommendations for a note with a tag other than daily-jots (`_recommendationsAllowedForNoteTags`), dropping the note when none remain.
- `lib/dashboard/suggested-actions/suggested-actions.jsx`: imports the shared tier constants.
- `test/suggested-actions.test.js`: tier-first ordering, skipping the search at the limit, stopping mid-load at the limit, and Confident-only tags for tagged notes.
- `build/compiled.js`: rebuilt.

---

## 2026-12-25 — Suggested Actions: count-only Apply label, Dismiss when no tag is selected, one-line preview

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggested-actions/suggested-actions.jsx`: the Apply button reads only "Apply tag" or "Apply N tags", with no tag name beneath. With every tag on a row unselected it becomes a "Dismiss" button (modifier `suggested-actions-apply-button--dismiss`) that calls the same dismissal as the ×, instead of a disabled "Pick a tag". The note opening is clipped to one line.
- `lib/dashboard/styles/suggested-actions.scss`: `$suggested-actions-opening-lines` is 1; the `.suggested-actions-apply-detail` rule is gone; a neutral outlined style for the Dismiss variant.
- `test/suggested-actions-widget.test.js`: updated the Apply label expectations; new test that unselecting every tag turns Apply into Dismiss and that clicking it dismisses the row and records the rejection.

---

## 2026-12-24 — Decision log expires after 90 days in monthly sections; frequently opened notes must be untagged

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggested-actions/suggestion-decision-log.js`:
  - Bullets go under a `## YYYY-MM` heading, started by whichever append first lacks it.
  - Bullets older than `SUGGESTION_DECISION_RETENTION_DAYS` (90) are ignored when read.
  - Starting a month clears the section of each month that ended more than 90 days ago (`expiredMonthHeadings`), with a section-scoped `replaceNoteContent`, leaving the heading.
  - New exports `monthHeadingText` and `expiredMonthHeadings`.
- `lib/dashboard/suggested-actions/tag-note-candidates.js`: frequently opened notes qualify only with no tag, since that kind never ages out of the search and an expired decision could otherwise bring a tagged note back.
- `test/suggestion-decision-log.test.js`: expiry when read, expired months, starting the month heading once and clearing expired months.
- `test/suggested-actions.test.js`: the frequently opened case now uses an untagged note and a once-tagged note that is excluded.
- `build/compiled.js`: rebuilt.

---

## 2026-12-24 — Tag suggestion decision log (rejected tags, tagged notes) and collapsing dismissed rows

**Model:** Claude Opus 5.5
**Files created:**
- `lib/dashboard/suggested-actions/suggestion-decision-log.js`: an archived "Dashboard Tag Suggestion Decisions" note, one bullet per decision (`- date rejected|applied|undone <noteUuid> tags…`). Devices only append to it with `insertNoteContent({ atEnd: true })`, so decisions made on several devices merge without conflicts. Parses bullets into the applied notes and each note's rejected tags, with undo cancelling the earlier applied bullets.
- `test/suggestion-decision-log.test.js`: formatting, parsing (undo order, repeats, escaped characters), creating the note once across concurrent appends, and a failed read.

**Files modified:**
- `lib/dashboard/suggested-actions/suggested-actions-service.js`:
  - `dismissTagSuggestions` takes each note's offered tags and logs them as rejected.
  - Applying a tag logs the note as applied, and undo logs `undone`.
  - `loadTagSuggestions` skips rating applied notes and drops rejected tags from new ratings.
  - `readStoredTagSuggestions` honors the log too, since another device may have decided after the data note was written.
- `lib/dashboard/suggested-actions/suggested-actions.jsx`: a dismissed row (× or Dismiss all) pins its measured height and then collapses to zero. It leaves the list only after both the `ROW_COLLAPSE_MILLISECONDS` delay and the write have finished, and is restored if the write fails.
- `lib/dashboard/styles/suggested-actions.scss`: `.suggested-actions-item--collapsing` transition (opacity only under reduced motion).
- `test/suggested-actions-widget.test.js`: the mock app creates and appends to notes; tests for the collapse, rejected and applied/undone bullets, and stored suggestions filtered by the log.
- `build/compiled.js`: rebuilt.

---

## 2026-12-24 — Suggested Actions shows for the rest of the visit once added; exploring spinner and newly-added empty message

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/hooks/use-suggested-actions-visibility.js`: takes `{ isInLayout, isLayoutKnown }`. New `useAddedThisSession` notices the widget going from absent to present in the saved layout once that layout is known. The widget then shows for the rest of the visit whatever its score, and the hook returns `isAddedThisSession`.
- `lib/dashboard/dashboard.jsx`: passes whether the layout holds Suggested Actions to the hook, and hands `isNewlyAdded` to the widget cell.
- `lib/dashboard/suggested-actions/suggested-actions.jsx`:
  - `SuggestedActionsMessage` shows a spinner with "Exploring untagged notes…" while loading, with the rating progress below once rating starts.
  - A newly added widget that finds nothing says it will show on future visits when it finds notes a tag would help, and, in a second paragraph, that it otherwise hides itself.
- `lib/dashboard/styles/suggested-actions.scss`: loading layout, spinner with its own keyframes (slowed for reduced motion), and paragraph spacing in messages.
- `test/suggested-actions-widget.test.js`: tests for the spinner and the newly-added empty message, and for the hook treating only a mid-visit addition as an addition.
- `build/compiled.js`: rebuilt.

---

## 2026-12-24 — Agenda on WidgetPager; Suggested Actions confidence labels, bulk dismiss, all-pages menus, five rows when two cells tall

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/widget-pager.jsx` and `lib/dashboard/styles/widget-pager.scss`: new `tone="header"` variant, smaller and drawn in the header text color, for a pager inside a widget's header bar.
- `lib/dashboard/agenda.jsx` and `lib/dashboard/styles/agenda.scss`: the header's ◀ 1 / 2 ▶ is replaced by `WidgetPager` in the header tone, and the old arrow styles are removed.
- `lib/dashboard/suggested-actions/suggested-actions.jsx`:
  - Each tag's badge shows the rater's confidence (`confidenceLabel`: Confident 90+, Prospective 70–89, Maybe? under 70), still colored by relevance. "best guess" is no longer appended.
  - A tag on 3+ notes shows "Used by N notes" on a second line. `tagBadgeDetails` now returns `usageText`, and its tooltip explains the score, the scale, and the note count.
  - The summary band now has Dismiss all N shown between Refresh and Apply all N shown (`SummaryBulkAction`). With 3+ open suggestions and more beyond this page, a ▾ beside each opens a menu that applies or dismisses every suggestion on every page.
  - Refresh uses an SVG icon centered in its button.
  - `useNoteStates` gains `runNotesAction` for several notes at once.
  - `suggestionsPerPage`: 3 rows in one cell, 5 in two.
- `lib/dashboard/suggested-actions/suggested-actions-service.js`: added `applySuggestedTagsToNotes` and `dismissTagSuggestions`, which record every note's status in a single state write (`_recordSuggestionStatuses`, `_addNoteTags`). The single-note functions wrap them.
- `lib/dashboard/styles/suggested-actions.scss`: bulk action, menu, refresh icon, two-line chip body, and usage line styles. The tags column gets the larger share of a full-width row (0.8fr / 1.3fr) and the confidence badge is 11px, so two chips with their confidence words still share a line and three rows fit one cell.
- `test/agenda.test.js` and `test/suggested-actions-widget.test.js`: updated for the shared pager and confidence labels. Added tests for dismiss-all-shown in one write, the all-pages Apply menu, no menu when everything fits on one page, five rows when two cells tall, `confidenceLabel`, and `suggestionsPerPage`.
- `build/compiled.js`: rebuilt.

---

## 2026-12-24 — Optional two-column width for Suggested Actions

**Model** OpenAI GPT-6

- `lib/dashboard/layout-profiles.js` and `lib/dashboard/dashboard-layout-popup.jsx` — Added width choices of 2 and 4 columns and kept 4 as the default in every layout. The menu and grid use the same rule for saved widths.
- `lib/dashboard/suggested-actions/suggested-actions-placement.js` — Kept two-column widgets in their saved position and reserved the row-filling behavior for full width.
- `test/app.test.js` and `test/suggested-actions.test.js` — Covered width selection, saving, reopening, resetting, side-by-side placement and unsupported widths.
- `lib/dashboard/layout-profiles.js`, `lib/dashboard/dashboard-layout-popup.jsx` and `lib/dashboard/suggested-actions/suggested-actions-placement.js` — Shared the dashboard column count and minimum widget width across registry limits, saved width validation, sizing controls and placement.
- `test/production-plugin.test.js` — Checked the compiled dashboard grid against the JavaScript column count.
- `build/compiled.js` — Rebuilt the production plugin.

---

## 2026-12-24 — Shared widget pager; Suggested Actions tag counts, two-line openings, new summary copy

**Model:** Claude Opus 5.5
**Files created:**
- `lib/dashboard/widget-pager.jsx`: `WidgetPager` (chevrons, page numbers, elided gaps) and `pagerEntries`, moved here from Suggested Actions.
- `lib/dashboard/styles/widget-pager.scss`: medium 28px targets, with the current page filled in the banner color.

**Files modified:**
- `lib/dashboard/suggested-actions/suggested-actions.jsx`:
  - The footer is one line: the shown range plus `WidgetPager`. The "N more notes to rate" line is gone; that count is now in the Refresh button's hover text, and a rating error shows in the summary band.
  - The summary reads "Found N notes you might want to tag for improved browsing".
  - The tag badge shows the count of notes carrying the tag (or the relevance, for a new tag). It is colored yellow to deep green by relevance (`relevanceBadgeColors`).
  - Hovering the badge opens an immediate tippy tooltip (`tagBadgeDetails`, `relevanceLabel`). The slower native relevance title moved to the tag name.
- `lib/dashboard/suggested-actions/suggested-actions-service.js`: `readStoredTagSuggestions` adds each recommendation's `noteCount` from the cached tag catalog (`_noteCountByTag`), without adding note writes.
- `lib/dashboard/styles/suggested-actions.scss`:
  - The opening is clamped to two lines with an ellipsis (it is cut at the same height when it can't end in one); the fade mask is gone.
  - The footer is a single compact row, and the old pager styles were removed.
- `lib/dashboard/shared-notes.jsx`, `lib/dashboard/styles/shared-notes.scss`: Shared Notes now uses `WidgetPager`.
- `test/suggested-actions-widget.test.js`, `test/suggested-actions.test.js`: new copy, count badge, tooltip, relevance color/label tests, and `noteCount` on loaded recommendations.

---

## 2026-12-24 — Suggested Actions: always 3 rows per page, note opening rendered as markdown

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggested-actions/suggested-actions.jsx` — Removed `useFittingPageSize`. A page now always holds `SUGGESTIONS_PER_CELL_HEIGHT` rows per cell of height. The old version shrank to 2 rows after one overflow and never grew back, because the widget shrinks to fit its content. The new `NoteOpening` renders the note's opening markdown with `amplenoteMarkdownRenderBlock`. It falls back to the plain excerpt.
- `lib/dashboard/suggested-actions/suggested-actions-service.js` — Added `openingMarkdownFromContent`: whole lines up to about 400 characters, without task comments, images, or a heading that repeats the note's name. It is stored as `openingMarkdown` when a note is rated. `readStoredTagSuggestions` reads note content for suggestions stored without it.
- `lib/dashboard/styles/suggested-actions.scss` — `.suggested-actions-opening` is clipped at 30px with a fade-out mask, and block elements are flattened to text size. Row and summary padding went from 12px to 8px, so 3 rows fit in a one-cell widget (420px max). If rows run taller, the list scrolls instead of dropping a row.
- `test/suggested-actions.test.js`, `test/suggested-actions-widget.test.js` — Tests for `openingMarkdownFromContent` and the rendered opening.
- Tag chips get a focus ring only for keyboard focus (`:has(input:focus-visible)`), so a chip just unselected by a click carries no blue ring. The unselected `#`/`+` mark is a neutral gray, not the action-tinted blue.

---

## 2026-12-24 — Suggested Actions: full width only, shown at the user's position when its suggestions score 100+

**Model:** Claude Opus 5.5
**Files created:**
- `lib/dashboard/suggested-actions/suggested-actions-score.js` — A suggestion scores its best tag's rating, less 10 per load it stayed on screen 10 s and 3 per day since its note was updated. The widget shows when its three best scores add up to 100 or more. Also orders rows by score.
- `lib/hooks/use-suggested-actions-visibility.js` — Decides once per load whether the widget shows, and still rates new notes in the background when it doesn't.

**Files removed:**
- `lib/dashboard/suggested-actions/suggested-actions-interest.js`, `lib/hooks/use-suggested-actions-interest.js` — The high/medium/low attention prediction that chose the widget's slot.

**Files modified:**
- `lib/dashboard/suggested-actions/suggested-actions-placement.js` — `componentsWithSuggestedActions` keeps the widget at its saved position, full width, and only shows or hides it. Partway through a row, `componentsWithFullWidthComponentAt` moves up the next widgets (up to 3) that complete the row, or else uses the next row start. `widgetIdsKeepingSuggestedActions` keeps it in the layout when a drag saves while it is hidden.
- `lib/dashboard/suggested-actions/suggested-actions-service.js` — `readStoredTagSuggestions` returns `seenCount`. Added `recordSuggestionsSeen`.
- `lib/dashboard/suggested-actions/suggested-actions.jsx` — Rows are ordered by score. A page holds up to 3 rows per cell of height (`SUGGESTIONS_PER_CELL_HEIGHT`, so 6 when 2 tall), fewer when they don't fit. `useSeenSuggestionCounting` counts each open row on screen for 10 s while the dashboard is visible, once per load.
- `lib/dashboard/dashboard.jsx` — Uses the visibility hook. Drag reorders go through `widgetIdsKeepingSuggestedActions`.
- `lib/dashboard/layout-profiles.js` — The registry entry has `minHorizontalTiles: 4` and moved to third, after two 2-wide widgets, which also makes it third in the default layout. Every profile puts it third.
- `lib/dashboard/dashboard-layout-popup.jsx` — Width options run from a widget's min to max horizontal tiles, and saved widths are clamped to them.
- `test/suggested-actions.test.js`, `test/suggested-actions-widget.test.js` — Tests for scores, visibility, seen counting, placement, row filling, drag saves, profiles, and six rows per page when two cells tall.

---

## 2026-12-24 — Dashboard Layout popup opens on Sizing, with up/down reorder buttons that keep the row under the cursor

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/dashboard-layout-popup.jsx` — The popup opens on the Sizing tab. Each Sizing row ends with up/down buttons that move the widget within the rendered list (`applyRenderedMove`, `onMoveRendered`), never into the hidden list.
  `useMovedRowAnchor` scrolls the popup body after each arrow move (on both tabs) by however far the clicked button moved, so it stays under the cursor for repeated clicks, and restarts a 2-second highlight on the moved row (`_restartMovedRowHighlight`).
- `lib/dashboard/styles/dashboard-layout-popup.scss` — `.dashboard-layout-popup-row--moved` and its fade animation.
- `test/app.test.js` — Tests that the popup opens on Sizing, the end buttons are disabled, a down click swaps the first two rows, the moved row is highlighted, the body scrolls by the button's shift, and Save reorders the grid.

---

## 2026-12-24 — Suggested Actions: hover relevance, generally recommended new tags, shared header colors

**Model:** Claude Opus 5.5
**Files created:**
- `lib/dashboard/suggested-actions/recommended-tags.js` — `GENERALLY_RECOMMENDED_TAGS`, a starter set of 17 tags with descriptions and alternate names (daily-jots left out because the host applies it). `catalogTagsWithRecommendedTags` adds each one the user doesn't already have when the catalog holds fewer than 100 tags, marked `isNewTag`.

**Files modified:**
- `lib/dashboard/suggested-actions/tag-fit-rating.js` — A new tag's score question describes the tag instead of listing its notes. Ratings carry `isNewTag`. Recommendations store `modelRating`, the model's rating before the hierarchy adjustment, beside the adjusted `rating`. The fast-model prompt mentions descriptions.
- `lib/dashboard/suggested-actions/suggested-actions-service.js` — Rates notes against the catalog plus recommended tags, and logs each rated note's eight best-rated tags.
- `lib/dashboard/suggested-actions/suggested-actions.jsx` — `tagChipTitle` sets the hover text to "Relevance: N of 100", with the model's rating when the adjustment changed it, and notes when a tag is new. A new tag gets a "+" mark, a dashed outline and a "new tag" badge, and `defaultSelectedTags` never pre-selects it.
- `lib/dashboard/styles/suggested-actions.scss` — Removed the header color override so the header matches other widgets. Added the new-tag chip and badge styles.
- `test/suggested-actions.test.js`, `test/suggested-actions-widget.test.js` — Tests for model ratings, new-tag questions, the recommended-tag merge, hover text, default selection, and the new-tag badge.

---

## 2026-12-05 — Dashboard data notes written in batches while background work processes projects

**Model:** Claude Opus 5.5
**Files created:**
- `lib/dashboard/work-queue/buffered-note-store.js` — `BufferedNoteStore`, one per app interface. Each change is a pure, replayable function of a note's state. By default it is written at once, as before. While an owner holds `deferWrites()`, a change is applied to a fresh read of the note, its result is returned at once, and the change is kept. Each note is then written at most once per `BUFFERED_NOTE_WRITE_INTERVAL_MILLISECONDS` (10 s), with doubling backoff after failures. A write reads the note fresh, replays every kept change, and saves the difference. `pendingState` lets readers see kept changes. Also `flush`, `flushAll`, and `snapshot`.
- `test/buffered-note-store.test.js` — Tests for writing at once by default, batching, the write interval, replaying onto another writer's changes, failure retry, and batching of project results and ledger entries.

**Files modified:**
- `lib/dashboard/project-tasks/project-task-store.js`, `lib/dashboard/quarter-project-repository.js` — `applyResult` goes through the store with `projectTaskStoreAdapter`. A batch writes one section per changed project, and an unchanged result writes nothing. `readCollectedProjectTasks` includes kept results. `decideIdeas` counts each project's changes in its own variable, so replays don't double-count.
- `lib/dashboard/projects/completed-task-project-ledger.js`, `lib/dashboard/work-queue/jobs/completed-task-job-steps.js` (and the callers in the classification, potential and backfill code) — Ledger entries go through `completedTaskLedgerAdapter` / `ledgerEntriesChange`, which writes one section per changed day. `readCompletedTaskLedger` includes kept entries.
- `lib/plan-wizard/stack-rank/dictionary-term-evidence-store.js` — Evidence saves and refinement records go through the store. `storedTermEvidence` includes kept saves.
- `lib/plan-wizard/stack-rank/user-terms-dictionary.js`, `dictionary-term-refinement.js`, `build-project-task-context.js`, `lib/dashboard/work-queue/jobs/discover-task-terms.js` — Plugin changes to the dictionary go through the new `changedUserTermsDictionary`. `readUserTermsDictionary` and `openUserTermsDictionary` include kept changes.
- `lib/hooks/use-dashboard-work-queue.js` — With durable work on, the Dashboard defers data note writes. Hiding the page writes them at once, and disposing the runtime writes them and stops deferring.
- `lib/hooks/use-dashboard-queue-diagnostics.js`, `lib/dashboard/work-queue/dashboard-queue-durable-sections.jsx` — The Queue inspector button, now "Save queue and data notes now", also writes kept data note changes. A status shows how many changes are waiting.
- `test/dictionary-term-evidence.test.js`, `test/dashboard-queue-inspector.test.js` — Updated for the new parameter and button text.

**Task:** Notes besides the queue still synced constantly, such as the project task store, the completed task ledger, and the terms dictionary and its evidence. Batch the writes that background work makes to data notes while it processes projects one at a time.

---

## 2026-12-04 — Dashboard Work Queue kept in memory, written to its note at most once every 3 seconds

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/work-queue/dashboard-work-repository.js` — Each scope's jobs are read from the "Dashboard Work Queue" note once and then changed in memory. Before, every claim, checkpoint, renewal, completion, and save was a read plus a write. Changes now reach the note through a throttled background write, no more than once per `QUEUE_NOTE_WRITE_INTERVAL_MILLISECONDS` (3 s), with doubling backoff after failures. Each write and each `readAll` reads the note fresh first and takes in other devices' changes to jobs this session hasn't changed. `claim` and `renew` also synchronize first (one shared read for concurrent callers), so a stale session still sees another session's takeover. New `flush`, `flushAll`, `dispose`, and `persistenceSnapshot` methods. Public methods return copies of jobs, not the live in-memory instances.
- `lib/dashboard/work-queue/dashboard-work-runtime.js` — `dispose` writes the queue's unsaved changes once the durable runner's claim releases are in memory.
- `lib/hooks/use-dashboard-work-queue.js` — Hiding the page writes the queue at once.
- `lib/hooks/use-dashboard-queue-diagnostics.js`, `lib/dashboard/work-queue/dashboard-queue-durable-sections.jsx`, `lib/dashboard/work-queue/dashboard-queue-inspector.jsx` — The Queue inspector's Saved work section has a "Save queue to note now" button. Beside it is a status showing how many jobs have changed since the note was saved, and the latest save failure.
- `test/dashboard-work-buckets.test.js`, `test/dashboard-work-repository.test.js`, `test/dashboard-work-note-migration.test.js`, `test/main-thread-instrumentation.test.js`, `test/dashboard-queue-inspector.test.js` — Tests now write through `flush` with inert timers. New tests cover the write throttle, merging remote changes on read, keeping this session's transition after a same-job conflict, and the save button.

**Task:** The note sync indicator flashed several times a second while the Dashboard was open, because every job transition rewrote the "Dashboard Work Queue <domain>:<quarter>" note. Keep the queue in memory, write it at most once every 3 seconds, and let the user save it to the note on demand.

---

## 2026-12-23 — Suggested Actions palette bands, best guesses, numbered pager

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/styles/theme-tokens.scss`, `theme-light.scss`, `theme-dark.scss` — Seven tokens for more of the host palette:
  - fills: banner (`--color-background-header`), lowest action tint, alternate action, medium element, code
  - the strongest border, and text on the banner
  - a `$font-monospace` stack
- `lib/dashboard/styles/suggested-actions.scss` — Restyled to the retro-light designs:
  - a dark banner header, a tinted count band, rows in alternating fills, and a footer band
  - monospace chips with an orange check or a tinted #, and monospace tag names on the Apply button
  - an outlined Apply for a best guess
  - a large numbered pager (44px targets) with the shown range at the left; on a phone, a pager with four or more pages shows only chevrons
- `lib/dashboard/suggested-actions/suggested-actions.jsx`:
  - the count and Apply-all move into a band in the body ("N notes with a possible tag" when every open row is a best guess), and Refresh moves there too
  - a note's existing tags show as code chips beside its name
  - the line under each note depends on why it was chosen: no tags with its tasks or characters, opened N times in 3 months, or N tasks outside your task domains
  - a best guess (top rating under 90) reads "74 · best guess"
  - the footer shows "1–3 of N" with Previous, page numbers (elided past five, by the exported `pagerEntries`) and Next
- `lib/util/dev-suggested-actions-seed.js` — One seeded note is now chosen for tasks outside the task domains.
- `test/suggested-actions-widget.test.js` — Covers the meta lines for each reason, best guesses, the range label and current page, and `pagerEntries`.

## 2026-12-23 — Suggested Actions redesign: full width, responsive rows, paging, dev suggestions

**Model:** Claude Opus 5.5
**Files created:**
- `lib/util/dev-suggested-actions-seed.js` — Tops the dev data note up to at least 7 waiting tag suggestions for the new sample notes, at browser dev app init.
**Files modified:**
- `lib/dashboard/suggested-actions/suggested-actions.jsx`, `lib/dashboard/styles/suggested-actions.scss` — Rebuilt to the design spec:
  - rows show the note link, a two-line excerpt, and a summary line (tags · tasks · updated day)
  - tag chips show the parent path, a bold leaf and a rating; the Apply button has two lines; there is a × to dismiss
  - an applied row becomes a confirmation with Undo; the header shows the open count and "Apply all N shown"
  - rows are paged, as many as the widget's height fits, re-measured when its width changes
  - container queries switch the layout to one row (full width), two lines (narrow) and stacked (phone, where the header wraps)
- `lib/dashboard/suggested-actions/suggested-actions-placement.js` — Always 4 wide, at the next grid row start, never before the 3rd widget. High goes under the Quarterly Goals row, medium two widgets lower (at least the 5th), low last.
- `lib/dashboard/suggested-actions/suggested-actions-service.js` — Stores a display excerpt and open-task count per rated note, adds `undoAppliedTags`, and reads up to 24 stored suggestions.
- `lib/dashboard/suggested-actions/tag-fit-rating.js` — The rubric is now 10 steps (10–100). Jev rejects score questions with more than 10 criteria, so every decision-model rating had been failing with a 422.
- `lib/util/dev-sample-notes.js` — Eight "suggested-actions-samples" notes with content.
- `lib/util/browser-dev-app.js` — Seeds suggestions at init; adds a `removeNoteTag` stub.
- `lib/dashboard/dashboard.jsx`, `lib/dashboard/layout-profiles.js` — Drops the unused height prop; 🏷️ icon, default width 4.
- `test/suggested-actions.test.js`, `test/suggested-actions-widget.test.js` — Placement, row starts, excerpt and task count, apply/undo, paging with Apply-all, the summary line, and the dev seed.

**Task:** Match the Suggested Actions design spec at every breakpoint, place the full-width widget no earlier than the 3rd element, page suggestions that don't fit, and give dev at least 7 suggestions.

---

## 2026-12-23 — Suggested Actions widget, starting with tag suggestions

**Model:** Claude Opus 5.5
**Files created:**
- `lib/dashboard/suggested-actions/tag-catalog.js` — Up to 200 tags applied to notes updated in the past 90 days, ranked by note count. Each tag carries the names of its five most recently updated notes. A child tag also counts toward its ancestors. The read is timed and logged.
- `lib/dashboard/suggested-actions/tag-note-candidates.js` — Notes that qualify for suggestions:
  - untagged notes created in the past 30 days that hold a task or 200+ characters; a note tagged only daily-jots counts as untagged unless it is today's jot
  - task notes no task domain lists, unless they carry the auto-applied `todo` tag
  - notes opened 50+ times this quarter (`app.getNoteOpenCounts`) that carry no more than one tag
- `lib/dashboard/suggested-actions/tag-fit-rating.js` — One score question per tag on an 11-step 0–100 rubric. The rating is the expected value of the provider's probabilities when it returns them. Recommendations are the top tag plus up to 3 more rated 90+, and nothing when the top tag rates below 50. A parent loses 2 points for each child that outscored it, and is never offered alongside its own child. There is also a fast-model prompt for the generative fallback.
- `lib/dashboard/suggested-actions/suggested-actions-store.js` — An archived "Dashboard Suggested Actions Data" note stores the catalog, rebuilt daily, and per-note suggestions as pending, applied or dismissed. Updates to it run one at a time.
- `lib/dashboard/suggested-actions/suggested-actions-service.js` — Loads suggestions, rating at most 4 new notes per load. Applies or dismisses a suggestion, and reads stored suggestions against fresh note handles. The dashboard and the widget share one load.
- `lib/dashboard/suggested-actions/suggested-actions-interest.js` — Heuristics for `predictedInterestEm`:
  - high: a 90+ tag for a note with no tag besides daily-jots, updated within 7 days, with tasks or 200+ characters
  - medium: any other 90+ suggestion
  - low: the best tag rates below 90
  - none: no suggestion is waiting
- `lib/dashboard/suggested-actions/suggested-actions-placement.js` — Places the widget right after Quarterly Goals (`planning`), or at the 2nd position when Goals is absent. Medium attention moves it 1 slot later and low 2. It is always 2×1, and left out when attention is "none".
- `lib/dashboard/suggested-actions/suggested-actions.jsx`, `lib/dashboard/styles/suggested-actions.scss` — The widget: a note link, the reason it was chosen, tag chips with ratings (the top tag preselected), and Apply / Dismiss buttons.
- `lib/hooks/use-suggested-actions-interest.js` — Predicts attention from stored suggestions once per load. When it predicts none, it rates in the background 15s later.
- `test/suggested-actions.test.js`, `test/suggested-actions-widget.test.js`
**Files modified:**
- `lib/dashboard/dashboard.jsx` — Registers the cell, places it each load, and leaves it out of the load tracker's expected ids.
- `lib/dashboard/layout-profiles.js` — Registry entry.
- `lib/util/task-util.js` — Exports `todayDailyJotNoteName` and gives it an optional date.
- `lib/util/browser-dev-app.js` — `addNoteTag`, `getNoteOpenCounts` and `getTags` stubs.
- `lib/plan-wizard/prospect-evidence.js` — Corrects the comment that said open counts are not exposed.

**Task:** Add a "Suggested Actions" component for contextual recommendations. The first kind recommends tags for recent and frequently opened notes, rated by the decisions endpoint against the user's recent tags. The widget is placed according to how much attention the suggestions deserve.

---

## 2026-12-01 — Proposed Agenda no longer shows "(e||[]).filter is not a function" when tasks can't be read

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/util/all-notes-tasks.js` — `_readTasks` rejects when `getTaskDomainTasks` answers with something other than an array, such as the `{ embedCallFailed }` envelope the bridge resolves when a host call fails. The All Notes scan does the same for a `filterNotes` envelope. A rejected read isn't shared, so the next caller asks the host again, and callers' existing catch paths take over instead of filtering the envelope as a task list.
  Every failed read rejects with `code: TASK_READ_FAILED_ERROR_CODE`.
- `lib/dashboard/proposed-agenda/proposed-agenda-obligations.js` — `obligationsFromTasksAndEvents` treats non-array tasks or events as empty. `deriveTodayObligations` and `requestTodayObligations` now reject when the tasks can't be read, instead of reporting an empty day that suggestions could be placed over.
- `lib/dashboard/proposed-agenda/proposed-agenda.jsx` — `_agendaErrorState` shows "Couldn't read your tasks from Amplenote." with a "Try again in a moment" link for a failed task read, and logs the host's message.
- `lib/dashboard/proposed-agenda/proposed-agenda-message.jsx`, `lib/dashboard/styles/proposed-agenda.scss` — Optional `retryLinkText` renders the retry as an inline link in place of the button.
- `test/all-notes-tasks.test.js`, `test/proposed-agenda-obligations.test.js` — Envelope and rejection cases.
**Files created:**
- `test/proposed-agenda-task-read-failure.test.js` — The widget shows the message and link, and clicking the link generates the agenda once tasks can be read.

**Task:** When the Dashboard reopened after switching from another app, Proposed Agenda sometimes showed "(e||[]).filter is not a function". The task read resolved a failure envelope, `.catch(() => [])` never fired, and the envelope was shared with other widgets for 15 seconds. Proposed Agenda should not plan a day it couldn't read the tasks for, and should offer a retry in plain words.

---

## 2026-11-29 — Plan for splitting the Projects engine into a separate plugin

**Model:** Claude Opus 5.5
**Files created:**
- `doc/plan-projects-plugin-split.md` — Research into the plugin API: there is no `app` method to install a plugin, `app.navigate` can open a plugin's install page, and `callPlugin`/`onPluginCall` behave the same way on web and mobile, with some caveats. Also covers the LLM license being per calling plugin, the decisions made, a file-by-file target layout for `~/src/projects-plugin` and the `ample-plugin-common` subrepo, the cross-plugin API surface, and migration phases 0–5.

**Task:** Write up the research into splitting the Dashboard's presentation from the Projects, ideas, ratings and calendar-suggestion engine, to use as a recipe when the work begins.

---

## 2026-11-26 — Dashboard no longer shows "Dashboard Error" when its settings note can't be read offline

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/dashboard-setting-note.js` — `parseSettingNoteContent` ignores non-string content. `load` uses the locale defaults without creating a note when `findNote` resolves an `{ embedCallFailed }` envelope. A note that isn't found is looked up again after `DashboardNoteWriter.refreshNotesList`, and is created only when the refreshed list still lacks it. When the list can't be refreshed, `save` looks the note up again and creates it if it's still missing. `_createSettingNote` returns null instead of a bogus UUID when `createNote` fails.
- `lib/dashboard/dashboard.jsx` — A `DashboardSettingNote.load` failure is reported to Sentry (`source: "setting-note-load"`) and leaves the default time and week formats in place, rather than reaching the init `.catch` that replaces the dashboard with an error.
**Files created:**
- `test/dashboard-setting-note.test.js` — Unreadable content, failed lookup, and readable content.

**Task:** On iPad the dashboard often showed only "Dashboard Error: e.split is not a function". When the host couldn't read the settings note (e.g. offline), the bridge resolved a failure envelope, and `content.split("\n")` threw inside the init handler. The dashboard should keep working without connectivity.

---

## 2026-11-19 — "Generate ideas" challenges saturated projects to beat their strongest ideas

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/idea-generation/idea-generation-run-plan.js` — `ideaGenerationTargets` targets every active project not rated too abstract, saturated ones included. Run ideas requests carry `exceedBestIdeas: true`.
- `lib/dashboard/work-queue/jobs/project-job-requests.js` — `projectIdeasRequest` accepts `exceedBestIdeas`.
- `lib/dashboard/work-queue/jobs/generate-project-ideas.js` — A saturated project with `exceedBestIdeas` prunes its kept ideas, then asks for `IDEAS_TO_EXCEED_BEST_COUNT` (3) ideas against `strongestRatedIdeas`, with no task pool. Every ideas attempt passes the dictionary terms used by the project summary, next action, or intents (`_projectDictionaryTerms`, injectable `dictionaryReader`). Outcome detail reads "Generated 3 ideas to beat the 12 best, kept 3".
- `lib/dashboard/project-tasks/project-task-ideas.js` — `_improvementPrompt` lists the ideas to beat with their actionability and relevance scores and the project's clarity, then asks for ideas that improve on their actionability, clarity, impact, or relevance given the intents. `_projectContext` is shared by both prompts and adds the user's term definitions.
- `lib/dashboard/project-tasks/project-collection-steps.js` — `generatedIdeas` passes `dictionaryTerms` and `ideasToBeat` to the generator.
- `lib/dashboard/project-tasks/project-task-idea-ratings.js` — New `strongestRatedIdeas` and `latestProjectClarity`. `keptIdeaRecords` keeps only the `IDEA_SATURATION_COUNT` strongest rated open ideas, so a better-rated newcomer displaces the weakest. Ties go to the idea held longer.
- `lib/dashboard/idea-generation/idea-run-progress-view.js`, `idea-generation-run.js` — A project with no ideas job is now one rated too abstract, and its summary line says so.
- Tests: `test/project-task-idea-ratings.test.js`, `test/idea-generation-run-plan.test.js`, `test/idea-run-progress.test.js`.

**Task:** A run on 9 active projects generated ideas for only the 1 project that wasn't saturated. A user-initiated run should try every project and let new ideas compete with the current best set. The prompt should show the existing ideas' scores and include dictionary terms the project or its intents use.

---

## 2026-11-19 — Retire a persistently failing saved API key in favor of the plugin LLM license

**Model:** Claude Opus 5.5
**Files created:**
- `lib/providers/api-key-health.js` — Keeps the last five failure and success times for each provider's saved key in `SETTING_KEYS.API_KEY_HEALTH`, counting only 401/402/403/429. `shouldRetireKey` applies two rules to failures since the last success: five or more, or three or more whose first and last are at least 24 hours apart. When a rule is met and `isAmplenoteLlmAvailable` is true, `recordApiKeyFailure` clears the key, sets the LLM Provider to "none" if it names that provider, and drops the key's history. A success is written only when it excuses a recorded failure. History is reset when a different key is saved.
- `test/api-key-health.test.js` — Retirement rules, license gating, success excusal, key replacement, and both request paths.
**Files modified:**
- `lib/providers/fetch-ai-provider.js` — `makeRequest` records each keyed response through `_recordKeyOutcome`, without awaiting it.
- `lib/providers/amplenote-llm.js` — `_callLlmOnce` returns `failureStatus`. `_recordKeyAttempt` records the outcome of an attempt on the saved key.
- `lib/constants/settings.js` — `SETTING_KEYS.API_KEY_HEALTH`.

**Task:** An Agent Pro subscriber with a saved OpenAI key that returned 429 had idea generation and dictionary refinement fail on the direct provider leg. A key that keeps failing should stop being used when the license can answer instead.

---

## 2026-11-18 — Dictionary discovery stops sending OpenAI's reasoning budget to Gemini

**Model:** Grok 4.7
**Files modified:**
- `lib/plan-wizard/wizard-prompt-runner.js` — `raceWizardPrompt` asks the licensed leg with `amplenoteReasoningEffort` when that budget is set, and otherwise omits the direct provider's budget when the licensed model is a different model. `licensedReasoningEffort` chooses that budget. `preferLicense` is unchanged.
- `lib/plan-wizard/wizard-prompt-diagnostics.js` — `lightLlmOptions` sets `amplenoteReasoningEffort` to null, so Gemini flash-lite is not asked with the OpenAI incidental budget `"none"`.
- `lib/dashboard/idea-generation/idea-generation-run.js` — A failed `discoverDictionaryTerms` outcome sets `dictionarySkipped` and does not record an empty term list. `ideaGenerationRunSummary` reports `dictionarySkipped`.
- `lib/dashboard/idea-generation/idea-run-progress-view.js` — Progress says the dictionary update was skipped. The summary says "Ideas ready; dictionary update skipped." when ideas finished, and does not also print the discovery failure as if the run could not finish.
- `test/fast-model-selection.test.js`, `test/wizard-prompt-race.test.js`, `test/idea-run-progress.test.js`, `test/idea-generation-run.test.js`, `test/project-maintenance-jobs.test.js` — Coverage for separate reasoning budgets, a failed direct key with the license still preferred, a partial-success summary, and an unchanged dictionary that still releases held rankings.

**Task:** Dictionary discovery failed after ideas and rankings succeeded. The licensed Gemini call was sent the direct OpenAI leg's `reasoningEffort: "none"`, which `amplenoteLlmPrompt` rewrites to `"low"`. Idea generation uses one model for both legs and was unaffected. A failed discovery should leave the dictionary unchanged and say so, while the ideas that finished stay usable.

---

## 2026-11-17 — callLLM falls back to the plugin LLM license when a saved key fails

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/providers/amplenote-llm.js` — `amplenoteLlmPrompt` retries a failed (non-timeout) call made with the user's saved key once on the plugin LLM license; `preferLicense` skips the key whenever a license exists; `rejectWithReason` rejects with the key's and license's failure reasons instead of resolving null. Only an answer on the license marks the license available. New helpers `_callLlmOnce`, `_parsedReply`, `_labelledFailureReason`, `_isTimeoutReason`.
- `lib/plan-wizard/wizard-prompt-runner.js` — The callLLM leg passes `preferLicense` and `rejectWithReason`, so it uses the license rather than repeating the direct leg's key, and its failure reason reaches the user's notice.
- `test/amplenote-llm.test.js`, `test/wizard-prompt-race.test.js` — Tests for the license retry, license preference, timeout, failure reasons, and the race reporting both legs.

**Task:** An Agent Pro subscriber with an out-of-credit OpenAI key saved in Dashboard Settings had every Plan Builder prompt fail with 429, because callLLM sends a userApiKey straight to the provider and never reached the license; the license leg's failure was also invisible in the error notice.

---

## 2026-11-09 — Project notes join the Task Domain when picked, and remember when they were picked

**Model:** Claude Opus 5.5 (1M context)
**Files created:**
- `test/plan-wizard-project-note-domain.test.js` — Tests for including a picked note in the domain, the Retry/Cancel notice, and storing the pick's time and note name through to `QuarterProject`.

**Files modified:**
- `lib/plan-wizard/task-domain-fallback.js` — `includeNoteInTaskDomain` leaves a note the domain lists alone, otherwise includes it with `addTaskDomainNote` and tags it todo, counting a declined inclusion when the domain then lists the note.
- `lib/dashboard/plan-wizard/project-source-field.jsx` — Picking or creating a note first adds it to the Task Domain; while that runs the field shows the note as pending, and a refusal shows a red field with an exclamation and Retry/Cancel, leaving the project as it was. A pick records `primaryNoteLinkedAt` and `primaryNoteName`.
- `lib/dashboard/plan-wizard/project-card.jsx`, `projects-step.jsx`, `plan-wizard.jsx` — Pass the domain being planned down to the note picker; naming the project by hand clears the note fields.
- `lib/dashboard/plan-wizard/projects-step-fields.js` — Draft rows and every record built from them carry `primaryNoteLinkedAt` and `primaryNoteName`.
- `lib/plan-wizard/action-prospect.js` — Validates both fields, clearing them when the project has no primary note.
- `lib/plan-wizard/prospect-consolidation.js` — A combined proposal keeps its survivor's note fields.
- `lib/dashboard/project-progress-model.js`, `lib/dashboard/quarter-project.js`, `lib/dashboard/quarter-project-serialization.js` — `QuarterProject` takes both fields from the prospect and the progress note persists them.
- `lib/dashboard/styles/plan-wizard.scss` — Pending and inclusion-failed field styles.

**Task:** Instead of reading a project note's tasks from outside the Task Domain, add the note to the domain when it is picked as a Project's source, and say so in red when that fails, letting the user retry or cancel the pick. Record the note's name and pick time on the project.

---

## 2026-11-09 — Project note search: change a linked note, offer only notes with tasks

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/plan-wizard/project-source-field.jsx` — A linked note's name is now a button that reopens the note search; the ↗ arrow is its own button that opens the note. Escape hint reads "keep current note" while a note is linked.
- `lib/dashboard/plan-wizard/project-note-search-menu.jsx` — "Recently changed notes with tasks shown" caption, a "Names containing …" heading once text is typed, and no more disabled "Used by another project" entries.
- `lib/plan-wizard/project-note-candidates.js` — Candidates come from the `taskLists` note group, leave out every note already defining a project, and, once text is typed, are the newest notes whose names contain every typed word (`noteNameContainsWords`).
- `lib/hooks/use-project-note-candidates.js` — Takes the project name and typed text separately, counts tasks for every listed note, and drops notes whose count comes back zero.
- `lib/dashboard/styles/plan-wizard.scss` — Hover shading on the linked note name and the open arrow; caption style; removed styles for the "taken" badge.
- `test/plan-wizard-project-note-source.test.js` — Tests for typed name matching, the task-list group read, and the change/open buttons.

**Task:** Let the user click a linked project note's name to pick a different note, and limit the note picker to recently changed notes with tasks, filtered by the words typed.

---

## 2026-11-09 — Plan Builder header: drop "Beta", add a close button

**Model:** Claude Opus 5.5 (1M context)
**Files modified:**
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Title reads "Plan Builder"; a circled-X close button sits right of the step count and calls `onClose`.
- `lib/dashboard/styles/plan-wizard.scss` — Styles for the close button, which stays visible at narrow widths.
- `test/plan-wizard-ui.test.js` — Title expectation updated, close button allowed in the intent page tab order, new test that it closes the wizard.

**Task:** Remove "Beta" from the Plan Builder title and give the user an obvious way to exit.

---

## 2026-11-09 — Double the dashboard background photo pool

**Model:** GPT-6
**Files modified:**
- `lib/util/background-splash-images.js` — Expand the shared dashboard and quote splash pool from 50 to 100 distinct URLs. Add visually verified descriptions beside every new photo and correct mismatched descriptions in the existing splash and graveyard pools so individual backgrounds are easy to prune.
- `build/compiled.js` — Regenerate the production plugin bundle with the expanded photo pool.

**Task:** Double the poignant background image choices and describe each image in a comment.
**Validation:** Downloaded and visually inspected thumbnails for all retained and new URLs. Verified 100 unique splash URLs, preserved the original 50 in order, and checked that every background URL has a description. `npm run build` and all 45 tests across `background-splash-images`, `app`, and `production-plugin` passed.

---

## 2026-11-09 — Define a Plan Builder project with a note

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/project-note-candidates.js` (created) — Note search for a project: best matches by name overlap with the project (plus search hits), recently edited notes, notes already used by another project marked, task counts for best matches.
- `lib/plan-wizard/project-note-synopsis.js` (created) — Reduce a linked note to its opening prose, latest finished task, next open tasks, and done/total counts; a note `findNote` no longer returns reads as missing.
- `lib/hooks/use-project-note-candidates.js`, `lib/hooks/use-project-note-synopsis.js` (created) — Debounced search; cached note reading with a trashed state that re-checks on window focus.
- `lib/dashboard/plan-wizard/project-source-field.jsx`, `project-note-search-menu.jsx`, `project-note-synopsis.jsx` (created) — Source toggle (Name it yourself / Define with a note), note search menu with keyboard navigation and "New note from this project", red outline for an unlinked note project, linked-note link, and the "How it gets done" panel with reading and trashed states.
- `lib/dashboard/plan-wizard/project-card.jsx`, `projects-step.jsx`, `projects-step-fields.js` — Draft rows carry `primaryNoteUuid` and `projectSourceEm`; every saved record carries `primaryNoteUuid`; a linked project takes and follows the note's name; page hint about linking notes.
- `lib/dashboard/plan-wizard/wizard-progress-fields.js`, `wizard-progress-sidebar.jsx` — "N defined by notes" under Project list.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Escape handled by a field no longer closes the wizard.
- `lib/dashboard/plan-wizard/project-source-field.jsx` — While the source menu or note search is open, it takes Escape in the window's capture phase, so Escape closes the menu wherever focus is and never reaches the Plan Builder dialog.
- `lib/dashboard/styles/plan-wizard.scss`, `lib/dashboard/styles/_z-indexes.scss` — Styles for the above.
- `test/plan-wizard-project-note-source.test.js` (created), `test/plan-wizard-project-completion.test.js` — Coverage for ranking, synopsis, persistence through decisions and into QuarterProject, sidebar count, and the card's unlinked, reading, and trashed states.

**Task:** Let each Plan Builder project be defined by a note so its tasks draw preferentially from that note.

---

## 2026-11-06 — Show fallback-included notes' tasks in Plan Builder

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/task-domain-fallback.js` — After approval, read the domain fresh until it lists a task from an included note (up to five reads, one second apart, ending early when the builder closes), so the 15-second shared task read that intent and project discovery reuse is not one taken before the host applied the inclusion. When the host never lists them, drop the shared reads instead of keeping the incomplete one. `preparePlanTaskDomain` now returns the number of notes included and accepts an injectable `wait`.
- `lib/hooks/use-plan-wizard.js` — When the fallback included notes, rerun intent inference even if the scope already holds cached suggestions.
- `test/plan-wizard-task-domain-fallback.test.js`, `test/plan-wizard-ui.test.js` — Cover a host that lists included notes late, one that never does, closing during retries, and the inference rerun over cached suggestions.

## 2026-11-06 — Offer todo to untagged task notes only when the notebook does not use tags

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/task-domain-fallback.js` — Replace the 20-open-task threshold with a tag-use check: the offer appears only when every note with open tasks changed in the past 30 days, apart from `daily-jots` and `starter-notes` notes, carries no tag. Offer the untagged notes changed in the past three months that hold open tasks, or that hold only done tasks with one completed in those three months (read through the `untagged` filter group and `getNoteTasks`, capped at 250 notes). A note with any tag is never offered. Consent, domain inclusion, failure reporting, and the task refresh are unchanged.
- `test/plan-wizard-task-domain-fallback.test.js` — Cover tagged and todo-tagged recent notes blocking the offer, ignored daily-jots/starter-notes tags, the 30-day and three-month boundaries, recently completed notes, a rejected untagged filter, and the existing consent, cancellation, and failure cases.
- `test/plan-wizard-ui.test.js` — Reword the opening-fallback test for the new rule.
- `build/compiled.js` — Regenerate the production plugin bundle.

**Task:** Apply the todo tag at Plan Builder's start only for notebooks that do not organize with tags, and never to a note that already has a tag.

---

## 2026-11-05 — Offer recent task notes when Plan Builder's Task Domain is sparse

**Model:** GPT-6
**Files created/modified:**
- `lib/plan-wizard/task-domain-fallback.js` (new) — Below 20 open domain tasks, find distinct notes with open tasks changed in the last 30 days and missing `todo`. Ask for consent before tagging and directly including those notes in the selected domain, report partial failures, and refresh shared task reads afterward.
- `lib/hooks/use-plan-wizard.js` — Wait for the opening fallback before loading suggestions, cancel pending writes after closure or scope changes, and retain normal planning if the fallback fails.
- `test/plan-wizard-task-domain-fallback.test.js` (new) — Cover the threshold, date boundaries, inherited tags, consent, cancellation, failures, async note filters, and refreshed evidence cache.
- `test/plan-wizard-ui.test.js` — Verify that opening waits for consent and project discovery uses newly included tasks.
- `build/compiled.js` — Regenerate the production plugin bundle with the fallback.

**Task:** Expand sparse Plan Builder Task Domains with recently changed task notes after user approval, then re-query tasks for project ideas.

---

## 2026-11-04 — Light-reasoning tier for dictionary terms; weekly gpt-5.6 audit of one term

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/constants/llm-providers.js` — `LIGHT_REASONING_MODEL` (`gemini-3.5-flash-lite`) and `AUDIT_MODEL` (`gpt-5.6`).
- `lib/providers/ai-provider-settings.js` — `lightModelOptions` (Gemini key → flash-lite, else the keyed provider's incidental tier) and `auditModelOptions` (OpenAI key → gpt-5.6).
- `lib/plan-wizard/wizard-prompt-diagnostics.js` — `lightLlmOptions` and `auditLlmOptions`, which add `amplenoteAiModel`; audits get a 180s timeout.
- `lib/plan-wizard/wizard-prompt-runner.js` — `raceWizardPrompt` asks callLLM for `amplenoteAiModel` when given, so callLLM can serve a model the user has no key for.
- `lib/plan-wizard/stack-rank/dictionary-term-refinement.js`, `dictionary-term-discovery.js`, `task-term-discovery.js` — Routine prompts use the light tier. `refineDictionaryTerm({ audit })` uses the audit tier.
- `lib/plan-wizard/stack-rank/dictionary-term-schedule.js` — `dueTermAudit` picks at most one previously collected term per `TERM_AUDIT_INTERVAL_MILLISECONDS` (7 days), least recently audited first. `termAuditRefinementDue` decides when an audit can refine; progress rows include `auditedAt`.
- `lib/dashboard/work-queue/jobs/collect-term-evidence.js`, `refine-dictionary-term.js`, `project-job-requests.js` — `audit` job input. Audit collections stamp `auditedAt` and always request a refinement when they find passages. Audit refinements complete at revision `audit:<sourceDigest>`.
- `lib/plan-wizard/stack-rank/dictionary-term-evidence-store.js` — Carries `auditedAt` over when evidence is replaced.
- `lib/dashboard/work-queue/dashboard-queue-durable-sections.jsx` — The Queue inspector shows when a term was last audited.
- Tests: `dictionary-term-refinement`, `fast-model-selection`, `wizard-prompt-race`.

**Task:** Run dictionary term work on gemini-3.5-flash-lite instead of gpt-5.6, and use gpt-5.6 at most once a week to audit one definition.

---

## 2026-11-04 — Guard evidence reads against merge reports and oversized notes; hold back jobs that freeze sessions

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/util/bounded-note-content.js` (new) — `boundedNoteContent` returns a note's content only when it fits a length, else `{ omittedCharacters }`. `readNoteContentWithinLength` uses the plugin's `boundedNoteContent` embed action when the app offers it, so the plugin drops an oversized note before it crosses the bridge.
- `lib/plugin.js` — `onEmbedCall` handles `boundedNoteContent`.
- `lib/plan-wizard/stack-rank/dictionary-term-evidence.js` — `isAmplenoteMergeReport` (by `merge-reports` tag or "Merge report" name) excludes merge reports from evidence searches. Notes over `MAXIMUM_EVIDENCE_NOTE_CHARACTERS` (2M) are skipped.
- `lib/plan-wizard/stack-rank/person-evidence.js` — Linked notes are read with the same length bound.
- `lib/dashboard/work-queue/dashboard-work-job.js` — A job whose claim lapses for the second consecutive time without a checkpoint in between fails until its inputs change, instead of returning to pending. A checkpoint clears an earlier abandonment.
- Tests: `dictionary-term-evidence`, `dashboard-work-repository`, `plugin`.

**Task:** The Dashboard froze at launch three times in a row. `collectTermEvidence` for "gitclient" read a 61 MB Amplenote merge report of the Project Tasks note, and recovery resumed the abandoned job on every launch.

---

## 2026-10-31 — Phase timing for rankProjectTasks attempts

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — Each attempt logs `[rank-project-tasks] attempt timing` with the handler's total time and the milliseconds spent per phase: readInputs, readTasks, readCitedTasks, prepareRanker, taskSnapshot, termRevisions, rate, savePartialScores, selectAccepted, writeResult, and durationRequest. The rate-and-pause logic moved into `_rankingTurn`, so `_rankingAttempt` can log on every exit path.
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — `_freshRanking` logs `described tasks` with the time `prospectiveTaskDetails` spent reading notes, and how many notes and tasks it read.

**Task:** The queue inspector showed rankProjectTasks at 13–16s while Jev answered in 120–330ms. These logs show which phase takes the rest.

---

## 2026-10-31 — Shown suggestions move out of the Project Tasks note into a small per-domain note

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/suggestions/suggestion-shown-store.js` (new) — `SuggestionShownStore` keeps the latest shown time per task UUID and per idea ID in an archived `Dashboard Shown Suggestions {domain}` JSON note. Times more than 14 days before the latest one are dropped, and at most 500 entries are kept. A note written by a newer version is never overwritten.
- `lib/dashboard/quarter-project-repository.js` — `recordShownTasks` makes one write to that note per showing. It no longer reads or writes the Project Tasks note once per project, and it no longer creates project sections for the log.
- `lib/dashboard/project-tasks/project-task-store.js` — `readCollectedProjectTasks` adds the note's shown times to each stored project's `taskSuggestions`. `appendSuggestionLog` is removed.
- `lib/dashboard/quarter-project-serialization.js` — Store sections no longer write `### {uuid} suggested` log headings, so rewriting a section drops them. Legacy headings are still read.
- `lib/dashboard/project-tasks/project-suggestion-log.js`, `lib/dashboard/quarter-project.js` — Removed the unused log writers (`suggestionLogAppends`, `suggestionSectionsMarkdown`, `taskSuggestionsWithShown`, `QuarterProject#recordShownTasks`).
- `lib/plan-wizard/stack-rank/README.md` — Suggestion log section rewritten.
- Tests: `suggestion-shown-store` (new), plus updates to `quarter-project-repository`, `quarter-project`, `project-task-store`, `ranked-task-suggestions`, and `project-task-evidence`.

**Task:** Recording each showing appended a bullet per task to a Project Tasks note that had grown to 359K characters, with one full read and write per project. A Sentry user report tied that pattern to a near-minute window-resize stall.

---

## 2026-10-30 — Queue outcome durations record main-thread blocking and exact start and end

**Model:** Grok 4.7
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-work-diagnostics.js` — A finished attempt keeps `startedAt`. Main-thread stalls credited to its job type are totalled as `blockingMilliseconds` on the outcome, including stalls that straddle its start or arrive after it is recorded.
- `lib/dashboard/work-queue/main-thread-lag-monitor.js` — Reports each blocking stall from the preferred source (long frames, or timers where the browser reports none) through `onStall`.
- `lib/hooks/use-dashboard-work-queue.js` — Passes those stalls to the runtime's diagnostics.
- `lib/dashboard/work-queue/dashboard-work-scheduler.js` — Records the exact start and end of an attempt, including one cancelled while running.
- `lib/dashboard/work-queue/widget-mount-coordinator.js` — A content report records admission as its start and content as its end.
- `lib/dashboard/work-queue/dashboard-queue-inspector-model.js` — `formattedLocalTime` and `outcomeDurationTooltip`.
- `lib/dashboard/work-queue/dashboard-queue-inspector-sections.jsx`, `dashboard-queue-durable-sections.jsx`, `lib/dashboard/styles/dashboard-queue-inspector.scss` — The Ran for cell shows a blocked line when the main thread stalled, and hovering it shows the local start and end. A caption explains that Ran for includes waiting.
- Tests in `dashboard-work-diagnostics`, `dashboard-queue-inspector`, `main-thread-instrumentation`, and `widget-mount-coordinator`.

**Task:** Make the Debug Console queue durations interpretable: elapsed time is not a freeze, record which runs blocked the main thread, and show the exact local start and end on hover.

---

## 2026-10-30 — Live speed and quality evaluation of agenda model contenders

**Model:** Claude Opus 5.5
**Files created/modified:**
- `test/agenda-model-eval-live.test.js` (new) — Runs only with `AGENDA_MODEL_EVAL=1`. Sends `generativeRankPrompt` and `benefitRationalePrompt` to each `provider:model:thinking` contender (OpenAI with `reasoning_effort`, Gemini with `thinkingLevel`), streamed to time the first token and the whole answer; scores rankings by NDCG@5 against graded candidates (or top-5 overlap with a reference model), checks benefit sentences against the prompt's rules, estimates cost, and writes a Markdown report to `notes/agenda-model-eval/`. Extra JSON cases load from `notes/agenda-model-eval/cases/`.
- `test/fixtures/agenda-model-eval-cases.js` (new) — A graded five-project ranking state and six benefit activities.

---

## 2026-10-30 — Proposed Agenda's first load of the day answers from the stored ranking

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/proposed-agenda/proposed-agenda-service.js` — `_generateFreshSchedule` reads the task selection, quarterly plan context, and the domain's native open tasks at once; new `_rankedAgenda` uses a current stored ranking without waiting on the queue, and publishes an earlier one as a provisional agenda before waiting; the ranking is asked with native open tasks, matching the queued preparation; a fresh agenda that placed nothing is stored.
- `lib/dashboard/proposed-agenda/proposed-agenda-archive.js` — `loadCachedProposedAgenda` serves a matching record that holds no proposals.
- `lib/dashboard/suggestions/ranked-task-suggestions.js` — `agendaSuggestionsFromProjects` takes `storedOnly`, returns `current`, and logs hour availability when it places nothing.
- `lib/dashboard/work-queue/jobs/prepare-day-ranking.js`, `prepared-day-ranking.js`, `lib/goal-coach-service.js` — A waiting widget's request names its surface, gets its own job key, and prepares only that surface.
- `lib/util/all-notes-tasks.js`, `lib/hooks/use-dashboard-task-updates.js`, `lib/dashboard/work-queue/jobs/project-job-inputs.js` — Task reads are shared in flight and for 15 seconds, forgotten when the Dashboard learns a task changed.
- `lib/hooks/use-dashboard-work-queue.js`, `lib/dashboard/work-queue/widget-mount-coordinator.js`, `dashboard-work-policy.js`, `lib/dashboard/dashboard.jsx`, `lib/hooks/use-project-maintenance-queue.js` — The maintenance gate waits for visible widgets' content (up to 20 seconds) and only then submits reconciliation.
- `test/proposed-agenda-stored-ranking.test.js` (new), plus tests in `all-notes-tasks`, `day-ranking-store`, `proposed-agenda-archive`, `widget-mount-coordinator`, `dashboard-work-activation`, `prepared-day-ranking-consumers`, `project-maintenance-state`.

---

## 2026-10-29 — Plausible events for Quarter Retrospective generation and video export

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — `handleGenerate` fires a `generateRetrospective` Dashboard Action with style, quarter, project count, and task count once a story is built.
- `lib/dashboard/quarter-retrospective/retrospective-video-export.jsx` — `encode` fires `exportRetrospectiveVideo` with whether the whole story was encoded, its size in MB, encode seconds, and whether it has a soundtrack.

---

## 2026-10-29 — Crowded calendar days offer half-hour starts beside obligations; report names the largest free block

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/suggestions/suggestion-task-slots.js` — `_daySpacing` treats a day with three or more timed obligations as crowded: placement, refill, relocation, preparation, open-start checks, and `suggestionHourAvailability` then step by half hours with no buffer instead of on the hour with 30 minutes of space. `suggestionHourAvailability` also returns `isCrowdedDay` and `largestFreeBlock`, the longest uncovered stretch of the working day.
- `lib/dashboard/suggestions/calendar-generation-report.js` — Unfilled days name crowded-day spacing, the largest free block, and, for a cached day with no open start, that no fresh ranking ran.
- `test/ranked-task-suggestions.test.js`, `test/calendar-generation-report.test.js` — Crowded-day placement, largest free block, and the cached no-open-start report lines.

**Task:** A busy Friday suggested nothing despite many well-rated project tasks, because every hourly start fell within 30 minutes of an obligation and the cached day never ranked.

---

## 2026-10-28 — Run the test suite on push with GitHub Actions

**Model:** Claude Opus 5.5
**Files created/modified:**
- `.github/workflows/test.yml` (created) — On every push and pull request, installs dependencies, runs `npm run build`, and runs Jest. The LLM and Jev access token variables are set empty so the live-service tests, which already skip without a token, stay skipped.

**Task:** Run the test suite on push, excluding tests that call external services.

---

## 2026-10-28 — Collaborators and recent-task terms in the user terms dictionary

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/plan-wizard/stack-rank/dictionary-people.js` (new) — The `# People` bullet format with other names (`(also Lucian)`), the owner's `Me` bullet, and `dictionaryKeyFromEntry`, which keys a person by every name.
- `lib/plan-wizard/stack-rank/person-mentions.js` (new) — `personMentionsFromMarkdown` finds `@@` person links, `@` note links, and typed `@Name`; `mentionedPeopleFromTasks` leaves out the owner; `accountOwner` reads `app.getCurrentPerson` and the `Me` bullet.
- `lib/plan-wizard/stack-rank/task-term-discovery.js` (new) — The prompt and acceptance rules for terms and people drawn from recently added tasks; linked people the provider omits are still added.
- `lib/plan-wizard/stack-rank/task-term-scan-store.js` (new) — The scan's watermark, backlog, and per-person links note; `dueTaskTermScanRequests` and `tasksForTermScan`.
- `lib/plan-wizard/stack-rank/person-evidence.js` (new) — A person's evidence leads with their linked note, the tasks naming them grouped by note, and the notes shared with them.
- `lib/dashboard/work-queue/jobs/discover-task-terms.js` (new) — The `discoverTaskTerms` job, which queues evidence for the first people it adds.
- `lib/plan-wizard/stack-rank/user-terms-dictionary.js` — Reads and merges the People section, matching a person by any of their names; the seed note gains the heading.
- `lib/plan-wizard/stack-rank/dictionary-term-discovery.js` — `termPattern` matches any name in a ` / `-joined key.
- `lib/plan-wizard/stack-rank/dictionary-term-schedule.js`, `dictionary-term-refinement.js` — People are scheduled ahead of terms and refined with a relationship-focused prompt.
- `lib/dashboard/work-queue/jobs/collect-term-evidence.js`, `project-job-requests.js`, `reconcile-projects.js`, `dashboard-work-handlers.js`, `lib/dashboard/idea-generation/idea-generation-run-plan.js` — Wiring: evidence requests carry `domainUuid`; reconciliation schedules the scan; the handler is registered.
- `test/collaborator-terms.test.js` (new), `test/project-maintenance-jobs.test.js` — Coverage of the above.
- ample-web (separate repo): `ample-notes-store/actions/get-plugin-current-person.js` (new) plus wiring for `app.getCurrentPerson()` in the plugin interface, sandbox, MCP docs, and its test.

**Task:** Periodically scan recently added tasks for new dictionary terms, treat the people they name (especially `@`/`@@` mentions) as high-relevance terms defined relative to the account owner, and keep them current as they reappear.

---

## 2026-10-27 — Task Domain task counts on the dashboard load event

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/dashboard-load-task-counts.js` (new) — `countOpenTasks` counts the initial payload's open tasks; `fetchCompletedTaskCount` reads the past seven days of completions in the Task Domain through `getCompletedTasks` with `taskDomainUUID`, giving up after 5s; `taskCountEventProps` sends each count exactly and as a range from `taskCountBucket`.
- `lib/dashboard/dashboard-load-tracking.js` — `useDashboardLoadTracker` takes an `eventProps` option whose properties, or promised properties, are merged into `dashboardLoadSuccess`/`dashboardLoadError`.
- `lib/dashboard/dashboard.jsx` — Starts the task count lookup when the initial payload arrives and passes it to the load tracker.
- `test/dashboard-load-task-counts.test.js` (new), `test/dashboard-load-tracking.test.js` — Counts, ranges, lookup failures and timeouts, and the event waiting for promised properties.

**Task:** Report how many open and recently completed tasks a typical user's Dashboard Task Domain holds.

---

## 2026-10-27 — Exported retrospective video leads the end card

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-video-export.jsx` — State moves into `useRetrospectiveVideoExport`, cleared when the story changes; `RetrospectiveVideoResult` renders the video with its Download, Share, and Upload buttons apart from the encode buttons, and "Test video" becomes "Partial video".
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — Holds the export and renders the video result beside the end card.
- `lib/dashboard/styles/quarter-retrospective.scss` — The video result is ordered to the top of the end card slide, and the preview is framed with a border and shadow so it stands out from the slide; the hardest tasks list hides its scrollbar.

**Task:** Make a finished retrospective video obvious by placing it at the top of the end card.

---

## 2026-10-27 — Retrospective video export trial

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-video.js` (new) — `encodeRetrospectiveVideo` draws each non-interactive slide on a 1080×1920 canvas frame by frame (tone gradient, drifting accent glows, still film grain, kicker, counting figure, headline, list, caption, each rising in on a stagger, with crossfades between slides), and encodes it with WebCodecs through mediabunny into H.264/AAC MP4, falling back to VP9 or VP8 with Opus in WebM. `videoTimeline` lays slides along the clock using `slideDurationFactor`. Bars, heap, timeline, and photos aren't drawn yet.
- `lib/dashboard/quarter-retrospective/retrospective-video-export.jsx` (new) — End card trial: encodes three slides or the whole story, previews the result with its codecs, size, and encode time, and tries download, the Web Share API, and `attachNoteMedia`, reporting each outcome.
- `lib/dashboard/quarter-retrospective/retrospective-soundtrack.js` — `renderSoundtrackOffline` and `RetrospectiveSoundtrack.scheduleThrough` render the synthesized loop into an AudioBuffer on an OfflineAudioContext, fading out over its last seconds.
- `lib/dashboard/quarter-retrospective/retrospective-end-card.jsx`, `quarter-retrospective.jsx` — The end card takes extra controls; the retrospective passes it the video trial.
- `lib/dashboard/styles/quarter-retrospective.scss` — Trial styles; the end card slide centers safely and scrolls once its content outgrows it.
- `package.json` — Adds `mediabunny` for MP4/WebM muxing.
- `test/quarter-retrospective-video.test.js` (new), `test/quarter-retrospective-soundtrack.test.js` — Video timeline and offline scheduling.

**Task:** Test whether a Quarter Retrospective can be exported as a shareable video with its soundtrack.

---

## 2026-10-27 — Retrospective photo slides pick a layout from the image's shape and caption with the task

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-slide.jsx` — `ImageSlide` measures the photo's natural size on load; `imageLayoutFromDimensions` keeps the full-bleed cover layout for images within 1.25x of the slide's aspect ratio and frames any other image whole between headline and caption. The photo stays hidden until its layout is known.
- `lib/dashboard/styles/quarter-retrospective.scss` — Photo frame element, fade-in, and the `retrospective-slide--image-framed` layout (contained, rounded image on the slide's tone, no scrim, caption clamped to four lines).
- `lib/dashboard/quarter-retrospective/retrospective-story-writer.js` — Image offers carry their task's text, shown to the AI and used as the photo slide's caption; a missing headline falls back to "A Q{n} moment from the archives…" instead of dropping the slide.
- `lib/dashboard/quarter-retrospective/retrospective-data.js` — Media candidates carry `taskText`.
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` — `retrospectiveTaskText` drops images and footnote definitions and reduces footnote references to their label.
- `test/quarter-retrospective-story-writer.test.js`, `test/quarter-retrospective-gathering.test.js`, `test/quarter-retrospective-statistics.test.js` — Layout choice, task-text captions, archive headline fallback, and task text cleaning.

**Task:** Keep wide screenshots in the retrospective slideshow legible instead of cropping them to a magnified sliver.

---

## 2026-10-27 — Task mountain legend shows task counts and truncates long names

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-heap.jsx` — `legendEntryText` follows each legend entry with its completed task count in parentheses, including "No project", and cuts project names longer than 50 characters with an ellipsis (the full name stays in the entry's title).
- `test/quarter-retrospective-story-writer.test.js` — Legend entries carry counts; a long project name is truncated.

**Task:** Show per-project task counts in the retrospective's task mountain legend and truncate long project names.

---

## 2026-10-27 — Retrospective backfills completed task <> project relationships

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-project-backfill.js` (new) — Once a quarter's projects are known, every project rates the quarter's unassigned completed tasks in parallel through the decisions endpoint (APPLICABILITY_CRITERIA, batches of 20). Each task goes to its highest-rated project when that rating reaches DEFAULT_MINIMUM_MATCH_SCORE (6). Unclassified tasks come first, and tasks the live classifier judged "None" fill the last batch's open room. Every verdict is written to the quarter's completed task ledger as `classifiedBy: "retrospective"`, so a later run doesn't ask again. Projects inferred from themes are saved to the past quarter's project task store as Past projects, and their theme tasks are written to the ledger as `classifiedBy: "themes"`.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — Runs the backfill beside month digestion when the quarter has projects, or after inference when it doesn't. Recomputes statistics and project credits from the backfilled ledger, and shares one lazily resolved decisions endpoint with the difficulty ratings.
- `lib/dashboard/quarter-retrospective/retrospective-data.js` — Gathering returns the scope and each store project's example open tasks, and names a saved inferred project's origin "themes".
- `lib/dashboard/quarter-retrospective/retrospective-month-digests.js` — Exports INFERRED_PROJECT_UUID_PREFIX.
- `lib/dashboard/projects/completed-task-project-classification.js` — CLASSIFIED_BY gains `retrospective` and `themes`.
- `test/quarter-retrospective-project-backfill.test.js` (new) — Candidate order and padding, highest-project-above-cutoff crediting, per-project requests, a ledger for a quarter of the prior year, and an end-to-end generation that infers, saves, credits, and is read back without asking again.

**Task:** Group a past quarter's task cairn by project by backfilling completed task <> project relationships through the decisions endpoint.

---

## 2026-10-27 — Retrospective Victory Value sums rounded to hundredths

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` — `_roundedVictoryValue` and `_victoryValueSum` round the quarter's total, the quarter before's total, the busiest day's, and each project's Victory Value to hundredths, so floating point error (2257.499999999996) no longer reaches the slides or the story writer's prompt.
- `test/quarter-retrospective-statistics.test.js` — 0.1 + 0.2 sums to 0.3 in every total.

**Task:** Fix the unrounded Victory Value on the quarter-over-quarter slide.

---

## 2026-10-27 — Retrospective processing screen keeps and confirms the user's ranking

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-payoff-ranking.jsx` — `locked` prop disables the chips' buttons and dragging, dims the areas, and shows "Progress saved!" in place of the Save/Skip buttons; `onRankingChange` reports the ranked projects after each user move.
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — tracks the processing screen's unsaved ranking and any save in flight; when the story is ready, `persistGenerationRanking` lets an in-flight save finish, saves an unsaved ranking, and, when a ranking from that screen is stored, locks the ranking for `RANKING_PROGRESS_SAVED_MILLISECONDS` (1000ms) before the story plays.
- `lib/dashboard/styles/quarter-retrospective.scss` — locked ranking and saved message styles.
- `test/quarter-retrospective-payoff-ranking.test.js` — move reporting and the locked state.

**Task:** Make clear that the ranking arranged while a retrospective generates is saved, not discarded.

---

## 2026-10-27 — Retrospective takeaways note: spaced paragraphs and colored month tables

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-takeaways.js` — `_spacedProse` puts an empty paragraph (`\`) between the paragraphs of the Summary, Calendar, What paid off, and month prose; Month by month is now one two-row table per month, its name in white on a dark shade of the month's color (`MONTH_CELL_COLORS`) over a body cell in a light hue of it with dark text, separated by a blank line. The body cell points to a footnote holding the task count and mood, prose, and highlights, since a table cell holds only one line of markdown; the definitions close the note.
- `test/quarter-retrospective-takeaways.test.js` — the month tables and footnote, and the paragraph spacing.

**Task:** Make the takeaways note's paragraphs readable and give each month a colored table.

---

## 2026-10-27 — One file for every z-index

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/styles/_z-indexes.scss` (new) — every z-index in the dashboard's stylesheets as a named variable, grouped by the stacking context it competes in (the document, the grid shell, the plan wizard, the retrospective overlay and slide, single elements inside a widget), with the values set outside the stylesheets (tippy's 9999, confetti's 2000) noted.
- `config-popup.scss`, `dashboard.scss`, `dashboard-tippy.scss`, `graveyard.scss`, `idea-run-progress.scss`, `peak-hours.scss`, `plan-wizard.scss`, `proposed-agenda-popover.scss`, `quarter-retrospective.scss` (all in `lib/dashboard/styles/`) — use those variables in place of literal numbers and their own `$…-z-index` variables; the compiled CSS is unchanged.

**Task:** Give every stacking context one file to read its z-index values from.

---

## 2026-10-27 — Retrospective options fit one screen

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-options.jsx` — headline is now "Craft your Q{n} retrospective"; the images toggle and note tag picker sit behind an "Advanced options" link that disappears once clicked.
- `lib/dashboard/styles/quarter-retrospective.scss` — `.retrospective-options-advanced-link`; on a story with tap zones the slide sits above them with presses passing through except on its buttons, so the Victory Value explanation's "How do we calculate it?" prompt can be hovered and clicked (the slide's `isolation: isolate` had trapped the explanation's z-index beneath the tap zones); the progress bar moves up a layer so the raised slide doesn't cover it.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` — `retrospective-story--tappable` modifier when the slide isn't interactive.
- `test/planning-quarter-pager.test.js`, `test/quarter-retrospective-note-tag.test.js` — the new headline, and the tag picker revealed through the link.

**Task:** Fit the retrospective's first options screen without scrolling, and fix the explanation prompt that changed slides instead of opening its detail.

---

## 2026-10-27 — Retrospective: Victory Value slide explains Victory Value

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — `VICTORY_VALUE_EXPLANATION` and `VICTORY_VALUE_CALCULATION`; the Victory Value total slide carries them as `explanation` and `explanationDetail`, and `slideWordCount` counts the explanation.
- `lib/dashboard/quarter-retrospective/retrospective-slide.jsx` — `SlideExplanation`: the explanation paragraph and an ⓘ "How do we calculate it?" prompt whose detail opens on mouse hover and toggles on click or tap; reports open changes through `onDetailOpenChange`.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` — holds the slide while its explanation detail is open.
- `lib/dashboard/styles/quarter-retrospective.scss` — explanation, prompt, icon, and detail popover.
- `test/quarter-retrospective-story.test.js`, `test/quarter-retrospective-statistics.test.js` — coverage.

## 2026-10-27 — Retrospective: retrospective note tag and "Document how you did it" notes

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-note-tag.js` — new: the tag retrospective notes are given (setting `RETROSPECTIVE_NOTE_TAG`, default `planning/retrospective`), typed tags normalized, saved once when changed, and suggestions from the tags on the user's planning notes.
- `lib/dashboard/quarter-retrospective/retrospective-project-documentation.js` — new: writes or reopens "How I pulled off {project} ({quarter})", listing the project's hardest tasks above headings to fill in, tagged with the retrospective tag.
- `lib/dashboard/quarter-retrospective/retrospective-data-note.js`, `project-payoff-rankings.js`, `retrospective-takeaways.js` — the archived data and payoff ranking notes and the takeaways note are created with the Dashboard tag plus the retrospective tag; takeaways no longer use the planning note tag.
- `lib/dashboard/quarter-retrospective/retrospective-options.jsx` — tag picker (text input with suggestions) under the toggles; the tag goes with generate and play.
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — loads tag suggestions, saves the chosen tag, and shows the hardest tasks slide as interactive (scrollable, a link per project, Continue) that opens the project's documentation note.
- `lib/dashboard/quarter-retrospective/retrospective-slide.jsx` — `SlideHardestTasks` exported with an optional per-project "Document how you did it" link and failure message.
- `lib/constants/settings.js` — `DEFAULT_RETROSPECTIVE_TAG`, `SETTING_KEYS.RETROSPECTIVE_NOTE_TAG`.
- `lib/dashboard/styles/quarter-retrospective.scss` — tag picker, document links, and Continue button.
- `test/quarter-retrospective-note-tag.test.js` — new coverage.

## 2026-10-27 — Retrospective: "Aw no you di'nt" hardest tasks slide

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-task-difficulty.js` — new: asks a decisions model a 1–10 difficulty score question per completed task of each project with at least 5 completions, batched per project with an anchored rubric; picks each project's three hardest tasks rated above 5; builds the scrolling "Aw no you di'nt" slide and places it before the summary; records and reuses ratings by task UUID.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — rates task difficulty alongside story writing (decisions model only, injectable `decisionsEndpointFactory`), adds the slide, records a Task Difficulty section; earlier data notes are read once and shared with digest reuse.
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` — `completionsWithInferredProjects` exported.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js`, `retrospective-data-note.js` — `SLIDE_KINDS.hardestTasks`, `RETROSPECTIVE_SECTIONS.taskDifficulty`.
- `lib/dashboard/quarter-retrospective/retrospective-slide.jsx`, `lib/dashboard/styles/quarter-retrospective.scss` — slide subheadline and the hardest tasks list.
- `test/quarter-retrospective-task-difficulty.test.js` — new coverage.

## 2026-10-27 — Retrospective: regenerate empty stories, skip one-project rankings, rank by moving projects up

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-payoff-ranking.jsx` — rewritten as two areas: projects start unranked (wrapping pills) and move up into the ranked list by drag or ↑, reorder there with drag or ↑/↓, and return with ×. Only ranked projects are saved; Save needs at least one. `movedPayoffProject` replaces `reorderedProjects`. A document-wide dragover listener scrolls the nearest scrolling ancestor while a drag nears its edge.
- `lib/dashboard/quarter-retrospective/project-payoff-rankings.js` — `payoffRankingGroups` splits projects into those a stored ranking names and the rest; `_payoffRankOfProject` shared with `projectsInPayoffOrder`.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js`, `quarter-retrospective.jsx` — `MINIMUM_PAYOFF_RANKING_PROJECTS` (2) gates the ranking slide and the processing screen's ranking.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — saved and generated retrospectives carry `totalTaskCount` from their statistics.
- `lib/dashboard/quarter-retrospective/retrospective-options.jsx` — a saved story with no tasks is offered as "Generate a new X retrospective" rather than played, and its card notes "with no tasks".
- `lib/dashboard/styles/quarter-retrospective.scss` — ranked and unranked areas, unranked pills, and a scrolling ranking slide; the ranked list no longer scrolls on its own.
- `test/quarter-retrospective-payoff-ranking.test.js`, `test/quarter-retrospective-entry.test.js` — coverage for the above.

**Task:** Offer regeneration for a zero-task retrospective, skip ranking a single project, and make payoff ranking distinguish a chosen order from the default one.

---

## 2026-10-27 — Retrospective logs the completed tasks it read

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-data.js` — `_quarterCompletedTasks` logs the window, domain, count, and a sample of the tasks it read; when the domain returns none it also logs the count across every domain (`_everyDomainCompletedTaskCount`). The gathered count, genuinely completed count, and in-quarter count are logged too.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js`, `quarter-retrospective.jsx` — log the total task count a story is generated from, and when a saved story is played instead.

**Task:** Diagnose a retrospective that reports 0 completed tasks for a quarter whose task domain shows 10–15 completions.

---

## 2026-10-27 — Quarterly Planning opens on the previous quarter early in a quarter; retrospective options polish

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-page.js` — `homePageOffset`: -1 (previous quarter beside the current one) until the current quarter's midpoint, counted in calendar days, then 0.
- `lib/dashboard/planning.jsx` — the pager stores steps from that home pair (`pageStep`), so the Back button, the week section and a domain change all return to it.
- `lib/dashboard/quarter-retrospective/retrospective-options.jsx` — the Synthwave vibe is now "Synth", so every vibe's emoji and name share a line.
- `lib/dashboard/styles/quarter-retrospective.scss` — the options, status and payoff ranking screens scroll without a visible scrollbar.
- `test/quarter-page.test.js`, `test/planning-quarter-pager.test.js`, `test/planning-plan-begun.test.js`, `test/quarter-retrospective-entry.test.js` — coverage for the above.

**Task:** Hide the retrospective options' scrollbar, keep vibe titles on one line, and show the previous and current quarters until the current one is half done.

---

## 2026-10-27 — Retrospective end card and takeaways note (phase 10)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-takeaways.js` (new) — `saveRetrospectiveTakeaways`: one AI call writes the prose of the `{domain} Q{q} {year} Retrospective` note, whose tables come from the statistics; a fallback summary without an AI; the note's UUID recorded in the data note's Takeaways section, and an existing note reopened rather than duplicated.
- `lib/dashboard/quarter-retrospective/retrospective-end-card.jsx` (new) — Save takeaways / Open takeaways note, Replay retrospective, and Generate new.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — `SLIDE_KINDS.endCard`, `END_CARD_SLIDE_ID`, `slidesWithEndCard`; the payoff ranking slide now sits before the end card.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` — `onReplay` for interactive slides; an interactive last slide finishes the story and hides the footer's control.
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` — `projectTotals` for every project, from which the leaders are now ranked.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — `retrospectivePromptRequester` exported; saved retrospectives carry `takeawaysNoteUuid`.
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — every story ends on the end card; saving takeaways closes the retrospective and opens the note.
- `lib/dashboard/styles/quarter-retrospective.scss` — end card layout and buttons.
- `test/quarter-retrospective-takeaways.test.js` (new), `test/quarter-retrospective-payoff-ranking.test.js`, `test/quarter-retrospective-statistics.test.js` — coverage for the above.
- `doc/plan-quarter-retrospective.md` — phase 10 marked built.

**Task:** Complete phase 10 of the Quarter Retrospective plan.

---

## 2026-10-26 — Retrospective backgrounds and motion (phase 8), project payoff ranking (phase 9)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/util/background-splash-images.js` — `RETROSPECTIVE_BACKGROUND_URLS`, twelve abstract Unsplash textures, and `retrospectiveBackgroundUrl(seed, slidePosition)` at a 720x1280 story size.
- `lib/dashboard/quarter-retrospective/retrospective-slide.jsx` — `SlideBackdrop`: an optional blended photo, two accent shapes in one of `BACKDROP_LAYOUT_COUNT` layouts, and grain; `children` replace the body for an interactive slide.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` — `backgroundPhotoSeed` and next-photo preloading; `renderInteractiveSlide`, under which a slide's clock, tap zones, hold-to-pause, and Space step aside until its controls call `onDone`.
- `lib/dashboard/styles/quarter-retrospective.scss` — per-tone accent colors, backdrop layers and drift, scale-and-blur slide entrance, blurred part entrances, and the payoff ranking's chips, processing-screen layout, and slide.
- `lib/dashboard/quarter-retrospective/project-payoff-rankings.js` (new) — the yearly `{domain} Project Payoff Rankings {year}` note: save, read, recall the most recent ranked quarters, and order projects as last ranked.
- `lib/dashboard/quarter-retrospective/retrospective-payoff-ranking.jsx` (new) — the draggable ranking list with Move up/down buttons, tooltip, save, and skip.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — `onProjectsKnown`, and `projects` on generated and saved retrospectives.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — `SLIDE_KINDS.payoffRanking` and `slidesWithPayoffRanking`.
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — Spotify photo seed; reads and saves the ranking; the ranking on the processing screen and as a story slide while the quarter is unranked.
- `lib/plan-wizard/prospect-evidence.js`, `lib/plan-wizard/prospect-discovery.js` — `payoffRankings` evidence (`recalledPayoffRankings`) listed inside the prompt's evidence fence, with instructions to weigh it.
- `lib/hooks/use-payoff-highlights.js` (new), `lib/dashboard/plan-wizard/intent-step.jsx`, `lib/dashboard/plan-wizard/plan-wizard.jsx`, `lib/dashboard/styles/plan-wizard.scss` — the intent page's "What paid off" strip.
- `jest.config.js` — the `.scss` stub is matched before path prefixes, so `dashboard/styles/*.scss` imports no longer load the real stylesheet as JavaScript.
- `test/quarter-retrospective-payoff-ranking.test.js` (new), `test/quarter-retrospective-story.test.js`, `test/background-splash-images.test.js`, `test/quarter-retrospective-data-note.test.js` — coverage for all of the above.
- `doc/plan-quarter-retrospective.md` — status of phases 8 and 9.

**Task:** Continue the Quarter Retrospective plan through phases 8 and 9.

---

## 2026-10-26 — Retrospective slides with few words hold for less time

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — `slideWordCount` counts a slide's main-content words (headline, caption, rows, bars, month columns); `slideDurationFactor` keeps a slide's own `durationFactor` and otherwise holds a slide under `SHORT_SLIDE_WORD_LIMIT` words for `SHORT_SLIDE_DURATION_FACTOR` (7/12) of the usual time.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` — the story clock uses `slideDurationFactor`, so AI-rewritten slides are judged by the words shown.
- `test/quarter-retrospective-statistics.test.js` — the intro and Victory Value slides shorten, the heap stays long, data slides stay at the usual length; the word count's exclusions.

**Task:** Give slides with under ten words of main content a shorter time on screen.

---

## 2026-10-26 — Dev server moves to port 3030

**Model:** Claude Opus 5.5
**Files created/modified:**
- `dev/dev-server.js` — the dashboard defaults to port 3030 and esbuild's own server to 3031, off the 3000 that Rails and its kubectl port-forward hold.
- `lib/util/dev-environment.js` — `DEV_SERVER_PORTS` follows to 3030 and 3031.
- `test/debug-evaluate.test.js` — the new ports, and a LAN address on 3000 no longer reads as the dev server.
- `README.md` — the new port and its environment overrides.

**Task:** Start the dashboard dev server on a port other than 3000.

---

## 2026-10-26 — Retrospective soundtrack synthesized per vibe, with a remembered mute

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-soundtrack.js` (new) — `RetrospectiveSoundtrack`, a Web Audio loop per soundtrack vibe (pad, bass, kick, snare, hi-hat) scheduled ahead of the audio clock, with play, pause, fade-out, mute and stop; `createRetrospectiveAudioContext`; `SOUNDTRACK_VIBE_ARRANGEMENTS`, whose tempos fit whole bars into a slide.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` — `useStorySoundtrack` plays the loop for an audio context and vibe, pausing with the user's pause, fading out after the last slide, and restarting on Replay.
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — makes the audio context in the Play or Generate click; a "Sound on/off" header button saved to a setting, defaulting to muted under reduced motion; closes the context with the overlay.
- `lib/constants/settings.js` — `RETROSPECTIVE_SOUNDTRACK_MUTED`.
- `test/fake-audio-context.js` (new) — an AudioContext stand-in for jsdom that records nodes and source starts.
- `test/quarter-retrospective-soundtrack.test.js` (new), `test/quarter-retrospective-story.test.js`, `test/quarter-retrospective-entry.test.js` — tempo, scheduling, mute, pause, fade and restart; the story following its pause and end; the header button and its saved setting.
- `doc/plan-quarter-retrospective.md` — phase 8's audio as built.

**Task:** Phase 8 of the retrospective, audio first.

---

## 2026-10-26 — Plan Builder reconciles projects discovered after its first idle

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/hooks/use-project-task-ranking.js` — the reconciliation request is stamped with a new revision each time the provider returns idle, instead of once per mount, so a reconciliation that completed before discovery no longer makes the post-discovery request a no-op.
- `test/project-maintenance-queue-hooks.test.js` — a second idle submits the same job key under a new revision.

**Task:** Projects discovered in a fresh Plan Builder session showed no similarity scores on the Project evidence sources page.

---

## 2026-10-26 — Retrospective opens on its options, AI-written styles gated on an AI or a saved story

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — always opens on the options screen, so the soundtrack vibe is chosen before anything plays; plays saved stories with the chosen vibe; the header's Options link replaces Generate new, and its Play links show only while a story plays.
- `lib/dashboard/quarter-retrospective/retrospective-options.jsx` — Roast and Spotify are disabled, noting "Needs an AI provider", when no AI is available and their story wasn't saved; a saved style says "Saved {date}"; the first choice is the most recently saved style, else Spotify when it can be chosen, else Data; one button plays the chosen style's saved story or generates it, with "Generate a new {Style} one" beneath when the AI can write it.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — `retrospectiveAiAvailable`, which the prompt requester now uses too.
- `lib/dashboard/styles/quarter-retrospective.scss` — the options screen's primary and secondary buttons.
- `test/quarter-retrospective-entry.test.js` — options first, gating with and without an AI, and playing a saved Spotify story without one.
- `doc/plan-quarter-retrospective.md` — the flow's options screen.

**Task:** Disable Spotify without an AI or a saved story, and always show the options screen first.

---

## 2026-10-26 — Retrospective comparison with the quarter before, story pacing, options screen choices

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/constants/quarters.js` — `quarterBefore`, the counterpart of `quarterAfter`.
- `lib/dashboard/quarter-retrospective/retrospective-data.js` — gathering also reads the quarter before's completed tasks and ledger, failing soft, and passes its totals to the statistics.
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` — `quarterTotals`, and `quarterOverQuarter`: the previous totals and the percent change in tasks and Victory Value.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — the `previous-quarter` slide: the larger growth as "+N%", a dip of 10% or less as "Less intense, more room to breathe", and no slide for a larger drop.
- `lib/dashboard/quarter-retrospective/retrospective-story-writer.js` — a prompt rule for framing the comparison slide.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` — slides play 7.2 seconds instead of 6; a pause hint on the first slide, a "Paused" badge, and an accessible label on the Pause button.
- `lib/dashboard/quarter-retrospective/retrospective-options.jsx` — style and soundtrack vibe (Chill, Synthwave, Anthem) as radio card groups with defaults, and a Generate button; the vibe goes in the request's options.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — `RETROSPECTIVE_SOUNDTRACK_VIBES` and the default style and vibe.
- `lib/dashboard/styles/quarter-retrospective.scss` — the choice cards, Generate button, Pause pill, hint, and badge.
- `dev/dev-retrospective-tasks.js` — a lighter quarter before last, for the comparison.
- `test/quarter-retrospective-statistics.test.js`, `test/quarter-retrospective-entry.test.js`, `test/quarter-retrospective-story.test.js` — comparison, options, and pause tests.
- `doc/plan-quarter-retrospective.md` — the follow-ups to phase 7, the options screen flow, and the vibe in phase 8.

**Task:** Compare a retrospective with the quarter before, slow the story and make pausing findable, and offer style and soundtrack choices before generating.

---

## 2026-10-26 — Retrospective dev fixture, shared reduced-motion check, payoff ranking timing

**Model:** Claude Opus 5.5
**Files created/modified:**
- `dev/dev-retrospective-tasks.js` (new) — 45 completed tasks dated in the quarter before the current one, clustered in three theme notes (an Etsy spell shop launch, getting outdoors, measuring AI for Microsoft), so the dev dashboard has a quarter to retrospect. Only the Node dev app imports it.
- `dev/dev-app.js` — adds the fixture's tasks to the sample tasks, and `findNote` falls back to the fixture's theme notes.
- `lib/util/browser-utility.js` (new) — a home for browser helpers, starting with `prefersReducedMotion()`, which replaces private copies in `retrospective-slide.jsx`, `retrospective-heap.jsx`, and the inline check in `intent-reading-page.jsx`.
- `doc/plan-quarter-retrospective.md` — phase 9's payoff ranking is first asked for once generation has started.

**Task:** Dev data for the Quarter Retrospective and small follow-ups to phase 7.

---

## 2026-10-26 — Quarter Retrospective story generation per style (phase 7)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-story-writer.js` (new) — one AI call per Roast or Spotify generation rewrites each slide's kicker, headline, and caption in the style's voice, may add up to three photo slides from images the month digests chose, and names a Spotify quarter's genre. Figures, lists, bars, and the heap stay as the statistics built them; a rewritten line citing a number outside the slide's facts and the quarter's totals, or running past its limit, is put back, and only offered images are shown. A failed call keeps the plain words and records `generatedBy: "fallback"`.
- `lib/dashboard/quarter-retrospective/retrospective-heap-layout.js` (new) — drops blocks onto a pile shaped into a mountain by a slope toward the middle column, deterministically.
- `lib/dashboard/quarter-retrospective/retrospective-heap.jsx` (new) — draws the heap as falling elements up to 400 blocks and on a canvas above that, with a project legend; reduced motion shows the finished pile.
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` — adds `progressHeap`: a [slot, size] block per completion, colored by project (five busiest, then "Other projects") and sized by Victory Value quantile.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — slide kinds (figure, bars, heap, timeline, image); a heap slide, a month timeline that replaces the month-by-month list, and done-vs-open bars.
- `lib/dashboard/quarter-retrospective/retrospective-slide.jsx` — renderers per kind, including photo slides that drop an image that fails to load.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` — a slide's `durationFactor` stretches its clock.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — Roast and Spotify available; refuses them without an AI; records the story's `generatedBy` and the images shown.
- `lib/dashboard/quarter-retrospective/retrospective-options.jsx` — an images toggle.
- `lib/dashboard/styles/quarter-retrospective.scss` — bars, timeline, heap, and photo slide styles.
- `test/quarter-retrospective-story-writer.test.js` (new); statistics, data note, entry, and month digest tests updated.
- `doc/plan-quarter-retrospective.md` — phase 7 marked built.

**Task:** Phase 7 of the Quarter Retrospective plan.

---

## 2026-10-26 — Quarter Retrospective month digests and theme inference (phase 6)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-month-digests.js` (new) — asks the AI to digest each month (highlights, themes, notable moments, mood, images, calendar narrative) with short task and image identifiers; packs a month's tasks into prompts of at most 40,000 characters by whole weeks, dropping footnotes and then the least valuable tasks when a month needs more than four prompts; validates replies against the ids offered; merges a split month's parts; infers 3–7 projects from the months' themes with each task in one project; builds a plain digest when no AI answers; reuses digests from another style's generation when a month's task count is unchanged.
- `lib/dashboard/quarter-retrospective/retrospective-calendar-categories.js` (new) — sorts calendar events into Personal, Focus blocks, External meetings, 1:1s, Team meetings, and Large meetings from title keywords and attendee counts, counting recurring titles and sampling frequent ones. Replaces the attendee-count categories in `retrospective-task-evidence.js`.
- `lib/util/concurrency.js` (new) — `forEachWithConcurrency`, moved out of `retrospective-data.js`.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — runs the digests through `raceWizardPrompt` with a 150-second timeout, recomputes statistics with inferred projects, and records Month 1–3 and inferred projects.
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` — credits completions to inferred projects for the project rankings, leaving intent alignment to the ledger; adds `projectsInferred`.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — month-by-month slide from the digests; project captions note inferred projects.
- `lib/dashboard/quarter-retrospective/retrospective-data.js` — returns the statistics inputs so statistics can be recomputed.
- `test/quarter-retrospective-month-digests.test.js` (new); gathering, statistics, and data note tests updated.
- `doc/plan-quarter-retrospective.md` — phase 6 marked built.

**Task:** Phase 6 of the Quarter Retrospective plan.

---

## 2026-10-26 — Quarter Retrospective gathering (phase 5)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-task-evidence.js` (new) — resolves a task's Rich Footnotes from the task and then its note, extracts http(s) images, counts each project's tasks still open at quarter end, and totals meeting time by attendee count.
- `lib/dashboard/quarter-retrospective/retrospective-data.js` — `gatherRetrospectiveQuarter` replaces `loadRetrospectiveStatistics`: completions enriched with footnote text, images, note names, and tags (each note looked up once, six at a time); projects from the task store and ledger; open-at-quarter-end counts; the calendar journal; image candidates; progress reported per step.
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` — tasks with no length count as 60 minutes; adds calendar coverage, defaulted duration count, done and open per project, first and last completion, longest streak, meeting minutes by category, and monthly counts.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — done vs. open, streak, and meetings slides; the time slide notes defaulted durations.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` — records Projects, Calendar, and Media sections and passes progress through.
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` — the status screen shows each generation step.
- `test/quarter-retrospective-gathering.test.js` (new); `test/quarter-retrospective-statistics.test.js`, `test/quarter-retrospective-data-note.test.js` updated.
- `doc/plan-quarter-retrospective.md` — phase 5 marked built.

**Task:** Phase 5 of the Quarter Retrospective plan.

---

## 2026-10-26 — Quarter Retrospective entry point, data note, and options screen (phase 4)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-data-note.js` (new) — names, reads, and writes the archived `{domain} Q{q} {year} {Style} Retrospective Data` note. Each section holds one compact JSON fence with backticks escaped; a payload too large for one write continues in "(continued N)" sections, appended one write at a time. A single-part section can be replaced in place; "Generate new" starts the style's note over. Finds the quarter's saved styles, newest first.
- `lib/dashboard/quarter-retrospective/retrospective-generation.js` (new) — generates the Data style from the quarter's statistics and records Request, Statistics, and Story, still playing the story when the note can't be written; lists playable saved retrospectives; reads the quarter's calendar journal coverage.
- `lib/dashboard/quarter-retrospective/retrospective-options.jsx` (new) — style cards (Roast and Spotify shown as coming soon) and the calendar toggle when the journal covers any of the quarter.
- `lib/dashboard/quarter-retrospective/quarter-retrospective.jsx` (new) — the container: plays the newest saved retrospective or shows the options, with header links for Open plan note, the other saved styles, and Generate new.
- `lib/dashboard/planning.jsx`, `lib/dashboard/styles/planning.scss` — every past quarter's card reads "✨ Retrospective" and opens it, with or without a plan note.
- `lib/dashboard/quarter-retrospective/retrospective-overlay.jsx` — fixed its stylesheet import, which did not resolve from the subfolder and broke the build once the overlay was first imported.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` — adds the Spotify style.
- `lib/dashboard/quarter-retrospective/calendar-history-journal.js`, `lib/plan-wizard/vision-guide-notes.js` — a newly created note is written through the identifier `findNote` resolves rather than the local one `createNote` returns; `resolvedNoteHandle` is exported for this.
- `lib/dashboard/styles/quarter-retrospective.scss` — header links, options and status screens, style cards.
- `test/quarter-retrospective-data-note.test.js`, `test/quarter-retrospective-entry.test.js` (new); `test/planning-quarter-pager.test.js` updated.
- `doc/plan-quarter-retrospective.md` — phase 4 marked built.

**Task:** Phase 4 of the Quarter Retrospective plan.

---

## 2026-10-26 — Quarter Retrospective calendar history journal (phase 3)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/calendar-history-journal.js` (new) — records each calendar read into an archived `{domain} Calendar History {year}` note, one `## YYYY-MM-DD` section per day, keeping titles, times, calendar names, and attendee counts but no attendee names. A later observation replaces a day, an empty read never erases recorded events, no journal is created for a calendar with no events, a window across New Year writes to both years, and a session skips re-reading when nothing changed. Also reads a date range back with its day coverage.
- `lib/dashboard/dated-note-sections.js` (new) — the date-ordered day-section insertion, moved out of the completed task ledger so the journal can share it.
- `lib/dashboard/projects/completed-task-project-ledger.js` — writes days through the shared module.
- `lib/hooks/use-calendar-history-journal.js` (new) — records the Dashboard's calendar read for the active domain 20 seconds after it arrives.
- `lib/hooks/use-external-calendar-events.js` — exports the four-day window length.
- `lib/dashboard/dashboard.jsx` — mounts the journal hook.
- `test/calendar-history-journal.test.js` (new).
- `doc/plan-quarter-retrospective.md` — phase 3 marked built, with how it differs from the plan.

**Task:** Phase 3 of the Quarter Retrospective plan.

---

## 2026-10-26 — Quarter Retrospective plan for the remaining phases

**Model:** Claude Opus 5.5
**Files created/modified:**
- `doc/plan-quarter-retrospective.md` (created) — phases 3–10 after the two committed parts: calendar journal, entry point and options screen, quarter gathering, month digests and theme inference, story generation per style, Spotify production, project payoff ranking feeding Plan Builder, and the takeaways note.

**Task:** Extrapolate the rest of the Quarter Retrospective plan from Bill's description.

---

## 2026-10-25 — Quarter Retrospective story player (part 2 of 5)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-slide.jsx` (new) — one slide: kicker, a figure that counts up (shown at once under reduced motion or without requestAnimationFrame, and given to screen readers as its final value), headline, ranked list, and caption.
- `lib/dashboard/quarter-retrospective/retrospective-story.jsx` (new) — plays slides with segmented progress, auto-advance, tap zones, arrow keys, Space and a button to pause, press-and-hold to pause without the release changing slides, and a Replay button on the last slide. Changing slides restarts the clock in the same update, so a finished clock never skips the next slide.
- `lib/dashboard/quarter-retrospective/retrospective-overlay.jsx` (new) — portaled dialog over the dashboard that closes on Escape, its close button, or a backdrop click, and suspends widget mounting while open.
- `lib/dashboard/styles/quarter-retrospective.scss` (new) — one `.quarter-retrospective-overlay` wrapper: a 9:16 story card (full screen on phones), a saturated gradient per slide tone, staggered entrances, and reduced-motion handling.
- `test/quarter-retrospective-story.test.js` (new).

**Task:** Second of five parts of the past-quarter retrospective.

---

## 2026-10-25 — Quarter Retrospective statistics and slide model (part 1 of 5)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-retrospective/retrospective-statistics.js` (new) — joins a quarter's genuine completions to the completed task ledger, ranks projects by Victory Value, task count, and scheduled minutes, summarizes important tasks with days from created to completed, counts work outside every project apart from work never classified, and computes intent alignment and the busiest day.
- `lib/dashboard/quarter-retrospective/retrospective-data.js` (new) — reads the quarter's completed tasks, its ledger, and its Vision Guide intents and quarter name, treating the ledger and guide as optional.
- `lib/dashboard/quarter-retrospective/retrospective-slides.js` (new) — builds the retrospective story's ordered slides from the statistics, leaving out slides whose facts the quarter lacks.
- `test/quarter-retrospective-statistics.test.js` (new).

**Task:** First of five parts of a Spotify-Wrapped-style retrospective for past quarters in Quarterly Planning.

---

## 2026-10-25 — Goal Coach fills both cards when most ranked candidates were recently suggested

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/suggestions/suggestion-task-slots.js` — new `goalCoachTaskPool`: fresh candidates first, then, only when they cannot fill every card, recently suggested ones least recent first.
- `lib/dashboard/suggestions/ranked-task-suggestions.js` — `dreamSuggestionsFromProjects` draws cards and reserves from `goalCoachTaskPool` instead of the fresh list alone.
- `lib/goal-coach-service.js` — cards removed from today's Goal Coach note join the generation exclusions, so a refill cannot bring one back.
- `test/ranked-task-suggestions.test.js` — covers the pool's ordering.

**Task:** Reseed showed one card: the ranked pool held four project candidates, three of which the agenda had shown within three days.

---

## 2026-10-25 — Rename DreamTask to Goal Coach; source note badge links to its note

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/goal-coach-service.js`, `lib/dashboard/goal-coach.jsx`, `goal-coach-internals.js`, `goal-coach-schedule.js`, `styles/goal-coach.scss` (renamed from `dream-task*`) — `DreamTask`/`dreamTask` identifiers become `GoalCoach`/`goalCoach` (`analyzeGoalCoachTasks`, `GoalCoachWidget`, `useGoalCoachActions`, ...), and `dream-task-*` CSS classes become `goal-coach-*`.
- `test/goal-coach-*.test.js` (renamed from `test/dream-task-*.test.js`), plus importers and comments in `lib/`, `test/`, `dev/`, `doc/` and `CLAUDE.md`.
- Persisted or external names are unchanged: the `dream-task` widget ID (and its `.widget-dream-task` root class), the `dashboard_dream-task_seen_uuids` setting, the `"dreamTask"` day-ranking surface and its revision prefix, the `source: "dream-task"` LLM tag, and the `approveDreamTask`/`generateDreamTasks` analytics events.
- `lib/dashboard/goal-coach.jsx` — `GoalCoachKindBadge` renders the source note name as a link; `onOpenTaskNote` opens the task's note with `navigateToNote`. Test in `test/goal-coach-actions.test.js`.

**Task:** Rename the DreamTask suite to Goal Coach, and make the note name beside a suggested task navigate to that note.

---

## 2026-10-25 — Completed task ledger is the source of truth for a project's weekly completions

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/projects/project-week-completions.js` (new) — reads the week's "Completed Tasks by Project" ledger entries and completed tasks, and reconciles a project's completions with them: the ledger decides the completions it records, the project's link and similarity matching decides the rest.
- `lib/dashboard/suggestions/ranked-task-suggestions.js` — `_dayGroups` reconciles each project's completions before `setProgressEvidence`, so the "finished N tasks this week" rationale counts what the ledger credits.
- `lib/dashboard/project-progress-service.js` — the progress note's completions are reconciled with the week's ledger entries.
- `lib/dashboard/quarter-project-serialization.js`, `project-tasks/project-collection-steps.js`, `quarter-project.js`, `quarter-project-refresh-state.js` — the Project Tasks store no longer writes the "Completed tasks" bullet or `completedTasks` payload; the ranking job, which reads only open tasks, no longer records completions.
- `lib/hooks/use-completed-task-projects.js` — reuses the shared quarter and ledger helpers.
- Completed tasks bullet restored as a link: `QuarterProject.completedTasksLink` (store-owned, kept in the payload) renders as a link to the ledger's latest day heading holding one of the project's completions (`noteHeadingUrlFromUUID` in `lib/app-util.js` mirrors Amplenote's heading anchors). `classify-completed-tasks.js` updates each stored project's link after recording; `readCompletedTaskLedger` now returns the ledger's `noteUuid`, and `latestCompletionDateKeysByProject` is new.
- Tests: `test/project-week-completions.test.js` (new); store, maintenance, and classification tests updated.

**Task:** Fix the always-empty "Completed tasks" list and make Plan Builder's weekly progress rationale agree with the projects Victory Value credits.

---

## 2026-10-25 — First Plan Builder Done generates ideas; two-minute idea run estimate

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/idea-generation/first-plan-idea-run.js` (new) — remembers, in the `FIRST_PLAN_IDEA_RUNS` setting, which domain quarters' first Done started a "Generate ideas" run.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — `onDone` prop, called once Done has closed the wizard.
- `lib/dashboard/planning.jsx` — `handleWizardDone` starts a run on the current quarter's first Done.
- `lib/dashboard/idea-generation/idea-generation-run.js`, `idea-run-progress-view.js`, `lib/hooks/use-idea-generation-run.js` — step budgets shortened to sum to two minutes; `RUN_ESTIMATE_SECONDS` sets the starting estimate.
- `lib/constants/settings.js`, `doc/plan-generate-ideas.md`; tests in `test/first-plan-idea-run.test.js`, `test/plan-wizard-ui.test.js`, `test/idea-generation-run.test.js`.

---

## 2026-10-25 — Project evidence sources lists the Project Tasks note's eligible tasks

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/plan-wizard/plan-wizard-service.js` — `readStoredProjectTaskFields` (replaces `readProjectMatchScores`) returns each stored project's tasks eligible for suggestion beside its similarity scores; `eligibleTasksByProject` builds them.
- `lib/dashboard/plan-wizard/project-sources-page-fields.js` — `sourceProjectRows` serves the stored eligible tasks after the cited ones; `projectTaskItems` names tasks not read this session by their stored text and orders by similarity within each standing.
- `lib/dashboard/plan-wizard/project-sources-page.jsx`, `lib/hooks/use-plan-wizard.js` — pass and reload the stored eligible tasks.
- Tests in `test/plan-wizard-project-sources.test.js`.

---

## 2026-10-24 — Weekend suggestions for short views opening on a weekend

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/proposed-agenda/proposed-agenda-range.js` — `shortViewStartsOnWeekend` recognizes a one-day or three-day calendar view whose first date is a Saturday or Sunday.
- `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — `_suggestionPassOptions` plans such a view's weekend days on every pass.
- Tests in `test/proposed-agenda-date-range.test.js`.

---

## 2026-10-24 — Re-roll prompt: weekend and evening checkboxes

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/suggestion-reroll-embed.js` — "Also suggest for" panel with Weekends (shown only when the calendar window holds weekend days) and Evenings checkboxes; both reach the plugin with the rest of the choice and the summary line.
- `lib/dashboard/suggestions/suggestion-reroll-prompt.js` — `promptedRerollChoice` takes `offersWeekends` and returns `includeEvenings`/`includeWeekends`.
- `lib/dashboard/proposed-agenda/proposed-agenda-range.js` — `proposedAgendaDaysInRange` `includeWeekends` option keeps the window's weekend days outside the day cap.
- `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — `_passOptionsWithWeekendDays` adds weekend days to a re-roll that asked for them, and to ordinary passes replaying a same-date weekend re-roll.
- `lib/dashboard/suggestions/suggestion-task-slots.js` — `EVENING_DAY_END_MINUTES` (22:00) and a `dayEndMinutes` option on `slotRankedTasks`/`activitiesClearOfObligations`.
- `lib/dashboard/suggestions/suggestion-reroll-range.js`, `suggestion-reroll-store.js` — thread `includeEvenings` through re-roll slotting, the stored record, and replay.
- `lib/dashboard/suggestions/calendar-generation-report.js` — report notes which hours a re-roll offered.
- Tests in `test/suggestion-reroll.test.js`, `test/proposed-agenda-date-range.test.js`, `test/project-task-idea-ratings.test.js`.

**Task:** Let the Suggest re-roll prompt opt into weekend days and evening hours.

---

## 2026-10-23 — Remove unused functions, constants, and modules

**Model:** Grok 4.7
**Files created/modified:**
- Removed modules nothing imported: `lib/constants/prompt-strings.js`, `lib/dashboard/copy-link.jsx`, `lib/prompt-api-params.js`, `lib/providers/openai-functions.js`.
- `lib/providers/fetch-ai-provider.js` — removed `callRemoteAI` and the retry/stream parsers only it called (`requestWithRetry`, `parseAnthropicStream`, `parseGeminiStream`, `parseOpenAICompatibleStream`, `streamAccumulate`). `llmPrompt` and `makeRequest` stay.
- `lib/providers/fetch-json.js` — removed `shouldStream`, `streamPrefaceString`, `jsonFromMessages`, `fetchJson`, `jsonResponseFromStreamChunk`, and `extendUrlWithParameters`, which only that path used.
- `lib/providers/ai-provider-settings.js` — removed `defaultProviderModel`, which only `callRemoteAI` called.
- `lib/app-util.js` — removed the unused answer-cleanup helpers (`arrayFromJumbleResponse`, `arrayFromResponseString`, `cleanTextFromAnswer`, `debugData`, `optionWithoutPrefix`, `trimNoteContentFromAnswer`, `truncate`).
- `lib/constants/llm-providers.js` — removed unused provider constants, including `PERPLEXITY_TOKEN_LIMITS`.
- `lib/util/date-utility.js` — removed `weekEndFromDateInput`, `weekStartDayFromFormat`, and `isCurrentWeekEarly`.
- `lib/hooks/use-plan-wizard.js` — removed `newGoalUuid`.
- `lib/recommendation-context/day-recommendation-context.js` — removed `allDayEventsForTargetDate`.
- `lib/shared-notes-service.js` — removed `peopleNoteUuidSummary`.
- `lib/plan-wizard/prospect-discovery.js` — removed the unread `MAX_LLM_PROCESSING_SECONDS`.
- `dev/dev-server.js` — removed `sendSSE`; the SSE client set and live-reload plugin stay.
- `test/test-helpers.js` — kept `mockPlugin`, the only helper tests import, and removed the unused mock builders.
- `test/dream-task-actions.test.js`, `test/dream-task-retry.test.js` — removed an unread mock field and an unread helper.

**Task:** Remove unused methods, functions, classes, and constants.

---

## 2026-10-23 — Replace Ample Agent Pro callPlugin requests with app.callLLM and app.callDecisionModel

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/providers/amplenote-llm.js` (new) — `amplenoteLlmPrompt` asks `app.callLLM` and resolves null on any failure, including the embed bridge's `{ embedCallFailed }` envelope; `amplenoteDecisionRequester` is a DecisionsEndpoint route over `app.callDecisionModel`, mapping Jev's "predicate" to and from "noul"; `isAmplenoteLlmAvailable` checks quota once per app interface with `checkQuota` and keeps only a positive answer, relying on that check (which throws without a license or quota) rather than testing whether `app.callLLM` exists, since it always does; `amplenoteLlmModel` keeps a model callLLM can route and otherwise asks the default. Removed the unused `isMobilePlatform` copy from `fetch-ai-provider.js` (it only existed to skip `callPlugin` on mobile; `util/device-profile` keeps the live one), and `proposed-agenda-integration.test.js` now stubs an unlicensed `callLLM` in place of `callPlugin`. `lib/providers/amplenote-llm-response.js` (new) copies the host's getter-backed callLLM/callDecisionModel replies into plain objects, and `onEmbedCall` applies it, because the embed bridge kept only the instances' `_textOutput`/`_json` fields. When a reply can't be read, the debug console logs its type, keys and opening JSON; `llmPromptWithAmplenoteFallback` reports callLLM's failure, not a missing provider, when the user has no provider of their own.
- `lib/util/dev-amplenote-llm.js` (new), `lib/util/browser-dev-app.js` — dev stand-ins for `callLLM` (through the first `.env` provider token) and `callDecisionModel` (through `JEV_ACCESS_TOKEN`, else the OpenAI Decisions API), throwing like an unlicensed account when no token is set.
- `lib/providers/fetch-ai-provider.js` — `agentProPrompt` removed; `llmPromptWithPluginFallback` renamed `llmPromptWithAmplenoteFallback`, asking callLLM before the configured provider.
- `lib/providers/ai-provider-settings.js` — Agent Pro note lookup, install check, and responded record removed; `AMPLE_AGENT_PRO_URL` kept for the upsell.
- `lib/providers/decisions-endpoint-for-app.js` — the keyless Jev route uses callDecisionModel; the Agent Pro OpenAI Decisions route is gone.
- `lib/plan-wizard/stack-rank/agent-pro-jev-requester.js` (deleted).
- `lib/plan-wizard/wizard-prompt-runner.js` — the race's first leg is callLLM, which now also receives the reasoning budget and a `source`.
- `lib/constants/llm-providers.js` — callLLM default model, supported prefixes, and reasoning budgets.
- Availability checks in `dream-task-service.js`, `dream-task.jsx`, `proposed-agenda.jsx`, `proposed-agenda-service.js`, `quarterly-plan-service.js`, `use-llm-provider-access.js`, `meeting-preparation-ideas.js`, `project-job-inputs.js`, `suggestion-task-rank.js`; comment and copy updates elsewhere.
- Tests: `test/amplenote-llm.test.js`, `test/amplenote-llm-fallback.test.js` (new, replacing `ample-agent-pro-note.test.js` and `call-plugin-fallback.test.js`); callPlugin stubs replaced with callLLM / callDecisionModel stubs across the agenda, dream task, decisions, stack-rank, wizard race, provider gate, and quarterly plan suites.

**Validation:** Full Jest suite (1544 tests), `npm run build`, production bundle smoke test, dev bundle build.
**Task:** Use the new callLLM and callDecisionModel plugin APIs instead of calling the Agent Pro plugin, with dev environment mocks.

---

## 2026-10-22 — Plan every weekday of a week view when suggesting calendar tasks

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — `MAX_SUGGESTION_DAYS` raised from 3 to 5 so a week view gets five weekdays of suggestions; `MAX_DIGEST_ROWS` raised from 30 to 50 to keep the hand-off digest proportional.

**Task:** Generate five days of tasks, not three, when the user has a week selected in the calendar.

---

## 2026-10-19 — List each day's DecisionsEndpoint requests in the calendar generation report

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/providers/decisions-endpoint.js` — `observeDecisionRequests` lets a caller watch every request as it is made; `_notifyRequestObservers` ignores a failing observer.
- `lib/dashboard/suggestions/calendar-report-decision-requests.js` (new) — `PassDecisionRequests` files a pass's requests under the day being planned, or the whole pass; `abbreviatedDecisionRequest` keeps the first question, rubric, and state with each task list replaced by "[Array of N tasks]"; `decisionRequestLines` renders them as nested bullets with their size.
- `lib/dashboard/suggestions/calendar-generation-report.js` — each day lists its requests, an "Every day" section lists the pass's, and their characters are added to the report's limit.
- `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — collects requests while the report is enabled, filing them as each day completes and ending the observing in a `finally`.
- `test/calendar-report-decision-requests.test.js` (new), `test/calendar-generation-report.test.js` — abbreviation, filing, and report sections.

**Validation:** Full Jest suite (1538 tests), `npm run build`, production bundle smoke test; a dev re-roll pass showed each day's ranking and duration requests.
**Task:** Show the prompts sent to the DecisionsEndpoint in the calendar suggestion note, per date, with task lists abbreviated.

---

## 2026-10-19 — Keep the re-roll's focus, and choose where its suggestions come from

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/suggestion-reroll-embed.js` — a "Suggestions come from" row (New + existing, Existing tasks, New tasks); every choice carries the prompt's token and source; the page no longer sends its opening arguments on load; `rememberSuggestionRerollChoice` / `rememberedSuggestionRerollChoice` keep the last choice per prompt.
- `lib/plugin.js` — `suggestionRerollChoice` remembers the choice before storing the embed's arguments; `renderEmbed` re-renders a re-roll prompt with the remembered choice.
- `lib/dashboard/suggestions/suggestion-reroll-prompt.js` — opens the prompt with a token and the default source, reads the remembered choice ahead of the prompt result, returns `source`, and logs where the choice came from.
- `lib/dashboard/suggestions/suggestion-reroll-store.js` — `REROLL_SOURCE_OPTIONS`, `DEFAULT_REROLL_SOURCE_KEY`, `rerollSourceFromKey`; records store `sourceKey`.
- `lib/dashboard/suggestions/day-project-candidates.js` — `sourceFilteredGroups`.
- `lib/dashboard/suggestions/ranked-task-suggestions.js` — `rerolledDayRanking` takes `candidateSource` and filters the groups before ranking.
- `lib/dashboard/suggestions/suggestion-reroll-range.js`, `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — pass the source through and log it.
- `lib/dashboard/suggestions/calendar-generation-report.js` — the re-roll section names the source.
- `test/suggestion-reroll.test.js` — remembered choice, stale token, source filtering, embed and report.

**Validation:** Full Jest suite (1532 tests), `npm run build`, production bundle smoke test.
**Task:** A re-roll chosen as Moonshots ran as Quarter plan; make the chosen focus reach the ranker, and add a new/existing source choice.

---

## 2026-10-19 — Dev-only Calendar Suggestions page

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/calendar-suggestions-dev-session.js` (created) — `calendarSuggestionWindow`, `calendarSuggestionRequest` (schedulable vs. in-window scheduled tasks), `suggestionDaysFromPublication` (groups published suggestions by local date, marking dates the action does not plan), and `runCalendarSuggestionPass`, which runs `suggestScheduledTasksFromDashboard` against the browser dev app with `context.setScheduledTasks` routed to a callback.
- `lib/dashboard/calendar-suggestions-dev-page.jsx` (created) — Task Domain picker, One day / 3 day / One week toggle, Suggest button, and per-date lists of each suggestion's time, title, new/existing task, and explanation, updated on every publish.
- `lib/dashboard/styles/calendar-suggestions-dev-page.scss` (created) — page styles under `.calendar-suggestions-dev-page`.
- `lib/dashboard/dashboard-load.jsx` — renders the page at `/calendar-suggestions` in development builds, via a dynamic import the production build drops.
- `lib/dashboard/dashboard.jsx` — development-only "📅 Suggestions (dev)" toolbar button.
- `dev/dev-server.js` — serves the dev shell at `/calendar-suggestions`.
- `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — exports `MAX_SUGGESTION_DAYS`.
- `test/calendar-suggestions-dev-session.test.js` (created).

**Validation:** Full Jest suite (1529 tests), `npm run build`, production bundle smoke test, a production-define client build confirming the page, its CSS, and the button are absent, and a one-week Suggest run in the dev server.
**Task:** Let the dev environment request calendar suggestions and show each date's suggestions and rationale.

---

## 2026-10-18 — Re-roll calendar suggestions from a second Suggest click

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/suggestions/suggestion-reroll-store.js` (created) — focus options (Quarter plan, Layups, Moonshots), the three-minute re-roll window (`rerollablePreviousPass`), and the archived "Dashboard Suggestion Re-rolls" JSON note recording each re-rolled day's excluded suggestion keys until the day passes (`recordRerolledPass`, `readRerolledDays`, `markFreshlyPlannedDays`, `discardedKeysByDay`, `rerollTaskDomain`).
- `lib/dashboard/suggestions/suggestion-reroll-prompt.js` (created) — `promptedRerollChoice` opens `app.prompt` with the re-roll embed and reads back the focus and up to three boosted projects.
- `lib/suggestion-reroll-embed.js` (created) — the prompt embed's self-contained page (focus radio cards, wrapping project chips) and `suggestionRerollValue`.
- `lib/dashboard/suggestions/suggestion-reroll-range.js` (created) — `generateRerolledRange` ranks and slots each day under the chosen focus/projects, excluding the discarded set, scheduled tasks, and earlier days' picks, without storing an agenda.
- `lib/dashboard/suggestions/ranked-task-suggestions.js` — `rerolledDayRanking` (unstored, focus-weighted ranking; boosted projects alternate up to the salience pool limit); `_dayGroups` accepts `priorityProjectUuids`.
- `lib/dashboard/suggestions/day-project-candidates.js` — `priorityProjectGroups`.
- `lib/dashboard/suggestions/suggestion-task-rank.js` — `focusInstruction` reaches every Jev question and the generative prompt.
- `lib/dashboard/suggestions/suggestion-staleness.js` — the generation record keeps `finishedAtSeconds`, `suggestionCount`, and `offeredKeysByDay`; `previousSuggestionGeneration` exported.
- `lib/dashboard/proposed-agenda/proposed-agenda-range.js` — `rerolledDays` forces a re-rolled day fresh and excludes its keys.
- `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — prompts on a re-roll, runs the re-roll or ordinary pass through `_runSuggestionPass`, and records the outcome.
- `lib/dashboard/suggestions/calendar-generation-report.js` — re-roll note name, opening "Re-roll requested" section, Source bullet, and outcome wording.
- `lib/plugin.js` — renders the re-roll embed and stores its choice via `updateEmbedArgs` (`suggestionRerollChoice`).
- `doc/plan-suggestion-reroll.md` (created) — phased plan toward the full "Pick your loadout" design.
- `test/suggestion-reroll.test.js`, `test/proposed-agenda-rerolled-range.test.js` (created), `test/suggestion-staleness.test.js`.

**Validation:** Full Jest suite (1520 tests), `npm run build`, production bundle smoke test.
**Task:** Let a second Suggest click within three minutes re-roll suggestions by focus and boosted projects, excluding prior sets and memorializing the pass.

---

## 2026-10-18 — Calendar generation report: scores, notes, projects, and cadence for cached-agenda days

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/suggestions/calendar-report-stored-details.js` (created) — `storedDetailsByCandidateId` reads the project task store note of each reported day's quarter and the next (past projects included) and returns, by candidate ID, the project's name plus an existing task's `matchScore` as its similarity or an idea's rating as its actionability and relevance. It reads only when some suggested or next-in-line record lacks its project or scores (`missingSuggestionDetails`), so a fresh ranking costs no extra reads.
- `lib/dashboard/suggestions/calendar-generation-report.js` — `calendarGenerationReportMarkdown` takes `storedDetailsByCandidateId` and `noteUuidByTaskUuid`; a record's own score and project still win, and the ranker rating remains the last fallback. Every suggestion line now links the note it lives in (an existing task's current note, from `app.getTask`) and names its project. The weekday cadence count lists the matching project names, and a cached day with no fresh schedule run shows the cadence counts in its Source bullet. `writeCalendarGenerationReport` takes `domainUuid` and does the lookups before rendering.
- `lib/dashboard/suggestions/day-project-candidates.js` — `projectCadenceCounts` also returns `weekdayProjectNames`.
- `lib/dashboard/proposed-agenda/proposed-agenda-service.js` — `_traceCachedProjectCadence` records the cadence counts for a traced day served from its cached agenda (only Debug Console passes are traced).
- `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — passes the Task Domain UUID to the report.
- `test/calendar-generation-report.test.js`, `test/proposed-agenda-archive.test.js` — stored-detail rendering, an end-to-end read from a store note with task note lookup, no store read when every suggestion is complete, weekday project names, the cached Source bullet, and the cached path's cadence trace.

**Validation:** Full Jest suite (1508 tests), `npm run build`.
**Task:** Make the Debug Console report for cached-agenda days show scores, cadence-matched projects, each task's note, and its project.

---

## 2026-10-18 — Proposed Agenda: prompt to connect a calendar to the Task Domain

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/proposed-agenda/task-domain-calendar-connection.js` (created) — `taskDomainHasConnectedCalendar` reads the undocumented `hasConnectedCalendar` boolean that `app.getTaskDomains()` gives each domain (added in ample-web `ac1135d67`); a missing flag, domain, or failed call is `null` (unknown). `taskDomainCalendarSettingsUrl` builds `https://www.amplenote.com/task_calendar?taskDomainUUID=…`.
- `lib/dashboard/proposed-agenda/proposed-agenda.jsx` — `CalendarConnectionPrompt` shows between the date/priority row and the list of a successfully rendered agenda, only when the domain reports `hasConnectedCalendar === false`; the link opens a new tab because `app.navigate` does not route the Task Domains settings page. A × dismisses it for good, recording the time in the new `PROPOSED_AGENDA_CALENDAR_PROMPT_DISMISSED` setting (`lib/constants/settings.js`).
- `lib/dashboard/styles/proposed-agenda.scss` — prompt styles; both footer rows gain horizontal padding.
- `lib/util/browser-dev-app.js`, `dev/dev-app.js` — sample domains carry `hasConnectedCalendar` (Work connected; Personal and Side Projects not, so switching to either shows the prompt).
- `test/task-domain-calendar-connection.test.js` (created), `test/proposed-agenda-widget-range.test.js` — flag reading, when the prompt shows, and its persisted dismissal.

**Validation:** Full Jest suite (1500 tests), `npm run build`, production plugin smoke test.
**Task:** Link the Proposed Agenda to Task Domain calendar settings when the user has everything needed for an agenda except a connected calendar.

---

## 2026-10-17 — Idea ratings: "obvious where to start" actionability, and no suggestions for abstract projects

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/project-tasks/project-task-idea-ratings.js` — actionability rubric and question now require an obvious first step; an abstract action that needs breaking down scores ≤ 5. Each rating request adds one `project_clarity` question (new rubric, `PROJECT_CLARITY_MINIMUM = 5`), stored on every rated idea with the project summary it judged. New `projectTooAbstract(project)` reads the latest clarity rating under the current summary.
- `lib/dashboard/quarter-project-task-candidates.js`, `lib/dashboard/idea-generation/idea-generation-run.js` — an abstract project contributes no idea candidates or eligible-idea counts.
- `lib/dashboard/work-queue/quarter-project-work-planner.js`, `lib/dashboard/idea-generation/idea-generation-run-plan.js`, `lib/dashboard/work-queue/jobs/generate-project-ideas.js` — no more ideas are generated for an abstract project until its summary changes.
- `lib/dashboard/suggestions/suggestion-task-rank.js` — the ranker weighs "obvious where to start" for existing tasks too.
- `test/project-task-idea-ratings.test.js` — request-shape updates and abstract-project gate coverage.

**Validation:** Full Jest suite (1483 tests), `npm run build`, production plugin smoke test.
**Task:** Make actionability ask "Is it obvious where to start?" and make no suggestions for a project that is itself too abstract.

---

## 2026-10-16 — Calendar suggestions: Debug Console generation report note

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/suggestions/calendar-generation-report.js` (created) — `debugConsoleInLayout`, `calendarGenerationReportName` ("Calendar Work Generate: 3 days at 13:32"), `calendarGenerationReportMarkdown` (one h1 per evaluated day: source, eligible, considered, suggested, next in line, rated rows with each one's fate, and "Not filled because" reasons for a day with an open hour; ranking rows shrink, then the text is cut, to stay under 3k characters), `rankingSelectionTrace`, and `writeCalendarGenerationReport` (archived, dashboard-tagged note; failures are logged, never thrown).
- `lib/dashboard/proposed-agenda/proposed-agenda-range.js` — `traceSelection` option gives each day result a `selectionTrace`.
- `lib/dashboard/proposed-agenda/proposed-agenda-service.js` — `selectionTrace` option threaded through the cached, fresh, and joined in-flight paths, recording the cache source, eligible counts, and which generator ran.
- `lib/dashboard/suggestions/ranked-task-suggestions.js` — `agendaSuggestionsFromProjects` records the ranking's outcome and top rows into `selectionTrace`.
- `lib/dashboard/proposed-agenda/proposed-agenda-suggest-action.js` — traces and writes the report when the Debug Console is in the layout; per-day outcomes now carry the refill count, remaining reserves, and hour availability.
- `test/calendar-generation-report.test.js` (created), `test/proposed-agenda-date-range.test.js` — report rendering, the size cap, and whether the note gets written.

**Validation:** Full Jest suite (1490 tests), `npm run build`, production plugin smoke test.
**Task:** When Debug Console is in the layout, record how each calendar suggestion pass chose its tasks in an archived note.

---

## 2026-10-16 — Project task store: list similar tasks disqualified from suggestion, with reasons

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/project-tasks/disqualified-similar-tasks.js` (created) — `disqualifiedSimilarTasks` names why each task the similarity hash rates ≥ 6 is missing from the existing tasks lists (completed, dismissed, not read, no text, edited since rated, below the project's minimum, beyond the competitive top 20, ranking unfinished). `listedDisqualifiedTasks` reconciles the hash against the lists at render time, falling back to a generic reason.
- `lib/dashboard/quarter-project-serialization.js` — renders and reads back the `Similar tasks disqualified from suggestion (similarity 6+)` list; list-line reading shared through `_listedTaskLineMatches`.
- `lib/dashboard/quarter-project.js` — store-owned `disqualifiedTaskRecords` field and `setDisqualifiedTaskRecords`.
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — records the reasons when a ranking's result is applied.
- `lib/plan-wizard/stack-rank/README.md` — documents the new list.
- `test/disqualified-similar-tasks.test.js` (created) — reason coverage and store-section round trip.

**Validation:** Full Jest suite (1482 tests), `npm run build`, production plugin smoke test.
**Task:** The similarity hash showed 9 tasks at ≥ 6 while the eligible list showed 6, with nothing in the note explaining the gap.

---

## 2026-10-16 — Energy Delta data note: repeating tasks only, mood columns preserved

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/energy-per-habit-analysis.js` — `isPossiblyRepeatingTask` drops completed tasks that report `isRepeating: false` without an RRULE, and keeps tasks that don't report the attribute. `computeMonthlyAggregates` stores no rows for a month with no mood ratings (streaks still carry through it) and reports each month's `moodDayCount`.
- `lib/dashboard/energy-per-habit-cache.js` — format 4 (one-time rebuild). `monthSectionMarkdown` writes a single line for a month with no rows, and `moodDayCountFromMonth` reads a month's mood-rated day count from its rows.
- `lib/dashboard/energy-per-habit-service.js` — a recomputed month replaces its cached copy only when this client retrieved at least as many mood-rated days for it. The cached render no longer waits out a format rebuild.
- `test/energy-per-habit-analysis.test.js`, `test/energy-per-habit-cache.test.js`, `test/energy-per-habit-service.test.js` — coverage for the above.

**Validation:** Full Jest suite (1476 tests), `npm run build`, production plugin smoke test.
**Task:** The data note filled up with one-off tasks whose mood columns were empty, because a client only receives the few months of mood ratings the server syncs to it, and later loads overwrote mood columns that earlier loads had filled in.

---

## 2026-10-15 — Proposed Agenda latency: incidental model, timed-event research, batched queue writes

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/constants/llm-providers.js` — `PROVIDER_INCIDENTAL_MODEL` (OpenAI: `gpt-5.4-mini`) and `INCIDENTAL_TIER_REASONING_EFFORT` ("none"); registers `gpt-5.4-mini` and `gpt-5.4-nano`.
- `lib/providers/ai-provider-settings.js` — `incidentalModelOptions`: the fast tier's provider and key, with the smaller incidental model where one exists.
- `lib/plan-wizard/wizard-prompt-diagnostics.js` — `incidentalLlmOptions`, sharing `_llmOptionsWithModel` with `wizardLlmOptions`.
- `lib/dashboard/suggestions/calendar-suggestion-explanation.js` — benefit sentences use `incidentalLlmOptions` instead of the wizard's fast tier.
- `lib/recommendation-context/day-recommendation-context.js` — the research-note scan now runs only for travel-like events with a set start time, not all-day events. Calendar events are read once per context. The term searches and note reads run concurrently (six at a time), and note content that is not a string no longer throws (`c.toLowerCase is not a function`).
- `lib/recommendation-context/recommendation-instructions.js` — research notes move to their own timed-event prompt section.
- `lib/dashboard/work-queue/dashboard-work-repository.js` — `_update` adds changes requested while an earlier update to the same queue note waits into one read-and-write batch (`_applyBatch`), so project jobs started together no longer queue up behind each other's claim and completion writes.
- `test/recommendation-context.test.js`, `test/fast-model-selection.test.js`, `test/dashboard-work-repository.test.js` — coverage for the above.

**Validation:** Full Jest suite (1467 tests), `npm run build`, production plugin smoke test.
**Task:** A Proposed Agenda fetch took about 37s: 5.7s on a research-note scan triggered by someone else's all-day conference (which then threw), about 7.5s while six project rankings were staggered by serialized writes to the queue note, and 6.5s for gpt-5.6 to write the benefit sentences.

---

## 2026-10-15 — Dictionary's examined projects read back from Amplenote's escaped markdown

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/util/amplenote-markdown-escapes.js` (new) — `unescapedMarkdownText` removes the backslashes Amplenote adds before markdown punctuation when it saves a note.
- `lib/plan-wizard/stack-rank/user-terms-dictionary.js` — `examinedProjectSummaries` unescapes each bullet before matching, since Amplenote saves "(examined YYYY-MM-DD)" as "\(examined YYYY-MM-DD)" and every examined project was otherwise read as unexamined.
- `lib/dashboard/quarter-project-serialization.js` — uses the shared helper in place of its own escape pattern.
- `test/stack-rank.test.js` — escaped examined-projects round trip.

---

## 2026-10-15 — Project task store reads existing tasks back from Amplenote's saved markdown

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/quarter-project-serialization.js` — `EXISTING_TASK_LINE_PATTERN` accepts any indentation (Amplenote saves the store's nested bullets indented four spaces, not the two written) and trailing whitespace; list labels are compared after removing the backslashes Amplenote adds before punctuation (through `unescapedMarkdownText`), so "Existing tasks not suggested \(similarity below 6)" is still recognized.
- `test/quarter-project.test.js` — Round-trips a section through Amplenote's saved form (four-space bullets, blank lines between items, escaped label parentheses); fails against the previous parser.

**Validation:** Full Jest suite passes. Production symptom traced through the store note's raw content, read with `app.getNoteContent`: `    - \(none yet)`.
**Task:** Every project's existing tasks read back empty once Amplenote saved the store note, so the next write after a ranking (the ideas job) replaced the accepted tasks with "(none yet)", and the "Generate ideas" summary reported "0 of your tasks".

---

## 2026-10-15 — Dictionary discovery holds rankings compactly so it fits the job input limit

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/jobs/project-job-requests.js` — `dictionaryDiscoveryRequest` no longer takes held requests; new `dictionaryDiscoveryRequests` holds rankings as `heldRankings: [{ projectUuid, desiredRevision? }]` plus one `heldRankingCategory`, filling the input up to `MAXIMUM_INPUT_CHARACTERS` and returning rankings that do not fit beside the discovery request; new `heldRankingRequests` rebuilds full requests (and still reads the legacy `heldRequests`).
- `lib/dashboard/work-queue/jobs/discover-dictionary-terms.js` — Releases held work through `heldRankingRequests`, on success or failure; validates the new fields.
- `lib/dashboard/work-queue/dashboard-work-job.js` — Exports `MAXIMUM_INPUT_CHARACTERS`; `_requirePlainJson` now names the serialized length and limit in its error and always reports it with `console.error`, with each top-level field's length, since every caller logs the refusal only behind the Console Logging setting.
- `test/dashboard-work-repository.test.js` — Covers the oversized-input error message and console report.
- `lib/dashboard/idea-generation/idea-generation-run-plan.js`, `lib/dashboard/work-queue/quarter-project-work-planner.js` — Use `dictionaryDiscoveryRequests`.
- `test/idea-generation-run-plan.test.js`, `test/quarter-project-work-planner.test.js` — Read held rankings through `heldRankingRequests`; new test with 6 and 60 projects under a real domain UUID and name.

**Validation:** Full Jest suite passes (166 suites, 1459 tests); build and production bundle smoke test pass. Six projects measured 2354 characters in the old form (over the 2000 limit) and 502 in the new.
**Task:** "Generate ideas" failed with `Input of work job "discoverDictionaryTerms:2026-Q4" is too large to queue`, which also kept every held task ranking from running, so projects showed "0 of your tasks".

---

## 2026-10-15 — Generate ideas progress window scrolls in production

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/idea-run-progress-embed.js` — Page styles set `html { overflow-y: scroll; }`, the rule `global-reset.scss` uses for the Dashboard embed, so results taller than the prompt's fixed-height embed frame can be scrolled.
- `lib/dashboard/idea-generation/idea-run-progress-view.js` — When the refine step ends before discovery reports its terms, a "still being looked for" sentence keeps the "(N already defined)" dictionary link, which previously vanished.
- `lib/dashboard/idea-generation/idea-generation-run.js` — Summary projects carry `suggestableTasksBefore/After` (open, suggestable associated tasks, via the new `_suggestableTaskCount`, which `ideaRunStoreCounts` now shares) in place of raw `relatedTaskRecords` lengths.
- `lib/dashboard/idea-generation/idea-run-progress-view.js` — Each project's summary line always names "N of your tasks (was M)", not only an increase.
- `test/idea-run-progress.test.js`, `test/idea-generation-run.test.js` — Cover the "still being looked for" sentence and the renamed summary fields.

**Validation:** Idea run progress and idea generation Jest suites pass (4 suites, 19 tests); build and production bundle smoke test pass; not yet verified in a production prompt.
**Task:** The "Generate ideas" progress prompt could not be scrolled in production, showed nothing about dictionary definitions, and its per-project summary cited only generated ideas, not the user's own tasks.

---

## 2026-10-15 — Planning widget re-reads the plan note after Plan Builder closes

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/planning.jsx` — The open-month and weekly-section effects now depend on `pageLoadGeneration`, which the wizard's `onClose` bumps, so the month's Focus line and its project count reflect the note Plan Builder just republished instead of the content read at page load.

**Validation:** Planning Jest suites pass (4 suites, 17 tests).
**Task:** Quarterly Planning widget kept showing the pre-wizard project count until the dashboard was reloaded.

---

## 2026-10-15 — Generate ideas progress window polish

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/idea-run-progress-embed.js` — "Generate ideas" h2 beside a right-aligned status line; step list kept between polls so connector lines fill (animated) as each step completes; ✅ beside "Done"; progress and summary lines drawn from segments (bold, or a link that navigates through the plugin).
- `lib/dashboard/idea-generation/idea-run-progress-view.js` — `heading`, `lineSegments`, `lineText`; summary project names as bold segments; discovery sentence adds "(N already defined)" linked to the terms dictionary note.
- `lib/dashboard/idea-generation/idea-run-progress.jsx`, `lib/dashboard/styles/idea-run-progress.scss`, `lib/dashboard/planning.jsx` — In-Dashboard fallback matches the embed (header row, connectors, ✅, rich lines); receives `app` to open the linked note.
- `lib/dashboard/idea-generation/idea-generation-run-plan.js`, `idea-generation-run.js` — Plan reads the dictionary note's UUID and term count (`dictionaryReader`, failures ignored); snapshots carry it in `progress.dictionary`.
- `lib/plan-wizard/stack-rank/user-terms-dictionary.js` — `userTermsDictionarySummary`.
- `lib/hooks/use-idea-generation-run.js` — Progress prompt has an empty message and `primaryAction: { label: "Accept" }`.
- `lib/util/browser-dev-app.js` — Dev prompt/alert honor `primaryAction.label`; an empty prompt message shows no heading; taller embed frame.
- `test/idea-run-progress.test.js` — Segment lines, dictionary link, heading.

**Validation:** Full Jest suite passes (166 suites, 1456 tests); `npm run build` and the production bundle smoke test pass.
**Task:** Seven UI refinements to the Generate ideas progress window from a screenshot review.

---

## 2026-10-15 — Group dashboard modules into subdirectories

**Model:** Claude Opus 5.5
**Files created/modified:**
- Moved 41 modules out of `lib/dashboard/` (contents unchanged apart from import specifiers):
  - `lib/dashboard/idea-generation/` — `idea-generation-allowance.js`, `idea-generation-run-plan.js`, `idea-generation-run.js`, `idea-run-progress-view.js`, `idea-run-progress.jsx`.
  - `lib/dashboard/project-tasks/` — `project-task-store.js`, `project-task-store-markdown.js`, `project-task-ideas.js`, `project-task-idea-ratings.js`, `project-task-evidence.js`, `project-idea-records.js`, `project-collection-steps.js`, `project-candidate-tasks.js`, `project-suggestion-log.js`, `task-duration-estimates.js`, `task-duration-service.js`.
  - `lib/dashboard/suggestions/` — `ranked-task-suggestions.js`, `suggestion-salience.js`, `suggestion-staleness.js`, `suggestion-task-rank.js`, `suggestion-task-slots.js`, `day-project-candidates.js`, `day-ranking-store.js`, `calendar-suggestion-explanation.js`.
  - `lib/dashboard/proposed-agenda/` — every `proposed-agenda*.js(x)` module, `meeting-preparation.js`, `meeting-preparation-ideas.js`.
- Import specifiers across `lib/`, `test/`, and `dev/` (including `jest.unstable_mockModule` paths) now name the moved modules as `dashboard/<group>/<name>`. Moved files name the base-directory modules and stylesheets they use as `dashboard/<name>`, since esbuild resolves bare imports from the importer's own directory first.
- `doc/plan-generate-ideas.md`, `doc/plan-dashboard-work-queue.md` — Paths updated.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (166 suites, 1455 tests); `npm run build` passes.
**Task:** Move new and recently modified dashboard modules into subdirectories of related files.

---

## 2026-10-15 — Progress messages during a Generate ideas run

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/idea-generation-run.js` — Snapshots carry `progress`: the new terms discovery added, the terms whose evidence the run collects (with how many were refined so far), the projects ideas are generated for, and store counts re-read after each ranking, ideas, or rating outcome (`ideaRunStoreCounts`: new ideas rated and recommendable, and eligible existing tasks and ideas). Reads are coalesced to one at a time.
- `lib/dashboard/idea-run-progress-view.js` — `ideaRunProgressLines` writes one sentence per subject with counts and quoted examples.
- `lib/idea-run-progress-embed.js`, `lib/dashboard/idea-run-progress.jsx`, `lib/dashboard/styles/idea-run-progress.scss` — Show those sentences under the step circles.
- `lib/dashboard/work-queue/durable-work-runner.js` — Outcomes carry a handler's `outcomeFacts` to listeners (not to the history store).
- `lib/dashboard/work-queue/jobs/discover-dictionary-terms.js`, `refine-dictionary-term.js` — Report added and refined terms, and the refined term, as `outcomeFacts`; discovery also gains an `outcomeDetail`.
- `lib/dashboard/work-queue/jobs/rate-project-ideas.js` — When ideas still await a rating after an attempt (each rates at most 8), queue another rating at the job's own priority.
- `lib/dashboard/project-task-idea-ratings.js` — `ideaRated`.
- Tests: `test/idea-generation-run.test.js`, `test/idea-run-progress.test.js`, `test/durable-work-runner.test.js`, `test/project-task-idea-ratings.test.js`, `test/dictionary-term-refinement.test.js`.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (166 suites, 1455 tests); `npm run build` passes.
**Task:** Show terms being defined and refined, projects getting ideas, ideas meeting the bar after rating, and eligible suggestions while a run works.

---

## 2026-10-15 — Restore a project task store's missing root heading

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/project-task-store.js` — `openProjectTaskStore` appends an "Active projects" or "Past projects" root the existing note lacks (`_contentWithProjectRoots`, via `insertNoteContent` at the end), so writing a retired project no longer fails with `Project task store is missing its "Past projects" heading` on every pass.
- `test/project-task-store.test.js` — The store mock gains `insertNoteContent`; cover restoring the root and writing beneath it.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes; `npm run build` passes. How the production note lost the heading is not yet known.
**Task:** Look into the "missing its Past projects heading" errors in the production log.

---

## 2026-10-15 — Read Agent Pro's bare Decisions replies; ask a Generate ideas run for ten ideas

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/plan-wizard/stack-rank/agent-pro-jev-requester.js` — Agent Pro answered Decisions batches with a bare `{ questionName: value }` map (at the top level or under `answers`), which was rejected as "carried no answers". Each bare value is now read by its question's type: a 1-based score within the rubric, a choice key, or a predicate probability. Values outside the question are left unanswered.
- `lib/dashboard/project-task-ideas.js` — `generateProjectTaskIdeas` takes `ideaCount` (default `DEFAULT_IDEAS_PER_PROJECT`, 3) for the prompt and the kept ideas.
- `lib/dashboard/project-collection-steps.js`, `lib/dashboard/work-queue/jobs/generate-project-ideas.js`, `project-job-requests.js`, `project-job-inputs.js` — An ideas job input may carry `ideaCount`, validated as a positive integer and passed to the generator.
- `lib/dashboard/idea-generation-run-plan.js` — `RUN_IDEA_COUNT = 10` on every run's ideas request.
- Tests: `test/decisions-endpoint.test.js`, `test/project-idea-records.test.js`, `test/idea-generation-run-plan.test.js`.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (166 suites, 1450 tests); `npm run build` passes.
**Task:** A production Generate ideas run finished in 30 seconds with 3 ideas per project and every rating failed.

---

## 2026-10-15 — Dev prompt renders embed inputs

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/util/browser-dev-app.js` — The dev `app.prompt` draws an `embed` input as a full-width frame holding the page the plugin's `renderEmbed` would return for its value (the "Generate ideas" progress page), with a `window.callAmplenotePlugin` bridge back to the dev app. Adds the `ideaRunProgressUpdate` and `ideaRunProgressRead` relay actions.
- `test/browser-dev-app-prompt.test.js` — Cover the embed frame and its relay.

**Validation:** Full Jest suite passes (166 suites, 1448 tests); `npm run build` passes.
**Task:** Let the Generate ideas progress window be tested locally instead of showing "[object Object]" in a text field.

---

## 2026-10-15 — "Generate ideas" run from the Quarterly Planning widget

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/idea-generation-run-plan.js` (created) — Pick the quarter's projects in focus this month, the ones not saturated with ideas (`ideasSaturated`), and build the run's foreground requests: discovery holding forced rankings plus up to four term evidence collections, ideas named for the run, and ratings for untargeted projects with unrated ideas.
- `lib/dashboard/idea-generation-run.js` (created) — `IdeaGenerationRun` drives the four steps on the durable runner, waiting for each step's jobs and their follow-ups, ending a step at its budget (75/120/75/30 s), keeping an estimate that only shrinks, and writing the summary.
- `lib/dashboard/idea-generation-allowance.js` (created) — Two runs per local day, stored in `SETTING_KEYS.IDEA_GENERATION_RUNS`.
- `lib/dashboard/idea-run-progress-view.js` (created) — The text the progress window shows: status line, steps, time left, summary sentences.
- `lib/idea-run-progress-relay.js`, `lib/idea-run-progress-embed.js` (created) — Host relay for run snapshots and the self-contained page a prompt embed renders, polling the relay once a second.
- `lib/dashboard/idea-run-progress.jsx`, `lib/dashboard/styles/idea-run-progress.scss` (created) — In-Dashboard progress window for hosts that cannot open the prompt.
- `lib/hooks/use-idea-generation-run.js` (created) — Starts a run, opens its prompt, retains its work scope, and pushes throttled snapshots to the relay.
- `lib/plugin.js` — `renderEmbed` renders the progress page for a prompt naming a run; `onEmbedCall` gains `ideaRunProgressRead` and `ideaRunProgressUpdate`.
- `lib/dashboard/planning.jsx` — "💡 Generate ideas" replaces "✍️ Build plan" once the targeted and current quarters have plan notes.
- `lib/dashboard/work-queue/durable-work-runner.js` — Outcomes carry `followUps` and `outcomeDetail`; follow-ups are saved before the outcome is published.
- `lib/dashboard/work-queue/jobs/project-job-requests.js`, `generate-project-ideas.js`, `collect-term-evidence.js` — Ideas, ratings, rankings, term evidence and refinement requests take a category; rating and refinement follow-ups keep their parent's category.
- `lib/plan-wizard/stack-rank/dictionary-term-schedule.js` — `dueTermEvidence` and `dueTermEvidenceRequests` take a term limit and category.
- `lib/constants/settings.js` — Add `IDEA_GENERATION_RUNS`.
- `doc/plan-generate-ideas.md` — Record what was built and what remains.
- Tests: `test/idea-generation-run-plan.test.js`, `test/idea-generation-run.test.js`, `test/idea-generation-allowance.test.js`, `test/idea-run-progress.test.js` (created); `test/durable-work-runner.test.js`, `test/planning-build-plan.test.js`.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (166 suites); `npm run build` and the production bundle smoke test pass. The prompt embed has not been tried in a live Amplenote client.
**Task:** Implement the Generate ideas run planned in `doc/plan-generate-ideas.md`, except the Agent Pro quota source.
**Prompt summary:** Commence the plan.

---

## 2026-10-15 — Plan the "Generate ideas" run

**Model:** Claude Opus 5.5
**Files created/modified:**
- `doc/plan-generate-ideas.md` (created) — Seven-commit plan for replacing the Build plan header action with a Generate ideas run: forced dictionary refinement and ranking, idea generation for unsaturated active-this-month projects, rating, a summary, a progress window hosted in an `app.prompt` embed, a two-per-day limit, and an Agent Pro quota meter.

**Validation:** Documentation only; no code changed.
**Task:** Scope a user-initiated idea generation run with a progress window before implementing it.
**Prompt summary:** Change "Build plan" to "Generate ideas" after a quarterly plan exists; run definition refinement, idea generation, and rating with a four-step progress popup, an ETA, a daily limit of two, and an Agent Pro quota meter; write a plan if it exceeds three commits.

---

## 2026-10-14 — Time widgetMount outcomes through to rendered content

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/widget-mount-coordinator.js` — `reportContentReady` records a `contentReady` diagnostics event for the widget's `widgetMount` job, timed from admission to content, with how long it waited for its turn and took to commit; a mount job's completion now names what released its permit.
- `lib/dashboard/work-queue/dashboard-queue-inspector-model.js` — `recentOutcomes` lists `contentReady` events and hides a mount's commit-only completion once its content outcome arrives.
- `lib/dashboard/work-queue/dashboard-work-diagnostics.js` — Run timings count only events that end an attempt; exported mounts keep `contentOutcome` and `contentReadyAt`.
- `test/widget-mount-coordinator.test.js` — Verify the content outcome replaces the commit completion and stays out of run timings.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes; production build succeeds.
**Task:** Recent outcomes showed every widgetMount at 1–4 ms because the job ends at React's commit, before data-loading widgets render real content.
**Prompt summary:** widgetMount should show the time from when a widget begins loading until it renders with real data.

---

## 2026-10-14 — Stop generating ideas for projects saturated with well-rated ideas

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/project-task-idea-ratings.js` — Add `IDEA_SATURATION_COUNT` (12) and `IDEA_KEEPING_AVERAGE_MINIMUM` (6), `ideaAverageRating` (mean of whichever of actionability, relevance, similarity were scored), `ideasSaturated`, and `keptIdeaRecords`, which drops open ideas rated below the average or matching a completed task, and accepted ideas whose task was completed.
- `lib/dashboard/work-queue/quarter-project-work-planner.js` — `ideasRefreshDue` stops requesting ideas for a saturated project unless it holds ideas to drop; that request names no revision so it always runs.
- `lib/dashboard/work-queue/jobs/generate-project-ideas.js` — A saturated project's attempt skips the provider, drops the ideas it no longer keeps, and requests ratings for any unrated ones.
- `lib/dashboard/work-queue/jobs/rate-project-ideas.js` — After writing ratings, a project left saturated drops its low-rated and completed ideas in the same write.
- `test/project-task-idea-ratings.test.js` — Verify averaging, saturation, pruning, planner requests, and the saturated ideas job.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes; production build and the 8 production bundle smoke checks pass.
**Task:** Stop the work queue from filling with generateProjectIdeas jobs for projects that already hold plenty of good ideas.
**Prompt summary:** Once a project has 10–15 ideas averaging 6+ across their scored ratings, stop generating, ensure every pending idea is rated, and remove completed or below-6 ideas.

---

## 2026-10-14 — Cap the day ranking's wait for duration estimates at 5000ms

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/ranked-task-suggestions.js` — `_estimateDurationsWithin` races the duration pass against `DURATION_WAIT_MILLISECONDS` (5000ms); the pass keeps running afterward so late batches are still written to the Project Tasks note for the next preparation.
- `lib/dashboard/task-duration-service.js` — `_readTask` no longer swallows errors or guards for a missing `app.getTask`; a deleted task already resolves null.
- `test/task-duration-estimates.test.js` — Verify the ranking settles at 5000ms with a pending duration answer, and that the late answer is saved and slotted by a stored-only read.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes; production build and the 8 production bundle smoke checks pass.
**Task:** Review the pending duration-estimate implementation for sufficiency and unneeded try/catch, and bound the Proposed Suggestion wait.
**Prompt summary:** Confirm the duration job meets its intent, remove unrealistic try/catch, and ensure suggestion preparation waits no more than 5000ms for estimates.

---

## 2026-10-14 — Schedule duration estimates through available DecisionsEndpoint providers

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/work-queue/jobs/project-job-requests.js` — Add a shared availability check that resolves the configured DecisionsEndpoint before requesting duration maintenance. Categorical questions use available decision-provider routes rather than the score-only generative adapter.
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js`, `lib/dashboard/work-queue/jobs/rate-project-ideas.js`, `lib/dashboard/work-queue/jobs/reconcile-projects.js` — Replace duration scheduling checks against the legacy `"jev"` scorer label with the endpoint availability check.
- `test/task-duration-estimates.test.js` — Verify OpenAI-only scheduling, the actual OpenAI Decisions request shape and persisted duration, and absence of scheduling when no decision provider is available.
- `test/project-maintenance-jobs.test.js`, `test/project-task-idea-ratings.test.js`, `test/quarter-project-work-planner.test.js` — Regress duration scheduling with an available OpenAI endpoint independently of local, generative, or other scorer labels.
- `build/compiled.js` — Rebuilt.

**Validation:** Offline Jest suite: 157 suites and 1,410 tests passed; 17 live-provider tests skipped with provider-token environment overrides. Production build and all 8 production bundle smoke checks pass. Live provider calls are mocked in the OpenAI-only regression.
**Task:** Use any available DecisionsEndpoint decision provider for fast duration choices, including OpenAI.
**Prompt summary:** Remove the Jev-specific scheduling assumption and let DecisionsEndpoint choose the available provider.

---

## 2026-10-14 — Estimate conservative durations for recommended tasks and ideas

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/task-duration-estimates.js` (created) — Seven categorical minute choices and a context revision; read and merge a shared UUID/idea ID index in the quarterly Project Tasks note, preserving project sections and Rich Footnotes.
- `lib/dashboard/task-duration-service.js` (created) — Resolve native/compact tasks, note titles, hierarchical tags, direct or outline parents, and the resolved user dictionary. Batch decision-model requests, reuse unchanged estimates, preserve explicit durations, and save successful batches before retrying failures.
- `lib/dashboard/work-queue/jobs/estimate-task-durations.js` (created) — Durable quarter maintenance pass over the candidates projects can recommend, independent of their weekday qualification.
- `lib/dashboard/work-queue/jobs/project-job-requests.js`, `lib/dashboard/work-queue/dashboard-work-handlers.js` — Define and register the maintenance request.
- `lib/dashboard/work-queue/jobs/reconcile-projects.js`, `lib/dashboard/work-queue/jobs/rank-project-tasks.js`, `lib/dashboard/work-queue/jobs/rate-project-ideas.js` — Schedule duration maintenance during reconciliation and after task associations or newly rated ideas change.
- `lib/dashboard/ranked-task-suggestions.js` — Estimate missing durations before preparing or reusing day rankings; stored-only reads reuse estimates without provider calls. Calendar slotters receive the resulting minutes.
- `test/task-duration-estimates.test.js` (created) — Context, dictionary Rich Footnotes, parent resolution, choices/refusals, reuse/invalidation, explicit-duration precedence, batch recovery, serialized persistence, maintenance, and calendar placement.
- `test/project-maintenance-jobs.test.js`, `test/quarter-project-work-planner.test.js` — Extend registry and queue integration expectations for duration maintenance.
- `build/compiled.js` — Rebuilt with the host-compatible duration services.

**Validation:** Offline Jest suite: 157 suites and 1,405 tests passed; 17 live-provider tests skipped with provider-token environment overrides. Production build and all 8 production bundle smoke checks passed. An initial live OpenAI integration attempt failed because this sandbox could not resolve api.openai.com.
**Task:** Add a periodic Jev duration pass for tasks and task ideas considered for recommendations, using conservative choices of 30, 60, 90, 120, 180, 240, or 300 minutes.
**Prompt summary:** Send the user's dictionary plus task text, note name, hierarchical tags, and available parent task text; persist estimated minutes alongside similarity information or in a dedicated Project Note index.

---

## 2026-10-14 — Plan the Proposed Agenda provisionally while calendar events are pending, then refine it for meetings

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/util/calendar-utility.js` — `externalCalendarEventsForTargetDate` takes `timeoutMs`, after which it returns `[]` and lets the request keep running. A request still waiting on the host is shared by later calls that use the same options.
- `lib/dashboard/ranked-task-suggestions.js` — `agendaSuggestionsFromProjects` passes the agenda's `calendarEvents` to the ranking and returns `meetingKeys`. `prepareDayRanking` returns the `meetings` it gathered. A ranking that reads the calendar itself, such as the background job or Dream Task, waits at most 5 s.
- `lib/dashboard/proposed-agenda-meeting-refinement.js` (created) — `agendaWithNewMeetingPreparation` adds prep for meetings that a stored agenda was not planned for. It ranks the day again, places those meetings' prep tasks, and moves overlapping pending suggestions back to the reserves.
- `lib/dashboard/proposed-agenda-service.js` — Threads `calendarEvents` into fresh schedules and adds a `calendarPending` mode. In that mode the stored agenda is served whatever its all-day-event context and is not written back. When a cached day's events arrive, it gains prep for meetings it did not know of. Fresh agendas store their `meetingKeys`.
- `lib/dashboard/proposed-agenda-archive.js` — Records store and return `meetingKeys`; the value is null when they are unknown.
- `lib/dashboard/proposed-agenda-range.js`, `lib/dashboard/proposed-agenda-llm-generator.js` — Pass `calendarPending` through. The `refining` option keeps the provisional agenda on screen instead of showing the loading state.
- `lib/dashboard/proposed-agenda.jsx` — Waits 5 s for the Dashboard's calendar events and then plans the day provisionally. When the events arrive, it generates again as a refinement.
- `lib/dashboard/suggestion-task-slots.js` — Slotted activities carry `meetingStartMinutes`.
- `lib/hooks/use-external-calendar-events.js` — Fetches 4 days of events, which reaches the Monday the agenda plans for on a Friday evening.
- `test/proposed-agenda-meeting-refinement.test.js` (created), `test/proposed-agenda-archive.test.js`, `test/prepared-day-ranking-consumers.test.js`, `test/day-ranking-store.test.js` — Cover the time-limited shared fetch, the refinement, meeting keys on records, planning without a calendar request while events are pending, and the new return shape.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite and production bundle smoke test pass.
**Task:** Keep a slow external-calendar response (about 50 s observed) from holding up the Proposed Agenda. The agenda is proposed first and refined once the events arrive.
**Prompt summary:** "how do we handle proposing calendar events when external calendar events are pending?" → "we can submit preliminary results and then refine those results as external calendar events are eventually returned."

---

## 2026-10-14 — Prepare for the day's meetings in the Proposed Agenda, and narrow large pools by Jev salience

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/meeting-preparation.js` (created) — Meetings are a day's timed calendar events with an invitee who has not declined. Matching terms come from attendee names, a company email domain (personal mail providers skipped) and distinctive title words. Terms matching more than 10% of open tasks (minimum 5) are dropped. Builds one meeting group per meeting and project from matching project candidates and loose open tasks, reading native and compact task shapes alike.
- `lib/dashboard/meeting-preparation-ideas.js` (created) — Brainstorms up to 3 prep tasks per meeting nothing matched, in one generative request. Stores them in the archived "Dashboard Meeting Preparation <domain>" note so each meeting is brainstormed once, and skips ideas that restate an open task.
- `lib/dashboard/suggestion-salience.js` (created) — Jev salience pass (1–10) over a pool larger than 30 candidates. Weighs the day's meetings, the projects focused on that weekday, and personal pursuits on weekends. Keeps the 30 most salient, and drops meeting candidates scored below 5 as word-only matches.
- `lib/dashboard/day-project-candidates.js` — `everyProjectCandidate`, so a meeting can draw on projects that don't qualify today.
- `lib/dashboard/ranked-task-suggestions.js` — `prepareDayRanking` reads the day's meetings (or takes `calendarEvents`), puts meeting groups first, folds the meetings into the revision, and runs the salience pass before Jev ranks.
- `lib/dashboard/suggestion-task-rank.js` — `dayRankingRevision` takes an optional meetings digest; ranked candidates carry `meetingStartMinutes`.
- `lib/dashboard/suggestion-task-slots.js` — Places up to 3 prep tasks per meeting first, in the 3 hours before it (else the earliest hour ending before it); activities are returned in start order.
- `lib/util/browser-dev-app.js` — The mock work event has invitees.
- `test/meeting-preparation.test.js` (created) — Meeting detection, term matching, placement, salience narrowing, idea reuse, and revision changes.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite and production bundle smoke test pass. Not yet run against real calendar data: Amplenote's `app.getExternalCalendarEvents` does not yet return `attendees` (see ample-notes-store `get-plugin-external-calendar-events.js`).
**Task:** Focus the 2–3 hours before a customer call on tasks for that prospect, and filter a moderately large prospect pool by Jev salience.
**Prompt summary:** "When the day contains an event from external calendar that includes invitees, look for any existing or brainstormed tasks that pertain to the person or company that is being met on the call" → "have Jev give a quick score of task 'salience' (1-10) … For weekends, high salience=personal projects/pursuits."

---

## 2026-10-14 — Hold maintenance while the user interacts, confirm young claims by reading, and time slow app calls

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/interaction-tracker.js` — Optional `onInteractingChange` listener, told when an interaction starts and when it has been quiet for 1s, using one timer re-armed only when it fires.
- `lib/dashboard/work-queue/dashboard-work-policy.js` — `interacting` condition holds new maintenance (waiting reason `interaction`). Running maintenance, renders and foreground data are unaffected. New `CLAIM_RENEWAL_REMAINING_MILLISECONDS` (half the lease).
- `lib/dashboard/work-queue/dashboard-work-scheduler.js` — Accepts the `interacting` condition.
- `lib/hooks/use-dashboard-work-queue.js` — Feeds the interaction tracker's changes to the scheduler.
- `lib/dashboard/work-queue/dashboard-queue-inspector-sections.jsx` — Overview shows the Interaction condition.
- `lib/dashboard/work-queue/dashboard-work-job.js` — `renewClaim(token, now)` confirms the attempt and extends the claim only once less than half the lease remains.
- `lib/dashboard/work-queue/dashboard-work-repository.js` — `renew` uses `renewClaim`, so a young claim is confirmed by a fresh read without writing the queue note.
- `lib/util/call-timing-meter.js` — Slow-call timeline (calls of 250ms or more, epoch times, up to 200 entries), merging overlapping calls of one label into one burst entry.
- `lib/dashboard/work-queue/dashboard-work-diagnostics.js` — Sanitizes timeline labels in the export.
- `lib/dashboard/work-queue/main-thread-lag-monitor.js` — Snapshot includes `startedAt`, the epoch stall offsets count from.
- `test/main-thread-instrumentation.test.js` — Covers the timeline merge, the tracker's change events, the maintenance pause, and young-claim renewal.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (159 suites, 1391 tests); production bundle smoke test passes. Not yet run on a device.
**Task:** Act on the October phone, desktop and Brave profiles: stop background jobs starting mid-scroll, cut queue note writes without losing data, and make the next profile able to line slow calls up with stalls.
**Prompt summary:** "Pausing background jobs that don't pertain to widget load during scroll seems like a good win … Cutting the job queue's note saves seems like a worthwhile win … Improving the profiling prob a good idea" → "Yes"

---

## 2026-10-14 — Measure main-thread lag and app call costs in the Queue inspector export

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/main-thread-lag-monitor.js` (created) — `MainThreadLagMonitor` records long animation frames (or long tasks) with their longest script, plus a 250ms timer-lateness sampler that works in WebKit. Each stall of 50ms or more is credited to the job types that could have caused it and marked when it happened during an interaction. Also exports the device profile.
- `lib/dashboard/work-queue/interaction-tracker.js` (created) — Passive capture listeners for scroll, touch, wheel, pointer and key input; the user counts as interacting until 1s of quiet.
- `lib/util/call-timing-meter.js` (created) — `CallTimingMeter` totals call count, time, failures, slow calls and peak concurrency per label; `bridgeCallMeter` times every app bridge call by method.
- `lib/dashboard/dashboard-load.jsx` — The production app bridge records each call into `bridgeCallMeter`.
- `lib/dashboard/work-queue/dashboard-work-repository.js` — Optional `callTimingMeter`; queue note reads and writes are labelled by transition (`queueNote.claim.write`, `queueNote.renew.unchanged`, …).
- `lib/dashboard/work-queue/dashboard-work-diagnostics-store.js` — Optional `callTimingMeter` for history note reads and writes.
- `lib/dashboard/work-queue/dashboard-work-diagnostics.js` — Ring raised to 500 events, the session's first 150 events kept separately, `jobTypesActiveSince`, and `appCalls`/`mainThread` sections in the export.
- `lib/dashboard/work-queue/dashboard-work-scheduler.js` — `runningJobTypes()`.
- `lib/dashboard/work-queue/dashboard-work-runtime.js` — `activeJobTypesSince`, plus app call timings and the main-thread snapshot in `exportSnapshot`.
- `lib/hooks/use-dashboard-work-queue.js`, `lib/dashboard/work-queue/dashboard-queue-inspector.jsx` — Start the monitor and tracker with the runtime, and include them in Copy/Download snapshot.
- `test/main-thread-instrumentation.test.js` (created) — Covers the meter, tracker, monitor, repository labels, and export.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (159 suites, 1387 tests); production bundle smoke test passes. Not yet run on a device.
**Task:** Gather enough signal from production Dashboards to tell which queued work causes device lag, especially on mobile.
**Prompt summary:** "does the existing logging contain enough signal that we can just run it on production and copy all the logs, or do we need to amend logging to print extra detail?" → "Yes, proceed"

---

## 2026-10-14 — Keep the Proposed Agenda date on one line beside its arrows

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/proposed-agenda-date-control.jsx` — `useFittingDateLabel` tries "Wednesday, October 14", "Wed, October 14", "October 14", then "Oct 14", keeping the first whose text does not overflow its nowrap label; a width change of the surrounding row restarts at the full label. The arrows and date sit in a `proposed-agenda-day-stepper` group so they never wrap apart; the full date stays in the button's title.
- `lib/dashboard/styles/proposed-agenda.scss` — Nowrap stepper group, ellipsis as the final fallback, and caret kept from shrinking.

**Validation:** Proposed agenda Jest suites pass (14 suites, 126 tests). Not yet checked in a browser.
**Task:** Stop the date heading from wrapping its back/forward arrows at narrow widths.
**Prompt summary:** "When Desktop @proposed-agenda has low width, it wraps unprofessionally ... either truncate ("Wed" instead of "Wednesday") or hide the day-of-week"

---

## 2026-10-11 — Time each widget from mount request to rendered content

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/widget-mount-coordinator.js` — New `reportContentReady(widgetId, outcome)` records the first content-ready time and outcome per registration and returns the milliseconds since the mount request; the snapshot carries `contentReadyAt` and `contentOutcome`.
- `lib/dashboard/dashboard-load-tracking.js` — `useWidgetLoadedEvent` also reports to the Dashboard's mount coordinator and, with Console Logging on, logs the request-to-content duration.
- `lib/dashboard/work-queue/dashboard-queue-inspector-sections.jsx` — Urgent renders gains a "To content" column.
- `lib/dashboard/dashboard.jsx`, `lib/util/widget-timing.js` (deleted) — Removed `useWidgetLoadTiming`, which only timed a cell's first React commit.
- `test/widget-mount-coordinator.test.js`, `test/dashboard-load-tracking.test.js` — Cover the timing and the hook's report.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (154 suites run, 1365 tests).
**Task:** Replace the meaningless widget load timing with the time until a widget renders its main content, such as the Proposed Agenda's schedule suggestions.
**Prompt summary:** "measure how much time is consumed not just by the initial widgetMount, but how much time elapses until it renders the intended content of the widget"

---

## 2026-10-11 — Debug Console Recent outcomes: what each job did, and for which project or note

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-work-scheduler.js` — A completed run's `outcomeDetail` and `outcomeSubject` are recorded on its completion event.
- `lib/dashboard/work-queue/dashboard-work-diagnostics.js` — Events may carry `outcomeDetail` and `outcomeSubject`; the subject (user-written project or note text) is held in memory for the inspector and left out of exported snapshots.
- `lib/dashboard/work-queue/durable-work-runner.js` — Passes a handler's `outcomeDetail` and `outcomeSubject` to the scheduler; a recovered completion reports "Output already written".
- `lib/dashboard/work-queue/dashboard-queue-inspector-sections.jsx` — Recent outcomes shows the subject under the job type in place of its key, and the reported detail when there is no error.
- `lib/dashboard/project-collection-steps.js` — `generatedIdeas` also returns `addedCount` and `generatedCount`.
- `lib/dashboard/work-queue/jobs/generate-project-ideas.js`, `rate-project-ideas.js`, `rank-project-tasks.js` — Report ideas generated and kept (and tasks attributed), ideas rated, and tasks ranked, newly rated, and accepted, each with the project's summary as subject.
- `lib/dashboard/work-queue/jobs/classify-completed-tasks.js`, `score-completed-task-potential.js` — Report tasks classified (by model and by link) and tasks scored for victory value and raised, with the ledger note(s) as subject.
- `test/dashboard-work-scheduler.test.js`, `test/dashboard-queue-inspector.test.js`, `test/project-maintenance-jobs.test.js`, `test/project-task-idea-ratings.test.js`, `test/classify-completed-tasks-job.test.js`, `test/score-completed-task-potential-job.test.js` — Cover the new fields, their exclusion from exports, and their rendering.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (154 suites run, 1363 tests); production-plugin smoke test passes.
**Task:** Make the Debug Console's Recent outcomes Detail and Job columns say what each job did and what it worked on.
**Prompt summary:** "For Debug Console, let's update the 'Details' column ... For the Job column, let's update the second line so it shows the text of which Project and/or note was involved"

---

## 2026-10-11 — Rate completed project tasks and raise their victory value (Completed Tasks by Project, commit 3)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/projects/completed-task-potential.js` (created) — React-free: finds the ledger's unrated project entries, asks two ten-step score questions per task ("Long-term Potential Upside" and "Short-term predicted impact") against a state of each task's project, its plan goals, and narrowed dictionary terms, reads the ratings, raises a value to the sum of the two only when that exceeds the current value, records the ratings and values on the entry, and gives the chart the higher of a task's own and applied victory value.
- `lib/dashboard/work-queue/jobs/score-completed-task-potential.js` (created) — Maintenance-priority handler: reads the quarter's unrated project entries, reads their tasks' current victory value from `getCompletedTasks`, asks the DecisionsEndpoint (decision models only) in batches of ten, raises through `app.updateTask(uuid, { victoryValue })` in the task note's write chain, reads Amplenote again to confirm the raise, and records each batch in the ledger so a retry never asks or raises twice. A refused update is recorded as unconfirmed; a completion that no longer exists is marked so it is not looked for again.
- `lib/dashboard/work-queue/jobs/completed-task-job-steps.js` (created) — The steps both completed task jobs share, moved out of the classification job: reading the quarter's active projects and the dictionary, the job's endpoint, dispatched reads and writes, and recording ledger entries.
- `lib/dashboard/work-queue/jobs/classify-completed-tasks.js` — Uses the shared steps, and returns a potential rating request as a follow-up for each quarter whose ledger holds unrated project tasks.
- `lib/dashboard/work-queue/jobs/project-job-requests.js` — `SCORE_COMPLETED_TASK_POTENTIAL_JOB_TYPE` and `completedTaskPotentialRequest`, keyed per quarter.
- `lib/dashboard/work-queue/dashboard-work-handlers.js` — Registers the handler.
- `lib/dashboard/projects/completed-task-project-ledger.js` — A raised entry's bullet shows the victory value before and after.
- `lib/hooks/use-completed-task-projects.js` — Also indexes applied victory values, and re-reads the ledger when a potential rating job completes.
- `lib/dashboard/victory-value.jsx` — Draws and lists tasks at their applied victory value when it exceeds their own.
- `test/score-completed-task-potential-job.test.js` (created) — Question and state construction, the never-lower rule, raise and confirmation, no repeat on a second run, a refused update recorded and shown on the chart, and vanished completions.
- `test/classify-completed-tasks-job.test.js`, `test/project-maintenance-jobs.test.js` — The follow-up request and the new handler type.
- `doc/completed-task-projects-plan.md` — Notes where commit 3 departed from the plan.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (158 suites, 1376 tests); production-plugin smoke test passes. `updateTask` accepting `victoryValue` is not yet confirmed against a real Amplenote session; the ledger's `raiseConfirmed` field records the answer on the first raise.
**Task:** Commit 3 of the completed-tasks-by-project plan.
**Prompt summary:** "Ok, proceed to the next phase of the plan"

---

## 2026-10-11 — Color the Victory Value chart by project (Completed Tasks by Project, commit 2)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/projects/completed-task-project-colors.js` (created) — React-free: gives each project in the completed task ledger a color slot in the order the ledger first records it (six slots; past six projects the sixth is shared as "Other projects"), indexes ledger entries by day and task, splits a day's victory value into project segments with "No project" at the base, and builds the legend for the displayed days.
- `lib/hooks/use-completed-task-projects.js` (created) — Reads the ledger of every quarter the chart's seven days fall in for the active domain, and reads again whenever a completed task classification job completes.
- `lib/dashboard/victory-value.jsx` — Bars stack by project with only the top segment rounded, the total label inked for its top segment, a project legend under the header, and each tooltip row showing its task's project beside a swatch. Without ledger data the chart draws as before.
- `lib/dashboard/dashboard.jsx` — Passes the active domain's name to the Victory Value cell.
- `lib/dashboard/styles/theme-light.scss`, `lib/dashboard/styles/theme-dark.scss` — Six `--dashboard-color-category-*` colors and `--dashboard-color-text-on-category`.
- `lib/dashboard/styles/victory-value.scss`, `lib/dashboard/styles/dashboard-tippy.scss` — Legend and tooltip project styles.
- `test/completed-task-project-colors.test.js` (created) — Slot assignment and sharing, segments, legend, reading both quarters' ledgers, and the tooltip's escaped project name.
- `doc/completed-task-projects-plan.md` — Notes where commit 2 departed from the plan.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (157 suites, 1372 tests); production-plugin smoke test passes.
**Task:** Commit 2 of the completed-tasks-by-project plan.
**Prompt summary:** "Ok, let's proceed to commit #2"

---

## 2026-10-11 — Record which project each completed task advanced (Completed Tasks by Project, commit 1)

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/projects/completed-task-project-ledger.js` (created) — Reads and writes the archived `Completed Tasks by Project Q<q> <year> <domain>` note: one `## YYYY-MM-DD` section per day, oldest first, with bullets rendered from a compact JSON fence. Days are written one section at a time; a day that cannot be parsed is reported, never overwritten.
- `lib/dashboard/projects/completed-task-project-classification.js` (created) — Pure classification logic: each project's three most similar open tasks as examples, the link pass (exactly one project claiming the task), one choice question per task among numbered project summaries and "None of these projects", the shared state with goals and narrowed dictionary terms, and reading answers as ledger entries (low confidence or unknown choices become no project).
- `lib/dashboard/work-queue/jobs/classify-completed-tasks.js` (created) — Maintenance-priority handler: reads the past 7 days of completions for the domain, splits them by quarter, skips ledgered ones, records linked tasks, asks the DecisionsEndpoint (decision models only) in batches of 25, and writes each batch as it is answered.
- `lib/providers/decisions-endpoint.js` — `choiceQuestion(instructions, criteria)` builds the choice question Jev accepts (criteria as an object keyed by choice, each described); the OpenAI translation sends those criteria as `{ value, description }` choices. Previously no caller asked a choice question, and the `choices`-list form Jev refuses with a 422 had gone unnoticed.
- `lib/dashboard/work-queue/jobs/project-job-requests.js` — `CLASSIFY_COMPLETED_TASKS_JOB_TYPE` and `completedTaskClassificationRequest`, keyed per quarter.
- `lib/dashboard/work-queue/dashboard-work-handlers.js` — Registers the handler.
- `lib/hooks/use-project-maintenance-queue.js` — Submits the classification with each reconciliation in one `submitAll`.
- `test/jev-decisions-live.test.js` (created) — Live Jev requests, gated on `JEV_ACCESS_TOKEN`, keeping the probes that established the choice question shape: a missing model, a `choices` list, and list or text criteria are refused; criteria keyed by choice return a choice, a confidence, and per-choice probabilities, which survive `DecisionsResponse`.
- `test/decisions-endpoint.test.js` — `choiceQuestion` validation and its OpenAI translation.
- `test/completed-task-project-ledger.test.js`, `test/completed-task-project-classification.test.js` (with a live Jev batch), `test/classify-completed-tasks-job.test.js` (created); `test/project-maintenance-queue-hooks.test.js`, `test/project-maintenance-jobs.test.js` — Updated for the new submission and job type.
- `doc/completed-task-projects-plan.md` — Paths moved under `lib/dashboard/projects/`; notes where commit 1 departed from the plan.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite passes (156 suites, 1367 tests, live Jev tests included); production-plugin smoke test passes.
**Task:** Commit 1 of the completed-tasks-by-project plan.
**Prompt summary:** "Ok, please commence commit #1", "they should be part of a subdirectory for files related to planning or projects", "We should be able to ascertain whether Jev returns a confidence with each match based on our tests", and "memorialize in test the requests that were made to ascertain these details"

---

## 2026-10-11 — Move scoreQuestion to the decisions endpoint and test against the live OpenAI Decisions API

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/providers/decisions-endpoint.js` — Now owns `scoreQuestion`, which every route asks, and sends choice questions' choices as `{ value }` objects, the shape the live API requires.
- `lib/providers/jev-client.js` — Removed `scoreQuestion`.
- `lib/plan-wizard/stack-rank/rank-prospective-tasks.js`, `lib/dashboard/suggestion-task-rank.js`, `lib/dashboard/project-task-idea-ratings.js`, `test/decisions-endpoint.test.js` — Import `scoreQuestion` from the decisions endpoint.
- `test/openai-decisions-live.test.js` (created) — With `OPEN_AI_ACCESS_TOKEN` in `.env`, ranks project tasks through OpenAI, reads score, choice, and predicate answers from one `DecisionsResponse`, and falls back from a failing Jev route to OpenAI.
- `lib/plan-wizard/stack-rank/README.md` — Points at `scoreQuestion`'s new home and the live OpenAI tests.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite (1345 tests, including the live Jev and OpenAI calls) and the production-plugin smoke test pass.
**Task:** Keep provider-neutral question building out of the Jev client, and verify the OpenAI translation against the real API.
**Prompt summary:** "scoreQuestion doesn't seem especially pertinent to jev-client?" and "let's use the OpenAI key in .env to write tests that score against the real OpenAI Decisions API"

---

## 2026-10-11 — Choose decision routes per user, fall back when Jev fails, and return one DecisionsResponse

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/providers/decisions-response.js` (created) — `DecisionsResponse` holds name-keyed answers from Jev, OpenAI Decisions, or the fast model, with `answerFor`, `confidenceFor`, `ratingFor` (zero-based score read on the 1-based rubric), and usage as `{ inputTokens, outputTokens }`.
- `lib/providers/decisions-endpoint.js` — Replaced the module-level configured provider with ordered routes (`jevKeyRoute`, `openAiKeyRoute`, `decisionsRoute`). `rankedResponses` falls back route by route, records a Jev failure for `JEV_FAILURE_COOLDOWN_MILLISECONDS`, skips Jev while it stands, and holds one dispatcher permit per request (`withProviderDispatch`). `fromRequester` wraps an injected request for tests.
- `lib/providers/decisions-endpoint-for-app.js` (created) — `decisionsEndpointForApp` selects Jev (key or Agent Pro) ahead of OpenAI (key, or Agent Pro), flips the order after a Jev failure, and returns a fast-model endpoint only when no decision model can be asked. Jev and OpenAI key resolution moved here.
- `lib/plan-wizard/stack-rank/agent-pro-jev-requester.js` — Added `agentProOpenAiRequester`; Agent Pro replies carrying an OpenAI answers array are keyed by name.
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js`, `rank-prospective-tasks.js`, `lib/dashboard/suggestion-task-rank.js`, `lib/dashboard/project-task-idea-ratings.js`, `lib/dashboard/work-queue/jobs/rate-project-ideas.js` — Rate through a `DecisionsEndpoint` and read `DecisionsResponse`; removed `jevAnswerRequester`, `_decisionsChoice`, `ratingFromScoreAnswer`, and the per-call `providerEm` options. `rankedTasksFromAnswers` became `rankedTasksFromResponse`.
- `lib/plugin.js`, `lib/hooks/use-dashboard-work-queue.js` — Removed the startup `configureDecisionsProvider` calls.
- `lib/plan-wizard/stack-rank/README.md` — Describes how the rater is chosen.
- `test/decisions-endpoint.test.js` (rewritten), `test/stack-rank.test.js`, `test/ranked-task-suggestions.test.js`, `test/project-task-idea-ratings.test.js` — Cover the response shape, fallback and cooldown, permit handling, and selection; the fast-model ranker test uses a Gemini key, since an OpenAI key now selects OpenAI Decisions.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite (1342 tests, including the live Jev call) and the production-plugin smoke test pass; the production build passes the host-boundary check.
**Task:** Move provider choice out of the rankers into one selector, build the Jev-failure fallback, and return a consistent response class from every route, including the generative fast score.
**Prompt summary:** "The DecisionsEndpoint instance should probably return results in a consistent class shape, so callers don't need to know whether the response came from OpenAI or Jev" and "We will need to build the fallback, recording if Jev fails, adding the generative 'fast score' as another method of receiving back a DecisionResponse"

---

## 2026-10-11 — Rate task questions through Jev or OpenAI Decisions

**Model:** Grok 4.7
**Files created/modified:**
- `lib/providers/decisions-endpoint.js` (created) — `DecisionsEndpoint` sends the existing name-keyed score questions to Jev or to OpenAI's Decisions API (`gpt-6-luna` at `/v1/decisions`), and returns answers keyed by question name with the score left on its zero-based index. `configureDecisionsProvider` is the choice a call uses when it does not name a provider.
- `lib/plugin.js`, `lib/hooks/use-dashboard-work-queue.js` — Each bundle passes that provider at startup. Both currently pass Jev; pass `"openai"` in both places to rate with OpenAI instead.
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js`, `lib/plan-wizard/stack-rank/rank-prospective-tasks.js` — Ranking asks `DecisionsEndpoint`. OpenAI uses the OpenAI API key and the same large pool as Jev.
- `lib/constants/settings.js` — `devOpenAiAccessToken` reads `OPEN_AI_ACCESS_TOKEN` in development.
- `test/decisions-endpoint.test.js` (created) — Translation of score, choice, and predicate questions, answer normalization, and the Jev route.
- `build/compiled.js` — Rebuilt.

**Validation:** Decisions, stack-rank, project-maintenance, and production-plugin tests pass, and the production build passes the host-boundary check.
**Task:** Call either Jev or OpenAI's Decisions API from one wrapper, selected by the plugin.
**Prompt summary:** "Incorporate a lib/providers/jev-client.js alternative using the new Decisions API from OpenAI. Let's create a common utility wrapper that is called for either Jev or OpenAI, depending on the parameter passed to it by the main plugin. Perhaps the exported class that interchangeably interacts with either is named class DecisionsEndpoint"

---

## 2026-10-11 — Read completed cited tasks by UUID so ranking can score them

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/plan-wizard/stack-rank/cited-task-records.js` — `readUnscoredCitedTaskRecords` calls `app.getTask` for each unscored cited task missing from the open-task read, then builds the required records. Citations store no text, so completed cited tasks were skipped and never scored. `_readTasks` logs requested and found counts and `readMs`.
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — The ranking uses the read tasks for its required records and ranker task list.
- `lib/dashboard/work-queue/jobs/reconcile-projects.js` — `_unscoredCitedCounts` is async and reads by UUID, so an unscored completed cited task triggers a ranking.
- `test/project-maintenance-test-app.js` — `maintenanceApp` takes `readableTasks` and provides `getTask`.
- `test/project-maintenance-state.test.js` — A text-free citation of a completed task is planned, read by UUID, and rated.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite, production build, and production plugin smoke test pass.
**Task:** Fix cited Plan Builder tasks (completed ones) that never got similarity scores on the Project evidence sources page.
**Prompt summary:** "How can tasks that were associated with my Project via Plan Builder fail to carry similarity scores?" followed by choosing to look up task text at ranking time, with the lookup time logged.

---

## 2026-10-11 — Ask project discovery to cite supporting tasks inside each Rationale

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/plan-wizard/prospect-discovery.js` — The discovery prompt asks each professional project's substantiation to cite the `CITED_TASKS_PER_SUBSTANTIATION` (2) tasks that most directly support it, bracketed after the words they support; a personal project cites a task only where one concerns it. `shortenedSubstantiation` leaves citations out of `MAXIMUM_SUBSTANTIATION_LENGTH` and never cuts inside one (`_clipIndexOutsideReferences`).
- `lib/plan-wizard/task-reference-pattern.js` (created) — The task-citation pattern and `taskReferenceRanges`, moved out of `substantiation-task-references.js` (whose `util/utility` import pulls `marked`) so host-side discovery can use them.
- `lib/dashboard/plan-wizard/substantiation-task-references.js` — Imports the citation pattern from the new module.
- `lib/plan-wizard/prospect-consolidation.js` — A merged project's reason keeps its members' task citations.
- `test/plan-wizard-prospects.test.js` — Citation-aware length limit and the prompt's citation instruction.
- `build/compiled.js` — Rebuilt.

**Validation:** Full Jest suite (including host-boundary and production plugin smoke tests) and production build pass.
**Task:** Have the Projects list Rationale name the tasks behind a project, which the page draws as task chips.
**Prompt summary:** "encourage the generative LLM that provides "Rationale" to provide a task UUID or two that supports the Project, since any Project should have at least two tasks that support it (for Professional tasks, Personal may not)"

---

## 2026-10-11 — Give Projects list task chips a 25-character label

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/plan-wizard/substantiation-task-references.js` — `taskChipLabel` keeps the whole words that fit `TASK_CHIP_CHARACTER_COUNT` (25) characters instead of the first three words, cutting mid-word only when the first word alone is longer.
- `test/substantiation-task-references.test.js` — Character-budget cases.
- `build/compiled.js` — Rebuilt.

**Task:** Show more of each cited task in "Which project best implements your intent?" before truncating.
**Prompt summary:** "update the task citations in Projects List ... give it about 25 characters before truncating it"

---

## 2026-10-10 — Speed up Proposed Agenda on a cold cache, and stop fenced JSON from truncating data notes

**Model:** claude-opus-5-5
**Files created/modified:**
- `lib/util/json-utility.js` — Add `jsonFenceContent`, which anchors a ```json block's closing fence to the start of a line, so a stored string containing ``` no longer ends the block early ("Unterminated string in JSON").
- `lib/dashboard/work-queue/dashboard-json-note.js`, `lib/dashboard/proposed-agenda-archive.js`, `lib/dashboard/shared-notes-archive.js`, `lib/recent-notes-service.js` — Read their JSON blocks through `jsonFenceContent`. The agenda archive previously treated an unparseable note as empty, which made every lookup a miss and dropped the month's records on the next store.
- `lib/dashboard/proposed-agenda-archive.js` — Log each cache miss with its reason (no record, changed day context, empty record). Add `storeProposedAgendaWhenReady`, which takes a place in the archive write queue immediately and stores once the parameters resolve.
- `lib/dashboard/proposed-agenda-service.js` — A deferred agenda reserves its archive write before it is shown, so a dismiss or schedule made before the benefit sentences arrive lands on the stored record.
- `lib/dashboard/proposed-agenda-llm-generator.js` — The widget now generates with `deferBenefitRationales`, shows placed tasks at once, and copies benefit sentences onto the rows when they arrive (about 9 s sooner on a cold cache).
- `lib/dashboard/proposed-agenda-range.js`, `lib/dashboard/proposed-agenda-suggest-action.js` — Move `activitiesWithReceivedBenefits` into the range module so the widget and calendar pass share it.
- `lib/dashboard/proposed-agenda.jsx` — Wait for the Dashboard's calendar events (null while loading) before the first generation, so a load no longer plans the same day twice.
- `lib/dashboard/work-queue/jobs/prepare-day-ranking.js` — Log the duration of each preparation phase (task read, project read, ranking).
- `lib/dashboard/dream-task.jsx` — `hasLlmConfig` is now a boolean; it previously held the API key itself and was written to the Debug Console.
- Tests: `test/json-utility.test.js` (new), `test/proposed-agenda-archive.test.js`, `test/proposed-agenda-llm-generator.test.js`, `test/proposed-agenda-calendar-refresh.test.js`.
- `build/compiled.js` — Rebuilt.

**Task:** Remedies for a ~49 s Proposed Agenda load traced from Debug Console logs.
**Validation:** Full Jest suite, production build with host-boundary check, and production plugin smoke test pass. No commits created.

---

## 2026-10-09 — Draw cited tasks in project reasons instead of raw UUIDs

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/plan-wizard/substantiation-task-references.js` (created) — Splits a reason into text and cited task segments (bracketed, parenthesized, listed, or bare UUIDs), drops citations of tasks that are not kept, strips citations for plain-text uses, and shortens task text to a three-word chip label.
- `lib/hooks/use-cited-tasks.js` (created) — Reads each cited task once with `app.getTask`, mapping a deleted, dismissed, or unreadable task to null.
- `lib/dashboard/plan-wizard/project-card.jsx` — `ProjectReason` and `CitedTaskChip` render each citation as a chip (live dot for open, check for finished, placeholder while reading) with the full task text in a tooltip; the memo comparison considers only the card's own cited tasks.
- `lib/dashboard/plan-wizard/projects-step.jsx`, `lib/dashboard/plan-wizard/plan-wizard.jsx` — Pass `app` down and look up the tasks every project reason cites.
- `lib/dashboard/plan-wizard/project-focus-window-fields.js` — The focus window tooltip's "Why this project" strips task UUIDs.
- `lib/dashboard/styles/plan-wizard.scss` — Task chip styles.
- `test/substantiation-task-references.test.js` (created) — Segmenting, stripping, dropped citations, and chip labels.

**Task:** Project rationales showed raw task UUIDs; show the cited task instead, as a non-clickable chip with its first words and the full text on hover.
**Prompt summary:** "render each task UUID with a stylized appearance that indicates this is a still-active task... show the first three words or so of the task, and show the full task text on hover"

---

## 2026-10-08 — Stop showing the Ample Agent Pro upsell to users who have Agent Pro

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/providers/ai-provider-settings.js` — `findAmpleAgentProNote` refreshes the notes list and searches again after a miss, remembers a found note per app interface, shares concurrent lookups, and ignores results without a uuid. New `isAmpleAgentProInstalled` and `recordAmpleAgentProResponded` let a successful callPlugin response count as installed.
- `lib/providers/fetch-ai-provider.js` — `agentProPrompt` records that Agent Pro responded.
- `lib/dashboard/dream-task.jsx`, `lib/dashboard/proposed-agenda.jsx` — Agent Pro availability starts unknown; the upsell shows only once Agent Pro is confirmed absent, a pending check renders the loading state, and a keyless failure with Agent Pro installed shows an error with a retry.
- `lib/dream-task-service.js`, `lib/dashboard/proposed-agenda-service.js`, `lib/quarterly-plan-service.js` — Use `isAmpleAgentProInstalled` for the no-provider check.
- `test/ample-agent-pro-note.test.js`, `test/dream-task-retry.test.js` — Refresh-and-retry, cached and shared lookups, the failure envelope, responded-means-installed, and a Goal Coach widget test where Agent Pro is installed but does not answer.

**Task:** A Founder-tier user saw the Agent Pro upsell in Proposed Agenda and Goal Coach because any keyless LLM failure rendered the upsell, and the Agent Pro lookup could miss before the notes list synced.
**Prompt summary:** "What changes can we make to prevent the user's issue?" / "Those seem reasonable"

---

## 2026-10-08 — Reuse unchanged Jev ratings, overlap Goal Coach's setup reads, hold maintenance for a waiting preparation, and escape backticks in JSON notes

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/suggestion-task-rank.js` — `candidateRatingKey` digests one candidate's question; ranked candidates carry `ratingKey`. `rankDayTasks` takes `knownRatings`, and `_rankWithJev` asks Jev only about candidates without a known rating, keeping listed order between equal ratings. `_questionsFor` builds questions for a subset beside the full state.
- `lib/dashboard/day-ranking-store.js` — Each stored rating keeps its `ratingKey`.
- `lib/dashboard/ranked-task-suggestions.js` — `prepareDayRanking` reads the day's rankings once, alongside the candidate groups and the ranker, and passes the day's Jev ratings to `rankDayTasks` through `_knownJevRatings`. `_storedDayRanking` takes the rankings already read.
- `lib/dream-task-service.js` — `_findDreamTaskNoteHandle` and `_createDreamTaskNote` split note lookup from creation; when the day's note is new or the refresh is forced, every task is read while the note is created, and a new note's content is not read back.
- `lib/dashboard/work-queue/prepared-day-ranking.js` — The awaiter demands its job as foreground work from before submission until the wait ends, so maintenance is not admitted while the submission's queue-note write waits.
- `lib/dashboard/project-collection-steps.js` — `reconciledTaskSnapshot` reconciles each shared task read once per app and domain.
- `lib/dashboard/work-queue/dashboard-json-note.js` — `jsonNoteMarkdown` writes backticks as `\u0060`; `_parsedJsonBlock` reads the block through `jsonFenceContent` (merged with the 2026-10-10 fence fix, replacing a retry up to the last fence), and marks unparseable JSON with `unreadableJson`, `noteHandle`, and `schemaVersion`.
- `lib/plan-wizard/stack-rank/dictionary-term-evidence-store.js` — `_readEvidenceNote` reads an unparseable evidence note as empty so the next save replaces it, unless it names a newer schema.
- `test/day-ranking-store.test.js`, `test/day-preparation.test.js`, `test/dashboard-task-snapshot.test.js`, `test/dictionary-term-evidence.test.js` — Partial Jev re-rating, maintenance held during submission, one snapshot reconcile per shared read, and fenced passages in evidence notes.

**Task:** Cut the remaining first-open latency: re-rank only changed candidates, overlap setup reads, keep maintenance from running ahead of a waiting preparation, avoid re-reconciling the task snapshot per project, and fix the evidence note whose JSON was cut short by a quoted code fence.
**Prompt summary:** "Let's proceed on the 'not done yet' items: less brittle stored-ranking keys, faster project maintenance, running the setup steps in parallel, and the truncated-JSON error"

---

## 2026-10-08 — Serve Goal Coach from the stored day ranking before waiting on the queue

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/day-ranking-store.js` — `readDay` returns every ranking stored for a day, newest first.
- `lib/dashboard/ranked-task-suggestions.js` — `prepareDayRanking` takes `storedOnly`: it answers from the current revision, or else from the day's newest ranking of any revision limited to still-listed candidates ("storedEarlier"), and never asks a provider. Rankings carry `current`. `dreamSuggestionsFromProjects` passes `storedOnly` through and declines an earlier ranking that cannot fill every card.
- `lib/dream-task-service.js` — `_rankedDreamSuggestions` tries the store before awaiting the queue's preparation, and only prepares and ranks when nothing stored fills the cards.
- `lib/dashboard/dream-task.jsx` — `hasLlmConfig` is a boolean, so the provider API key is no longer written to the debug log.
- `test/day-ranking-store.test.js` — Store-only answers: nothing stored, current, earlier revision, and Goal Coach's fill requirement.

**Task:** Let Goal Coach show substantiated suggestions within seconds of opening the Dashboard, rather than waiting ~13s for the queue to re-rank after overnight task changes.
**Prompt summary:** "explain what we can change to ensure that our past work to precalculate what tasks will make good recommendations for each date can be used to expeditiously produce substantiated agenda recommendations within 5 seconds"

---

## 2026-10-07 — Load the quarterly planning video only on play

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/quarterly-plan-entry.jsx` — `PlanEntryVideo` shows a thumbnail with a play button and mounts the YouTube iframe (with autoplay) only after it is pressed.
- `lib/quarterly-plan-service.js` — Entry state carries `videoThumbnailUrl`.
- `lib/dashboard/styles/quarterly-plan-entry.scss` — Play button and icon styles.
- `test/quarterly-plan-entry-splash.test.js` — No iframe before play; autoplay embed after.

**Task:** Stop the dashboard from opening YouTube in Safari on a fresh launch of the native app, caused by the ready splash's YouTube iframe loading at render.
**Prompt summary:** "Opening dashboard on a fresh app launch now jumps me out to youtube in safari... There's a video in the quarterly planning section"

---

## 2026-10-07 — Pair accent text with the host action background

**Model:** Grok 4.7
**Files modified:**
- `lib/dashboard/styles/theme-light.scss`, `lib/dashboard/styles/theme-dark.scss`, `lib/dashboard/styles/theme-tokens.scss` — `--dashboard-color-background-accent` is `--color-background-action-high-contrast`. `--dashboard-color-text-on-accent` is `--color-text-button`, the text those themes put on that fill. The muted tone is a mix of that text.
- Plan wizard, plan entry, note peek, provider key, calendar, planning, note editor, mood, day sketch, layout popup, and config popup styles — Fills that carry on-accent text use the background-accent token.
- `lib/dashboard/victory-value.jsx`, `lib/util/browser-dev-app.js` — The same pair for the bar value and the dev prompt's primary button.

**Task:** Choose the host text color that stays legible on `--color-background-action-high-contrast`, and name that fill as the background counterpart of on-accent text.
**Prompt summary:** "give dashboard-color-text-on-accent a clear background counterpart... confirm, if we use color-background-action-high-contrast, which text color would be consistently legible"

---

## 2026-10-07 — Pair on-accent text with the fill it actually sits on

**Model:** Grok 4.7
**Files modified:**
- `lib/dashboard/styles/theme-light.scss`, `lib/dashboard/styles/theme-dark.scss` — `--dashboard-color-text-on-accent` is black or white taken from `--color-background-action-high-contrast`, the same way header text is. It no longer names `--color-text-button`. Dark mode does not override it.
- `lib/dashboard/styles/theme-tokens.scss` — `contrasting-color` mixin for fills that are not that action color.
- `lib/dashboard/styles/plan-wizard.scss` — Pressed emphasis labels use `--color-background-primary` on the high-contrast-text fill. Completion, pace, and quarter-window labels contrast with their own fills.
- `lib/dashboard/styles/task-domains.scss`, `lib/dashboard/styles/calendar.scss` — Labels on a navy fill use the page background.
- `lib/dashboard/styles/provider-key-gate.scss` — The pale hover fill uses high-contrast text.
- `lib/dashboard/styles/proposed-agenda.scss`, `lib/dashboard/styles/proposed-agenda-popover.scss`, `lib/dashboard/styles/note-peek.scss` — Link-colored and status-colored fills choose their own ink.
- `lib/dashboard/styles/quarterly-plan-entry.scss` — The video caption stays white on its fixed dark frame.

**Task:** Decide which host theme colors can label each `text-on-accent` use, from the background behind that use.
**Prompt summary:** "evaluate existing uses of dashboard-color-text-on-accent ... which of the incoming themes colors can be used"

---

## 2026-10-07 — Serve a reconciled Proposed Agenda without a cold-start pass, and keep every Jev rating

**Model:** Claude Opus 5.5 (1M context)
**Files modified:**
- `lib/dashboard/proposed-agenda-service.js` — `_cachedAgendaWithReserveReplacements` fills each stale cached suggestion from the day's stored reserves, in the slot it held. The fresh schedule (relevant tasks, plan context, day ranking, rationale call) runs only when the reserves cannot fill every slot. `onProvisionalAgenda` publishes the standing cached suggestions before the day waits on a fresh schedule. `generateProposedAgenda` shares one in-flight generation among identical requests (`_sharedGenerationKey`). `_placeIntoOpenHours` accepts preferred starts and a placement cap. `_cachedAgendaPayload` factors out the cached payload.
- `lib/dashboard/proposed-agenda-range.js`, `lib/dashboard/proposed-agenda-llm-generator.js` — `onProvisionalDay` shows those suggestions in the widget in place of the loading state. `_applyMergedGeneration` factors out the state update.
- `lib/plan-wizard/stack-rank/task-rating-cache.js`, `project-ranking-progress.js` — `similarityScoresAfterRanking({ isComplete })`: a paused, cancelled, or partly failed ranking keeps every rating. A completed one prunes low uncited scores, including when the cited tasks are unknown, while leaving untouched scores alone.
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — Saves a cancelled turn's ratings. Marks paused and partly failed rankings with `unfinishedRankingAt`.
- `lib/dashboard/quarter-project.js`, `lib/dashboard/quarter-project-serialization.js` — `unfinishedRankingAt` field, `recordUnfinishedRanking`, cleared by `markRanked`.
- `lib/dashboard/work-queue/jobs/reconcile-projects.js` — Compaction skips a project with an unfinished ranking.
- `lib/plan-wizard/stack-rank/README.md` — Document rating retention.
- `test/proposed-agenda-archive.test.js`, `test/project-maintenance-jobs.test.js`, `test/project-maintenance-state.test.js`, `test/project-task-evidence.test.js` — Reserve replacement, provisional publishing, shared generation, every-rating pauses, cancelled turns, compaction skip, and retention rules.
- `build/compiled.js` — Rebuilt.

**Task:** A reload after one cached agenda suggestion went stale took ~30s to show anything, and interrupted Jev rankings re-rated hundreds of tasks. Make cached agendas reconcile from reserves, show cached suggestions early, avoid duplicate generations, and make every Jev pass persist its ratings.
**Validation:** All 1297 Jest tests, the production build, and the eight host smoke tests pass. No commits created.

---

## 2026-10-07 — Restructure the project task store's existing tasks, similarity hash, and suggestion log

**Model:** Claude Opus 5.5 (1M context)
**Files created:**
- `lib/dashboard/project-task-evidence.js` — `TASK_LINK_REASONS`, their note labels, and `isSuggestableTaskRecord`: a direct link (primary note, project link, project name) always qualifies a task for suggestion; otherwise a similarity below 6 rules it out, assigned tasks included.
- `test/project-task-evidence.test.js` — Eligibility, link reasons, candidate filtering, association merging, failed-ranking fallback, hash retention, and suggestion-log parsing and append planning.

**Files modified:**
- `lib/dashboard/quarter-project-serialization.js` — Split Existing tasks into "eligible for suggestion" and "not suggested (similarity below 6)" lists. Each line carries `similarity N; <link reason>` and is read back from either list or the legacy one. The payload drops `relatedTasks` (assigned tasks persist as list lines) and `taskSuggestions` (read from the h3 log). The similarity hash is written one `checksum:uuid score` entry per line, and the legacy JSON line is still read. The suggestion log moves to the end of the section. "Suggested tasks" is renamed "Generated task ideas".
- `lib/dashboard/project-suggestion-log.js` — `suggestionLogFromSection` and `suggestionLogAppends` (heading-scoped append planning).
- `lib/dashboard/project-task-store.js`, `lib/dashboard/quarter-project-repository.js` — `appendSuggestionLog`: `recordShownTasks` rewrites only the h3 headings it touches. It falls back to a whole-section write when the project has no log heading or the heading also appears under another project.
- `lib/dashboard/quarter-project.js` — `taskLinkReason`; `matchesTask` builds on it.
- `lib/dashboard/project-collection-steps.js`, `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — Matched records carry `linkedBy`. A refresh that cannot rank keeps the hash's open tasks instead of emptying the Existing list.
- `lib/dashboard/quarter-project-task-candidates.js` — Day candidates skip tasks the store lists as not suggested.
- `lib/plan-wizard/stack-rank/task-rating-cache.js`, `project-ranking-progress.js`, `cited-task-records.js`, `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — A ranking gets every cited task UUID (`citedTaskUuidsForProject`) and keeps low scores only for cited tasks. It keeps the old behavior when the Vision Guide is unavailable.
- `lib/dashboard/work-queue/jobs/generate-project-ideas.js` — Generator-attributed tasks are marked assigned.
- `lib/plan-wizard/stack-rank/README.md` — Document the hash, existing-task lists, and suggestion log.
- `test/project-task-store.test.js`, `test/quarter-project-repository.test.js`, `test/quarter-project.test.js` — Updated and new round-trip, legacy-format, and heading-scoped-write coverage.
- `build/compiled.js` — Rebuilt.

**Task:** Make the Project Tasks note show which existing tasks can be suggested with their similarity, stop persisting rejected similarity scores, make the hash merge-friendly, and use the h3 log in place of the `taskSuggestions` payload array.
**Validation:** All 1291 Jest tests, the production build, and the eight host smoke tests pass. No commits created.

---

## 2026-10-07 — Refill open hours on cached proposed agendas

**Model:** Claude Opus 5.5 (1M context)
**Files modified:**
- `lib/dashboard/proposed-agenda-service.js` — `_reconcileCachedAgenda` now ends with `_agendaWithOpenHoursFilled`, which places the day's reserves (and unused picks of a schedule generated during the reconcile) into hours left open by calendar-accepted or obligation-dropped suggestions. When no pending suggestion remains and an hour is still open, it generates a fresh schedule and places that schedule's picks. Each placement is first checked against its live task. The replacement branch moved into `_cachedAgendaWithReplacements`, and both branches now share one store and one return.
- `lib/dashboard/suggestion-task-slots.js` — Add `firstOpenSuggestionStart`.
- `test/proposed-agenda-archive.test.js` — Cover regeneration once every cached suggestion was accepted, refilling from stored reserves without generating again, and skipping a completed reserve.
- `test/proposed-agenda-decision-prompt.test.js` — Drop the single-LLM-call assertion from the outside-approval test, since that day now regenerates to fill its open hours.

**Task:** Oct 8 offered no calendar suggestions because its cached agenda held one suggestion, the user accepted it, and nothing refilled the vacated hours.
**Validation:** All 1278 Jest tests, the production build, and the eight host smoke tests pass. No commits created.

---

## 2026-10-06 — Describe queue records directly in JSDoc

**Model:** GPT-6 (Codex)
**Files modified/deleted:**
- `lib/dashboard/work-queue/dashboard-work-note-types.d.ts` — Remove the unnecessary TypeScript declaration file.
- `lib/dashboard/work-queue/dashboard-work-note.js` — Remove pseudo-import type aliases; document the 22 serialized queue-record fields locally in `//` JSDoc and describe each helper's record arrays, normalized/raw snapshot roles, options, and return shapes directly.
- `lib/dashboard/work-queue/dashboard-work-job.js` — Remove the declaration-file reference and describe the serialized return value directly.
- `build/compiled.js` — Rebuild and verify the host boundary.

**Task:** Document the records managed by the work queue using the project's JSDoc convention, without adding TypeScript.
**Validation:** All 22 serialized record fields are documented locally. All 30 focused queue tests, the production build, and all eight host smoke tests pass. Queue execution and serialization are unchanged. No commits created.

---

## 2026-10-06 — Specify queue storage argument and return contracts

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-work-note-types.d.ts` — Declare all persisted job fields, JSON value/preservation rules, normalized versus stored record collections, decoded legacy/bucketed note states, note handles, bucket payloads, write/render options, heading ranges, and the required Amplenote note API subset.
- `lib/dashboard/work-queue/dashboard-work-note.js` — Replace generic objects and wildcard record annotations with named contracts for every argument and return value, especially the four different snapshot roles passed to `_mergedBucketRecords`.
- `lib/dashboard/work-queue/dashboard-work-job.js` — Document `toRecord()` with the same complete persisted record contract.
- `build/compiled.js` — Rebuild the workspace plugin and verify the host boundary.

**Task:** Make the new queue storage methods' argument shapes explicit for maintenance.
**Validation:** Declaration syntax parses and its 22 persisted fields match `DashboardWorkJob.toRecord()`. All 30 focused queue tests pass. Production build and host smoke checks pass. This change adds documentation/declarations only; queue runtime behavior is unchanged. No commits created.

---

## 2026-10-06 — Classic palette fallback for hosts without getStyleProperties

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/plugin.js` — `readHostTheme` feature-detects `app.context.getStyleProperties` and falls back to the bundled classic palette for the host's mode (or both palettes under `prefers-color-scheme` when no mode is given) instead of failing `renderEmbed` and the `getDashboardTheme` bridge.
- `esbuild.js` — Add a `classic-theme-styles` virtual module compiled at build time from the dev classic theme snapshots.
- `dev/dev-theme-api.js` — Accept an optional Sass output style so the bundled copy is compressed.
- `lib-imports-plugin.js`, `jest.config.js`, `test/stubs/classic-theme-styles.js` (created) — Resolve the new virtual module in esbuild and Jest.
- `test/host-theme.test.js`, `test/production-plugin.test.js` — Cover the fallback for explicit and absent modes, the refresh bridge, and the shipped bundle.
- `build/compiled.js` — Rebuild.

**Task:** Mobile showed "Dashboard failed to load: e.context.getStyleProperties is not a function". One mobile release dropped the method, and older clients predate it.
**Validation:** `npm run build` passes the host boundary guard; the full suite passes 147 suites / 1,275 tests, including all 8 production bundle smoke tests. Not yet verified on a device. No commits created.

---

## 2026-10-06 — Bucket durable queue writes to reduce cross-client merge conflicts

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-work-note.js` — Add schema-2 queue serialization with sixteen stable hash buckets, multiline JSON, heading-scoped writes, fresh bucket delta merges, same-job conflict detection, conservative pruning, and legacy reads/migration with preserved annotations and Rich Footnotes.
- `lib/dashboard/work-queue/dashboard-work-repository.js` — Route durable persistence through the bucketed note adapter without changing job schemas or transition APIs.
- `test/dashboard-work-buckets.test.js` — Exercise independent concurrent clients, fresh same-bucket additions, same-job conflicts, pruning races, partial batch retries, checked write failures, legacy/future-record preservation, minimal records with implicit defaults, deterministic ordering across locales, malformed layouts, and large section-written queues.
- `test/dashboard-work-note-migration.test.js` — Preserve original prose and multiline Rich Footnotes outside the legacy JSON through migration and later bucket replacements.
- `test/dashboard-work-repository.test.js`, `test/work-queue-test-notes.js` — Read the unified bucket payload in assertions and apply test replacements by heading against current shared content.
- `doc/plan-dashboard-work-queue.md` — Document the observed merge issue, bucket layout, migration and rollback boundary, verification, and remaining production check.
- `build/compiled.js` — Rebuild and verify the production host dependency boundary.

**Task:** Reduce recurring Dashboard Work Queue merge conflicts using 10–20 independently replaceable sections and multiline job definitions.
**Validation:** Full offline regression passes 143 suites / 1,263 tests (four suites / nine credential-gated tests skipped). Production build and all seven host smoke tests pass. The browser/file-backed harness migrates a legacy queue into sixteen valid sections. Cross-bucket writes preserve concurrent claims; fresh same-bucket additions survive; stale same-job transitions reject; partial batches retry. The production plugin was not installed or deployed, and no commits were created. Same-bucket races after the final read remain best-effort because the note API has no compare-and-swap.

---

## 2026-10-06 — Phase 10 browser acceptance and realistic notebook simulation

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `dev/dev-app.js`, `dev/dev-task-api.js`, `lib/util/browser-dev-app.js` — Discover file-backed domain notes; persist task edits, completion, and reopening; merge fixture overrides without duplicate identities; retain domain search ordering and group filtering.
- `dev/dev-server.js` — Support isolated notebook/settings/mood paths and alternate ports/output; enable acceptance instrumentation and local artifact exports only when explicitly requested; bind acceptance listeners to loopback.
- `dev/acceptance-build-plugin.js`, `dev/acceptance-metrics.js` — Add acceptance-only feature switches, React rendering measurements, browser long tasks and fetch timings, load-gate and provider-permit measurements, sanitized queue snapshots, transient-failure and slow-provider controls, and a foreground admission probe.
- `dev/seed-acceptance-notebook.js`, `dev/summarize-acceptance.js` — Generate 90 deterministic markdown notes and 720 persisted tasks; summarize restored-baseline comparison visits without confusing rendering duration with commit-phase execution time.
- `test/dev-notebook-persistence.test.js` — Verify domain discovery, stored task completion/content edits/reopening, and fixture identity overrides across independent app instances.
- `artifacts/phase-10/`, `doc/plan-dashboard-work-queue.md` — Retain browser evidence, the verified inspector download, recovered durable outcomes, comparison summaries, reproduction instructions, and remaining acceptance gaps.
- `build/compiled.js` — Regenerate the production plugin and verify the host boundary.

**Task:** Undertake Phase 10 acceptance testing using a realistic, reproducible development notebook.
**Validation:** Desktop and 390 × 844 Chromium feature-switch checks, scrolling, Builder overlay, layout save, missing-observer fallback, foreground permit admission during maintenance, transient retry, real expired-claim recovery, and copy/download export checks pass. Median first usable load is 743 ms enabled versus 955 ms disabled on desktop, and 698 ms versus 753 ms at mobile size, with two restored-baseline visits per setting. Full offline regression passes 141 suites / 1,251 tests (four suites / nine credential-gated tests skipped); production build and seven host smoke tests pass. Full Phase 10 sign-off remains pending for native mobile performance, attribution of a 349 ms long task, commit-phase execution profiling, and token usage. Existing localhost:3000 data and feature defaults remain unchanged. No commits created.

---

## 2026-10-06 — Remove legacy project maintenance loops

**Model:** GPT-6 (Codex)
**Files created/modified/deleted:**
- `lib/hooks/use-project-task-collection.js`, `lib/dashboard/project-task-collection.js`, `lib/dashboard/project-refresh-schedule.js`, `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Remove the old collector, idle timers, refresh cycle, and independent Builder workers.
- `lib/dashboard/dashboard.jsx`, `lib/hooks/use-project-task-ranking.js`, `lib/dashboard/work-queue/dashboard-work-features.js` — Remove legacy adapters; disabling durable work now pauses maintenance while mounting remains independent.
- `lib/dashboard/project-refresh-policy.js`, `lib/dashboard/work-queue/quarter-project-work-planner.js` — Preserve the shared 72-hour staleness policy outside the deleted scheduler.
- `lib/dashboard/work-queue/jobs/reconcile-projects.js` — Preserve score compaction through serialized repository writes, retaining cited scores, similar tasks, timestamps, and retired status; skip pruning without guide data.
- `lib/dashboard/project-collection-steps.js`, `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — Remove the collector-only idea wrapper and result envelope; retain shared task associations and completion evidence.
- `lib/hooks/use-project-maintenance-queue.js`, `lib/dashboard/plan-wizard/plan-wizard.jsx`, `lib/dashboard/project-candidate-tasks.js`, `lib/dashboard/quarter-project.js`, `lib/dashboard/work-queue/jobs/discover-dictionary-terms.js`, `lib/dashboard/work-queue/jobs/generate-project-ideas.js`, `lib/plan-wizard/stack-rank/cited-task-records.js` — Update behavior comments for queue-owned maintenance.
- `test/project-maintenance-disabled.test.js` — Verify disabled Dashboard and Builder maintenance with scheduled mounting independently enabled and disabled.
- `test/project-maintenance-state.test.js` — Cover task edits and failed watermarks, completion history and reopening, idea refinement, cited evidence, and compaction through queue handlers.
- `test/project-maintenance-jobs.test.js`, `test/project-maintenance-test-app.js` — Replace comparisons against the removed collector with stored-output assertions and share the job-driving fixture.
- `test/project-task-store.test.js`, `test/stack-rank.test.js`, `test/dashboard-work-activation.test.js` — Remove obsolete orchestration tests while retaining policy, serialization, ranker, and cache coverage; update activation comments.
- `lib/plan-wizard/stack-rank/README.md`, `doc/plan-dashboard-work-queue.md` — Document the current queue pipeline, cleanup, disabled-mode semantics, rollback targets, and pending browser acceptance.
- `build/compiled.js` — Regenerate the production plugin.

**Task:** Complete the next Phase 10 cleanup after the committed Builder scope migration.
**Validation:** Full offline regression passed 140 suites / 1,248 tests (4 suites / 9 credential-gated tests skipped). `npm run build` and all 7 production host smoke tests passed. Browser bootstrap failed before connection with `codex/sandbox-state-meta: missing field sandboxPolicy`; browser/mobile acceptance remains pending. No commits created.

---

## 2026-10-06 — Queue Plan Builder rankings across quarters

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/hooks/use-project-task-ranking.js` — Retain Builder's selected quarter on the shared scheduler, recover and submit durable foreground reconciliation without the legacy delay, and keep scoped score notifications. Isolate the old pass behind durable-disabled mode.
- `lib/dashboard/work-queue/dashboard-work-scheduler.js` — Admit explicitly retained consumer scopes through the existing budget, release abandoned scopes, and invalidate registrations when the primary scope changes.
- `lib/dashboard/work-queue/durable-work-runner.js` — Qualify scheduler jobs, claims, and retries by scope; skip duplicate recovery admissions and protect reopened claims from late cancelled attempts.
- `lib/dashboard/work-queue/prepared-day-ranking.js` — Match the captured scope and qualified scheduler key while awaiting daily preparation.
- `lib/dashboard/work-queue/dashboard-work-features.js` — Describe queued Builder work for any selected quarter.
- `test/dashboard-work-scopes.test.js` — New regression coverage for shared provider limits, identical scoped job keys, follow-ups, claims, cancellation/recovery, and independent retries.
- `test/project-maintenance-queue-hooks.test.js` — Cover other-quarter submissions, provider-idle revisions, quarter/domain changes, scoped reloads, and unmount during recovery.
- `test/day-preparation.test.js` — Verify another scope's matching daily job cannot resolve the wait.
- `doc/plan-dashboard-work-queue.md` — Record the migration, verification, and remaining cleanup boundary.
- `build/compiled.js` — Regenerate the production plugin.

**Task:** Complete the next Phase 10 migration needed to retire legacy project maintenance loops.
**Validation:** Full offline regression passed 138 suites / 1,262 tests (4 suites / 9 credential-gated tests skipped), followed by focused lifecycle checks and the production host smoke suite. `npm run build` passed. Browser/mobile acceptance remains pending.

---

## 2026-10-06 — Align proposed agenda rationales with calendar explanations

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/proposed-agenda.jsx` — Use the calendar explanation formatter for the agenda's desktop rationale, hover tooltip, and expanded mobile rationale. Show the project first, then the completion benefit, followed by the preferred weekday when applicable.

**Task:** Replace raw ranking reasons such as "The user picked this..." with the same project and benefit explanation shown in the calendar.

---

## 2026-10-06 — Keep calendar suggestions clear of long tasks and calendar events

**Model:** claude-opus-5-5
**Files created/modified:**
- `lib/dashboard/proposed-agenda-obligations.js` — `_taskDurationMinutes` reads a scheduled task's length from its `startAt`→`endAt` span (falling back to a numeric `duration`), so tasks longer than 30 minutes occupy their whole span.
- `lib/dashboard/proposed-agenda-suggest-action.js` — fetches external calendar events once per pass (`_externalCalendarEventsForDays`) and includes them in each day's obligations.
- `test/proposed-agenda-date-range.test.js` — tests that suggestions avoid a three-hour scheduled task and an external calendar event.

---

## 2026-10-06 — Publish calendar suggestions before their benefit rationale is written

**Model:** claude-opus-5-5
**Files created/modified:**
- `lib/dashboard/proposed-agenda-service.js` — `generateProposedAgenda` takes `deferBenefitRationales`: a fresh agenda returns once its tasks are placed, carrying a `benefitRationales` promise that asks the provider for benefit sentences and stores the agenda when they arrive (`_explainedAndStoredAgenda`, `_storeFreshAgenda`); `_generateFreshSchedule` can hand back an unexplained schedule with `explainedSchedule`.
- `lib/dashboard/proposed-agenda-range.js` — passes `deferBenefitRationales` through and logs each day's generation time.
- `lib/dashboard/proposed-agenda-suggest-action.js` — publishes each day with a "Generating detailed rationale…" placeholder, republishes the day when its benefits arrive (`_completeDayRationale`, `_activitiesWithReceivedBenefits`, `_suggestionsFromDayEntries`), and returns after every rationale settles.
- `lib/dashboard/calendar-suggestion-explanation.js` — `PENDING_RATIONALE_TEXT` and a `rationalePending` option on `calendarSuggestionExplanation`.
- `lib/dashboard/proposed-agenda-archive.js` — archive writes queue behind one another (`_serializedArchiveWrite`), since a deferred store can now overlap the next day's generation.
- `test/calendar-suggestion-explanation.test.js`, `test/proposed-agenda-date-range.test.js` — placeholder test; publish count reflects two publishes per day.

**Task:** Calendar days took ~8s each waiting on the benefit-rationale LLM call after Jev had already placed the tasks.
**Prompt summary:** "Calendar takes several seconds to load each date, even though it should be using Jev... use app.context.setScheduledTasks in order to preliminarily return the chosen tasks... prior to receiving them the rationale can be 'Generating detailed rationale'"

---

## 2026-10-06 — Tidy the calendar suggestion pass

**Model:** claude-opus-5-5
**Files created/modified:**
- `lib/dashboard/proposed-agenda-suggest-action.js` — file header describes the action; `suggestScheduledTasksFromDashboard` is cut to 30 lines by extracting `_calendarSuggestionsForDay`, `_logPassOutcome`, `_recordPlannedDays`, and `_suggestionPassOptions`; `_activitiesAfterRejections` takes its arguments alphabetically.
- `lib/dashboard/suggestion-staleness.js` — removes try/catch around setSetting, filterNotes, getTask, and getNoteTasks, keeping only the one around parsing the stored setting.
- `lib/dashboard/proposed-agenda-range.js`, `lib/dashboard/proposed-agenda-service.js` — `_unclaimedRecords` and `_scheduleWithoutExcludedSuggestions` take their arguments alphabetically.
- `lib/dashboard/suggestion-task-slots.js`, `lib/dashboard/suggestion-task-rank.js`, `lib/dashboard/proposed-agenda-service.js`, `lib/dashboard/proposed-agenda-archive.js` — `emphasizedWeekday` is copied without a `|| null` fallback.

**Task:** Review follow-ups to the previous entry.
**Prompt summary:** "Does _activityFromRanked really benefit from the added complexity of || null?... describe the purpose of the file... newly added function arguments are alphabetized... suggestScheduledTasksFromDashboard to be 30 lines or less... remove any try...catch statements that do not have a known failure origin"

---

## 2026-10-06 — Calendar suggestions drop acted-on tasks, never repeat across days, and cite daily emphasis

**Model:** claude-opus-5-5
**Files created/modified:**
- `lib/dashboard/suggestion-staleness.js` (new) — reviews pending suggestions against the user's tasks: a completed, dismissed, or deleted task is stale, and an idea whose note now holds a task with its wording was accepted from the calendar. Records each calendar pass in a plugin setting so a pass for the same days within three hours checks only suggestions from notes changed since. Defines `suggestionIdentityKey`.
- `lib/constants/settings.js` — `CALENDAR_SUGGESTIONS_GENERATED` setting key.
- `lib/dashboard/proposed-agenda-service.js` — cached reconciliation replaces stale suggestions and ones an earlier day claimed, records calendar-accepted ideas as accepted, and confines its checks to changed notes when given them; fresh schedules leave out claimed suggestions.
- `lib/dashboard/proposed-agenda-range.js` — the range keeps one claimed-suggestion queue so a later day never offers or reserves what an earlier day holds.
- `lib/dashboard/proposed-agenda-suggest-action.js` — computes changed notes before the pass, claims refilled reserves, and records the pass afterward.
- `lib/dashboard/ranked-task-suggestions.js` — the agenda drops claimed candidates after ranking, so the stored ranking is still reused.
- `lib/dashboard/day-project-candidates.js`, `lib/dashboard/suggestion-task-rank.js`, `lib/dashboard/suggestion-task-slots.js`, `lib/dashboard/project-agenda-suggestions.js`, `lib/dashboard/proposed-agenda-archive.js` — carry `emphasizedWeekday` from a project whose chosen weekdays include the day through ranking, slotting, and storage. Record version 4.
- `lib/dashboard/calendar-suggestion-explanation.js` — the rationale ends by naming the day of emphasis.
- Tests: `test/suggestion-staleness.test.js` (new), plus additions to the archive, date-range, explanation, day-ranking-store, and ranked-task-suggestions suites; `test/proposed-agenda-widget-range.test.js` now proposes a distinct task per day.

**Task:** Stop re-offering a calendar suggestion the user already ratified and completed, keep a multi-day pass from offering the same idea on several days, and mention a project's daily emphasis in the suggestion's rationale.
**Prompt summary:** "After leaving calendar and returning, when I click the suggest button, the completed task is again provided as a suggestion... filter notes that have changed since that previous time... For multi-day task suggestions, we need to work from a queue of ideas... When the task is related to a Project that had a daily emphasis chosen, ensure that the daily emphasis is mentioned in the rationale string."

---

## 2026-10-06 — Calendar suggestion tooltips name the project and the benefit

**Model:** grok-4.7
**Files created/modified:**
- `lib/dashboard/calendar-suggestion-explanation.js` (new) — asks for a one- or two-sentence answer to "Why am I better off after completing this task?" and formats the calendar tooltip as a project line plus that answer.
- `lib/dashboard/proposed-agenda-service.js` — the schedule prompt requests that benefit wording, and a fresh agenda attaches the benefit before it is stored.
- `lib/dashboard/proposed-agenda-suggest-action.js` — the explanation delivered to Amplenote uses the project line and the benefit.
- `lib/dashboard/proposed-agenda-archive.js` — stored suggestions and reserves keep the project name and benefit. Record version 3 so agendas cached before this regenerate.
- `lib/dashboard/suggestion-task-rank.js`, `lib/dashboard/suggestion-task-slots.js`, `lib/dashboard/project-agenda-suggestions.js` — the project name travels with a ranked suggestion, and a project the model left out is flagged for a benefit sentence without replacing the agenda's pace reason.

**Task:** Preface each calendar suggestion's rationale with the project it serves, and phrase that rationale as a one- or two-sentence answer to why the user is better off after completing the task.
**Prompt summary:** "When delivering calendar suggestions to the plugin app, let's preface the rationale with a line indicating which project is serviced by the suggestion, when available. Let's also request that the rationale is phrased as a response to the question 'Why am I better off after completing this task?' In one, or at most two, sentences."

---

## 2026-10-06 — One-line Proposed Agenda rationale with hover tooltip

**Model:** claude-opus-5-5
**Files modified:**
- `lib/dashboard/proposed-agenda.jsx` — new `useReasonTooltip` hook attaches a tippy tooltip (500ms show delay, plain-text content) holding the full rationale to the desktop reason line; it only shows when the line is truncated.
- `lib/dashboard/styles/proposed-agenda.scss` — `.proposed-agenda-reason--desktop` clamps to one line with an ellipsis.

**Task:** Limit each proposed task's rationale to one line and show the full rationale in a tooltip after a 500ms hover.
**Prompt summary:** "Let's update the \"Rationale\" explanation for each Proposed Agenda tasks so that it is limited to one line only. If the user hovers on it for 500ms, then let's show the full rationale in a tooltip"

---

## 2026-10-06 — Spell out parent-suffix class names in stylesheets

**Model:** grok-4.7
**Files modified:** `lib/dashboard/styles/config-popup.scss`, `lib/dashboard/styles/dashboard-layout-popup.scss`,
`lib/dashboard/styles/dashboard-settings-popup.scss`, `lib/dashboard/styles/dashboard.scss`,
`lib/dashboard/styles/day-sketch.scss`, `lib/dashboard/styles/debug-console.scss`,
`lib/dashboard/styles/dream-task.scss`, `lib/dashboard/styles/graveyard.scss`,
`lib/dashboard/styles/layout-picker.scss`, `lib/dashboard/styles/mood.scss`,
`lib/dashboard/styles/no-config-upsell.scss`, `lib/dashboard/styles/note-editor.scss`,
`lib/dashboard/styles/peak-hours.scss`, `lib/dashboard/styles/plan-wizard.scss`,
`lib/dashboard/styles/planning.scss`, `lib/dashboard/styles/provider-key-gate.scss`,
`lib/dashboard/styles/quarterly-plan-entry.scss`, `lib/dashboard/styles/task-domains.scss`.

**Task:** Replace Sass parent-suffix selectors (`&--`, `&-`, and `&__`) with the full class name. A modifier that
used to be nested only so `&` could borrow the parent name is now a sibling rule whose selector is written out, so
the compiled selector is unchanged. `&:hover`, `&.another-class`, and a trailing `&` are unchanged.
**Prompt summary:** "Let's remove all CSS that uses the &-convention in favor of explicitly writing out each class name"

---

## 2026-10-06 — Proposed Agenda overview row at width 2 or greater

**Model:** grok-4.7
**Files created/modified:**
- `lib/dashboard/styles/proposed-agenda.scss` (modified) — `.proposed-agenda-overview` stacks the date and priority in one cell and, from two cells wide upward, lays them out in a vertically centered row with `justify-content: space-between`. The space under the header matches the space above the divider, and the day arrows and priority pill share one height. The divider under that band moves from `.proposed-agenda-controls` onto the overview so it spans both groups.

**Task:** Lay out the elements inside the proposed agenda overview in a row with center vertical alignment when the widget width is 2 or greater.
**Prompt summary:** "Let's revise the \"proposed-agenda-overview\" style definition such that the elements within it are laid out in a row with center vertical alignment when width is 2 or greater"

---

## 2026-10-05 — Regenerate proposed agendas cached by older generation logic

**Model:** claude-opus-5-5
**Files modified:** `lib/dashboard/proposed-agenda-archive.js`, `lib/dashboard/proposed-agenda-suggest-action.js`,
`test/proposed-agenda-archive.test.js`, `build/compiled.js` (regenerated).

**Task:** Calendar "Suggest" still returned nothing after new-task ideas gained a destination noteUuid, because every
day was a cache hit on a record stored before that fix: all of its entries were noteless ideas, so all were dropped.
Stored records now carry `recordVersion` (`PROPOSED_AGENDA_RECORD_VERSION`, now 2). A record with a different or missing
version is a cache miss, and the fresh generation replaces it. A version is used instead of treating noteless entries as
stale, because invented travel activities can legitimately be stored without a note and would regenerate on every load.
The "no suggestions produced" log now reports planned-day and dropped-noteless counts instead of the misleading
"No plannable days in range".
**Prompt summary:** "Which log line(s) should be expanded to ascertain what changes are needed..." then "Yes, those
changes sound sensible" (cache invalidation + clearer no-suggestions log).

---

## 2026-10-05 — Fill widget header bars with the host action color

**Model:** claude-opus-5-5
**Files modified:** `lib/dashboard/styles/theme-light.scss`, `lib/dashboard/styles/theme-tokens.scss`,
`lib/dashboard/styles/dashboard.scss`, `lib/dashboard/styles/widget.scss`, `lib/dashboard/styles/agenda.scss`,
`lib/dashboard/styles/debug-console.scss`, `lib/dashboard/styles/note-peek.scss`, `build/compiled.js` (regenerated).

**Task:** Use `--color-background-action-high-contrast` as the widget header bar background. A survey of all 24
ample-web themes found `--color-text-button` (the theme's own pairing) falls below 4.5:1 in Classic, Minimal, Pine,
Retro and Sunburst Light, so header text is derived with CSS relative color syntax: pure black or white, split at CIELAB
L* 65.1 where their APCA contrast is equal. The WCAG 2 crossover (L* 49.4) was tried first and rejected because it put
black text on Classic's mid-tone blue, which APCA (and the user) rate as less legible than white. `--color-text-button` remains the fallback where relative
color is unsupported. Header controls with transparent backgrounds (title, subtitle, configure and header-action links,
icon button, agenda pagination, debug console buttons, note-peek title links, focus ring) now use the header text color.
**Prompt summary:** "use color-background-action-high-contrast as the background color for the components ... find
what text color can complement that background color with confident legibility" (scoped to the header bar by the user).

---

## 2026-10-05 — Simplify host theme retrieval

**Model:** GPT-6
**Files modified:** `lib/plugin.js`, `test/host-theme.test.js`, `test/plugin.test.js`,
`test/production-plugin.test.js`, `build/compiled.js` (regenerated).

**Task:** Call the guaranteed context theme API directly. Remove method-existence and return-type checks and local
error swallowing; retain existing render and bridge error handling. Update test host mocks and failure expectations.

---

## 2026-10-05 — Use copied Amplenote classic themes in development

**Model:** GPT-6
**Files created/modified:** `dev/themes/_theme-classic-dark.scss`, `dev/themes/_theme-classic-light.scss`,
`dev/themes/_classic-palette.scss`, `dev/dev-theme-api.js`, `dev/dev-server.js`, `lib/util/browser-dev-app.js`,
`lib/dashboard/host-theme.js`, `lib/dashboard/dashboard-load.jsx`, `test/dev-theme-api.test.js`, `test/host-theme.test.js`,
`build/compiled.js` (regenerated).

**Task:** Copy classic theme mixins and their named palette dependencies from ample-mobile into this project.
Compile local snapshots through a development CSS endpoint, expose getStyles and the host-compatible context API,
and apply the active browser palette on startup and preference changes. Verify resolved colors and RGB variables.

---

## 2026-10-05 — Match Dashboard colors to the Amplenote host theme

**Model:** GPT-6
**Files created/modified:** `lib/plugin.js`, `lib/embed-html.js`, `lib/dashboard/host-theme.js`,
`lib/hooks/use-theme-revision.js`, `lib/dashboard/dashboard-load.jsx`, `lib/dashboard/mood.jsx`,
`lib/dashboard/peak-hours.jsx`, `lib/dashboard/victory-value.jsx`, `lib/dashboard/styles/dashboard.scss`,
`lib/dashboard/styles/widget.scss`, `lib/dashboard/styles/theme-light.scss`, `lib/dashboard/styles/theme-dark.scss`,
`lib/dashboard/styles/config-popup.scss`, `lib/dashboard/styles/day-sketch.scss`, `test/host-theme.test.js`,
`build/compiled.js` (regenerated).

**Task:** Inject host CSS before rendering, alias semantic Dashboard tokens with fallback colors, honor the host mode,
refresh on focus and visibility restoration, and repaint canvas charts when theme colors change. Preserve distinct
priority and category palettes and update popup and notebook surfaces. Add theme integration regressions.

---

## 2026-10-05 — Include current Important tasks in calendar suggestion ranking

**Model:** GPT-6
**Files modified:** `lib/dashboard/quarter-project-task-candidates.js`, `lib/dashboard/suggestion-task-rank.js`,
`test/ranked-task-suggestions.test.js`

**Task:** Join current project-matching tasks with stored associations, retain Important candidates before the
per-project limit, and pass `[User deemed "Important"]` as strong relevance evidence to both rankers. Use current
text and omit completed, dismissed, or already scheduled candidates. Added a candidate-to-calendar regression.

---

## 2026-10-05 — Give every calendar task idea a destination note

**Model:** claude-opus-5-5[1m]
**Files created/modified:**
- `lib/dashboard/task-destination-notes.js` (created — `recentTaskDestinationNotes` reads task-bearing notes updated in
  the last 90 days with one `filterNotes({ group: "taskLists" }, "updated")` call, scoped to the Task Domain, leaving out
  Dashboard-tagged and starter notes, newest first, capped at 60)
- `lib/dashboard/project-task-ideas.js` — the idea prompt lists those notes as `[uuid] name` (the project's own note
  first) and asks each idea for a `noteUuid`; a note the prompt did not offer falls back to the project's primary note
- `lib/dashboard/project-idea-records.js` — idea records store `noteUuid`
- `lib/dashboard/project-collection-steps.js`, `lib/dashboard/project-task-collection.js`,
  `lib/dashboard/work-queue/jobs/generate-project-ideas.js`, `lib/dashboard/work-queue/jobs/project-job-inputs.js` —
  thread the note list into idea generation; queued jobs share one read per domain for two minutes, like task reads
- `lib/dashboard/quarter-project-task-candidates.js` — an idea candidate's note is the idea's own, else the project's
- `lib/dashboard/proposed-agenda-suggest-action.js` — `calendarSuggestionFromActivity` sends new tasks as
  `{ content, noteUUID }` and withholds (and logs) a new task with no note, since Amplenote requires one
- `test/task-destination-notes.test.js` (created), `test/project-idea-records.test.js`,
  `test/proposed-agenda-date-range.test.js` — note selection, the prompt's note list and fallback, and the suggestion shape
- `build/compiled.js` (rebuilt)

**Prompt:** "any task idea that is being proposed needs to be accompanied by a noteUUID ... the prompt for task ideas will
need a list of note names and uuids for the user's notes that have been updated in the last 90 days and have tasks (or
insert better refined criteria here, as long as they don't add an extra generative llm call)"

---

## 2026-10-05 — Log which working-day hours Suggest treats as open

**Model:** Grok 4.7
**Files created/modified:**
- `lib/dashboard/suggestion-task-slots.js` — `suggestionHourAvailability` lists open hours from 09:00–18:00, the obligations that close an hour (including the half-hour buffer and an assumed duration), and placed suggestions that sit on a closed hour
- `lib/dashboard/proposed-agenda-suggest-action.js` — log `[proposed-agenda-suggest] suggestion hours` for each day, including cache hits
- `test/ranked-task-suggestions.test.js` — hours closed by the current time, and hours closed by an event plus its buffer

**Prompt:** "Perhaps it is possible that the suggester is incorrectly interpreting what times of day are open and available for a task suggestion? Not sure if our existing console log reveals what times of day were deemed available, but it should"

---

## 2026-10-05 — Hand-off diagnostics for calendar "Suggest" producing no visible suggestions

**Model:** claude-opus-5-5 (1M context)
**Files created/modified:**
- `lib/dashboard/proposed-agenda-suggest-action.js` — `_requestDiagnostics` (readable window, schedulable task shape, runtime timezone), `_suggestionDiagnostics` (per-suggestion flags: taskUUID not in `schedulableTasks`, outside window, in past, ms-scale, non-positive duration, missing explanation); log per-day offered/dismissed counts and failed days, the `setScheduledTasks` response, and its absence
- `lib/plugin.js` — log the count returned to the host
- `build/compiled.js` — regenerated

**Prompt:** "Clicking 'Suggest' button on calendar does not produce any suggestions in spite of 7 Projects and numerous applicable tasks. Ensure that we have sufficient logging to better diagnose how this could occur"

---

## 2026-10-04 — Monthly intensity meter and starred monthly focus project in Quarterly Planning

**Model:** claude-opus-5-5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/month-focus-projects.js` (created) — parse a month's Focus bullet into projects, grade the month Focused / Ambitious / Aggressive by project count, and rewrite the bullet so one project carries the ⭐
- `lib/plan-wizard/quarterly-plan-markdown.js` — `MONTH_FOCUS_STAR`, `isStarredSegment`, `segmentWithoutStar`; `lineWithBuilderSegments` keeps a starred builder project starred across re-publication
- `lib/quarterly-plan-service.js` — `starMonthFocusProject` saves the star into the plan note and returns the month section as saved
- `lib/dashboard/month-focus-plan.jsx` (created) — `MonthIntensityMeter` and `MonthFocusPlan` (monthly focus callout, project rows with Builder badge and star toggle, remaining section markdown)
- `lib/dashboard/planning.jsx` — render the meter above the month tabs and the starrable project list in the month area
- `lib/dashboard/styles/planning.scss` — meter, callout, and project row styles
- `test/month-focus-projects.test.js`, `test/planning-month-focus.test.js` (created); `test/quarterly-plan-entry-splash.test.js` — mock the new service export
- `build/compiled.js` — regenerated

**Prompt:** "refactor presentation of Quarterly Planning such that it indicates the aggressiveness of the monthly plan, based on how many Projects are scheduled for the current month… allow the user to star the Project that should be the monthly focus, and have that reflected in the appropriate section of the Quarterly Plan note"

**Implementation choice:** Projects are the semicolon-separated segments of the month's `- Focus:` bullet (where Plan Builder writes them). Thresholds: ≤2 Focused, 3–4 Ambitious, 5+ Aggressive, over a 10-segment meter.

---

## 2026-10-04 — Copy all or recent Debug Console entries

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/debug-console.jsx` — add Copy all and Copy recent actions, timestamped clipboard text, empty-state disabling, and success/failure feedback
- `lib/dashboard/styles/debug-console.scss` — allow header actions to wrap and style clipboard feedback and disabled buttons
- `lib/util/log.js` — export a shared 2,000-entry retention limit used by both the log buffer and console
- `test/debug-console.test.js` — verify complete and latest-500 exports, retention across remounts, formatting, Clear, and clipboard rejection
- `build/compiled.js` — regenerate the production bundle from the current workspace

**Prompt:** "Update Debug Console so that in addition to the 'Debug' 'Queue' and 'Clear' buttons are a 'Copy all' and 'Copy recent' buttons that place the contents of the Debug Console into copy buffer, either all of them or the most recent 500"

**Implementation choice:** Raise the existing 200-entry rolling limit to 2,000 so the latest-500 action is useful while keeping memory bounded. Clipboard exports preserve the displayed timestamp and message formatting, including existing oversized-message truncation.

**Validation:** 12 focused console/queue tests and 7 production bundle smoke tests passed; production build and whitespace validation passed.

---

## 2026-10-04 — Halve compiled.js by gzipping the embed payloads and dropping dev-only client code

**Model:** claude-opus-5-5 (1M context)
**Files created/modified:**
- `payload-compression.js` (created) — gzip + base64 encoding of the embed payloads, wrapped onto 1,000-character lines
- `esbuild.js` — encode the client bundle and stylesheet with `gzipToBase64Lines` before exposing them as virtual modules
- `lib/embed-html.js` — carry both payloads in `type="text/plain"` elements and add a loader that inflates them with `DecompressionStream`, installs the stylesheet, then runs the bundle; shows a visible message when the API is missing
- `lib/dashboard/dashboard-load.jsx` — gate the dev branch on `process.env.NODE_ENV` directly so esbuild drops `browser-dev-app` and `dev-sample-notes` (~21 KB) from production
- `test/payload-compression.test.js` (created), `test/production-plugin.test.js`, `test/stubs/client-bundle.js`, `test/stubs/css-content.js` — round-trip the encoding and inflate the shipped payloads
- `build/compiled.js` — regenerated production bundle

**Prompt:** "Can the compiled.js file be compressed further without losing fidelity when pasted into a CodeMirror element" → "Proceed"

**Result:** compiled.js went from 1,476,967 to 712,952 bytes, and its longest line from 1.29 MB to 21 KB. The inflated payloads are byte-identical to esbuild's output.

**Validation:** Full Jest suite passed (134 suites / 1,213 tests). Headless Chrome loaded the rendered embed, installed the 246 KB stylesheet, and mounted React with no errors; with `DecompressionStream` removed, it showed the fallback message and reported the error.

---

## 2026-10-04 — Preserve precise timeline ranges and split title/bar space 35/65

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/styles/plan-wizard.scss` — allocate 35% of usable row width to project titles and 65% to date tracks, keeping month headings aligned
- `lib/dashboard/plan-wizard/quarter-name-step-fields.js`, `quarter-name-step.jsx` — save and restore inclusive `focusStartOn`/`focusEndOn` dates, detect within-month edits, retain legacy month-only ranges, and clear dates when removing a range
- `lib/plan-wizard/action-prospect.js`, `plan-models.js` — validate paired chronological calendar dates and identify invalid fields in errors
- `lib/plan-wizard/quarterly-plan-publication.js`, `quarterly-plan-merge.js` — carry the selected range into a Focus window bullet in the quarterly plan note
- `test/plan-wizard-models.test.js`, `test/plan-wizard-quarter-name.test.js`, `test/plan-wizard-ui.test.js` — validate dates, detect edits retaining the same month buckets, and exercise dragging, saving, reopening, publication, and removal through real persistence
- `build/compiled.js` — regenerated production bundle

**Prompt:** "Split it 35% for text, 65% for bars" and persist selected ranges at week precision, with discretion over storing dates or week numbers.

**Implementation choice:** Store the exact inclusive calendar dates already represented by each bar. This retains week-level choices and precise drag positions without introducing ambiguous month/week numbering or snapping changes. Continue saving `focusMonths` for existing placement consumers.

**Validation:** Production build passed; 10 suites / 221 tests passed, including the production bundle smoke tests. Browser verification remained unavailable because the browser execution tool rejected sandbox metadata (`sandboxPolicy` missing).

---

## 2026-10-04 — Give timeline project titles half the available row width

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/styles/plan-wizard.scss` — replace the fixed title-width cap with equal title and timeline columns; align all three month headings with the track
- `build/compiled.js` — regenerated production bundle

**Prompt:** "Adjust the bars to consume cumulatively half the screen, so there is more room for the Project Title."

**Validation:** Production build and all 6 production bundle smoke tests passed. Browser verification was unavailable because the browser execution tool rejected the sandbox metadata (`sandboxPolicy` missing).

---

## 2026-10-04 — Limit the Roughly when timeline to projects with a cadence

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/dashboard/plan-wizard/quarter-name-step-fields.js` — require a chosen cadence when drafting timeline rows, preserving completed and declined project exclusions
- `lib/dashboard/plan-wizard/quarter-name-step.jsx` — explain that an incomplete project needs a cadence before it appears on the timeline
- `test/plan-wizard-quarter-name.test.js` — cover all cadence options and exclude unpaced, completed, and declined projects
- `test/plan-wizard-ui.test.js` — cover the unpaced empty state and choose a cadence before exercising timeline interactions
- `build/compiled.js` — regenerated production bundle

**Prompt:** "The 'Roughly when' page shows a plan for every project shown in the Project list. It should only show the projects that have a cadence chosen (without being marked complete)."

**Validation:** 100 targeted helper and wizard UI tests passed; production build and all 6 production bundle smoke tests passed.

---

## 2026-10-04 — Plan Builder writes the quarterly plan note from the projects page onward

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/hooks/use-plan-wizard.js` — `publishStoredPlan` and `isPublishing`; every plan note publication now runs through one queue so concurrent first publications cannot each create a note
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — publish the plan note whenever the user leaves the projects page or any later page (except Back from projects to intents), holding navigation behind "Saving…" until it finishes
- `lib/util/browser-dev-app.js`, `dev/dev-server.js` — a name query in the browser dev app also returns on-disk note files with that exact title, so the plan note is found rather than created again on each publication
- `test/plan-wizard-plan-note-publication.test.js` — new: note created on Next after only card decisions, none on Back to intents, one note kept up to date on later pages
- `test/browser-dev-app-prompt.test.js` — name query reaches the dev server's note files
- `build/compiled.js` — regenerated production bundle

**Prompt:** "By the time the user has clicked 'Next' on their list of projects, we should write the Quarterly Plan note (including its dev environment file on disk), and should write to that note for each of the next steps as well"

**Validation:** 132 suites / 1,200 tests passed; production build and 6 host smoke tests passed. The new publication tests fail against the previous wizard.

---

## 2026-10-04 — Quarter cards show a begun plan as Continue Plan

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/hooks/use-quarter-plan-progress.js` — new hook looking up saved Plan Builder answers and plan notes for each visible, unended quarter without a loaded note, once per reload generation
- `lib/dashboard/planning.jsx` — quarter cards with saved answers but no plan note read "✏️ Continue Plan" with the planned styling; the splash decision and discovered-note overlay read the hook's results in place of the single-quarter lookup
- `test/planning-plan-begun.test.js` — per-quarter lookup mock; Continue Plan and lookup-order expectations
- `build/compiled.js` — regenerated production bundle

**Prompt:** "I have clicked Q4 2026 and chosen a handful of projects and set a handful of dates, but the component still shows 'Create Plan' as the link, when it should show there is already a plan configured"

**Validation:** 131 suites / 1,196 tests passed; production build and 6 host smoke tests passed; verified in the dev dashboard that Q4 2026 reads Continue Plan.

---

## 2026-10-04 — Work queue phase 10 activation isolation and acceptance audit

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/hooks/use-dashboard-work-queue.js` — create durable work independently of scheduled widget mounting and observer support; dispose the optional coordinator safely
- `lib/dashboard/work-queue/dashboard-work-features.js` — select queued maintenance independently of the mounting feature
- `lib/dashboard/work-queue/dashboard-queue-inspector-model.js`, `dashboard-queue-inspector-sections.jsx`, and `dashboard-queue-inspector.jsx` — report actual mounting and durable runtime availability
- `test/dashboard-work-activation.test.js` — eight activation combinations, load gate, concurrent foreground/background provider work, and replacement/disposal regression coverage
- `test/dashboard-queue-inspector.test.js` — verify maintenance-only feature reporting
- `doc/plan-dashboard-work-queue.md` — recorded-history audit, automated acceptance results, rollback baseline, and remaining browser/mobile and cleanup requirements
- `build/compiled.js` — regenerated production bundle

**Prompt:** "Let's proceed to phase 10 of doc/plan-dashboard-work-queue.md"

**Validation:** 127 offline suites / 1,187 tests passed; 9 credential-gated live-provider tests skipped. Production build
and all 6 host smoke tests passed. Browser automation could not connect because its tool rejected the sandbox metadata;
no browser/mobile latency claim is made. Existing defaults and still-used fallback loops are retained.

---

## 2026-10-04 — Project task store and project progress notes created archived

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/project-task-store.js` — `openProjectTaskStore` creates the "Project Tasks Q… …" note archived
- `lib/dashboard/project-progress-service.js` — `writeProjectProgress` creates the "Project Builder Q… … Progress" note archived
- `test/project-task-store.test.js` — an absent store is created archived
- `test/project-progress.test.js` — first generation creates the progress note archived

**Prompt:** "We currently create two notes that should not be visible to the user, and possibly should not exist: \"Project Tasks QX YYYY [Task domain]\" and \"Project Builder QX YYYY Progress\". Unclear if the latter needs to exist, but if so it should be archived"

---

## 2026-10-04 — Proposed Agenda keeps suggestions off already-scheduled times

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/suggestion-task-slots.js` — new `activitiesClearOfObligations` moves suggestions that overlap an obligation to the next free hour (or drops them); shared `_clockFromMinutes`
- `lib/dashboard/proposed-agenda-service.js` — `_reconcileCachedAgenda` re-checks a cached agenda's pending suggestions (and stale-slot replacements) against the day's current obligations and stores the moved times; new `_pendingActivitiesClearOfObligations`
- `lib/dashboard/proposed-agenda-obligations.js` — `requestTodayObligations` ignores an Agenda broadcast for a different day than the one being planned and derives that day directly
- `test/ranked-task-suggestions.test.js` — relocation and drop cases
- `test/proposed-agenda-archive.test.js` — cached suggestion moves off an event added after generation
- `test/proposed-agenda-obligations.test.js` (created) — broadcast accepted for the planned day, bypassed for another day

**Prompt:** "When there are existing events or scheduled tasks, then Proposed Agenda should not suggest a task at the time that has something already scheduled. Currently suggested tasks do not regard existing Agenda schedule"

---

## 2026-10-04 — Work queue phase 10: generative permit held free for foreground work

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-work-policy.js` — `RESOURCE_LIMITS.generative` raised to 2; new `MAINTENANCE_RESOURCE_LIMITS` caps maintenance at one generative permit
- `lib/dashboard/work-queue/dashboard-resource-budget.js` — `maintenanceLimits` option and `_maintenanceLimit`; `tryAcquire` holds maintenance to it at all times; `snapshot` reports `maintenanceLimit`
- `lib/dashboard/work-queue/dashboard-queue-inspector-sections.jsx` — Resources table shows a capped maintenance count as "0 of 1"
- `test/dashboard-resource-budget.test.js` — maintenance cap without foreground demand; default reserves a foreground generative permit
- `test/dashboard-work-scheduler.test.js` — two single-permit lifecycle tests pin `generative: 1`

**Prompt:** "We are up to phase 10 of @doc/plan-dashboard-work-queue.md, here is the queue log, has a couple jobs of longer than 20s" / "Proceed with proposed fix"

---

## 2026-10-04 — Dream Task Reseed generates a new batch

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dream-task-service.js` — `analyzeDreamTasks` takes `forceRefresh`: it skips the cached-note return, excludes the note's cards from the new batch, and carries only preserved cards into the result
- `lib/dashboard/dream-task-internals.js` — `fetchDreamTaskSuggestions` forwards `forceRefresh`
- `lib/dashboard/dream-task.jsx` — Reseed passes `forceRefresh: true`
- `test/dream-task-reseed.test.js` — cached note served without force; forced refresh replaces unpreserved cards

**Prompt:** "Clicking "Reseed" link in dream-task-service.js does not change the tasks shown"

---

## 2026-10-04 — Phase 9b: background day preparation and cold-cache promotion through the work queue

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/jobs/prepare-day-ranking.js` — `dayRankingRequest` (one key per domain and day), `dayRankingSurfaces` (Dream Task on the current day, the agenda on later days and on the current day until it moves on); the job asks each planning surface's question, the agenda's from `agendaRankingProjects`, and reports per-surface outcomes and revisions
- `lib/dashboard/work-queue/day-preparation-trigger.js` (created) — `DayPreparationTrigger` prepares the day once the visit's project jobs have finished and gone quiet, again only after candidates change or the days do; `dayPreparationDateKeys`
- `lib/dashboard/work-queue/prepared-day-ranking.js` (created) — `preparedDayRankingAwaiter`: a cold widget submits the day's preparation as foreground data and waits, bounded, for that job's outcome
- `lib/dashboard/work-queue/dashboard-work-scheduler.js` — `holds(key)`
- `lib/hooks/use-project-maintenance-queue.js` — Submits the day's preparation through the trigger
- `lib/dashboard/proposed-agenda-service.js` — `agendaRankingProjects`; `rankingPreparer` option run before a fresh schedule ranks the day
- `lib/dashboard/proposed-agenda-range.js`, `proposed-agenda-llm-generator.js`, `proposed-agenda.jsx` — Pass the widget's `rankingPreparer` through
- `lib/dream-task-service.js`, `lib/dashboard/dream-task-internals.js`, `lib/dashboard/dream-task.jsx` — `rankingPreparer` before a generation that excludes nothing
- `test/day-preparation.test.js` (created) — Surfaces and request keys, one request when Dream Task's and the agenda's questions agree, later and past days, trigger quiet period and staleness, awaiter outcomes and fallbacks, foreground preparation before the load settles reused by the widget
- `test/prepared-day-ranking-consumers.test.js` (created) — Dream Task and the agenda call the preparer on a cold generation; an excluding Dream Task generation does not
- `test/project-maintenance-queue-hooks.test.js` — The Dashboard submits the day's preparation once project jobs are quiet
- `test/day-ranking-store.test.js` — Job result shape
- `doc/plan-dashboard-work-queue.md` — "As built" notes for 9b

**Task:** Activate background preparation of the shared day ranking and route cold Dream Task and agenda rankings through the work queue

---

## 2026-10-04 — Phase 9a: shared day ranking store, preparation without exposure

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/day-ranking-store.js` (created) — `DayRankingStore` keeps each domain's rankings by day and revision in an archived JSON note, as candidate ID and ranker rating pairs; bounded per day, days, and candidates; past days dropped; a newer schema's note never overwritten
- `lib/dashboard/work-queue/jobs/prepare-day-ranking.js` (created) — `prepareDayRanking` job: builds Dream Task's candidates, reuses a current stored ranking or ranks through provider permits and stores it; retires without candidates, waits for configuration without a ranker
- `lib/dashboard/suggestion-task-rank.js` — `dayRankingRevision` (ranker-visible state without recency), `rankedTasksFromRatings`, `rankerRating` on ranked candidates, `providerDispatch`/`scorerEm`/`signal` options for `rankDayTasks`
- `lib/dashboard/ranked-task-suggestions.js` — `prepareDayRanking` with reported outcomes; Dream Task and agenda facades reuse stored rankings; the agenda facade no longer records exposure
- `lib/dashboard/proposed-agenda-service.js` — Records exposure for the ranked activities it presents, and only the replacements when reconciling; replacements keep their project
- `lib/dashboard/work-queue/dashboard-work-handlers.js` — Registers the day ranking handler
- `test/day-ranking-store.test.js` (created) — Revision stability, bounded store and newer-schema protection, reuse across hours and surfaces without a provider request, no exposure on preparation, invalidation by changed candidates, job outcomes
- `test/project-maintenance-jobs.test.js` — Registry includes the new job type
- `doc/plan-dashboard-work-queue.md` — "As built" notes for 9a

**Task:** Persist one shared ranking per day and question so Dream Task, the agenda, and Calendar reuse it, and separate preparing a ranking from recording that a suggestion was shown

---

## 2026-10-04 — Phase 8b: idea actionability ratings and mixed task/idea recommendation candidates

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/project-task-idea-ratings.js` (created) — Actionability and relevance score questions per idea, `ideaRatingPrompt` for the fast model, `ratingFromScoreAnswer` scale adapter, `ideasAwaitingRating` (text change voids a rating; unanswered retried after 72 hours), `ideaRatingsRevision`, `ratedIdeaRecords`, `ideaRecommendable` thresholds
- `lib/dashboard/work-queue/jobs/rate-project-ideas.js` (created) — `rateProjectIdeas` job: Jev or generative rating through provider permits, ratings written without restamping generation, `ideaRatings` refresh success and applied revision, configuration wait without a rater
- `lib/dashboard/quarter-project-task-candidates.js` (created) — `projectTaskCandidates` with `task:`/`idea:` candidate IDs, recommendable ideas beside open tasks, `suggestionCandidateId`
- `lib/dashboard/quarter-project.js` — `taskCandidates`, `decideIdeas`, idea-aware `recordShownTasks`
- `lib/dashboard/project-idea-records.js` — `decidedIdeaRecords` for idempotent acceptance and dismissal
- `lib/dashboard/project-suggestion-log.js` — Idea exposure entries and `minutesSinceIdeaRecommended`
- `lib/dashboard/quarter-project-repository.js` — `decideIdeas`; shown ideas in `recordShownTasks`
- `lib/dashboard/quarter-project-refresh-state.js` — `ideaRatings` refresh operation
- `lib/dashboard/work-queue/quarter-project-work-planner.js`, `jobs/project-job-requests.js`, `jobs/generate-project-ideas.js`, `dashboard-work-handlers.js` — Rating requests planned alone or as an ideas follow-up; rating outcomes count toward coverage; handler registered
- `lib/plan-wizard/stack-rank/generative-task-scores.js` — `promptBuilder` option for other rating prompts
- `lib/dashboard/day-project-candidates.js`, `suggestion-task-rank.js`, `suggestion-task-slots.js`, `ranked-task-suggestions.js` — Candidate identity through grouping, Jev/generative ranking (`rankedCandidateIds`, idea handicap, idea rationale), slotting, reserves, shown log; `existingTaskForAcceptedIdea`, `recordSuggestedIdeaDecisions`
- `lib/dream-task-service.js`, `lib/dashboard/dream-task-internals.js`, `lib/dashboard/dream-task.jsx` — Idea identity in the daily note and reserves; click, schedule, complete accept and remove dismisses an idea, reusing a task the idea already became
- `lib/dashboard/proposed-agenda-archive.js`, `proposed-agenda-service.js`, `proposed-agenda-llm-generator.js`, `proposed-agenda-suggest-action.js` — Idea identity in agenda records and reserves; scheduling accepts an idea (reusing its task), dismissal dismisses it; Calendar refill by candidate ID
- `test/project-task-idea-ratings.test.js` (created) — Rating questions and scale, awaiting/eligibility rules, rating job, mixed candidates, ranking handicap, slotting, decisions, exposure, Dream Task and agenda acceptance retries
- `test/quarter-project-work-planner.test.js`, `test/ranked-task-suggestions.test.js`, `test/project-maintenance-jobs.test.js` — Rating in the planned sequence, candidate IDs in ranking, registry
- `doc/plan-dashboard-work-queue.md` — "As built" notes for 8b

**Task:** Rate generated ideas for actionability independently of similarity, and let rated ideas compete with existing tasks through daily ranking, reserves, exposure, acceptance, and dismissal

---

## 2026-10-04 — Phase 8a: idea records, completion text, linked intents, and idea generation context

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/project-idea-records.js` (created) — Idea records with stable `ideaId`, project, source revision, superseded idea, and open/accepted/dismissed status; text-only ideas normalize to open ones with IDs derived from project and comparison key; `mergedIdeaRecords`, `ideasAcceptedByTasks`, bounded decided history
- `lib/dashboard/quarter-project.js` — `linkedGoalUuids` field; ideas normalized on construction and `setSuggestedTasks`; `observedCompletionRecord` keeps completion text and note
- `lib/dashboard/quarter-project-serialization.js` — Persists `linkedGoalUuids`; store lists only open ideas and completions by their text
- `lib/dashboard/project-collection-steps.js` — Ideas that became tasks are marked accepted rather than dropped; merge via idea records with source revision; `projectIntentTexts`; completions keep text
- `lib/dashboard/project-task-ideas.js` — Prompt leads with linked intents and lists completed work (counting what it leaves out), open, accepted, and turned-down ideas; restated completions and decided ideas are dropped
- `lib/dashboard/quarter-project-refresh-state.js` — Ideas input revision includes linked intents only when a project has some; `linkedGoalUuids` is an output field
- `lib/dashboard/project-progress-model.js`, `project-task-collection.js`, `project-task-store.js`, `work-queue/jobs/generate-project-ideas.js` — Carry linked intents from the guide into generation; the agenda prompt reads only open ideas
- `test/project-idea-records.test.js` (created) — Legacy normalization, store round trip, merge and supersession, bounded history, acceptance, prompt context, intent lookup, revision stability, completion text
- `doc/plan-dashboard-work-queue.md` — "As built" notes for 8a

**Task:** Give generated ideas durable identities and decisions, and generate them from intent, project, completion, and idea-history context

---

## 2026-10-04 — Phase 7c: refine plugin-owned dictionary definitions from their evidence, and schedule it

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/plan-wizard/stack-rank/dictionary-term-refinement.js` (created) — Refinement prompt over numbered passages; `acceptedTermRefinement` accepts only a cited rewrite on strong or partial evidence that says something new; `committedTermDefinition` writes through the note writer after rechecking that the term exists, still ends in `[builder]`, and still has the definition the refinement read
- `lib/plan-wizard/stack-rank/dictionary-term-schedule.js` (created) — `dueTermEvidence`/`dueTermEvidenceRequests` pick at most two plugin-owned terms per visit (never collected, then changed task mentions after a day, then the seven-day cooldown, most mentioned first); `termRefinementDue`; `termProgressRows`/`readTermProgress` for the inspector
- `lib/dashboard/work-queue/jobs/refine-dictionary-term.js` (created) — `refineDictionaryTerm` job keyed by year and term with the evidence's source digest as its revision; records the outcome and releases the passages; retires to retry when the definition changed mid-request; configuration failure without a provider
- `lib/plan-wizard/stack-rank/dictionary-term-evidence-store.js` — Keeps a term's refinement across collections; `recordedTermRefinement`
- `lib/dashboard/work-queue/jobs/collect-term-evidence.js` — Saves the task-mention digest, retires for a user-owned term, and requests a refinement for new evidence
- `lib/dashboard/work-queue/jobs/project-job-requests.js` — `termRefinementRequest`; evidence requests carry a request-time revision and mention digest
- `lib/dashboard/work-queue/jobs/reconcile-projects.js`, `dashboard-work-handlers.js`, `dashboard-work-features.js` — Reconciliation appends the due term collections; handler registered; `DICTIONARY_REFINEMENT_ENABLED` switch
- `lib/plan-wizard/stack-rank/build-project-task-context.js` — Discovery's dictionary write is serialized through the note writer and merged into a fresh read
- `lib/plan-wizard/stack-rank/dictionary-term-discovery.js` — `termPattern`, shared by `textContainsTerm`
- `lib/hooks/use-dashboard-queue-diagnostics.js`, `lib/hooks/use-dashboard-work-queue.js`, `lib/dashboard/work-queue/dashboard-queue-durable-sections.jsx`, `dashboard-queue-inspector.jsx` — Inspector "Dictionary terms" section with each term's evidence, refinement, and next step
- `test/dictionary-term-refinement.test.js` (created), `test/dictionary-term-evidence.test.js`, `test/project-maintenance-test-app.js`, `test/project-maintenance-jobs.test.js`, `test/quarter-project-work-planner.test.js` — Acceptance rules, commit and ownership, once-per-evidence, failures, scheduling, progress rows; shared notebook mock
- `doc/plan-dashboard-work-queue.md` — "As built" notes for 7c

**Task:** Refine plugin-owned dictionary definitions from notebook evidence on a bounded, cooldown-governed schedule

---

## 2026-10-04 — Phase 7b: collect each dictionary term's evidence from the notebook

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/plan-wizard/stack-rank/dictionary-term-evidence.js` (created) — `collectTermEvidence`: quoted search with unquoted fallback, at most eight notes read, plugin-tagged notes excluded, passages cut where the term is a whole word with their heading and resolved Rich Footnotes, uncited footnotes naming the term as passages of their own, copies kept once, passages spread across notes, bounded sizes, and named empty outcomes
- `lib/plan-wizard/stack-rank/dictionary-term-evidence-store.js` (created) — Archived "User terms dictionary {year} evidence" JSON note holding one record per term; the oldest records give up their passages first when the note outgrows its budget
- `lib/dashboard/work-queue/jobs/collect-term-evidence.js` (created) — `collectTermEvidence` job: retires when the dictionary no longer defines the term, otherwise collects under one read permit and saves the record
- `lib/dashboard/work-queue/jobs/project-job-requests.js` — `COLLECT_TERM_EVIDENCE_JOB_TYPE` and `termEvidenceRequest`, keyed by year and term
- `lib/dashboard/work-queue/dashboard-work-handlers.js` — Registers the handler
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — Rewrapped an import over 150 characters
- `test/dictionary-term-evidence.test.js` (created), `test/project-maintenance-jobs.test.js` — Passage cutting, footnotes, selection, bounds, fallback, the job, the store budget, and the registry
- `doc/plan-dashboard-work-queue.md` — "As built" notes for 7b

**Task:** Gather the notebook passages a later refinement will reason over for each dictionary term, without a provider call

---

## 2026-10-04 — Phase 7a: changed dictionary definitions re-rate only the tasks that name them

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/plan-wizard/stack-rank/dictionary-term-revisions.js` (created) — Archived "User terms dictionary {year} revisions" JSON note recording each definition's digest and change sequence; baseline on first record; `termsChangedSince`, `termChangedTaskRecords`, `storedDictionaryTermRevisions`
- `lib/plan-wizard/stack-rank/user-terms-dictionary.js` — `readUserTermsDictionary`, a read that never creates or seeds the note
- `lib/plan-wizard/stack-rank/build-project-task-context.js` — `unexaminedDictionaryProjects` reads through it
- `lib/plan-wizard/stack-rank/task-rating-cache.js`, `project-ranking-progress.js`, `stack-rank-project-tasks.js` — `rescoredTaskRecords` are pooled and rated again despite a stored rating; the ranker exposes the dictionary it read
- `lib/dashboard/quarter-project-refresh-state.js`, `quarter-project.js`, `project-collection-steps.js` — The similarity success records an optional `dictionaryPosition`, kept when a refresh supplies none
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — Records definition changes before ranking, re-rates open tasks naming a term changed since the project's last complete ranking, and records the position on success
- `lib/dashboard/work-queue/jobs/reconcile-projects.js`, `quarter-project-work-planner.js` — Count those tasks per project and force a ranking when there are any
- `test/dictionary-term-revisions.test.js` (created), `test/project-maintenance-jobs.test.js`, `test/quarter-project-work-planner.test.js`, `test/stack-rank.test.js` — Baseline, change sequences, task selection, re-rating only named tasks, and the reconciliation that triggers it
- `doc/plan-dashboard-work-queue.md` — "As built" notes for 7a

**Task:** Make dictionary definition changes reach task similarity scores, re-rating only tasks that mention a changed term

---

## 2026-10-04 — Rankings wait for dictionary discovery; clearer saved-work labels

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/plan-wizard/stack-rank/build-project-task-context.js` — `unexaminedDictionaryProjects`, a read-only check for projects the terms dictionary has not examined, sharing its filter with discovery
- `lib/dashboard/work-queue/jobs/reconcile-projects.js` — Checks the dictionary when a rater exists and tells the planner whether discovery is due
- `lib/dashboard/work-queue/quarter-project-work-planner.js` — While discovery is due, holds the ranking requests inside the discovery request, under a revision that always runs
- `lib/dashboard/work-queue/jobs/project-job-requests.js` — `dictionaryDiscoveryRequest` accepts `heldRequests`
- `lib/dashboard/work-queue/jobs/discover-dictionary-terms.js` — Submits held requests as follow-ups on success, and attaches them to the error on failure; validates them
- `lib/dashboard/work-queue/durable-work-runner.js` — Submits follow-ups an attempt's error carries, after recording the failure
- `lib/dashboard/work-queue/dashboard-queue-inspector-model.js`, `dashboard-queue-durable-sections.jsx` — "Retry due" for a retry whose time has passed; `formattedRevision` shows request-time revisions as an age
- `test/quarter-project-work-planner.test.js`, `test/dashboard-queue-inspector.test.js` — Held rankings, discovery-before-ranking order, ranking after a failed discovery, and the new labels

**Task:** Make project rankings read the terms dictionary discovery grows, instead of racing it

---

## 2026-10-04 — Work queue timers safe to call as methods

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/work-timers.js` (created) — `startWorkTimer` and `cancelWorkTimer`, defaults that call the timer globals without a receiver, so browsers do not throw "Illegal invocation"
- `lib/dashboard/work-queue/widget-mount-coordinator.js`, `durable-work-runner.js`, `dashboard-work-diagnostics-store.js`, `dashboard-work-runtime.js` — Default to those timers instead of the native `setTimeout` and `clearTimeout`
- `test/work-timers.test.js` (created) — Runs each class's default timers under globals that reject a receiver as the browser does

---

## 2026-10-04 — Phase 6c of the work queue: planned project maintenance through the queue

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/quarter-project-work-planner.js` (created) — `QuarterProjectWorkPlanner`: due-project selection (changed, never ranked, no tasks, oldest), the visit's coverage target and in-flight cap, ideas-only requests, and per-scope coverage counts fed by job outcomes
- `lib/dashboard/work-queue/jobs/reconcile-projects.js` (created) — `reconcileProjects` handler: stores plan-only projects, retires departed ones, refreshes the task snapshot, counts unscored cited tasks, and returns the planner's requests as follow-ups
- `lib/dashboard/work-queue/jobs/project-job-requests.js` (created) — Job type names, request builders with one key per type and project, and the shared work scope key
- `lib/plan-wizard/stack-rank/cited-task-records.js` (created) — Guide prospects, unscored cited tasks, and synthetic task coverage, moved out of Plan Builder's ranking pass so the queue can share them
- `lib/hooks/use-project-maintenance-queue.js` (created) — Submits the Dashboard quarter's reconciliation on settle, on scope change, every five minutes, and after task changes
- `lib/dashboard/work-queue/durable-work-runner.js` — `submitAll`, completed attempts' `followUps` submitted at the finished job's category, `subscribeOutcomes`
- `lib/dashboard/work-queue/dashboard-work-repository.js` — `saveJobs` saves several requests in one queue note write
- `lib/dashboard/work-queue/dashboard-work-handlers.js` — `dashboardWorkHandlers({ planner })` replaces the fixed list and adds the reconciliation
- `lib/dashboard/work-queue/dashboard-work-features.js` — `DURABLE_WORK_ENABLED` on; `queuedMaintenanceSelected`
- `lib/dashboard/work-queue/jobs/project-job-inputs.js` — `jobPriorityContext`, a two-minute shared task read, `generativeProviderAvailable`, guide and stored projects among the inputs
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js` — Pools unscored cited tasks; a finished ranking asks for due ideas as a follow-up
- `lib/dashboard/work-queue/jobs/generate-project-ideas.js` — A failed request with no provider configured waits for configuration
- `lib/dashboard/work-queue/jobs/discover-dictionary-terms.js` — Runs at its job's priority
- `lib/dashboard/work-queue/dashboard-queue-inspector-model.js`, `dashboard-queue-inspector-sections.jsx` — Project coverage in the Queue overview
- `lib/hooks/use-dashboard-work-queue.js` — One planner per runtime, fed by durable outcomes
- `lib/hooks/use-project-task-ranking.js` — Plan Builder submits a foreground reconciliation for the Dashboard's quarter and re-reads scores as rankings complete
- `lib/dashboard/dashboard.jsx` — Selects the queue or the collection pass, never both; shared scope key
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Uses the moved cited-task helpers
- `lib/plan-wizard/stack-rank/README.md` — Notes the queued route
- `test/quarter-project-work-planner.test.js` (created) — Planner ordering, in-flight cap, coverage, ideas-only and no-scorer plans, reconciliation's store alignment, and one reconciliation run through a runtime to ranking and ideas
- `test/project-maintenance-queue-hooks.test.js` (created) — Dashboard and Plan Builder submission and routing
- `test/project-maintenance-test-app.js` (created) — Fixtures shared by the maintenance tests, moved from the 6b test
- `test/project-maintenance-jobs.test.js` — Uses the shared fixtures and the handler factory
- `doc/plan-dashboard-work-queue.md` — Records Phase 6c's scope as built

---

## 2026-10-03 — Phase 6b of the work queue: checkpointed project maintenance handlers

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/plan-wizard/stack-rank/project-ranking-progress.js` (created) — `ProjectRankingProgress`: a ranking's drawn pool rated in slices of whole batches, partial similarity scores for a pause, and the same finish as one uninterrupted ranking
- `lib/plan-wizard/stack-rank/agent-pro-jev-requester.js` (created) — Ample Agent Pro Jev requester, moved out of the ranker
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — `beginRanking` and `sliceSize` beside `rankProject`, which now composes them; optional `providerDispatch` admits each rating request through the work runtime's permits
- `lib/plan-wizard/stack-rank/project-match-scores.js` — `selectionWithStoredMinimum`, moved from the ranker
- `lib/dashboard/project-collection-steps.js` (created) — Per-project refresh steps shared by the collection pass and the queue handlers: matching, association, snapshot reconciliation, change selection, idea merging
- `lib/dashboard/project-task-collection.js` — Uses the shared steps
- `lib/dashboard/project-task-ideas.js` — Reports `requestFailed` apart from an unusable answer
- `lib/dashboard/quarter-project-refresh-state.js` — `ideasInputRevision` and `refreshRevision`
- `lib/dashboard/work-queue/jobs/project-job-inputs.js` (created) — Job input validation, scope, live project and task reads, dispatched prompt runner
- `lib/dashboard/work-queue/jobs/rank-project-tasks.js` (created) — `rankProjectTasks` handler: one round of batches per turn, partial scores saved at each pause, ranking time and similarity success only on full success, failures retried
- `lib/dashboard/work-queue/jobs/generate-project-ideas.js` (created) — `generateProjectIdeas` handler
- `lib/dashboard/work-queue/jobs/discover-dictionary-terms.js` (created) — `discoverDictionaryTerms` handler
- `lib/dashboard/work-queue/dashboard-work-handlers.js` — Registers the three handlers
- `test/project-maintenance-jobs.test.js` (created) — Equivalence with the collection pass (Jev and no-scorer), pause and cross-session restart, missed batches, ideas failure, registry, and a durable runtime run
- `test/stack-rank.test.js` — Sliced ranking equals an uninterrupted one
- `doc/plan-dashboard-work-queue.md` — Records Phase 6b's scope as built

---

## 2026-10-03 — Phase 6a of the work queue: task change tracking and persisted refresh revisions

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-task-snapshot.js` (created) — `DashboardTaskSnapshot`: per-domain task index of digest, status, and change sequence; complete versus partial reconciliation, absent marking, capacity by update time, compaction bookkeeping, `changesSince` with identity-checked watermarks, and a compact record format
- `lib/dashboard/work-queue/dashboard-task-snapshot-store.js` (created) — `DashboardTaskSnapshotStore`: one archived "Dashboard Task Snapshot" note per domain, reconciled through the note writer, written only on change, never overwriting a note it cannot read
- `lib/dashboard/quarter-project-refresh-state.js` (created) — Refresh operations, per-operation success records, output-revision comparison, and the similarity input revision
- `lib/dashboard/quarter-project.js` — `projectRevision` and `refreshState` fields (store-owned), `advanceProjectRevision`, `recordRefreshSuccess`
- `lib/dashboard/quarter-project-serialization.js` — Store payload carries the revision and refresh state
- `lib/dashboard/quarter-project-repository.js` — `applyResult` advances the revision only when consumed fields change
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — `changedTaskRecords` ranking option pools changed older tasks past the creation-time cutoff
- `lib/dashboard/project-task-collection.js` — Reconciles the domain snapshot each pass, pools each project's changed tasks, records similarity success with its watermark after a complete ranking
- `doc/plan-dashboard-work-queue.md` — Records Phase 6a's scope as built
- `test/dashboard-task-snapshot.test.js` (created); `test/quarter-project.test.js`, `test/quarter-project-repository.test.js`, `test/project-task-store.test.js`, `test/stack-rank.test.js` extended

**Task:** Implement Phase 6a of the dashboard work queue plan
**Prompt summary:** "Let's tackle the next phase of the plan to implement job queueing for Dashboard"

---

## 2026-10-03 — Phase 5 of the work queue: durable execution and diagnostic history

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-work-job.js` (created) — `DashboardWorkJob`: validated plain-JSON durable records with schema version, desired/attempt/succeeded revisions, attempt tokens, claims with leases, checkpoints, and pending/running/retryWaiting/blockedConfiguration/completed/failed/superseded transitions that refuse stale attempts
- `lib/dashboard/work-queue/dashboard-work-repository.js` (created) — `DashboardWorkRepository`: per-scope archived "Dashboard Work Queue" note; save/coalesce, claim, renew, checkpoint, complete, fail, release, supersede, expired-claim recovery, configuration resume, bounded retention of finished jobs, and preservation of records or notes a newer version wrote
- `lib/dashboard/work-queue/durable-work-runner.js` (created) — `DurableWorkRunner`: saves requests before enqueueing, writes output before acknowledging, completes interrupted attempts via `appliedRevision` without rerunning, discards stale attempts, retries with jittered backoff, waits for configuration, keeps claims across yields, releases claims on cancel or dispose
- `lib/dashboard/work-queue/dashboard-work-handlers.js` (created) — `workHandlerRegistry`; the production list is empty until Phase 6 adds handlers
- `lib/dashboard/work-queue/dashboard-work-diagnostics-store.js` (created) — `DashboardWorkDiagnosticsStore`: batched, sanitized outcome history (100 per scope, seven days) in an archived "Dashboard Work History" note, written through the note writer outside the queue, with failures counted and isolated
- `lib/dashboard/work-queue/dashboard-provider-dispatch.js`, `dashboard-app-dispatch.js` (created) — Per-request generative/Jev, app read, and note write permits for running jobs
- `lib/dashboard/work-queue/dashboard-json-note.js` (created) — Shared read/write of archived notes holding a fenced JSON payload
- `lib/dashboard/work-queue/dashboard-queue-durable-sections.jsx` (created) — Inspector sections for saved work (other sessions' claims shown as unverified) and durable history
- `lib/dashboard/work-queue/dashboard-resource-budget.js` — Waiting `acquire` served foreground first, with abort support; background requests yield to waiting foreground ones
- `lib/dashboard/work-queue/dashboard-work-policy.js` — Claim lease, attempt limit, retry delays, and failure classification
- `lib/dashboard/work-queue/dashboard-work-runtime.js` — Dispatchers in the job context; optional repository, handlers, and history store composing a durable runner
- `lib/dashboard/work-queue/dashboard-work-features.js` — `DURABLE_WORK_ENABLED`, off until Phase 6
- `lib/hooks/use-dashboard-work-queue.js` — Creates the durable parts when switched on and recovers saved work after the load gate opens or the scope changes
- `lib/hooks/use-dashboard-queue-diagnostics.js` — `useDashboardQueueHistory` reads saved work and history on open and on refresh
- `lib/dashboard/work-queue/dashboard-queue-inspector.jsx`, `dashboard-queue-inspector-model.js`, `dashboard-queue-inspector-sections.jsx` — Saved work and history sections, `savedJobRows`, durable availability in the overview
- `doc/plan-dashboard-work-queue.md` — Records Phase 5's scope as built
- `test/dashboard-work-repository.test.js`, `test/durable-work-runner.test.js`, `test/dashboard-work-diagnostics-store.test.js`, `test/dashboard-work-dispatch.test.js`, `test/work-queue-test-notes.js` (created); `test/dashboard-queue-inspector.test.js` extended

**Task:** Implement Phase 5 of the dashboard work queue plan
**Prompt summary:** "Let's move to next phase"

---

## 2026-10-03 — Phase 4 of the work queue: admin Queue inspector

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/dashboard-admin-tools.js` (created) — `adminToolsAvailability` and `dashboardAdminToolsAvailability`: the one admin/debug tools policy (Debug Console setting, development bundle, dev server, designated plugin) extracted from the Dashboard
- `lib/dashboard/work-queue/dashboard-queue-inspector.jsx` (created) — `DashboardQueueInspector`: read-only Queue view with sanitized copy and download
- `lib/dashboard/work-queue/dashboard-queue-inspector-sections.jsx` (created) — Overview, filtered active/pending jobs, urgent renders, resources, recent outcomes, and timings sections; states unavailable before durable jobs are labelled as such
- `lib/dashboard/work-queue/dashboard-queue-inspector-model.js` (created) — React-free view capture, job filters, overview summary, widget/job pairing, and outcome selection
- `lib/hooks/use-dashboard-queue-diagnostics.js` (created) — Subscribes only while the inspector is open; at most four refreshes a second plus a one-second tick
- `lib/dashboard/styles/dashboard-queue-inspector.scss` (created) — Inspector styles scoped under `.dashboard-queue-inspector`
- `lib/dashboard/work-queue/widget-mount-coordinator.js` — Request, admission, commit, and release times; `snapshot` and `subscribe`
- `lib/dashboard/work-queue/dashboard-work-diagnostics.js` — Last progress time; exports sanitize widget mounts and the runtime session through allow-lists
- `lib/dashboard/work-queue/dashboard-work-runtime.js` — Runtime session identity; `exportSnapshot` accepts the mount snapshot
- `lib/dashboard/debug-console.jsx` — Log/Queue toggle shown only under the admin tools policy
- `lib/dashboard/dashboard.jsx` — Uses the shared admin tools policy and passes it to the Debug Console
- `doc/plan-dashboard-work-queue.md` — Records Phase 4's scope as built
- `test/dashboard-queue-inspector.test.js`, `test/dashboard-admin-tools.test.js` (created); `test/dashboard-work-diagnostics.test.js` and `test/widget-mount-coordinator.test.js` extended

**Task:** Implement Phase 4 of the dashboard work queue plan
**Prompt summary:** "Continue with the next phase"

---

## 2026-10-03 — Phase 3 of the work queue: scheduled widget mounting

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/widget-mount-coordinator.js` (created) — `WidgetMountCoordinator`: shared viewport and lookahead IntersectionObservers, one mount job per widget (visible before near-viewport), promotion, withdrawal and lowering as the widget scrolls, generation tokens, and permit release on commit, unregistration, or a commit watchdog
- `lib/dashboard/work-queue/browser-work-driver.js` (created) — `createBrowserWorkDriver`: one admission pass per animation frame, a timer while the page is hidden or frames are unavailable, and visibility subscriptions
- `lib/dashboard/work-queue/dashboard-work-context.jsx` (created) — `DashboardWorkProvider` and `useDashboardWork`
- `lib/dashboard/work-queue/dashboard-work-features.js` (created) — `SCHEDULED_WIDGET_MOUNTING_ENABLED` render-scheduler switch
- `lib/hooks/use-dashboard-work-queue.js` (created) — Creates and disposes the runtime, driver, and coordinator; feeds scope, visibility, overlay suspension, and the settled load gate (with grace) to the scheduler
- `lib/hooks/use-widget-mount-suspension.js` (created) — React hooks moved out of `widget-mount-suspension.js`, which is now React-free
- `lib/dashboard/lazy-widget-mount.jsx` — Scheduled mount path through the coordinator when the Dashboard provides one; the existing observed path otherwise
- `lib/dashboard/dashboard.jsx` — Provides the work runtime to the grid, passes the domain/quarter scope, and opens the load gate on settle
- `lib/dashboard/work-queue/dashboard-work-policy.js` — Adds `LOAD_GATE_GRACE_MILLISECONDS`
- `lib/dashboard/work-queue/*.js` — Imports use `dashboard/work-queue/...`, which esbuild resolves from any directory
- `lib/dashboard/widget-mount-suspension.js`, `lib/dashboard/plan-wizard/plan-wizard.jsx` — Suspension hooks split into the hooks file
- `doc/plan-dashboard-work-queue.md` — Records Phase 3's scope as built
- `test/widget-mount-coordinator.test.js`, `test/browser-work-driver.test.js` (created); `test/lazy-widget-mount.test.js` extended

**Task:** Implement Phase 3 of the dashboard work queue plan
**Prompt summary:** "Proceed with the plan"

---

## 2026-10-03 — Phase 2 of the work queue: scheduler, resource budget, and diagnostics; retired projects move to Past projects

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-work-policy.js` (created) — Priority categories, per-resource limits, waiting reasons, and `admissionWaitingReason`
- `lib/dashboard/work-queue/dashboard-resource-budget.js` (created) — `DashboardResourceBudget`: independent permits per resource with idempotent release handles, reserving one permit of each resource for foreground work under demand
- `lib/dashboard/work-queue/dashboard-work-scheduler.js` (created) — `DashboardWorkScheduler`: `enqueue` (coalescing, one replacement for a running key), `promote`, `cancel`, `runReady` (non-draining, skips blocked jobs), `setConditions`, `setForegroundDemand` (promotes demanded jobs and their prerequisites), `setScope`, `snapshot`, `subscribe`, `dispose`; yielded jobs resume from their checkpoint
- `lib/dashboard/work-queue/scheduled-work-job.js` (created) — In-memory job records: request validation, settle-once promises, coalescing, effective category
- `lib/dashboard/work-queue/dashboard-work-diagnostics.js` (created) — `DashboardWorkDiagnostics`: bounded event ring, counters, run/wait timings, batched subscribers, and sanitized `exportSnapshot`
- `lib/dashboard/work-queue/dashboard-work-runtime.js` (created) — `createDashboardWorkRuntime` composing budget, diagnostics, and scheduler
- `lib/dashboard/project-task-store.js` — `writeProjectSection` places a section by the project's `isActive`, moving it between "Active projects" and "Past projects" with a whole-note write when it changed
- `lib/dashboard/quarter-project.js` — Adds `setActive`
- `lib/dashboard/quarter-project-repository.js` — `applyResult` writes by the project's own `isActive` instead of an option
- `lib/dashboard/project-task-collection.js` — Retiring sets the project inactive so its section moves; a live project is set active, restoring one the store had retired
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Drops the removed `isActive` option
- `doc/plan-dashboard-work-queue.md` — Records Phase 2's scope as built
- `test/dashboard-work-scheduler.test.js`, `test/dashboard-resource-budget.test.js`, `test/dashboard-work-diagnostics.test.js` (created); `test/project-task-store.test.js`, `test/quarter-project-repository.test.js` extended

**Task:** Implement Phase 2 of the dashboard work queue plan, and make a retired project's section move to Past projects
**Prompt summary:** "Yes, a retired project should save isActive as false when it is moved to the retired section. ... Please proceed with the next phase of the plan"

---

## 2026-10-03 — Phase 1 of the work queue: QuarterProjectRepository and DashboardNoteWriter

**Model:** Claude Opus 5.5
**Files created/modified:**
- `lib/dashboard/work-queue/dashboard-note-writer.js` (created) — `DashboardNoteWriter`: serializes each note's read-then-write updates per execution context (`update`, `forApp`), and refreshes the notes list through `app.context.refreshNotesList` (or the embed bridge) before reads and writes, trusting a success for one minute
- `lib/dashboard/quarter-project-repository.js` (created) — `QuarterProjectRepository`: `readStored`, `readOne`, `readMany` (live projects joined to the store with detached collections), `applyResult` (applies a pass's setters to the freshly read project under the note writer), and `recordShownTasks`
- `lib/dashboard/quarter-project.js` — Adds `detachedCopy` for per-caller instances
- `lib/dashboard/project-task-collection.js` — Reads through the repository; the pass's result is a patch (`_collectedTaskResult`, `_applyCollectedTaskResult`) committed with `applyResult`, so it no longer overwrites fields another pass wrote mid-pass
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Ranking and score compaction commit through the repository; the hand-built write chain is gone
- `lib/dashboard/ranked-task-suggestions.js` — Reads via `readMany`, sets day evidence on request-owned copies, and logs shown tasks via `recordShownTasks`
- `lib/dashboard/project-task-store.js` — `recordProjectTaskSuggestions` moved to the repository; unreadable sections are logged on read
- `lib/plugin.js` — `refreshNotesList` embed action
- `doc/plan-dashboard-work-queue.md` — Records the notes-list refresh in Phase 1
- `test/dashboard-note-writer.test.js`, `test/quarter-project-repository.test.js` (created)

**Task:** Implement Phase 1 of the dashboard work queue plan, refreshing the notes list before passes read notes
**Prompt summary:** "Well I guess we better get started" / "DashboardNoteWriter should take advantage of a new api ... to ensure that we have retrieved all the latest notes before we begin to dash off LLM responses"

---

## 2026-10-03 — Give QuarterProject a typed constructor, setters, and its own serialization

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/quarter-project.js` — Declares each field as a class field with its type and purpose; the constructor takes the required `summary` and `uuid`, then nullable fields, then defaulted collections, and every field is always present. `withFields`, `withProgressEvidence`, and `withTaskEvidence` give way to in-place setters (`addRelatedTaskUuids`, `adoptStoreFields`, `markRanked`, `recordObservedTasks`, `recordShownTasks`, `setAttemptedAt`, `setCandidateTasks`, `setCompletedTasks`, `setProgressEvidence`, `setRelatedTaskRecords`, `setSimilarityScores`, `setSuggestedTasks`). Adds `fromStoreSection`, `toProgressRecord`, `toStoreRecord`, and `toStoreSection`; drops the planning-model marker now that the progress note receives plain records
- `lib/dashboard/quarter-project-serialization.js` (created) — The store section's render and parse helpers, moved from `project-task-store-markdown.js`, plus the progress and store record shapes
- `lib/dashboard/project-task-store-markdown.js` — Reduced to the store's root headings and project heading text
- `lib/dashboard/project-task-store.js`, `lib/dashboard/project-progress-service.js`, `lib/dashboard/project-task-collection.js`, `lib/dashboard/day-project-candidates.js`, `lib/dashboard/ranked-task-suggestions.js`, `lib/dashboard/project-agenda-suggestions.js`, `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Call the setters and serialization methods; `_rankingFields` becomes `_recordRanking`
- `test/quarter-project.test.js`, `test/project-progress.test.js`, `test/project-task-store.test.js`, `test/ranked-task-suggestions.test.js`, `test/stack-rank.test.js` — Construct `QuarterProject`s directly and use the class's serialization

**Task:** Address review of the QuarterProject class: tests use it directly, required/optional/defaulted constructor arguments, typed field declarations, setter names, and class-owned serialization in a concern file
**Prompt summary:** "It's tempting to want to give the various attributes types and a comment about their purpose within the class... The withFields and withEvidence functions seem like they should be something more like setRelatedTasks and setCandidateTasks?... make the class responsible for more of its serialization and deserialization"

---

## 2026-10-03 — Specify queue classes and QuarterProject integration

**Model:** GPT-6
**Files modified:**
- `doc/plan-dashboard-work-queue.md` — Incorporates the WIP QuarterProject class, explicit domain/repository boundaries,
  a concrete class and file inventory, urgent viewport-driven mount scheduling, phased migration, and named tests.

**Task:** Evolve the existing plan into an implementation design for project work and urgent component rendering.
Documentation only; no runtime code changed or tests run.

---

## 2026-10-03 — Convert the quarter's project record to a QuarterProject class

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/dashboard/quarter-project.js` (created) — `QuarterProject`: declares every project field, and owns `matchesTask`, `progressEvidence`, `similarTaskUuids`, `storedPayload`, `withFields`, `withProgressEvidence`, and `withTaskEvidence`
- `lib/dashboard/project-progress-model.js` — Keeps only `quarterlyProgressProjects`, which now builds `QuarterProject`s; `projectMatchesTask`, `projectProgressEvidence`, and `projectWithTaskEvidence` moved onto the class
- `lib/dashboard/project-task-store-markdown.js` — `_storedProjectPayload` replaced by `QuarterProject#storedPayload`
- `lib/dashboard/project-task-store.js` — Stored records are read back as `QuarterProject`s; suggestion logging derives copies with `withFields`
- `lib/dashboard/project-progress-service.js`, `lib/dashboard/project-agenda-suggestions.js`, `lib/dashboard/project-task-collection.js`, `lib/dashboard/ranked-task-suggestions.js`, `lib/dashboard/day-project-candidates.js`, `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Object spreads and free-function calls replaced with `QuarterProject` methods
- `lib/plan-wizard/stack-rank/README.md` — Names `QuarterProject#matchesTask`
- `test/quarter-project.test.js` (created), `test/project-progress.test.js` — Cover the class contract and call its methods

**Task:** Consolidate the project record's definition and project-owned logic into one appropriately named class
**Prompt summary:** "convert a project to an appropriately named class, so we can consolidate a Project's definition to a file that can also implement methods that should be owned by the project logic instead of random modules that use it."

---

## 2026-10-03 — One similarity hash per project, parallel Jev ranking, and a second search page

**Model:** Claude Opus 5.5
**Files modified:**
- `lib/plan-wizard/stack-rank/task-rating-cache.js` — The similarity hash: tasks rated 6 or higher plus cited tasks, sorted by task UUID; re-checked by checksum each pass
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — Re-checks the hash's open tasks, searches a second page once for a project with too few similar tasks, and returns the merged hash and search progress
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Ranks Jev projects six at a time with serialized writes, includes never-ranked guide projects and projects due a second page, and compacts the hash
- `lib/plan-wizard/stack-rank/project-match-scores.js` — Default minimum match score raised from 5 to 6
- `lib/dashboard/project-task-store-markdown.js` — Writes the hash in its own block and the existing tasks only as their list, shows the searched task count, and folds pre-hash sections into the hash
- `lib/dashboard/project-task-store.js` — Appends a new project after the last project section instead of rewriting the whole root; can read retired projects
- `lib/dashboard/project-task-collection.js` — Stores the hash and search progress from the background pass
- `lib/dashboard/project-progress-model.js` — `projectMatchesTask` counts hash-similar tasks, with an option to leave them out while ranking
- `lib/dashboard/plan-wizard/project-sources-page-fields.js`, `lib/dashboard/plan-wizard/project-sources-page.jsx` — Project counts leave out cited tasks rated below 6, matching the expanded list
- `lib/plan-wizard/stack-rank/README.md` — Documents the hash, the search depth, and the parallel pass
- `test/stack-rank.test.js`, `test/project-task-store.test.js`, `test/plan-wizard-project-sources.test.js` — Cover the above

**Task:** Record similarity scores for every unrated project in parallel when Jev is available, keep the sources page counts in step with the score filter, search a second page when the first found nothing, and store one sorted similarity hash per project instead of redundant related-task lists
**Prompt summary:** "ensure that we have recorded their similarity score ratings (submit in parallel)", "ensure that the numbers shown on the Project Sources page change", "retrieve the second most recent 500 tasks", and "just keep one list ... in a sorted-by-uuid hash of { [checksum:taskuuid]: similarity score }", re-submitting tasks whose checksum changed.

---

## 2026-10-03 — Plan progressive Dashboard background work

**Model:** GPT-6
**Files added:**
- `doc/plan-dashboard-work-queue.md` — Architecture assessment and implementation plan for resumable background jobs,
  dictionary enrichment, incremental similarity refresh, rated task ideas, and prepared daily suggestions.

**Task:** Investigate the current implementation and recommend how to complete the requested Dashboard queue vision
without delaying perceived load time. Documentation only; no runtime code changed or tests run.

---

## 2026-10-02 — Rank today's project tasks with Jev, or the generative model when Jev is unavailable

**Model:** Grok 4.7
**Files modified:**
- `lib/dashboard/day-project-candidates.js` — Selects weekday, open-cadence, and coming-week deadline projects and nests their stored tasks with a rationale
- `lib/dashboard/suggestion-task-rank.js` — Asks Jev to score those tasks, and otherwise asks the generative model for a stack-ranked UUID list
- `lib/dashboard/suggestion-task-slots.js` — Places the best matches on free hours, leaving 30 minutes around other plans and the task's own duration
- `lib/dashboard/ranked-task-suggestions.js` — Serves two fresh dream tasks or fifteen agenda matches, and records each task that is shown
- `lib/dashboard/project-suggestion-log.js`, `lib/dashboard/project-task-store.js`, `lib/dashboard/project-task-store-markdown.js` — Append each shown task UUID under an h3 on that project's store section
- `lib/dashboard/project-progress-model.js` — Carries deadline and priority onto the projects the agenda already loads
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — Exposes the Jev or Agent Pro requester the suggestion ranking uses
- `lib/dream-task-service.js`, `lib/dashboard/dream-task.jsx`, `lib/dashboard/dream-task-internals.js` — Use the ranked tasks when a ranker is available, and promote the next one when a card is rejected
- `lib/dashboard/proposed-agenda-service.js`, `lib/dashboard/proposed-agenda.jsx`, `lib/dashboard/proposed-agenda-suggest-action.js`, `lib/dashboard/proposed-agenda-archive.js`, `lib/dashboard/proposed-agenda-range.js`, `lib/dashboard/proposed-agenda-llm-generator.js` — Slot the ranked tasks into the agenda and calendar, and refill a rejected hour from the reserves
- `test/ranked-task-suggestions.test.js` — Covers project selection, both rankers, hour placement, rejection refill, and the suggestion log
- `test/mock-fetch-ai-provider.js` — One provider mock for the suites that load Jev and the generative prompt, with the suite's own fallback call passed in

**Task:** Swap suggested tasks and agendas to Jev when it is available, with a generative stack-rank fallback
**Prompt summary:** "swap all of our suggested task and agenda infrastructure to utilize Jev when available" and, when it is not, "ask the generative model to return a stack ranked list of applicable tasks" from the project task note. Dream task returns two tasks not suggested in three days. Agenda and calendar suggestions slot the best fifteen onto free hours. Rejected tasks are replaced from that ranking, and every task shown is appended under the project's "{taskUuid} suggested" heading.

---

## 2026-10-02 — Alphabetize arguments added for ranked reserves

**Model:** Grok 4.7
**Files modified:**
- `lib/dashboard/dream-task-internals.js` — `setReserveTasks` sits with the other setters in alphabetical order
- `lib/dashboard/dream-task.jsx` — The analysis-result call and the reserve promotion pass arguments in that order
- `lib/dashboard/project-progress-model.js` — `deadlineOn` and `priorityEm` sit in alphabetical order on the project record
- `lib/dashboard/proposed-agenda-service.js` — A reconciled agenda lists `dismissedKeys` before `reserveTasks`
- `lib/dream-task-service.js` — Reserve arguments precede `tasks` on the note writers, and cached results list their fields alphabetically

---

## 2026-10-02 — Log when a createdAfter cutoff empties a Jev ranking pool

**Model:** Grok 4.7
**Files modified:**
- `lib/dashboard/project-candidate-tasks.js` — The candidate pool reports how many open tasks a `createdAfter` cutoff dropped for being older, and how many it dropped because their creation time could not be read
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — The per-project ranking log includes that cutoff, those two counts, and the candidate and required pool sizes
- `test/stack-rank.test.js` — A later pass names the cutoff, and a pool of only older or undated tasks is logged as nothing sent

---

## 2026-10-02 — Rank only tasks created since the previous ranking

**Model:** Grok 4.7
**Files modified:**
- `lib/dashboard/project-candidate-tasks.js` — A pool with `createdAfter` includes only tasks created later than that time
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — After `lastRankedAt`, the pool is tasks created since then, and only a cited task's rating is stored
- `lib/plan-wizard/stack-rank/task-rating-cache.js` — Drops stored ratings that do not belong to a cited task
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Rewrites each project without its uncited ratings, and moves `lastRankedAt` only when the pool ranking finishes
- `lib/dashboard/project-task-collection.js` — Leaves `lastRankedAt` in place when a batch failed
- `lib/plan-wizard/stack-rank/README.md` — Describes the creation-time cutoff
- `test/stack-rank.test.js` — A later pass sends a new task and a cited old task, and drops an uncited rating without ranking

---

## 2026-10-02 — Log Jev ranking time, parallelism, and token use per project

**Model:** Grok 4.7
**Files modified:**
- `lib/plan-wizard/stack-rank/rank-prospective-tasks.js` — The per-project ranking log records wall-clock time, whether more than one batch ran at once, and input and output tokens
- `test/stack-rank.test.js` — The ranking log reports tokens and a parallel run when two batches are in flight

---

## 2026-10-02 — Rank through the Jev proxy when Ample Agent Pro is installed

**Model:** Grok 4.7
**Files modified:**
- `lib/providers/fetch-ai-provider.js` — Forwards an optional request URL to Agent Pro after the model id
- `lib/providers/jev-client.js` — Sends a browser TypeSafe key through `aged-sunset-proxy`, the Worker Agent Pro calls; the unused `wispy-darkness` constant is not that proxy
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — Asks Agent Pro to call Jev, and reads its `scores` map of 1–10 ratings as similarity scores
- `lib/plan-wizard/stack-rank/generative-task-scores.js` — Drops the Agent Pro check from the fast-model path
- `lib/hooks/use-project-task-ranking.js`, `lib/dashboard/project-task-collection.js`, `lib/plan-wizard/stack-rank/README.md` — Describe the Agent Pro proxy path
- `test/stack-rank.test.js` — An Agent Pro note is asked to call `jev-latest` at the Jev URL, with no proxy request

---

## 2026-10-02 — Score cited project tasks that still have no similarity

**Model:** Grok 4.7
**Files modified:**
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Ranks a project whose cited tasks have no similarity score, even when it was ranked recently, using Jev or Agent Pro's fast model
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — Rates those cited tasks and keeps the rating even when the project already holds the task
- `lib/plan-wizard/stack-rank/rank-prospective-tasks.js` — Logs each failed batch's reason
- `lib/plan-wizard/plan-wizard-service.js` — Re-reads stored similarity scores
- `lib/hooks/use-plan-wizard.js`, `lib/hooks/use-project-task-ranking.js`, `lib/dashboard/plan-wizard/plan-wizard.jsx` — Refreshes the sources page after a ranking pass writes scores
- `test/stack-rank.test.js` — A fresh project is still ranked for an unscored cited task

---

## 2026-10-02 — Hide the quarterly plan splash once Plan Builder has saved answers

**Model:** Grok 4.7
**Files created:**
- `lib/plan-wizard/plan-begun.js` — Reads the Vision Guide and the quarter's plan note to decide the plan has been begun
- `test/plan-begun.test.js` — Which saved goals, answers, and projects count as begun
- `test/planning-plan-begun.test.js` — The splash stays until answers or a plan note exist, including after the wizard closes

**Files modified:**
- `lib/dashboard/planning.jsx` — Checks for a begun plan when neither quarter card has a note, and applies a plan note found after the dashboard loaded
- `lib/dashboard/quarterly-plan-entry.jsx` — Describes the splash as waiting on a begun plan, not only a note

---

## 2026-10-02 — Step the Quarterly Planning cards to a past or future quarter

**Model:** Grok 4.7
**Files created:**
- `lib/dashboard/quarter-page.js` — Which two quarters a pager offset shows, and which loaded plan backs each card
- `lib/dashboard/quarter-page-button.jsx` — Side button whose vertical label is the quarter a click brings into view
- `test/quarter-page.test.js` — Quarter shifting, including the year boundary
- `test/planning-quarter-pager.test.js` — Side buttons, past-quarter cards, and the return to the current quarter

**Files modified:**
- `lib/dashboard/planning.jsx` — Renders the pager, loads quarters the dashboard did not already fetch, and marks an ended quarter with no note as unrecorded
- `lib/dashboard/styles/planning.scss` — Side buttons, the Past badge, the return control, and the unrecorded month message
- `lib/quarterly-plan-service.js` — `findQuarterPlan` looks up one quarter's plan note for the pager

---

## 2026-10-01 — Rate project tasks with the fast model when no Jev key is set; route TypeSafe keys through the CORS proxy

**Model:** Claude Opus 5.5 (1M context)
**Files created:**
- `lib/plan-wizard/stack-rank/generative-task-scores.js` — Renders a Jev batch's state and score questions as a fast-model prompt, converts its 1–10 ratings to Jev's answer shape, and decides whether a provider or Ample Agent Pro can rate
- `doc/cloudflare/plugin-cors-proxy.js` — Plugin CORS proxy Worker extended to forward api.typesafe.ai with the caller's own Authorization and no browser Origin

**Files modified:**
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` — Chooses Jev or the fast model per pass (`projectTaskScorer`), with a 150-task pool and batches of 25, two at a time, for the fast model; the dev Jev key is used when the setting is empty
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` — Runs with either scorer, and stops a fast-model pass while the builder waits on the provider
- `lib/hooks/use-project-task-ranking.js` — Tells the pass when the builder is waiting on the provider
- `lib/providers/jev-client.js` — Sends a TypeSafe key through the CORS proxy from a browser
- `lib/constants/settings.js`, `dev/dev-server.js` — Inject `JEV_ACCESS_TOKEN` from `.env` into the dev bundle
- `lib/plan-wizard/stack-rank/rank-prospective-tasks.js`, `lib/dashboard/project-task-collection.js` — Wording no longer assumes Jev is the rater
- `lib/plan-wizard/stack-rank/README.md`, `test/stack-rank.test.js` — Document and test the fast-model scorer, the proxy route, and the busy-provider stop

---

## 2026-10-01 — Always log in dev builds; diagnose Vision Guide save verification failures

**Model:** Claude Opus 5.5 (1M context)
**Files modified:**
- `lib/util/log.js` — `logIfEnabled` logs whenever the bundle was built with `NODE_ENV` "development" (the dev server), regardless of the Console Logging setting; the production define folds the check away.
- `lib/plan-wizard/vision-guide-repository.js` — Adds `logSaveVerificationMismatch`, called before both "save verification failed" throws, naming the leaf, the differing fields, and the missing/unexpected/changed record identities. The bucket-leaf check no longer dereferences a missing read-back range.
- `lib/util/browser-dev-app.js` — `getNoteContent` and `replaceNoteContent` log failed or rejected dev-server requests instead of silently returning empty content or false.

**Validation:** 275 plan-wizard/log/browser-dev-app tests passed; `npm run build` and the production bundle smoke test passed. Discovery followed by save against a copy of the dev Vision Guide succeeded in Node, so the browser-only failure is left to the new diagnostics.

---

## 2026-10-01 — Show Dashboard update availability beside Settings

**Model:** GPT-6 (Codex)
**Files created/modified:**
- `lib/plugin.js` — Bridges the current plugin's optional `app.context.checkForUpdates()` method to the embed.
- `lib/dashboard/dashboard-update-indicator.jsx` (created) — Checks without blocking dashboard loading and shows an update icon with the requested Jots instructions on hover, focus, or tap.
- `lib/dashboard/dashboard.jsx` — Places the update indicator immediately beside Settings.
- `test/dashboard-update-indicator.test.js` (created) — Exercises host bridging, missing APIs, failed checks, stale results, and actual tooltip interactions.
- `build/compiled.js` — Rebuilt production plugin with the update indicator.

**Validation:** All 35 focused component, plugin, and production bundle tests passed; `npm run build` passed.
**Implementation assumption:** The public API reference does not define the update check's return type. Only an explicit boolean `true` displays the indicator; unknown responses remain hidden pending confirmation of the live API contract.

---

## 2026-10-01 — Show each task's Jev similarity score on the projects Sources page

**Model:** Claude Opus 5.5 (1M context)
**Files modified:**
- `lib/plan-wizard/stack-rank/task-rating-cache.js` — Adds `taskMatchScoresByProject`, reading kept tasks' scores from their records and the rest from the sparse ratings
- `lib/plan-wizard/plan-wizard-service.js` — The sources summary carries `matchScoresByProjectUuid`, read from the quarter's project task store and empty when it cannot be read
- `lib/dashboard/plan-wizard/project-sources-page-fields.js` — `projectTaskItems` attaches each task's `matchScore` for the row's project
- `lib/dashboard/plan-wizard/project-sources-page.jsx` — The task detail line leads with "Similarity 7.7/10" when Jev has rated the task
- `test/plan-wizard-project-sources.test.js`, `test/stack-rank.test.js` — Score lookup per project and the unrated case

---

## 2026-10-01 — Cache Jev ratings by a checksum of project summary and task text

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/stack-rank/task-rating-cache.js` (created) — Keys each rating `checksum:taskUuid`, the checksum digesting the project summary with the task text; splits a pool into cached and unrated tasks, and keeps only ratings of pooled tasks the project did not keep
- `lib/util/text-digest.js` (created) — The FNV-1a digest prospect discovery used, shared so the rating cache can use it too
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` (modified) — `rankProject` takes the project's stored ratings, sends Jev only the uncached tasks, and returns the sparse ratings to store
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js`, `lib/dashboard/project-task-collection.js` (modified) — Pass each project's stored ratings to the ranker and write back the returned ones; a failed ranking keeps the stored ratings
- `lib/dashboard/project-task-store-markdown.js` (modified) — Renders the ratings as one JSON line in a labelled code block beside the payload, and lifts that block out before parsing the payload
- `lib/plan-wizard/prospect-discovery.js` (modified) — `summaryDigest` uses the shared digest
- `test/stack-rank.test.js`, `test/project-task-store.test.js` (modified) — Cache hits, edited task and renamed project invalidation, sparse storage, the ratings block round trip, and ratings carried through both passes

---

## 2026-10-01 — Jev rankings decide which tasks a project holds, in the background pass and on entering Plan Builder

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/stack-rank/project-match-scores.js` (created) — Accepts tasks rated 5+, raises a project with more than 20 to 7, falls back to three leads rated 3+, and stores each project's minimum per domain and quarter, pruned on load like the quarterly plan checkboxes
- `lib/plan-wizard/stack-rank/refresh-stale-project-rankings.js` (created) — Plan Builder's pass: re-ranks stored projects not ranked in 72 hours, writing only their task associations
- `lib/hooks/use-project-task-ranking.js` (created) — Starts that pass once Plan Builder has been idle, so the dictionary's provider call never competes with one the user is waiting on
- `lib/dashboard/project-candidate-tasks.js` (created) — The unassociated open-task pool rule, moved out of the collection pass so the ranker can share it without an import cycle
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` (rewritten) — `prepareProjectTaskRanker` refreshes the dictionary and returns a ranker that rates a 500-task pool per project with a detail cache, and saves the project's minimum
- `lib/dashboard/project-task-collection.js` (modified) — Ranks each refreshed project with Jev when a key is set; Jev's accepted tasks replace the provider's attribution pool, falling back to it when ranking fails
- `lib/plan-wizard/stack-rank/rank-prospective-tasks.js` (modified) — Runs four batches at once and raises the batch to 20 tasks, after a live check that 20 still discriminate
- `lib/plan-wizard/stack-rank/prospective-task-details.js` (modified) — Sends the note's last-opened date, as the nearest signal the API offers to a view count
- `lib/plan-wizard/stack-rank/build-project-task-context.js` (modified) — Accepts the caller's projects so the background pass discovers terms for projects new to the store
- `lib/dashboard/project-task-store-markdown.js` (modified) — Persists `lastRankedAt`
- `lib/dashboard-init-service.js` (modified) — Prunes and carries the match scores setting, and carries the Jev key into the embed's settings
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Uses the ranking hook
- `lib/constants/settings.js` (modified) — Adds `SETTING_KEYS.PROJECT_MATCH_SCORES`
- `test/stack-rank.test.js`, `test/project-task-store.test.js` (modified) — Threshold rules, setting pruning, the ranker, Plan Builder's pass, and the collection pass with a ranker that succeeds and one that fails

**Task:** Connect the Jev stack rank to Plan Builder entry and the periodic project refresh, with per-project minimum match scores
**Prompt summary:** "submit 250-500 tasks to Jev ... only accept tasks with a similarity score of 5/10 or higher ... persist the minimum match score per project in our plugin settings"
**Scope:** ~450 lines across four new modules, nine edits, and two test files

---

## 2026-10-01 — Jev stack-ranks prospective tasks against projects, with a user terms dictionary

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/providers/jev-client.js` (created) — Sends System One requests to TypeSafe, or to OpenRouter for an `sk-or-` key, since TypeSafe refuses browser origins. Also builds score questions
- `lib/plan-wizard/stack-rank/build-project-task-context.js` (created) — Reads the quarter's stored projects and the dictionary, runs term discovery on projects not yet examined, and narrows the dictionary to the terms a request mentions
- `lib/plan-wizard/stack-rank/user-terms-dictionary.js` (created) — Archived `User terms dictionary {year}` note: seeding, bullet parsing with Rich Footnotes resolved, `[builder]` ownership, and the Examined projects list
- `lib/plan-wizard/stack-rank/dictionary-term-discovery.js` (created) — Asks the generative provider for terms; keeps only those that occur in a project's wording
- `lib/plan-wizard/stack-rank/prospective-task-details.js` (created) — Note name and tags, plus the parent/child outline read from note indentation
- `lib/plan-wizard/stack-rank/rank-prospective-tasks.js` (created) — Batches tasks into Jev score questions and maps the 0-indexed scores onto a 1–10 rating
- `lib/plan-wizard/stack-rank/stack-rank-project-tasks.js` (created) — Runs the whole pipeline for every current project
- `lib/plan-wizard/stack-rank/README.md` (created) — Pipeline, dictionary format, and Jev routing notes
- `lib/dashboard/project-task-collection.js` (modified) — Exports `_candidateTaskRecords` so the stack rank rates the same pool
- `lib/constants/settings.js` (modified) — Adds `SETTING_KEYS.JEV_ACCESS_TOKEN`
- `test/stack-rank.test.js` (created) — Outline parsing, dictionary merge, term filtering, batching, the orchestrator, and a live Jev call gated on `JEV_ACCESS_TOKEN`

**Task:** Stack-rank prospective tasks per Project with Jev, backed by a growing notebook terms dictionary
**Prompt summary:** "connecting 'prospective tasks' with Projects using Jev from Typesafe to have it stack rank how applicable each prospective task is to the Project being evaluated" with a "User terms dictionary {year}" archived note in a new "stack-rank" subfolder
**Scope:** ~800 lines across seven new modules, two small edits, and one test file

---

## 2026-09-28 — One lookup decides whether Ample Agent Pro is installed

**Model:** Grok 4.7
**Files created/modified:**
- `lib/providers/ai-provider-settings.js` (modified) — `findAmpleAgentProNote` looks up the Ample Agent Pro note and treats a missing note, a thrown lookup, or an app that cannot search notes as not installed
- `lib/quarterly-plan-service.js` (modified) — The planning splash uses that lookup instead of `_ampleAgentProInstalled`
- `lib/dream-task-service.js`, `lib/dashboard/proposed-agenda-service.js`, `lib/providers/fetch-ai-provider.js` (modified) — Generation and the plugin prompt retry use the same lookup
- `lib/hooks/use-llm-provider-access.js`, `lib/dashboard/dream-task.jsx`, `lib/dashboard/proposed-agenda.jsx` (modified) — The provider-access gate and the keyless provider choosers use the same lookup
- `test/ample-agent-pro-note.test.js` (created) — The lookup returns the note, or null when it is missing, throws, or cannot run

**Task:** Consolidate the Ample Agent Pro note check
**Prompt summary:** "consolidate the methods used to check for the existence of a functional Agent Pro note"
**Scope:** ~40 lines, replacing six copies of the same findNote call

---

## 2026-09-28 — Starter notes are skipped from the note handle while All Notes tasks are gathered

**Model:** Grok 4.7
**Files created/modified:**
- `lib/util/all-notes-tasks.js` (modified) — `_allNotesTasks` skips a note whose tags include starter-notes, or a child of that tag, before reading its tasks. The tag list is the one already on the note handle from the task-list scan
- `lib/util/starter-notes.js` (deleted) — The follow-up `filterNotes({ tag: "starter-notes" })` is gone
- `lib/quarterly-plan-service.js`, `lib/dream-task-service.js`, `lib/dashboard/proposed-agenda-service.js`, `lib/plan-wizard/intent-evidence.js` (modified) — Stop calling that follow-up filter. The All Notes scan has already left those tasks out
- `test/all-notes-tasks.test.js` (created), `test/quarterly-plan-entry.test.js` (modified) — The import splash counts tasks from notes that are not tagged starter-notes, and starter notes do not use up the scan cap

**Task:** Drop the extra starter-notes tag lookup
**Prompt summary:** "We don't want to trigger an extra filterNotes in tasksOmittingStarterNotes on behalf of evaluating tag list. We can/should filter the tasks in such notes during the _allNotesTasks step"
**Scope:** ~40 lines moved from a second note query into the existing task-list scan

---

## 2026-09-28 — Quarterly Planning shows an import, AI, or video splash before a plan exists

**Model:** Grok 4.7
**Files created/modified:**
- `lib/quarterly-plan-service.js` (modified) — `resolveQuarterlyPlanEntry` chooses import (under 25 tasks), needs-ai (25 or more, no Agent Pro note and no key that answers a one-word status check), or ready
- `lib/util/starter-notes.js` (created) — Drops tasks whose notes carry the starter-notes tag
- `lib/dashboard/quarterly-plan-entry.jsx` (created) — The three splashes, including import navigate targets, the Agent Pro listing, plugin settings, and the YouTube embed
- `lib/dashboard/styles/quarterly-plan-entry.scss` (created) — Styles for those splashes
- `lib/dashboard/planning.jsx` (modified) — Renders the splash while neither quarter has a plan note, and opens Plan Builder on the quarter the header action would have opened
- `lib/providers/ai-provider-settings.js` (modified) — Shares the Agent Pro listing URL with the existing upsell
- `lib/dashboard/no-config-upsell.jsx` (modified) — Uses that shared URL
- `lib/dream-task-service.js`, `lib/dashboard/proposed-agenda-service.js`, `lib/plan-wizard/intent-evidence.js` (modified) — Recommendation task lists omit starter notes
- `test/quarterly-plan-entry.test.js`, `test/quarterly-plan-entry-splash.test.js` (created) — Entry decision and splash behavior
- `test/planning-build-plan.test.js`, `test/plan-wizard-provider-gate.test.js`, `test/app.test.js`, `test/dream-task-service.test.js` (modified) — Follow the splash that replaced the empty quarter cards

**Task:** Add the three Quarterly Planning entry states from the new design
**Prompt summary:** "create a few new states for lib/quarterly-plan-service.js" for under 25 tasks, 25 or more without Agent Pro or a working LLM key, and 25 or more with a working key, embedding the planning video
**Scope:** ~700 lines added across the service, splash, starter-note filter, and tests

---

## 2026-09-25 — Split data-service.js by responsibility; one timestamp parser; quarter checkbox replaces the status emoji

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/data-service.js` (deleted) — Its contents moved to the four files below
- `lib/dashboard-init-service.js` (created) — `fetchDashboardData` and the init payload's settings, mood, and toggle reads. `_softFailed` replaces four copied catch-and-record blocks
- `lib/task-domain-service.js` (created) — `resolveTaskDomains`, `refreshTaskDomains`, `switchTaskDomain`, `fetchTasksForDomain`. The stored-setting parse, domain normalization, and selection check were copied between resolve and refresh and are now shared
- `lib/quarterly-plan-service.js` (created) — `findQuarterlyPlans`, `emptyQuarterlyPlans`, `getMonthlyPlanContent`, `createQuarterlyPlan`, `createOrAppendMonthlyPlan`, `createOrAppendWeeklyPlan`. The three create functions share `_planNoteTarget` and `_createPlanNote`, so creating a note from the weekly path now also records the `createQuarterlyPlan` analytics event
- `lib/util/task-victory-summary.js` (created) — `taskSummaryFromTasks`: today's tasks, the week's completions, and weekly/daily Victory Value, shared by the dashboard load, the Task Domain switch, and the dev app
- `lib/util/date-utility.js` (modified) — Adds `millisFromDateInput`, built on `dateFromDateInput`. It replaces eight copies of the seconds-vs-milliseconds conversion in `agenda.jsx`, `day-sketch.jsx`, `graveyard.jsx`, `graveyard-service.js`, `proposed-agenda-obligations.js`, `proposed-agenda-service.js`, `calendar-utility.js`, and `browser-dev-app.js`
- `lib/constants/quarters.js` (modified) — Adds `quarterMonthNames`, replacing copies in the old data service and the dev app
- `lib/util/browser-dev-app.js` (modified) — The dev app's fake dashboard load uses `taskSummaryFromTasks` and `quarterMonthNames` in place of its own copies
- `lib/dashboard/planning.jsx`, `lib/dashboard/styles/planning.scss` (modified) — The quarter card's suggestions checkbox takes the slot of the ✅/🚧 status emoji, which is removed. Its tooltip now also says whether all three months are planned. The checkbox is drawn at twice the native size as a rounded green square with a white check, like ✅
- `lib/plugin.js`, `lib/dashboard/task-domains.jsx`, `test/task-domains-mobile.test.js`, `lib/plugin-data.js`, `lib/constants/settings.js` (modified) — Point at the new modules

**Task:** Break the data service into files with specific responsibilities and make sure each of its functions exists only once in the project
**Prompt summary:** "data-service.js looks like a messy mishmash of functionality ... break the file into files with more specific responsibilities than "data", while confirming that its methods appear only once in the project"
**Scope:** ~480 lines moved or rewritten across 20 files; net lines removed
**Notes:** Seconds conversions in `dream-task-service.js` and `proposed-agenda-service.js` (`< 1e10 ? raw : raw / 1000`) and the ms-only `timestampMsFromValue` in `shared-notes-service.js` are left alone because they return something different


## 2026-09-25 — Quarter cards get a checkbox deciding whether their plan feeds task suggestions

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/util/quarterly-plan-toggles.js` (created) — Stores each quarter's checkbox as true/false/null in the `dashboard_quarterly_plan_toggles` setting, keyed by Task Domain. A null state counts as checked once the quarter begins within 15 days, and a past quarter never counts. `promotedQuarterlyPlanToggles` writes true for a planned quarter with a null state inside that window and drops entries for quarters that have ended
- `lib/constants/quarters.js` (modified) — Adds `daysUntilQuarterStart`, `hasQuarterEnded`, `quarterAfter`, `quarterFromDate`, `quarterFromLabel`, and `quarterStartDate`
- `lib/constants/settings.js` (modified) — Adds `SETTING_KEYS.QUARTERLY_PLAN_TOGGLES`
- `lib/dashboard/project-plan-quarter.js` (rewritten) — `resolveProjectPlanQuarter`, which guessed a single quarter from which plan had Plan Builder projects, is replaced by `loadEnabledQuarterlyPlans` (every enabled quarter among the target day's quarter and the next one) and `combinedQuarterlyContent`
- `lib/dashboard/proposed-agenda-service.js` (modified) — `_enabledPlansProjectContext` loads plan content, project progress, and collected ideas for each enabled quarter and merges them. Calendar suggestions go through this path too
- `lib/dream-task-service.js` (modified) — `_loadEnabledPlanningContent` builds the quarterly, monthly, and weekly content from enabled quarters only
- `lib/data-service.js` (modified) — Dashboard load calls `app.context.refreshSettings` (waits at most 3s), promotes toggles, and passes them to the embed. The Task Domain switch promotes the new domain's toggles
- `lib/dashboard/planning.jsx`, `lib/dashboard/styles/planning.scss` (modified) — Each quarter card with a plan note shows the checkbox next to its label, with a tooltip explaining it
- `test/project-plan-quarter.test.js` (rewritten), `test/quarterly-plan-toggles.test.js` (created)

**Task:** Let the user uncheck a quarter to keep its projects out of Dream Task, Proposed Agenda, and calendar suggestions, and check an upcoming quarter to use its projects early
**Prompt summary:** "the checkbox for a quarter can be unchecked to remove that quarterly plan from the roster of plans used to suggest tasks ... store the quarterly checkbox state as true/false/null ... in plugin's settings"
**Scope:** ~350 lines across 11 files
**Notes:** When both quarters are enabled, both plans go to the LLM, each under a "### Plan for Qn YYYY" heading. With one plan the prompt is unchanged

---

## 2026-09-25 — Projects can be marked Complete; a well-stocked plan skips project discovery

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/action-prospect.js`, `lib/plan-wizard/plan-models.js` (modified) — ActionProspect gains a nullable `completedAt` timestamp, with a new `isCompletedActionProspect` helper
- `lib/plan-wizard/quarterly-plan-markdown.js` (modified) — Adds `COMPLETE_MARKER` (`[builder: complete]`), `isCompleteMarkedText`, and `contentWithoutCompletedProjects`, which removes completed project blocks from plan content before it goes into a prompt
- `lib/plan-wizard/quarterly-plan-publication.js`, `lib/plan-wizard/quarterly-plan-merge.js`, `lib/plan-wizard/quarterly-plan-publisher.js` (modified) — Completed projects are published as `completedProjects`: Complete-marked blocks with a Status bullet, placed after live projects and left off the weekday, month, and Not This Quarter lines. Save verification checks for them too
- `lib/dashboard/project-progress-model.js`, `lib/dashboard/project-plan-quarter.js` (modified) — Completed prospects and Complete-marked plan blocks are no longer live projects
- `lib/dashboard/proposed-agenda-service.js`, `lib/dream-task-service.js` (modified) — Remove completed blocks from the plan content sent to the model. Proposed Agenda also limits collected project ideas to live projects
- `lib/dashboard/plan-wizard/pace-cards-step-fields.js`, `lib/dashboard/plan-wizard/quarter-name-step-fields.js` (modified) — Leave completed projects off the pace page and the timeline
- `lib/dashboard/plan-wizard/projects-step-fields.js` (modified) — Rows carry `completedAt`. Adds `completionRecordFromRow`, plus `hasEnoughPacedProjects` with `PACED_PROJECT_DISCOVERY_LIMITS` (7 professional, 3 personal)
- `lib/dashboard/plan-wizard/project-card.jsx`, `lib/dashboard/plan-wizard/projects-step.jsx` (modified) — Each card gets a Status column with a Complete/Done toggle. Marking a project done darkens the card, disables emphasis, and fires canvas-confetti once the save succeeds
- `lib/hooks/use-plan-wizard.js` (modified) — `saveProspectDecision` accepts `{ shouldPublish }` and republishes the plan note in the background
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — `handleFindProjects` skips discovery once `hasEnoughPacedProjects` is true
- `lib/dashboard/styles/plan-wizard.scss`, `theme-light.scss`, `theme-dark.scss`, `theme-tokens.scss` (modified) — Styles for the status column and completed card, with new `project-complete` color tokens
- `lib/plan-wizard/README.md` (modified) — Documents the Complete marker
- `test/plan-wizard-project-completion.test.js` (created) — Tests persistence, plan note designation, prompt stripping, progress exclusion, the discovery limits, and the card's Status control

**Task:** Let a Plan Builder project be marked Complete so suggestion surfaces stop drawing from it, and skip discovery when the plan already has enough paced projects.
**Prompt summary:** "update the list of Projects with new design that allows for a Project to have its status designated as 'Complete' ... bypass the lookup of additional Projects ... use the confetti plugin to celebrate the completed project, and darken its background coloring"

---

## 2026-09-24 — Project task store links tasks whose Rich Footnotes carry images

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/util/amplenote-rich-footnote-writing.js` (modified) — `linkLabelFromMarkdown` removes `[^n]:` definition blocks through `parsedRichFootnotes` before flattening, and collapses line breaks along with other whitespace
- `lib/dashboard/project-task-store-markdown.js` (modified) — `projectSectionMarkdown` renders existing tasks as plain-text links with no footnote markers or definitions
- `test/amplenote-rich-footnote-writing.test.js`, `test/project-task-store.test.js` (modified) — Cover task content that carries multiline definitions with captions and images

**Task:** Fix broken task links in the "Project Tasks" store note for tasks whose Rich Footnotes include images.
**Prompt summary:** "Since we are only attempting to link to a task, we can presumably discard the Rich Footnotes from these tasks and just have them included as plain text that links to the relevant task UUID"
**Notes:** A task's `content` includes the footnote definitions its references point at. Before this fix, those multiline bodies went into the link label, and their line breaks ended the label before the link could close. Suggested tasks still renumber and define their footnotes.

---

## 2026-09-24 — Calendar suggestions favor paced projects and follow Plan Builder across the quarter boundary

**Model:** Claude Opus 5.5 (1M context)
**Files created/modified:**
- `lib/dashboard/project-plan-quarter.js` (created) — `resolveProjectPlanQuarter` picks the quarter whose plan seeds suggestions. Within Plan Builder's upcoming-quarter lead window (`isWithinUpcomingQuarterLead`, 15 days), the upcoming quarter wins when only it has Plan Builder projects: builder-marked project headings in its plan note, or live prospects in its vision guide
- `lib/dashboard/proposed-agenda-service.js` (modified) — `_generateFreshSchedule` loads the plan note through the resolver and passes the chosen quarter to project progress and collected ideas. The project prompt now tells the model that "optional" projects come after due ones and that a missing pace is not a reason to suggest work
- `lib/dashboard/project-progress-service.js` (modified) — `loadProjectProgress` accepts `planQuarter`. Focus months are judged from the plan quarter's first day when that quarter has not begun. The new `projectProgressMarkdown` lists weekly pace and status, with paced projects first
- `lib/dashboard/project-progress-model.js` (modified) — `projectProgressEvidence` marks only paced projects due and takes an optional `focusDate`
- `test/project-plan-quarter.test.js` (created), `test/project-progress.test.js` (modified) — Quarter choice, unpaced priority, focus date, and prompt ordering

**Task:** Stop calendar suggestions from surfacing projects without a weekly pace, and use the upcoming quarter's plan when Plan Builder has only built that one.
**Prompt summary:** "We should deprioritize Projects that do not have a specified weekly cadence... If we are within 2 weeks of the end of a quarter, we should check if Plan Builder projects are present in only one of the quarterly plan notes, and if so, that note should be utilized as the canonical blueprint"
**Notes:** Suggestions previously read the target day's quarter, while Plan Builder opens the next quarter 15 days early. The lead window reuses Plan Builder's constant rather than a separate 14 days, so the two can't disagree. Unpaced projects used to count as due whenever they had no completion in the past week, and `ensureDueProjectSuggestions` then forced one onto the day with a "no related task" reason. The old prompt also never included pace, which is why the model said "no recorded weekly pace." The background idea collection (`project-task-collection.js`) still uses the current quarter.

---

## 2026-09-24 — One body-copy size and leading for Proposed Agenda and Dream Task

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/dashboard/styles/global-reset.scss` (modified) — Adds `--dashboard-body-font-size` (13px) and `--dashboard-body-line-height` (1.3), and sets both on `body` so every widget inherits one body size and leading
- `lib/dashboard/styles/theme-tokens.scss` (modified) — `$body-font-size` and `$body-line-height` name those properties; the type-scale comment now says body copy is inherited and that a rule names a size only to step deliberately above it
- `lib/dashboard/styles/proposed-agenda.scss` (modified) — The day summary, list, item text, reason, priority description, and pending line drop their own `font-size`/`line-height` and inherit body copy. `.proposed-agenda-text` keeps its 600 weight, `.proposed-agenda-reason` its secondary color
- `lib/dashboard/styles/dream-task.scss` (modified) — The goals text, card title, card explanation, and LLM attribution do the same. The card title keeps its 500 weight and navy color, the explanation its three-line clamp

**Task:** Reconcile the differing body text in the Proposed Agenda and Dream Task widgets onto one global default.
**Prompt summary:** "The font for body text in proposed-agenda differs from the body font in dream-task. Let's reconcile them to consume a global default for body text, something like 13px and 1.3 line-spacing"
**Notes:** The two widgets had drifted apart on both axes: Proposed Agenda set its list to 14px and its prose to 1.4 leading, Dream Task set its card title to 14px/1.3 and its explanation to 13px/1.5. Both now render at 13px/1.3. `$default-font-size` stays 14px for the empty, loading, and error messages both widgets deliberately set a step above body copy, and the badges, buttons, and controls in each widget still name `$smaller-font-size` — the same 13px, kept explicit because they sit inside chrome that may set its own size.

---

## 2026-09-24 — Plan Builder sends a user with no AI provider to Dashboard Settings

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/hooks/use-llm-provider-access.js` (created) — `useLlmProviderAccess` reports whether any of the three LLM sources is reachable: a configured API key, a development env token, or the Ample Agent Pro plugin. The Agent Pro lookup runs only when no key is configured, and the result reports itself as still checking until that lookup answers
- `lib/dashboard/plan-wizard/provider-key-gate.jsx` (created) — `ProviderKeyGate`, the panel Plan Builder shows in place of its questions, with the link to Dashboard Settings and a Cancel
- `lib/dashboard/styles/provider-key-gate.scss` (created) — Styles for that panel, wrapped in `.provider-key-gate`
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Takes `onOpenSettings`, blocks on a missing provider, and consolidates the eight repeated `!inspectingNoteUuid && !isLoading && !error` render guards into one `rendersPlanContent` flag that also covers the gate
- `lib/dashboard/planning.jsx` (modified) — Takes `onOpenSettings` and closes Plan Builder before sending the user to settings, reopening the same quarter's builder when the popup closes
- `lib/dashboard/dashboard.jsx` (modified) — `handleOpenSettings` accepts an optional callback to run when the settings popup closes, held in `settingsClosedCallbackRef`; `handleSettingsClosed` closes the popup and runs it, on both save and cancel. `PlanningCell` now forwards `onOpenSettings`
- `test/plan-wizard-provider-gate.test.js` (created) — Which provider sources satisfy the gate, and the round trip out to settings and back
- `test/plan-wizard-ui.test.js`, `test/plan-wizard-data-note.test.js` (modified) — Plant an API key in the settings snapshot, since these suites exercise the pages a user with a provider is shown

**Task:** Give a user opening Plan Builder without an LLM API key a link into Dashboard Settings, and make sure the builder uses the refreshed key when they return.
**Prompt summary:** "When the user clicks 'Plan Builder' or invokes it by clicking a quarterly plan, if they do not yet have access to an LLM API key, provide a link that will open the Dashboard Settings, where they can input their API key. Ensure that we use the refreshed key when they return to the Plan Builder after visiting Settings"
**Notes:** The builder closes before settings open rather than layering the popup underneath it: the wizard portals to `document.body` at z-index 1100, above the config popup's 1000, and holds a document-level Escape handler. Reopening mounts a fresh wizard, and `saveSettings` has already mirrored the new key into the embed's settings snapshot through `updatePluginSetting`, so the remounted builder reads it. Ample Agent Pro users keep working with no key, as they did before.

---

## 2026-09-21 — Shared type scale for dashboard styles

**Model:** Grok 4.7
**Files created/modified:**
- `lib/dashboard/styles/global-reset.scss` (modified) — Defines the font-size custom properties on `html`, sets body copy to the default size, and gives headings, `small`, and form controls a size from the scale
- `lib/dashboard/styles/theme-tokens.scss` (modified) — SCSS names for the scale: `$smaller-font-size` (13px), `$default-font-size` (14px), `$large-font-size` (16px), then headings from `$small-heading-font-size` (16px) up by 4px through `$display-heading-font-size` (32px)
- `lib/dashboard/styles/*.scss` (modified) — Hard-coded font sizes now use those tokens. Text that was under 13px is the smaller size. The solid list bullet and the agenda spinner stay relative (`em`); the hollow bullet is `1em` so it cannot fall under the line size. The note-peek checkbox keeps `font-size: 0`

**Task:** Keep dashboard text at 13px or larger, with 14px as the default and 16px where the line can take it, and share one heading scale across components.
**Prompt summary:** "No UI text smaller than 13px. Default 14px, 16px when possible, as global CSS variables. Swap hard-coded sizes for those tokens, and count headings up from a 16px small heading."
**Notes:** Heading steps are 16, 20, 24, 28, and 32px. The mood confirmation icon was 40px and now uses the 32px display heading.

---

## 2026-09-21 — Plan Builder: link to a quarterly note the user already wrote

**Model:** Grok 4.7
**Files created/modified:**
- `lib/plan-wizard/user-edited-plan-note.js` (created) — `planNoteHasUserEdits` and `userEditedPlanNoteUuid` tell a hand-edited quarterly plan note apart from the default template and from Plan Builder's own marked output
- `lib/hooks/use-user-edited-plan-note.js` (created) — Resolves that note's UUID once per quarter the wizard opens
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Header link "View quarterly plan note" after the quarter date, opening the note without publishing
- `lib/dashboard/styles/plan-wizard.scss` (modified) — Header link styles, and the title group wraps so the link can follow the date on a narrow dialog
- `test/user-edited-plan-note.test.js` (created), `test/plan-wizard-ui.test.js` (modified) — Tests for the distinction and for the header link's placement, navigation, and absence

**Task:** Show a way to the quarter's existing plan note when it already differs from the default template by writing that did not come from Plan Builder.
**Prompt summary:** "When the user visits plan-wizard for a quarter with an extant quarterly note different from the default template, include a 'View quarterly plan note' link. For changes that aren't from plan builder, place it in the header after the date label."
**Notes:** The link opens the note as stored. The last page's View Quarterly Plan link still publishes before it navigates.

---

## 2026-09-21 — Plan Builder: open a project on the sources page to see its tasks

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/project-sources.js` (modified) — The summary carries `taskByUuid` (text, note, finished time, important flag) for every considered task. New `withNamedSourceNotes` names untitled notes by handle lookup, up to 40
- `lib/plan-wizard/intent-evidence.js` (modified) — Exports `noteNameFromHandle`
- `lib/plan-wizard/plan-wizard-service.js` (modified) — Names source notes before reporting or returning the sources
- `lib/dashboard/plan-wizard/project-sources-page-fields.js` (modified) — Rows carry `servedTaskUuids`. New `projectTaskItems` resolves them, important and open tasks first, and counts cited tasks not among those read
- `lib/dashboard/plan-wizard/project-sources-page.jsx` (modified) — Project rows with cited tasks open and close on click to list those tasks
- `lib/dashboard/styles/plan-wizard.scss` (modified) — Row toggle, chevron, and task list styles
- `test/plan-wizard-project-sources.test.js`, `test/plan-wizard-ui.test.js` (modified) — Tests for the task index, note naming, task ordering, and opening a project on the page

**Task:** Let the user click a project on the sources page to see the tasks related to it.
**Prompt summary:** "Update the project sources page to allow clicking on a project to see the list of tasks related to it"
**Notes:** Stored projects cite tasks by UUID only, so task text comes from the tasks read for the sources summary. A cited task not among them is counted rather than shown.

---

## 2026-09-21 — Plan Builder: project evidence sources page

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/project-sources.js` (created) — `projectSourcesFromEvidence` summarizes discovery's evidence: distinct tasks and notes considered, the chosen intents, and the notes ranked by important plus recently finished tasks
- `lib/dashboard/plan-wizard/project-sources-page-fields.js` (created) — `sourceProjectRows` lists kept projects by distinct tasks cited, with the chosen cadence's label as the ratified mark. `hasThinSources` flags fewer than 10 notes and tasks combined
- `lib/dashboard/plan-wizard/project-sources-page.jsx` (created) — The "Project evidence sources" page: considered counts, the thin-evidence import warning, intents, important notes, and projects revealed one at a time
- `lib/plan-wizard/plan-wizard-service.js` (modified) — `refreshPlanActionProspects` reports `projectSources` through `onProgress` before the provider call and returns them. New `readPlanProjectSources` collects them without a provider call
- `lib/hooks/use-plan-wizard.js` (modified) — Holds `projectSources` for the session and adds `loadProjectSources`
- `lib/dashboard/plan-wizard/projects-step.jsx` (modified) — "Watch Plan Builder find your projects →" / "View sources →" link under the summary. The discovery progress fill now comes from the wizard shell
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Routes to the sources page, keeping the projects page mounted and hidden beneath it, and measures discovery progress for both pages
- `lib/dashboard/plan-wizard/intent-reading-page.jsx` (modified) — Exports `useStaggeredReveal` and `ReadItemIcon` for reuse
- `lib/dashboard/styles/plan-wizard.scss` (modified) — Sources link and page styles
- `test/plan-wizard-project-sources.test.js` (created), `test/plan-wizard-ui.test.js` (modified) — Tests for the summary, rows, threshold, service progress, and the page during and after discovery

**Task:** Give the user something to watch during the 30+ second project discovery wait, like the intent page's sources.
**Prompt summary:** "Set up a 'View sources' link from the Projects page showing intents, important notes, and relevant projects with task counts, marking ratified ones; show total notes and tasks considered, and warn to import when fewer than 10"
**Notes:** Sources live in memory for the session, not in the Vision Guide. Opened without a pass this session, the page collects them without a provider call.

---

## 2026-09-21 — Plan Builder sidebar: Pro/Personal project counts and a pace ring chart

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/dashboard/plan-wizard/pace-breakdown-pie.jsx` (created) — Ring chart of projects per pace rhythm. A caption beside the ring names the hovered slice in place of a legend
- `lib/dashboard/plan-wizard/wizard-progress-fields.js` (modified) — The Project list row reads "10 Pro projects, 3 Personal" and counts only Focus / Keep warm projects, unless no project has either priority. The Project cadence row now carries `paceSlices` for the chart
- `lib/dashboard/plan-wizard/wizard-progress-sidebar.jsx` (modified) — Draws the pace ring in place of the cadence text summary
- `lib/dashboard/styles/plan-wizard.scss` (modified) — Ring, slice colors, and caption styles
- `test/plan-wizard-progress.test.js` (modified) — Tests for the category split, the priority filter and its fallback, and the pace slices

**Task:** Make the progress sidebar's project rows easier to scan.
**Prompt summary:** "Project list shows '10 Pro projects, 3 Personal'; only include Focus / Keep warm projects unless none were chosen; swap Project cadence for a pie graph with hover to identify categories"
**Notes:** Slice colors are the first five categorical slots of the dataviz reference palette, checked with its validator (all checks pass; contrast against the surface gives a WARN, covered by the caption text and the SVG's aria-label).

---

## 2026-09-21 — Plan Builder: read completed domain tasks for the reading page; trace evidence counts

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/intent-evidence.js` (modified) — `collectIntentEvidence` merges `app.getCompletedTasks(from, to, { taskDomainUUID })` into the domain's task list, because that list carries open tasks only. With no completions, the notes behind the recent tasks are read instead. Logs the task count after each filtering step, plus which note bodies were read or skipped
- `lib/plan-wizard/intent-reading.js` (modified) — `readItemsFromEvidence` lists the recent tasks after the completed ones
- `lib/plan-wizard/plan-wizard-service.js` (modified) — Logs the reading's item counts when it is listed and when it is saved
- `lib/hooks/use-plan-wizard.js` (modified) — Logs the stored reading's counts when the wizard loads
- `test/plan-wizard-intents.test.js` (modified) — Added tests for a domain whose task list omits completions, and for a domain with no completions at all

**Task:** In production, the reading page opened from "View sources" showed themes and directions but an empty Read list.
**Prompt summary:** "I receive only a list of themes and directions, but no 'Read' notes are listed. Ensure we have enough debug logging to piece together how this could occur."
**Notes:** The Read list came only from completed tasks and their notes. Within a domain, completed tasks came only from `getTaskDomainTasks`, which (judging by the other callers here) returns open tasks. So no completions were found, and the prompt reasoned over recent open tasks that the Read list never showed.

---

## 2026-09-21 — Plan Builder: stream themes onto the reading page; ease the reading bar

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/providers/stream-response-text.js` (created) — Reads a server-sent-event response without showing alerts, keeping events that are split across chunks. It reports the accumulated text as it arrives and stops at a single deadline for the whole read
- `lib/providers/fetch-ai-provider.js` (modified) — `llmPrompt` takes an optional `onPartialText`. When it is given and the provider can stream (Anthropic or OpenAI-compatible), the request streams
- `lib/plan-wizard/wizard-prompt-runner.js` (modified) — Passes `onPartialText` to the direct provider leg of the race
- `lib/plan-wizard/intent-reading.js` (modified) — Added `themesFromPartialResponse`, which takes completed theme entries out of partial JSON, and `undismissedThemes`
- `lib/plan-wizard/intent-inference.js` (modified) — The prompt now asks for themes first. Added `onPartialThemes`, which reports each theme as it completes and goes quiet once the race is settled
- `lib/plan-wizard/plan-wizard-service.js`, `lib/hooks/use-plan-wizard.js` (modified) — Pass the streamed themes, minus dismissed ones, through `onProgress` into `intentReading`
- `lib/dashboard/plan-wizard/intent-reading-page.jsx` (modified) — Themes are shown as they arrive instead of waiting for the full answer
- `lib/hooks/use-elapsing-progress.js` (modified) — Added an `easesOut` curve that keeps slowing and never fills before the request ends
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — The reading bar slows from 20s and eases out across the LLM budget plus 15s
- `lib/dashboard/plan-wizard/intent-step.jsx` (modified) — Moved the "View sources" link below the intent boxes
- `test/stream-response-text.test.js` (created), plus `test/plan-wizard-intents.test.js`, `test/plan-wizard-ui.test.js`, `test/elapsing-progress.test.js` and `test/wizard-prompt-race.test.js` (modified)

**Task:** Move the sources link below the intent boxes. Stream the model's answer so themes appear one at a time as they are written. Slow the progress bar near its end so it never fills before the model finishes.
**Prompt summary:** "Move 'View sources' below the intent boxes; stream back the LLM response so themes show up every few seconds; ensure the progress bar slows down closer to the end so it doesn't fill before the LLM timeouts complete."
**Scope:** ~250 lines across 1 new and 10 modified source files, plus tests
**Notes:** Only the direct provider streams. Ample Agent Pro answers through callPlugin in one piece, so when it wins the race the themes arrive with the answer. Gemini streams from a different endpoint, so it is not asked to stream.

---

## 2026-09-21 — Plan Builder: always offer "View sources"

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/dashboard/plan-wizard/intent-step.jsx` (modified) — The link to the reading page is always shown. When no reading is running it reads "View sources →"
- `lib/dashboard/plan-wizard/intent-reading-page.jsx` (modified) — When no reading is stored, the page offers "Read my notes now"
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Stops passing the `intentReading` prop that IntentStep no longer uses
- `test/plan-wizard-ui.test.js` (modified) — Tests the sources link with no stored reading and the button that reads the notes from the empty page. The tab-order test now accepts the link

**Task:** Always offer the sources link on the intent page, since seeing which notes shaped the suggestions can both impress and inform the user.
**Prompt summary:** "We should probably always offer the link to 'View sources' from the 'Intent' page."
**Scope:** ~20 lines across 3 source files, plus tests

---

## 2026-09-21 — Plan Builder reading page: notes read, themes, and directions

**Model:** Claude Opus 5 (1M context)
**Files created/modified:**
- `lib/plan-wizard/intent-reading.js` (created) — Builds the read list (notes and tasks alternating, up to 15), validates the themes the model returns, and turns pin/dismiss judgements into prompt guidance
- `lib/dashboard/plan-wizard/intent-reading-page.jsx` (created) — The "Reading your last quarter" side page. It shows the reads, then the themes, then the directions, one item at a time. Themes can be pinned or dismissed, and a direction can be picked
- `lib/plan-wizard/intent-evidence.js` (modified) — Sampled notes now carry their names, looked up through findNote when task-domain tasks arrive without one
- `lib/plan-wizard/intent-inference.js` (modified) — The prompt asks for up to six themes with task counts and includes the user's pinned and dismissed themes
- `lib/plan-wizard/plan-wizard-service.js` (modified) — `refreshPlanIntentPossibilities` reports the read items through `onProgress` before the model is called. It stores the reading with the professional suggestions and drops dismissed themes. Added `savePlanThemeJudgement`, and the planning context now includes `intentReading`
- `lib/plan-wizard/vision-guide-repository.js` (modified) — Validates the stored reading and theme judgements
- `lib/hooks/use-plan-wizard.js` (modified) — Tracks the progress of the running reading and exposes `intentReading` and `saveThemeJudgement`
- `lib/dashboard/plan-wizard/intent-step.jsx` (modified) — Adds a link to the reading page with a 30-second fill bar while a reading runs, and places a direction picked on the reading page
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Routes to the reading page. The intent page stays mounted but hidden, so unsaved text survives. The bar is measured once with `useElapsingProgress`, so it keeps filling as the user moves between the two pages
- `lib/dashboard/styles/plan-wizard.scss` (modified) — Reading page styles; the two columns stack below 560px
- `test/plan-wizard-intents.test.js`, `test/plan-wizard-ui.test.js` (modified) — Tests for the read list, theme validation, judgement persistence and prompt guidance, the link and progressive page, applying a direction, and keeping a draft

**Task:** While Plan Builder's first page waits on inference, link to a side page that reveals, in order, the notes read, the themes found, and the three directions derived from them. Pinning or dismissing a theme steers what is sent to the model.
**Prompt summary:** "When the user first enters the intent step and the LLMs collect note data, show a link with a progress bar filling in 30 seconds to a new side page showing how their note data was interpreted: notes read (up to ~15), then themes, then the three intents. Directions span the whole page; 'Done' reads 'Return to Plan Builder'."
**Scope:** ~450 lines across 2 new and 8 modified source files, plus tests
**Notes:** Themes come from the same single inference call, so they arrive together with the directions; the page reveals them one at a time. Theme counts are the model's own tally, capped at the number of tasks in the prompt. Judgements are stored in the professional possibilities envelope of the Vision Guide and survive later readings.

---

## 2026-09-21 — Build plan switches to the upcoming quarter 15 days out

**Model:** Grok 4.7
**Files created/modified:**
- `lib/dashboard/build-plan-quarter.js` (created) — Chooses the quarter "Build plan" opens, and what a current-quarter card does in the 15 days before the next quarter when that quarter has no plan yet
- `lib/plan-wizard/mirror-quarter-plan.js` (created) — Copies an upcoming plan note onto the current quarter under this quarter's name, removing the Month-by-Month Breakdown and any heading that is only a month name
- `lib/dashboard/planning.jsx` (modified) — The header action stays on the current quarter until the lead window, then opens the upcoming one. A current-quarter card in that window copies an existing upcoming plan, or opens the upcoming wizard and copies its note back when the user finishes
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Done and View Quarterly Plan publish the note and then run an optional finish hook; Cancel, Escape, and the backdrop still only close
- `test/build-plan-quarter.test.js` (created) — The 15-day boundary, the year rollover, and each card action
- `test/mirror-quarter-plan.test.js` (created) — Monthly targets are removed and the copy is stored under the current quarter's note name
- `test/planning-build-plan.test.js` (created) — The widget's button title, the copy, and which wizard a card opens
- `test/plan-wizard-ui.test.js` (modified) — Done publishes before the finish hook; Cancel does not finish

**Task:** Show the current quarter from Build plan until 15 days before the next quarter, then show the upcoming quarter. In that window, a current quarter with no plan copies the upcoming plan, or builds it in the wizard and copies the finished note back, without monthly targets.
**Prompt summary:** "When the user clicks Build plan, show the current quarter until 15 days prior to the next quarter, then show the upcoming quarter. If they click the current quarter with no plan inside that window, copy the next quarter's plan or open the wizard for next quarter and copy its markdown back with a different name and monthly targets stripped."
**Scope:** ~220 lines of new logic across 4 source files, plus tests
**Notes:** The copied note keeps the plan's own title and projects. Only the Amplenote note name changes, to this quarter's name. Monthly targets are the Month-by-Month Breakdown plus any heading whose text is exactly a month name, which is where an appended month section lands. The wizard's stored answers stay on the quarter that was planned; the current quarter receives the note, not a second Vision Guide.

---

## 2026-09-20 — Personal projects are proposed without a supporting task

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/plan-wizard/prospect-discovery.js` (modified) — Replaces the flat `MINIMUM_RESOLVED_TASKS` gate with `MINIMUM_RESOLVED_TASKS_BY_CATEGORY`, so the two-task citation bar applies to professional candidates only while a personal candidate may cite none; the discovery prompt states the split rule instead of the former blanket requirement
- `test/plan-wizard-prospects.test.js` (modified) — Three cases covering a personal candidate that cites no task, one whose invented citation is filtered while the proposal survives, and one dropped for advancing no personal intent; the existing bar test is renamed to say it covers professional candidates

**Task:** Let personal projects be suggested without supporting tasks, unlike professional ones
**Prompt summary:** "let's remove the category-citation rule for the 'Personal' projects - those projects can be suggested without a supporting task, unlike Professional projects"
**Scope:** ~20 lines changed across 2 files, plus 3 new tests
**Notes:** Prompted by an empty Personal project list despite saved Personal intents. Citations a personal candidate does make are still validated against the evidence, so an invented task UUID is dropped from provenance rather than stored, and the intent link is still required — it is now the only check on a personal proposal's category. A second, untouched cause remains: `collectProspectEvidence` scopes its task pool to `scope.domainUuid` alone, where `intent-evidence.js` additionally collects personally-tagged notes via `personalNoteUuidsInScope`, so personal tasks still do not reach the discovery prompt as evidence.

---

## 2026-09-20 — Plan Builder targets the current quarter and names it in its header

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/planning.jsx` (modified) — The "✨ Build plan" header button now resolves to `quarterlyPlans.current` before `next`, reversing a preference that sent the button's answers to a different scope than the current quarter's card reads; the button's tooltip names the quarter it targets
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — The wizard header renders the targeted quarter beside the title, as `Q3 2026` via `quarterLabel`, kept distinct from the existing `quarterLabel` storage-key string the tooltip and progress bar use
- `lib/dashboard/styles/plan-wizard.scss` (modified) — `.plan-wizard-title-quarter`, nested in the file's single wrapper
- `test/plan-wizard-ui.test.js` (modified) — Asserts the header states the scope's quarter

**Task:** Point Plan Builder at the current quarter, and show which quarter it is targeting in its header
**Prompt summary:** "Let's update Plan Builder: To target the current quarter, and to print out which quarter is being targeted in the header for Plan Builder"
**Scope:** ~15 lines changed across 4 files, plus 1 assertion
**Notes:** Prompted by an empty intent page when opening the current quarter's card: the wizard partitions storage by scope key (`use-plan-wizard.js:31`), and quarter is part of it, so answers entered through the button had been stored against the following quarter all along. This retargets new work to the current quarter but does not move plans already written under the old preference; those remain under the later quarter and are reachable from that card.

---

## 2026-09-20 — Quarter cards open the Plan Builder instead of the plan note

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/planning.jsx` (modified) — The current and next quarter cards now open the Plan Wizard on click. The inline card handler moved to a documented `handleQuarterCardClick`, which opens the wizard whenever the card carries a quarter and year, and falls back to the previous open-or-create-note path only when it does not

**Task:** Make the quarterly-plan widget open Plan Builder rather than the note when the user clicks to open the plan for the current or next quarter
**Prompt summary:** "Update the quarterly-plan component to open Plan Builder instead of opening the note directly when the user clicks to open the plan for current or next quarter"
**Scope:** ~10 lines changed in 1 file
**Notes:** The wizard already resumed from persisted state, so a card for an existing plan opens on the answers stored for that quarter rather than starting over; a card with no note yet starts on the first page, which is what the previous handler did for that case. Reaching the note itself is still one step away through the View Quarterly Plan link on the wizard's final page. `handleOpenPlan` is retained for the fallback branch. The card labels ("📝 Open Plan" / "+ Create Plan") were left unchanged.

---

## 2026-09-19 — Cycling background project refresh with provider-found tasks and superseded ideas

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/project-refresh-schedule.js` (created) — Two-regime selection: a 72-hour staleness window that refreshes every stale project, a cycling fallback that walks all projects oldest-refresh-first, and a 20-second budget that stops the cycling regime after at least one project
- `lib/dashboard/project-task-ideas.js` (modified) — One provider call now asks for both the tasks the model attributes to the project (cited by UUID from a candidate pool) and up to three next-action ideas, each able to supersede an undecided idea via `beforeTask`; found tasks citing an uncitable UUID and unmatched `beforeTask` values are rejected
- `lib/dashboard/project-task-collection.js` (modified) — Selection delegated to the schedule module, a capped pool of unassociated open tasks is offered to the prompt, provider-found tasks join `relatedTaskRecords`/`relatedTasks`, and returned ideas are merged so a superseded one is replaced at its original position
- `test/project-task-store.test.js` (modified) — Four scheduling cases plus provider-found association, in-place idea supersession, a cycling load refreshing the oldest project, and budget-limited stopping

**Task:** After the dashboard finishes loading, serially refresh any project untouched for three days; when none is stale, refresh the oldest project each load and keep going for at least 20 seconds. Ask the LLM for newly found tasks and three task ideas, sending the ideas awaiting decision so a returned idea can name the one it updates.
**Prompt summary:** "we should serially update any project that hasn't had its tasks updated in the past 3 days... spending at least 20 seconds on updating projects... instruct the LLM to send any newly found tasks, and to suggest 3 new tasks... each can specify whether it is a new idea, or an update of a previous task idea, which can be specified as the value of a 'beforeTask'"
**Scope:** ~150 lines of new logic across 3 files, plus 7 tests
**Notes:** The staleness window moved from 20 to 72 hours, and the provider is now consulted on every refresh rather than only when a project ran out of ideas, because finding scattered tasks is work the local name match cannot do. Catch-up is never cut off by the budget: leaving a three-day-stale project unrefreshed is the outcome the window exists to prevent. `candidateTaskRecords` is a prompt-only field and stays out of the store note because `_storedProjectPayload` persists a fixed field list.

---

## 2026-09-19 — Pause viewport-driven widget mounting while the Plan Wizard is open

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/widget-mount-suspension.js` (created) — Module-level suspension switch with counted overlays, a subscriber list, and the `useSuspendWidgetMounting` / `useWidgetMountingSuspended` hooks
- `lib/dashboard/lazy-widget-mount.jsx` (modified) — `LazyWidgetMount` records an intersection that arrives while suspended instead of mounting, and mounts on release; the observer is rebuilt on resume so a widget newly visible behind the overlay still mounts
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Calls `useSuspendWidgetMounting`, so suspension lasts exactly as long as the wizard overlay is mounted
- `test/lazy-widget-mount.test.js` (modified) — Three cases: held-then-mounted on release, re-observation on release, and two overlapping overlays

**Task:** Stop the dashboard's scroll-triggered component loading while the Plan Wizard overlay is open, and load any newly visible components as soon as it closes
**Prompt summary:** "When the plan-wizard is open, let's suppress our usual 'scroll down the dashboard loads a plugin component.' Once the user closes Plan Wizard, we should then immediately check if there are any newly visible components to load"
**Scope:** ~70 lines of new logic across 3 files, plus 3 tests
**Notes:** A module singleton rather than React context because the wizard overlay renders deep inside the Planning widget while the lazy mounts it pauses live across every other widget; the only common provider would be the whole dashboard tree. The release is counted and idempotent so overlapping overlays and StrictMode double-invoked cleanups cannot resume mounting early.

---

## 2026-09-19 — Editable Proposed Agenda dates and quarterly project progress

**Model:** GPT-6
**Task:** Allow choosing the date used to calculate Proposed Agenda, populate a dated note without duplicating existing work, and suggest progress on quarterly projects using Plan Builder pace choices and actual completion evidence.
**Files created/modified:**
- `lib/dashboard/proposed-agenda.jsx`, `lib/dashboard/proposed-agenda-date-control.jsx`, `lib/dashboard/styles/proposed-agenda.scss` — Add the pencil/date form, retain explicit dates, ignore stale generation results, and show projects that have no free calendar slot.
- `lib/dashboard/proposed-agenda-llm-generator.js`, `lib/dashboard/proposed-agenda-note.js` — Read existing dated-note tasks, preserve their commitments, add missing task references, open the populated note, and reuse generated project checkboxes when scheduling.
- `lib/dashboard/proposed-agenda-service.js`, `lib/dashboard/proposed-agenda-archive.js` — Read the selected quarter's complete markdown and Plan Builder evidence, preserve project associations in cached suggestions, and schedule project steps with their identities intact.
- `lib/dashboard/project-progress-model.js`, `lib/dashboard/project-progress-service.js`, `lib/dashboard/project-agenda-suggestions.js` — Reuse Builder project UUIDs, persist identities for hand-authored projects, record related/completed task UUIDs and dates in a quarterly domain progress note, count unique completions against weekly pace, and fill missing due-project suggestions without overlapping obligations.
- `test/project-progress.test.js`, `test/proposed-agenda-note.test.js`, `test/proposed-agenda-widget-range.test.js`, `test/proposed-agenda-next-day.test.js`, `test/proposed-agenda-archive.test.js`, `test/proposed-agenda-llm-generator.test.js` — Cover identities, completion counting, dismissed/reopened tasks, exact weekend dates, late responses, existing task preservation, retries, scheduling reuse, complete Rich Footnotes, and the selected quarter.
- `build/compiled.js` — Rebuild the host-compatible production plugin.

**Validation:** Production build and host boundary passed. The targeted local suite passed 93 tests; all 3 live provider integration tests and 6 production smoke tests passed. Browser inspection could not start because the browser tool reported missing sandbox metadata; date editing was verified with React DOM interaction tests.
**Notes:** Progress notes use `Project Builder Q3 2026 Work Progress` naming (quarter and Task Domain vary). Task counts are explicitly a proxy for weekly blocks. No commits were made by this agent.

---

## 2026-09-18 — Repair duplicated Plan Builder publications after markdown escaping

**Model:** GPT-6
**Files modified:**
- `lib/plan-wizard/quarterly-plan-markdown.js` — Recognize Amplenote-escaped builder markers and template placeholders when replacing generated content and verifying saves.
- `lib/plan-wizard/quarterly-plan-merge.js` — Remove accumulated leading builder title headings while preserving surrounding prose.
- `test/plan-wizard-quarterly-plan.test.js` — Cover escaped save/read round trips, existing duplicate projects and schedule entries, placeholder cleanup, and preservation of authored text.

**Task:** Diagnose duplication in the published Q4 2026 Work Plan and fix the publisher.
**Validation:** All 13 quarterly publication tests and 6 production plugin smoke tests passed; production build passed and refreshed `build/compiled.js`.

---

## [Claude Opus 5 (1M context)] Make project discovery finish inside its budget, and say so honestly when it does not

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/constants/llm-providers.js` (modified) — `FAST_TIER_REASONING_EFFORT` added. OpenAI's fast tier is `gpt-5.6`, a reasoning model rather than a small one like the other entries in `PROVIDER_FAST_MODEL`, so it only behaves as a speed tier with its reasoning budget capped
- `lib/providers/ai-provider-settings.js` (modified) — `fastModelOptions` returns `reasoningEffort`, set only for OpenAI; null for providers whose fast tier is already a small model
- `lib/providers/fetch-ai-provider.js` (modified) — `reasoningEffort` threaded through `llmPrompt` (trailing positional argument, so existing calls are unaffected) and `makeRequest` into `requestBodyForProvider`, which emits `reasoning_effort` only when the resolved provider is genuinely `openai` — the OpenAI branch is also the `default` branch, and an unrecognized field would fail an unmatched provider's request
- `lib/plan-wizard/wizard-prompt-diagnostics.js` (modified) — `wizardLlmOptions` carries `reasoningEffort` through to the race
- `lib/plan-wizard/wizard-prompt-runner.js` (modified) — Each leg now keeps its rejection message as `failureReason` instead of discarding it, and the race throws naming those reasons when every leg that ran failed. A leg that merely had nothing to offer (Agent Pro not installed) states no reason and still resolves null. Without this, a timeout and an empty answer were indistinguishable to the caller
- `lib/plan-wizard/prospect-discovery.js` (modified) — `MAXIMUM_SUBSTANTIATION_LENGTH` and `shortenedSubstantiation` hold a proposal's reasoning to the two lines the page shows it in, cutting at a sentence boundary; multiple substantiation entries are joined before the limit applies so a provider cannot stack past it. Prompt updated to ask for one two-line entry
- `lib/hooks/use-elapsing-progress.js` (created) — Drives the in-flight progress bar from elapsed time, since a provider request reports no progress of its own. Fills toward 40s, then advances at a third of that rate from 30s so it reaches full exactly at the 60s timeout rather than parking at 100% while the request is still running. `progressFractionAtElapsed` is exported separately so the curve is assertable without waiting it out
- `lib/dashboard/plan-wizard/projects-step.jsx` (modified) — Renders the discovery progress bar while `isDiscovering`; `aria-hidden` because the adjacent `role="status"` notice already announces the state
- `lib/dashboard/styles/plan-wizard.scss` (modified) — `.projects-step-discovery-progress` and its fill, nested under the existing wrapper. No CSS transition on width: the rate changes partway through and a transition would restart on each tick
- `test/elapsing-progress.test.js` (created) — Pins the curve at 10s/20s/30s/45s/60s, its continuity at the deceleration point, and the clamp past the timeout
- `test/fast-model-selection.test.js` (modified) — Expectations updated for the new field; adds the OpenAI case that caps reasoning
- `test/wizard-prompt-race.test.js` (modified) — A stated failure now throws rather than resolving null; an unstated one still resolves null; reasoning effort reaches the direct provider alone
- `test/plan-wizard-prospects.test.js` (modified) — Substantiation trimming and the joining of stacked entries

**Task:** Project discovery found a prospect array but page 2 showed no results
**Prompt summary:** "OpenAI discovery finds prospect array but page 2 shows no results", then "Also, update the substantiation to be about two lines instead of 4", then a progress bar defaulting toward 40s and slowing to 1/3 speed at 30s
**Notes:** Two defects behind one symptom. `gpt-5.6` was called with default (medium) reasoning on a 5,121-token prompt against a 60s budget and timed out; separately, the race swallowed that timeout into a null, so `discoverActionProspects` fell through to "Project discovery found no candidate the evidence supports" — blaming the user's evidence for a request that was never evaluated. Three test suites (`dream-task-service`, `plan-wizard-host`, `proposed-agenda-widget-range`) fail on main independently of this work and still do

---

## [Claude Opus 5 (1M context)] Stop the Proposed Agenda regenerating on every return to the dashboard, and make Agenda calendar rows clickable

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/proposed-agenda.jsx` (modified) — `calendarEventsKey` memo keys the calendar events by value (start, end, title, all-day) and replaces the `calendarEvents` array reference in `runGeneration`'s dependency list. `useExternalCalendarEvents` refetches on every `visibilitychange` and `normalizeExternalCalendarEvents` always rebuilds the array via `.map`, so returning to the dashboard produced a new reference and re-ran the LLM even when nothing had changed; this mirrors the `dateRangeKey` treatment already in the file
- `lib/dashboard/agenda.jsx` (modified) — `navigateToEventNote` opens the note named for a calendar event, creating it when absent, and `renderEventItem` gains the click handler and title tooltip it previously lacked (only `renderTaskItem` was clickable). The uuid is extracted from the `findNote`/`createNote` result and passed alone, since a `findNote` handle is not usable across the embed bridge
- `test/proposed-agenda-calendar-refresh.test.js` (created) — Asserts an equal-but-new `calendarEvents` array does not re-run the provider, and that a genuine event change still does; verified to fail against the pre-fix dependency list

**Prompt summary:** "the dashboard re-freshes almost every time you navigate to the dashboard, suggest less aggressive and use the reseed button instead" and "why are not all calendar items clickable in the Task Agenda? if there is no note, it should offer to create one"

---

## [Claude Opus 5 (1M context)] Stop one idea being stored as forty-nine projects, and shrink what a project costs

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/plan-wizard/prospect-similarity.js` (created) — Jaccard overlap of two projects' cited task UUIDs, single-link grouping, and best-match lookup against stored records; the basis for deciding two proposals are one project
- `lib/plan-wizard/prospect-leaf-storage.js` (created) — Translates a prospect leaf between the payload consumers read and the interned form the note stores: per-leaf task/note identity tables with `[taskIndex, noteIndex]` citations, and the five derived fields omitted
- `lib/plan-wizard/prospect-consolidation.js` (created) — Groups a quarter's unjudged proposals by cited evidence and combines each group deterministically, naming the result from the member covering most of the group's vocabulary; a provider is asked only to improve that title, and a failed or unusable answer costs the title rather than the merge
- `lib/plan-wizard/vision-guide-merge.js` (modified) — Matches an incoming proposal by evidence overlap rather than UUID equality; unions evidence and provenance, and re-derives provenance roles from the surviving summary
- `lib/plan-wizard/vision-guide-markdown.js` (modified) — Prospect index leaves scoped per quarter, placement buckets holding `prospectUuids` instead of whole records, month anchoring that skips every quarter's index leaf
- `lib/plan-wizard/vision-guide-repository.js` (modified) — Hydrates and serializes prospect leaves at the fence boundary, validates bucket payloads, adds `clearProspectPlacementSections`
- `lib/plan-wizard/vision-guide-notes.js` (modified) — Retired-schema failure now names the note and says to delete or retag it, since nothing migrates
- `lib/plan-wizard/plan-models.js` (modified) — Schema version 2, `DERIVED_PROSPECT_FIELDS`, provenance constants and `assertProvenanceEntry`
- `lib/plan-wizard/action-prospect.js` (modified) — `provenance` property, validated per entry
- `lib/plan-wizard/prospect-discovery.js` (modified) — Stamps each proposal with the trigger, provider leg, model, and its own summary
- `lib/plan-wizard/wizard-prompt-runner.js` (modified) — Names the winning leg on the result as `wizardPromptSource`
- `lib/plan-wizard/plan-wizard-service.js` (modified) — `consolidatePlanActionProspects`, `removeProspectUuids` on `savePlanProspects`, `triggerAction` threading
- `lib/hooks/use-plan-wizard.js` (modified) — `runExclusivePass` so a generating pass runs once at a time per scope; guards the trigger name against the click event the button hands it; exposes `consolidateProspects`
- `lib/dashboard/plan-wizard/projects-step.jsx` (modified) — `Combine N overlapping suggestions` action, shown only when a category's stored proposals still group, with the grouping memoized against the stored records
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — Passes the consolidation action and its in-flight flag to the projects page
- `lib/dashboard/styles/plan-wizard.scss` (modified) — The combine action shares the discover action's type scale
- `test/plan-wizard-consolidation.test.js` (created) — Overlap measurement, grouping, restatement folding, rejected-project protection, storage round trip, legacy-leaf read, consolidation under a failed and an unusable naming answer, and the end-to-end consolidation
- `test/plan-wizard-ui.test.js`, `test/plan-wizard-prospects.test.js`, `test/plan-wizard-repository.test.js`, `test/plan-wizard-markdown.test.js`, `test/wizard-prompt-race.test.js` (modified) — Concurrency-guard test, distinct evidence for two sibling projects, and assertions updated to the new heading, bucket shape, and schema constant
- `lib/plan-wizard/README.md` (modified) — Overlap matching, provenance, consolidation, interned storage, quarter-scoped leaves, no-migration policy

**Task:** Stop `replaceNoteContent` overflowing on the Vision Guide's Professional prospect leaf, which had reached 188,890 characters against a 100,000-character limit
**Prompt summary:** "figure out how to store data for lib/plan-wizard in a way that won't overflow replaceContent — do we need multiple notes?" then "proceed" on overlap matching, interning, quarter-scoped leaves, consolidation, and provenance
**Scope:** ~900 lines across 16 files, 3 new modules and 1 new test file
**Notes:** Diagnosed from the user's live note: 49 stored records, 48 unjudged, all from 11 discovery passes inside one second; 39% of the leaf was evidence and a further 32% was fields the model recomputes. Multiple notes were not needed — the bound is per section write, and the note itself was already 268KB. Measured on that real leaf, the new path stores it in 24,973 characters across 11 records, and ~19,600 across 8 after consolidation. The concurrency test caught a live bug: `onDiscover` is wired straight to `onClick`, so the click event arrived as `triggerAction` and failed provenance validation, silently discarding every candidate of the pass.

---

## [Claude Opus 5 (1M context)] Inline the client bundle instead of base64-encoding it, guarded by an HTML tokenizer check

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `inline-script-safety.js` (created) — Build-time guard running the HTML tokenizer's script-data state machine over the client bundle; fails the build with the offending byte offset and an excerpt when the bundle would corrupt the embed document
- `lib/embed-html.js` (modified) — Client bundle written into a plain `<script>` element rather than a `data:text/javascript;base64,` script URL; `clientBase64` virtual export renamed `clientScript`
- `esbuild.js` (modified) — Stopped base64-encoding the client bundle; runs `assertInlineScriptSafe` on it before injecting the virtual module
- `test/stubs/client-bundle.js` (modified) — Renamed export to match
- `test/inline-script-safety.test.js` (created) — Ten cases, each asserting the guard's verdict *and* the environment's real HTML parse agree
- `test/production-plugin.test.js` (modified) — Added an end-to-end parse of the embed document the shipped artifact actually produces
- `test/plugin.test.js` (modified) — Assertion updated from the data URI to the inline script
- `doc/size_analysis.md` (modified) — Re-measured

**Task:** Recover the 33% size premium base64 was costing the plugin note's code block, without reintroducing the parsing hazard it was protecting against
**Prompt summary:** "Why are we translating to base64?" → "Yes" (to inlining plus a build-time guard)
**Scope:** ~230 lines across 8 files
**Notes:** `build/compiled.js` 1,193 KB → 966 KB (-227 KB); 1,268 KB → 966 KB (-24%) across both this and the preceding minification change. Base64 entered in d3085cc ("Attempted bugfix", 2026-02-21), the same commit that stopped loading React from esm.sh and bundled it into the client — no rationale was recorded. The hazard is real: inside a `<script>` element, `<!--` puts the HTML tokenizer into script-data-escaped state and a following `<script` escalates to double-escaped, where `</script>` stops closing the element. The bundle contains both ingredients (30 `<!--` from marked's regexes and the Rich Footnote `<!--FNREF:n-->` markers; one `<script` from React DOM's `innerHTML="<script><\/script>"` probe) and survives only because React DOM is bundled ahead of marked — an ordering nobody chose and any import change could invert. esbuild already escapes `</script`, which is why that sequence never appears. Guard verified non-vacuous by appending an unsafe literal to a real client source and confirming the build fails with the byte offset; the four jsdom probes that motivated the design are preserved as tests.

---

## [Claude Opus 5 (1M context)] Minify the host plugin bundle, with a minification-safe plugin expression wrapper

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `esbuild.js` (modified) — Step 2 plugin bundle switched to `minify: true` with `keepNames: true` and `globalName`; replaced the two regex post-processing lines with `wrapAsPluginExpression`
- `host-plugin-boundary.js` (modified) — Allow esbuild's injected `<runtime>` helper module, which `keepNames` introduces and which the guard was counting as an external import; every other external stays a violation
- `test/production-plugin.test.js` (modified) — Replaced the `__require` assertion, which minification had rendered inert, with a check for an unbound `require` global; added a regression test that the artifact evaluates to the plugin object
- `doc/size_analysis.md` (modified) — Re-measured the overview table against the current build

**Task:** Reduce the size of the code block pasted into the plugin note, to lower the chance of memory exhaustion in Amplenote clients
**Prompt summary:** "we need Dashboard to work offline, so I guess that we need to stick to keeping the code in a code block. Let's instead minify the Javascript to reduce the incidence of it creating memory overflows"
**Scope:** ~40 lines across 4 files
**Notes:** `build/compiled.js` 1,268 KB → 1,193 KB (-6%); the host wrapper itself fell 350 KB → 275 KB (-21%), but the already-minified base64 client bundle is 77% of the artifact and unaffected. The wrapper rewrite was required, not incidental: minification renames `plugin_default`, so the previous regex post-processing silently produced an artifact evaluating to `undefined` — which is why `minify: false` had been set on this stage. Verified by evaluating a deliberately broken artifact before relying on the new guard. The two failing tests in the suite (`proposed-agenda-widget-range`, `dream-task-service`) are pre-existing and unrelated, confirmed by stashing.

---

## [Claude Opus 5 (1M context)] Bound a project placement write to one project, at the documented 100k limit

**Files:**
- `lib/plan-wizard/vision-guide-notes.js` (modified) — `MAXIMUM_GUIDE_SECTION_CHARACTERS` lowered from 200,000 to
  the 100,000 characters `app.replaceNoteContent` and `app.insertNoteContent` are documented to throw above
- `lib/plan-wizard/vision-guide-markdown.js` (modified) — replaced `insertProspectMonthSubtree` with
  `prospectMonthAnchorHeading` and `appendProspectMonthSubtree`, which name the sibling a new project/month tree is
  appended to and produce that sibling's new body
- `lib/plan-wizard/vision-guide-repository.js` (modified) — `ensureProspectMonthSection` appends a project tree to
  the last project already placed in the category instead of rewriting the category root
- `test/plan-wizard-prospects.test.js` (modified) — placement targets the previous project's section rather than
  the category root, and a placement write stays proportional to one project when the category holds many
- `test/plan-wizard-ui.test.js`, `test/plan-wizard-data-note.test.js` (modified) — overflow fixtures quote the
  100,000 limit

**Task:** Bill hit "Vision Guide section \"Professional projects and goals\" is 266397 characters; the write limit
is 200000" when removing a project.
**Prompt summary:** "evaluate what write error is causing a section to overflow" then "reference the app
documentation ... to look at the extent to which we can use a different write shape", then "let's begin".
**Scope:** ~40 lines changed across three modules, ~60 lines of new tests
**Notes:** Placing a project rewrote the whole level-one category subtree to insert one ~3.5KB tree. Appending to
the last sibling costs one project's markdown instead. The API offers no insert-before-a-heading primitive, so
project trees are now ordered by placement rather than alphabetically. A category with no project placed yet still
falls back to the root, where the body is the ideas leaf alone.


## [Claude Opus 5 (1M context)] Instrument what the wizard submits, and ask a fast model for it

**Files:**
- `lib/plan-wizard/wizard-prompt-diagnostics.js` (new) — measures a rendered prompt and an evidence bundle, and
  logs the submission profile before the call and the duration against budget after it
- `lib/plan-wizard/prospect-discovery.js` (modified) — `discoverActionProspects` logs its submission and outcome,
  and requests `WIZARD_LLM_MODEL`
- `lib/plan-wizard/intent-inference.js` (modified) — `inferIntentPossibilities` does the same
- `lib/plan-wizard/plan-wizard-service.js` (modified) — `refreshPlanActionProspects` reports per-phase timing, so
  goal read, evidence collection, discovery and save are separable within the one minute budget
- `lib/plan-wizard/plan-models.js` (modified) — added `WIZARD_LLM_MODEL`
- `lib/constants/llm-providers.js` (modified) — registered `gemini-3.8-flash` in `GEMINI_TOKEN_LIMITS`

**Task:** Diagnose why the Projects page still times out on a large task corpus, and try a faster model
**Prompt summary:** "We recently switched to a 60 second timeout on the project page but on my large corpus of
tasks, the page still eventually times out. Let's increase the debuggability of what's happening: log how many
tasks are being submitted to the LLM to evaluate, log the total size of the request, log other details that can
help to formulate how we should revise the prompt in order to finish in under 60 seconds. Let's also try a model
with a better speed profile, let's say Google Flash 3.8"

**Notes:** The submission line is emitted before the provider call rather than after, because a timeout leaves no
response to inspect and that line is the only record of what was asked. Section sizes are labeled by each
section's opening line alone, so the log names which evidence signal is large without reproducing task text.
The user confirmed `gemini-3.8-flash` as the intended model ID; it was not previously in the registry.

---

## [Claude Opus 5 (1M context)] Give the plan wizard's two LLM passes the 60 second timeout they assumed

**Files:**
- `lib/plan-wizard/plan-models.js` (modified) — added `WIZARD_LLM_TIMEOUT_SECONDS`, the single stated timeout
  for both wizard inference passes
- `lib/plan-wizard/prospect-discovery.js` (modified) — `discoverActionProspects` passes `timeoutSeconds` to the
  prompt runner
- `lib/plan-wizard/intent-inference.js` (modified) — `inferIntentPossibilities` passes the same
- `lib/providers/fetch-ai-provider.js` (modified) — `llmPrompt` forwards the caller's `timeoutSeconds` to
  `responseFromStreamOrChunk`, which previously fell back to its own 30s default

**Task:** Diagnose why the Projects page timed out well before its intended 60 second budget
**Prompt summary:** "Upon submitting the Projects page in production, I receive a timeout after what felt like
20 seconds or so, even though I thought we had specified a 60 second timeout for this page"
**Scope:** One new shared constant, threading a timeout through two call sites and one provider seam
**Notes:** Two independent causes. The 60 second value the user remembered exists only as a private
`LLM_TIMEOUT_SECONDS` in `dream-task-service.js` and `proposed-agenda-service.js`, neither of which is on the
wizard's path — the wizard passed no timeout at all and took the provider layer's 30 second default. Separately,
`llmPrompt` bounded only the fetch with the caller's timeout and left the response body read on its own 30
second timer, so even the services that did ask for 60 were capped at 30 for the second half of the request.
That second timeout is the one that produced the bare `Timeout` message in the console.

---

## [Claude Opus 5 (1M context)] Replace the wizard's native form submission, which the sandboxed embed blocks

**Files:**
- `lib/dashboard/plan-wizard/step-navigation.js` (created) — `useRegisteredNavigate`, the hook a step uses to
  publish its save-then-navigate handler to the wizard for as long as it is mounted
- `lib/dashboard/plan-wizard/plan-wizard.jsx` (modified) — holds the mounted step's handler in
  `stepNavigateRef` via `handleRegisterNavigate`; Back and Next are now plain `type="button"` calling
  `handleNavigateStep`, replacing the `form=`/`type="submit"` pairing and the `navigatingFormId` map
- `lib/dashboard/plan-wizard/intent-step.jsx` (modified) — `<form>` to `<div>`, `handleNext` no longer takes a
  submit event, registers through the new hook
- `lib/dashboard/plan-wizard/projects-step.jsx` (modified) — same conversion for `handleNavigate`
- `lib/dashboard/plan-wizard/pace-cards-step.jsx` (modified) — same conversion
- `lib/dashboard/plan-wizard/quarter-name-step.jsx` (modified) — same conversion
- `lib/dashboard/plan-wizard/pace-cards-step-fields.js` (modified) — drop the now-unused form id constant
- `lib/dashboard/plan-wizard/quarter-name-step-fields.js` (modified) — drop the now-unused form id constant

**Task:** Fix the production failure where submitting the wizard's first page never advanced to the next page
**Prompt summary:** "When submitting the first page of lib/dashboard/plan-wizard/ in production, an error
prevents reaching the subsequent page" — with a console screenshot showing the blocked submission
**Scope:** 4 step components converted off native form submission, 1 new shared hook, 1 shell rewired
**Notes:** Amplenote serves the dashboard embed in an iframe sandboxed without `allow-forms`, so the browser
refused the submission outright ("Blocked form submission to '' because the form's frame is sandboxed and the
'allow-forms' permission is not set"). Because the submit event never fired, each step's `onSubmit` handler
never ran and the wizard silently stayed put. The sandbox is set by the host and cannot be changed from the
plugin, so the fix removes the dependency on native submission rather than trying to re-permit it. The
registration effect intentionally has no dependency array: `handleNavigate` closes over current draft state
and is rebuilt each render, so a stale registration would navigate with stale drafts.

---

## [Claude Opus 5 (1M context)] Bridge-safe note handles across every note-writing service

**Files:**
- `test/test-helpers.js` (modified) — `mockApp` now models the embed's postMessage bridge: handles returned
  from `findNote`/`filterNotes`/`searchNotes`/`createNote` are registered in a `WeakSet`, and writes through
  one are dropped while still resolving `true`, as the host does. Writes now return `true` rather than
  `undefined`.
- `lib/dashboard/shared-notes-archive.js` (modified) — normalize the existing-pins-note handle
- `lib/dashboard/proposed-agenda-archive.js` (modified) — normalize the existing-monthly-note handle
- `lib/dashboard/proposed-agenda-decision-log.js` (modified) — normalize the existing-decision-note handle
- `lib/dashboard/energy-per-habit-cache.js` (modified) — normalize in `loadHabitCache` and `ensureCacheNote`
- `lib/recent-notes-service.js` (modified) — normalize the existing-daily-note handle
- `lib/graveyard-service.js` (modified) — normalize in `findOrCreateGraveyardNote` and the retired-tasks note
- `lib/dream-task-service.js` (modified) — normalize both non-create branches of `_resolveDreamTaskNoteHandle`
- `lib/plan-wizard/vision-guide-notes.js` (modified) — correct a comment that claimed every other service
  already normalized; at the time it was written, none of them did
- `doc/code_conventions.md` (modified) — new section stating the rule and why the fixture enforces it

**Task:** Generalize the Vision Guide `{ uuid }` fix — audit every note-writing service for the same
bridge-handle defect, and make the test fixture model the bridge so the defect cannot ship again
**Prompt summary:** "How to utilize the finding that the latest change finally unlock the means to open Plan
Builder" - audit for other instances, then fix the fixtures
**Scope:** 7 services fixed at 9 call sites, plus fixture and documentation
**Notes:** Every affected resolver had the same shape - the create branch built a `{ uuid }` literal (safe)
while the existing-note branch returned the bridge's own object (broken), so each bug appeared only on the
second and later runs. The habit cache was worst affected: its incremental section refresh writes exclusively
through the existing-note path. Verified by reverting the Vision Guide fix against the stricter fixture: 80
additional tests fail, where before the fixture change the same revert broke none. Full suite holds at the
3 pre-existing failures (573 passing); `npm run build` and the production smoke test pass. 

## 2026-09-08 — Fix Plan Builder bootstrap writing through a non-writable note handle

**Model:** Claude Opus 5 (1M context)
**Files created:** none
**Files modified:**
- `lib/plan-wizard/vision-guide-notes.js` — Rebuild the write target in `replaceGuideSection` as a bare
  `{ uuid }` literal and reject a handle carrying no uuid.
- `test/fixtures/plan-wizard-app.js` — Return structured-clone-shaped handles from `findNote`/`filterNotes`
  and treat a write addressed by such a handle as the unearned success the host reports.
- `test/plan-wizard-repository.test.js` — Cover fresh bootstrap, adoption of an interrupted run's empty note,
  and the missing-uuid refusal.

**Task:** Diagnose and fix "Plan Builder could not read its saved Vision Guide" in production
**Prompt summary:** "Error attempting to open plan builder in production"
**Scope:** ~14 lines of logic, ~68 lines of test/fixture changes
**Notes:** Bootstrap forwarded the handle returned by `findNote` straight into `replaceNoteContent`. In production
  every app call crosses the embed's postMessage bridge, which structured-clones its arguments, so that handle was
  not a writable reference; the host reported a successful write it never performed and the guide read back empty
  with no error to catch. The fixture previously leaked its internal note objects, which is why tests passed. The
  three suites failing on `main` (`dream-task-service`, `plan-wizard-intents`, `proposed-agenda-widget-range`) were
  already failing before this change and are untouched.

---

## 2026-09-07 — Clarify project focus bars and expose project context

**Model:** GPT-5.6 Sol
**Files created:** none
**Files modified:**
- `lib/dashboard/plan-wizard/quarter-name-step-fields.js`,
  `lib/dashboard/plan-wizard/project-focus-window-fields.js` — Cycle five bar colors and carry prior priority,
  pace, weekday, deadline, category, and reasoning details into an HTML-safe tooltip.
- `lib/dashboard/plan-wizard/project-focus-window.jsx` — Show the project tooltip immediately and expose a
  resize cursor over the final 30 pixels of each bar.
- `lib/dashboard/styles/plan-wizard.scss`, `theme-tokens.scss`, `theme-light.scss`, `theme-dark.scss` — Add a
  canary/orange/red/purple/teal palette and strengthen the middle-month contrast in both themes.
- `test/plan-wizard-quarter-name.test.js` — Cover five-color cycling and escaped project tooltip details.
- `build/compiled.js` — Rebuild the distributable plugin with the updated Plan Builder client and theme.

**Prompt summary:** "Use five visible colors for Roughly when? bars, show a resize cursor over their last 30px,
increase middle-column contrast, and immediately tooltip full project context from previous steps."

## 2026-09-07 — Build and style the "done enough for today" wizard page

**Model:** Claude Opus 5
**Files created:**
- `lib/dashboard/plan-wizard/done-enough-fields.js` — The catalog of daily-sufficiency conditions and release
  activities, and the composition and parsing that carry a selection through the single stored answer text.
- `lib/dashboard/plan-wizard/done-enough-conditions.jsx` — The radiogroup card of conditions, including the
  field that appears when Custom condition is chosen.
- `lib/dashboard/plan-wizard/done-enough-preview.jsx` — The panel that reads a qualifying day back in the
  wording the chosen condition produces, with the scene drawn from theme tokens.
- `lib/dashboard/plan-wizard/done-enough-step.jsx` — The page itself, replacing the shared single-answer
  component for this step; holds the draft, composes the answer, and saves it.
**Files removed:**
- `lib/dashboard/plan-wizard/quarter-answer-step.jsx` — Superseded; the quarter-name page keeps the shared
  field rules in `quarter-answer-fields.js`.
**Files modified:**
- `lib/dashboard/plan-wizard/wizard-steps.js` — The final step's title, summary, and implementing file.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Route the step to the new page; the input hints and placeholder
  it used to supply now live with the page's own copy.
- `lib/dashboard/styles/plan-wizard.scss` — Styles for the two-column page: eyebrow and optional badge,
  condition rows and their selected state, release chips, and the preview panel and its scene.
- `test/plan-wizard-ui.test.js` — Cover choosing a condition and activities, restoring both on reopening, a
  written condition, and Not now leaving the question unanswered.

**Prompt summary:** "Add styles to the final plan-wizard step, reusing classes from the other plan builder
components, so the user can optionally choose criteria for when they have done enough for one day."

## 2026-09-07 — Make project focus windows optional and directly draggable

**Model:** GPT-5.6 Sol
**Files created:**
- `lib/dashboard/plan-wizard/project-focus-window-fields.js` — Pure pointer geometry and optional-window
  transformations for month placement, edge hit testing, movement, and removal.
**Files modified:**
- `lib/dashboard/plan-wizard/quarter-name-step-fields.js` — Preserve empty ranges while translating stored
  month labels into timeline drafts.
- `lib/dashboard/plan-wizard/project-focus-window.jsx` — Add month-click placement, 25-pixel edge resizing,
  interior whole-bar dragging, Remove controls, and applied-result pulses.
- `lib/dashboard/plan-wizard/quarter-name-step.jsx`, `lib/dashboard/styles/plan-wizard.scss` — Increase timeline
  separation, emphasize the middle month, align row actions, and animate successful range edits.
- `test/plan-wizard-quarter-name.test.js`, `test/plan-wizard-ui.test.js` — Cover empty/removable ranges,
  month-click creation, bounded whole-bar movement, persistence, and release pulses.
- `build/compiled.js` — Rebuild the distributable plugin with the updated Plan Builder client.

**Prompt summary:** "Improve Roughly when? spacing and month delineation; make ranges removable and creatable by
clicking an empty month; drag bars by their interior; pulse after resize or move."

## 2026-09-07 — Stop dev section writes from doubling blank lines

**Model:** GPT-5.6 Sol
**Files created:** none
**Files modified:**
- `dev/dev-app.js` — Restrict markdown heading whitespace matching to spaces and tabs so section boundaries
  stop before blank lines instead of copying those lines into both sides of every replacement.
- `test/dev-app.test.js` — Repeat a Vision Guide section write twenty times and verify its heading-to-JSON
  spacing stays constant.
- `notes/e8f55153-d133-4a56-a099-518634af5d70.md` — Normalize whitespace-only gaps before JSON fences,
  removing 264,319 duplicated newline characters while preserving and validating all nineteen JSON payloads.

**Prompt summary:** "Review the oversized disk-backed data note and proceed with fixing the exponential
blank-line growth that causes sections to exceed the 200,000-character write limit."

## 2026-09-07 — Resolve the nested Plan Wizard note-editor import

**Model:** GPT-5.6 Sol
**Files created:** none
**Files modified:**
- `lib/dashboard/plan-wizard/plan-wizard.jsx`, `test/plan-wizard-data-note.test.js` — Import the shared editor
  from its `dashboard/note-editor` path so both esbuild environments resolve it from the `lib` root.

**Prompt summary:** "The previous agent left an error: Could not resolve note-editor. Review the project import
rules and accommodate the different dev and production environments."

## 2026-09-07 — Link overflowed Vision Guide writes to the data note

**Model:** Cursor Grok 4.6
**Files created:**
- `lib/dashboard/plan-wizard/plan-save-error.jsx` — Save failures include an Open data note link when a Vision
  Guide UUID is known.
- `lib/dashboard/styles/note-editor.scss` — Editor styles live on the `.note-editor` root so they apply inside
  the wizard overlay as well as the planning widget.
- `test/plan-wizard-data-note.test.js` — In the dev environment the link opens the full note in a contentEditable
  field.

**Files modified:**
- `lib/plan-wizard/vision-guide-notes.js` — Overflow errors carry `noteUuid` so the UI can link without parsing
  the message.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Shared save-error alert; the data-note link opens NoteEditor in
  the dev environment.
- `lib/dashboard/note-editor.jsx` — Dev note view uses a contentEditable field so a large Vision Guide can be
  read in full.
- `lib/dashboard/plan-wizard/intent-step.jsx`, `projects-step.jsx`, `pace-cards-step.jsx`,
  `quarter-name-step.jsx`, `quarter-answer-step.jsx` — Save-error copy moves to the shared alert.
- `lib/dashboard/styles/plan-wizard.scss`, `planning.scss` — Link styling; editor rules leave the planning
  stylesheet.
- `test/plan-wizard-ui.test.js`, `test/plan-wizard-repository.test.js`, `test/fixtures/plan-wizard-app.js` —
  Overflow errors expose the note UUID; production clicks navigate to the Amplenote URL.

**Prompt summary:** "Upon trying to save values for Pace, received error about the write limit. Let's include a
link to the data note when this occurs, including in dev environment where we should be able to see the full
data store note in a contentEditable element"

## 2026-09-07 — Name the quarter from Focus projects and sketch when each runs

**Model:** Cursor Grok 4.6
**Files created:**
- `lib/dashboard/plan-wizard/quarter-name-step-fields.js` — Draft three name ideas from Focus titles, stagger
  per-project windows, clamp them on or before a sprint deadline, and map the bar onto `focusMonths`.
- `lib/dashboard/plan-wizard/quarter-name-step.jsx` — Chip picker plus Write my own, with a month-range timeline.
- `lib/dashboard/plan-wizard/project-focus-window.jsx` — One project's draggable start/end bar.
- `test/plan-wizard-quarter-name.test.js` — Name ideas, deadline clamps, color cycling, and save detection.

**Files modified:**
- `lib/dashboard/plan-wizard/wizard-steps.js` — Quarter-name copy matches the drafted-from-answers page.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Routes quarter-name through its own form; enough-for-today stays
  on the shared one-line answer page.
- `lib/dashboard/styles/plan-wizard.scss` — Name chips, dashed custom field, and cycling timeline bars.
- `test/plan-wizard-ui.test.js` — Cover Focus-based ideas, persisted months, deadline footnotes, and custom names.

**Prompt summary:** "For the Quarter name step, suggest 3 ideas based on Focus projects, and for each active
project offer a slider for when the user might focus on each; cycle colors; default dates before a deadline"

## 2026-09-07 — Drive wizard step titles and summaries from WIZARD_STEPS

**Model:** Cursor Grok 4.6
**Files created:** none
**Files modified:**
- `lib/dashboard/plan-wizard/intent-step.jsx`, `lib/dashboard/plan-wizard/projects-step.jsx`,
  `lib/dashboard/plan-wizard/pace-cards-step.jsx`, `lib/dashboard/plan-wizard/quarter-answer-step.jsx` —
  Each page reads `title` and `summary` from `wizardStepFromKey` instead of hardcoding them.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Quarter-answer routing keeps field copy (hints, placeholder)
  and passes `stepKey` so that page can look up heading copy.
- `lib/dashboard/styles/plan-wizard.scss` — Intent summary uses the shared muted paragraph style and spans
  the two-column grid like the heading.
- `test/plan-wizard-ui.test.js` — Each step renders the WIZARD_STEPS title and summary.

**Prompt summary:** "Update the various step components to consume WIZARD_STEPS from
lib/dashboard/plan-wizard/wizard-steps.js for its title (\"title\") & the paragraph text below the title
(\"summary\")"

## 2026-09-07 — Place unchosen projects in Awaiting approval and gate pace cards

**Model:** Cursor Grok 4.6
**Files created:** none
**Files modified:**
- `lib/plan-wizard/plan-models.js` — `isValidatedActionProspect` recognizes Focus and Keep warm.
- `lib/plan-wizard/vision-guide-markdown.js` — Month headings reuse `monthLabelFromMonthKey` /
  `monthKeyFromDateInput`; placement chooses Awaiting approval or Rejected.
- `lib/plan-wizard/vision-guide-repository.js`, `lib/plan-wizard/plan-wizard-service.js` —
  `savePlanProspects` writes every task bucket for a saved project, including empty ones, so a UUID cannot remain
  in a previous section after it moves.
- `lib/dashboard/plan-wizard/pace-cards-step-fields.js` — Pace cards include unvalidated projects only while
  fewer than three Focus or Keep warm projects exist.
- `test/plan-wizard-markdown.test.js`, `test/plan-wizard-models.test.js`, `test/plan-wizard-prospects.test.js`,
  `test/plan-wizard-ui.test.js` — Cover placement moves, empty sibling buckets, and pace gating.

**Prompt summary:** "Use [uuid] Awaiting approval for projects with no focus level; write every section even if
empty so one UUID cannot occur in multiple sections; show unvalidated pace cards only when there are fewer than
three Focus/Keep warm projects; reuse date-utility month helpers"

## 2026-09-07 — Keep declined projects off the pace page and in Rejected

**Model:** Cursor Grok 4.6
**Files created:** none
**Files modified:**
- `lib/plan-wizard/plan-models.js`, `lib/plan-wizard/vision-guide-markdown.js`,
  `lib/plan-wizard/vision-guide-repository.js`, `lib/plan-wizard/plan-wizard-service.js` — Not now and Remove write
  the ActionProspect into a `[uuid] Rejected` Vision Guide bucket, creating the month/project tree with the four
  task headings the brainstorming note specified.
- `lib/dashboard/plan-wizard/pace-cards-step-fields.js` — Pace cards omit declined projects so they are not paced.
- `lib/plan-wizard/prospect-evidence.js` — Discovery treats Not now like other declined projects and will not
  repropose them.
- `test/plan-wizard-markdown.test.js`, `test/plan-wizard-prospects.test.js`, `test/plan-wizard-ui.test.js` —
  Cover heading names, the Rejected payload, and the pace page omitting a Not now project.

**Prompt summary:** "When the user chooses Not now or Remove, it should not be present on the pace-cards page;
it should be written to the [prospect uuid] Rejected section"

## 2026-09-07 — Give the plan wizard more width on a phone

**Model:** Cursor Grok 4.6
**Files modified:**
- `lib/dashboard/styles/plan-wizard.scss` — Phone and tablet viewports keep a 10px overlay gutter, keep Plan Builder
  on one line, and hide each project's Remove control so the name field can use the full card width.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Removed the header Close button; tapping the backdrop or pressing
  Escape still dismisses the wizard.
- `test/plan-wizard-ui.test.js` — Asserts the Close control is gone and the intent page tab order no longer
  accounts for it.

**Prompt summary:** "on mobile leave 10px on each side of the popup; Plan Builder must not wrap; remove Close from
the header; hide Remove on projects on mobile"

## 2026-09-07 — Highlight default weekdays from the chosen project pace

**Model:** Cursor Grok 4.6
**Files modified:**
- `lib/dashboard/plan-wizard/pace-cards-step-fields.js` — Choosing Two focused blocks per week starts with Tuesday
  and Thursday highlighted; One substantial block per week starts with Wednesday. Deadline sprint and Maintenance
  only start with no days highlighted. Clicking a day still toggles it on or off from that starting set.
- `lib/dashboard/plan-wizard/project-pace.jsx`, `lib/dashboard/styles/plan-wizard.scss` — Pressed weekday chips use
  the same filled success treatment as other selected wizard controls so the default days read as highlighted.
- `test/plan-wizard-ui.test.js` — Covers default highlights, click overrides, and clearing days when switching to a
  sprint or maintenance rhythm.

**Prompt summary:** "when Two focused blocks or One substantial block per week are chosen, highlight one or two days
which can be changed by user clicks; Deadline sprint and Maintenance only start with no days highlighted"

## 2026-09-07 — Persist development intents and turn project proposals into sortable cards

**Model:** GPT-5.6 Sol
**Files created:**
- `lib/plan-wizard/action-prospect.js`, `lib/plan-wizard/goal-set.js`,
  `lib/plan-wizard/intent-possibility.js`, `lib/plan-wizard/prospect-task.js` — Give each persisted planning model
  its own module and behavioral contract instead of colocating all four classes in `plan-models.js`.
- `lib/dashboard/plan-wizard/project-card.jsx` — Isolate each project card behind `memo`, stable rendered-field
  comparison, and card-local optimistic priority/save state so choosing one priority does not redraw or disable
  sibling cards.

**Files modified:**
- `doc/plan-wizard-implementation-plan.md` — Updated the implementation inventory to list the four dedicated
  model modules and describe `plan-models.js` as shared validation infrastructure.
- `dev/dev-app.js`, `dev/dev-server.js`, `lib/util/browser-dev-app.js` — Fixed the file-backed note initialization
  path used in development. A Vision Guide bootstrap intentionally passes `section.heading: null`; the Node dev
  app wrote the file and then threw while logging `heading.text`, while the HTTP layer also discarded false write
  results. Headingless initialization now logs safely, and failed file writes propagate back to the wizard instead
  of being reported as saved.
- `lib/dashboard/plan-wizard/projects-step-fields.js`, `lib/dashboard/plan-wizard/projects-step.jsx`,
  `lib/dashboard/plan-wizard/plan-wizard.jsx`, `lib/dashboard/styles/plan-wizard.scss`,
  `lib/hooks/use-plan-wizard.js` — Present stored project proposals in a responsive two-column card grid.
  Each card has persisted Focus, Keep warm, and Not now controls; choosing one records the corresponding priority
  and affirms a proposal awaiting judgement. The intent page now uses the wizard's shared Next button as its form
  submission: Next persists changed answers, advances into project discovery only after a successful write, and
  replaces the removed Save answers and Find my projects actions. The first-page Back action is omitted, and its
  suggestion and Close controls are excluded from keyboard tab order. Project cards no longer show intent
  checkboxes; custom projects inherit their category's intent links, reveal priority choices as soon as they have
  text, and save through Back or Next instead of a separate Save projects action. Discovery controls now sit
  below each category's cards, with spacing between the grid and add-project control. Returning from Projects now
  enables Next immediately from the persisted intents, even while the project discovery request is still running.
  The wizard header now follows the supplied progress design with a bullseye and Plan Builder label, one dot per
  step, and an elongated success-colored marker for the current step. Load failures now separate the summary,
  record-specific validation detail, and recovery guidance instead of concatenating a bare assertion. Priority
  decisions use a card-local save path that does not toggle the page-wide saving state; stable callbacks and
  rendered-field memoization prevent unchanged sibling cards from rendering during the resulting context update.
  Same-named props forwarded to wizard subcomponents use concise `{ ...{ propName } }` spreads.
- `lib/plan-wizard/plan-models.js`, `lib/plan-wizard/plan-wizard-service.js`,
  `lib/plan-wizard/prospect-discovery.js` — Added the source-note priority and retirement spellings, and ask
  discovery for at least six supported projects across categories without relaxing the two-task evidence
  requirement. ActionProspect now normalizes and
  validates all original source fields—including plural substantiations, related note/task identities, source enum
  columns, and both refresh timestamps. `approvalStatusEm` and `priorityEm` are the sole status/priority columns;
  the undeployed unsuffixed variants and temporary enum values were removed outright. Discovery persists its
  explanation as a substantiations array for direct card rendering. `plan-models.js` now contains only shared
  constants and validation utilities; repository, inference, discovery, merge, and tests import model classes from
  their dedicated modules. Stored prospect validation identifies the Professional/Personal category and project
  title when reporting an invalid record.
- `test/browser-dev-app-prompt.test.js`, `test/dev-app.test.js`, `test/plan-wizard-prospects.test.js`,
  `test/plan-wizard-ui.test.js` — Added coverage for rejected browser writes, personal-intent restoration from an
  archived Vision Guide file after recreating the dev app, the six-project discovery target, and durable card
  priority decisions. Added UI coverage for Next-based intent persistence, first-page navigation, removed actions,
  the reduced intent-page tab order, category discovery placement, custom-project priorities, source-field
  explanations, hidden intent links, Back/Next project saves, returning to stored intents during discovery, and
  the five-dot header progression. Added coverage for contextual stored-project errors and structured load-failure
  messaging, plus a deferred-write check proving sibling cards and wizard navigation remain interactive while one
  priority decision saves.

## 2026-09-06 — Present the plan wizard as a modal, and style its five pages

**Model:** Claude Opus 5 (1M context)
**Files created:**
- `lib/dashboard/styles/plan-wizard.scss` — The wizard's first stylesheet. Covers the modal shell and all five
  pages; until now every page rendered with browser default styling. Shared rules cover the four page roots
  together so the sequence reads as one form rather than five separately-built ones, and the two distinctions the
  UI must not lose are carried visually: an inferred suggestion is tinted apart from a generic default, and a
  proposed project is drawn as provisional next to a chosen one.

**Files modified:**
- `lib/dashboard/planning.jsx` — The wizard no longer replaces the planning widget's body. It renders as a fixed
  overlay in both the ready and still-loading branches, so the widget stays visible underneath and opening the
  wizard does not wait on the quarterly plans having loaded.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Wrapped the page in a backdrop and marked it up as a dialog
  (`role`, `aria-modal`, label). Added Escape-to-close and backdrop-click-to-close, matching the other dashboard
  popups. A click inside the dialog is ignored, so editing a field cannot dismiss the wizard. The modal is
  portaled to `document.body`: `position: fixed` is contained by any ancestor carrying a transform, filter, or
  will-change, so rendered in place the modal stayed trapped in the planning widget's stacking context and the
  neighboring widgets painted over it regardless of z-index.
- `lib/dashboard/plan-wizard/intent-step.jsx`, `lib/dashboard/plan-wizard/quarter-answer-step.jsx` — Goal lines
  and the two quarter-wide answers are one-line text inputs rather than textareas. Each of these answers is a
  phrase — a goal, a quarter's name, a daily bar — and a box sized for paragraphs invited more than the question
  wants; Enter also no longer inserts a newline into a goal.
- `test/plan-wizard-ui.test.js` — Added a modal-presentation block: that the modal is portaled to the body and
  torn down with the wizard, the dialog markup, Escape and backdrop dismissal, that a click inside does not
  dismiss, and that no answer is captured in a textarea. Because the wizard portals out of its mount point,
  tests now query the document body and the mount point is only what gets unmounted. Consolidated the two typing
  helpers into one now that every wizard field is an input.

## 2026-09-06 — Build the plan wizard's four remaining pages on ActionProspect persistence

**Model:** Claude Opus 5 (1M context)
**Files created:**
- `lib/dashboard/plan-wizard/projects-step.jsx` — The projects page: name the concrete work behind each saved
  intent and tie it to the outcomes it advances. Projects the user names are stored as `humanProvided` prospects,
  and the page already distinguishes an inferred proposal from a chosen one so discovery's output can appear in
  the same list later. It states plainly that nothing was derived from the user's notes, rather than presenting an
  empty list as though a search had run and found nothing.
- `lib/dashboard/plan-wizard/projects-step-fields.js` — Maps draft rows onto `ActionProspect` records: which rows
  are live, what editing an inferred proposal means (it becomes `humanAffirmed`, since the user has taken a
  position), and what a removal writes (`humanRejected`, retained so the idea is not reproposed).
- `lib/dashboard/plan-wizard/themed-weekdays-step.jsx` — Assigns each project's `preferredWeekdays`. The emphasis
  is stored on the projects themselves rather than in a separate weekday table, because the agenda's real question
  is which work suits today. With no projects saved the page says so instead of rendering an empty grid.
- `lib/dashboard/plan-wizard/quarter-answer-step.jsx` — One component serving both single-answer pages, "Name the
  quarter" and "When have you done enough for today?", so the save, retry, and reseed behavior is written once.
  Both questions are optional and the page never blocks Next.
- `lib/dashboard/plan-wizard/quarter-answer-fields.js` — The draft-versus-stored comparison behind those two
  pages, which disables a save that would rewrite identical text and add a note revision for nothing.

## 2026-09-06 — Add the plan wizard entry button and scaffold its remaining steps

**Model:** Claude Opus 5 (1M context)
**Files created:**
- `lib/dashboard/plan-wizard/wizard-steps.js` — The ordered five-step sequence a user passes through to populate a
  Quarterly Plan, each step carrying its title, one-line summary, the `implementationFile` naming the component
  that owns its screen, and (for the four unbuilt ones) the milestone that has not shipped. The intent step's file
  exists; the other four name where their component will live, so a reader can go from a step to its code, or to
  the path the next milestone should create. Declaring the sequence in one place lets the shell show honest
  progress and gives each future milestone an obvious place to attach its component.
- `lib/dashboard/plan-wizard/pending-step.jsx` — Placeholder page for a step whose milestone is not implemented.
  It names the missing milestone rather than showing empty inputs, so a user is never led to believe an answer was
  recorded or that unbuilt work already ran.

**Files modified:**
- `lib/dashboard/planning.jsx` — Add a "✨ Build plan" action to the widget's top bar, using the shared
  `headerActions` prop and `widget-header-action` class, so the wizard has an explicit entry point instead of only
  opening implicitly when a quarter card without a plan note is clicked. The button targets the next quarter and
  is offered only in the populated state, so the wizard cannot relaunch itself.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Route between steps: hold the current step key, render `IntentStep`
  for the intent step and `PendingStep` otherwise, show an "N of 5" progress indicator, and add Back/Next controls
  that stop at either end. `WIZARD_STEPS` changed from a string array to the step definitions and is re-exported
  from here; no consumer outside the wizard read it.
- `test/plan-wizard-ui.test.js` — Four tests covering step navigation: the opening position and disabled Back, an
  advance that names the unbuilt milestone, returning to the intent step with saved answers intact, and Next
  stopping at the final step.

**Task:** Add a Quarterly Goals top-bar button to begin intent gathering, and scaffold the pages a user passes
through, per `doc/plan-wizard-implementation-plan.md` and `doc/plan-wizard-next-steps.md`
**Prompt summary:** "add a button to the top bar of Quarterly Goals component to begin the Intent Gather & Plan
building process. Ensure that we have the pages scaffolded that the user should pass through"
**Scope:** Two new files (~60 lines), step routing in the shell, one header action, four new tests
**Notes:** 15 plan-wizard UI tests pass, the production build and bundle smoke test pass, and the full suite leaves
only the two pre-existing failures (`dream-task-service.test.js:185`, `proposed-agenda-widget-range.test.js`).
Styling remains outstanding: no plan-wizard stylesheet exists yet, so the new step chrome is unstyled like the
intent page.

---

## 2026-09-06 — Build the plan wizard's first page

**Model:** Claude Opus 5 (1M context)
**Files created:**
- `lib/hooks/use-plan-wizard.js` — Embed-side adapter over `plan-wizard-service`: reads stored goals and cached
  suggestions on mount and only runs inference when nothing is cached or the user asks, discards responses whose
  scope the user has since left by comparing a request token held in a ref, and retains user input on a save
  failure so the caller can offer a retry.
- `lib/dashboard/plan-wizard/plan-wizard.jsx` — Wizard shell: names the quarter and domain being planned, routes
  to the current step, and offers reload on a load failure. Resuming shows persisted answers.
- `lib/dashboard/plan-wizard/intent-step.jsx` — The first page. Suggestions fill the focused field but become a
  chosen intent only on save; personal is optional; secondary goals take the next rank in their category. Draft
  text is reseeded only on a scope change or a successful save, so a background inference response cannot discard
  what the user is typing. A single `capturedAt` is held across a retry, since the merge treats an older or tied
  timestamp as a no-op. "Find my projects" stays disabled because project discovery does not exist yet.
- `lib/dashboard/plan-wizard/intent-step-fields.js` — Draft-field ↔ `GoalSet` mapping (ranks, tombstones for
  cleared answers, optional personal category), kept out of the component so it is testable without rendering.
- `test/plan-wizard-ui.test.js` — Eleven tests over the real persistence stack, substituting only the provider:
  suggestion selection, optional personal answers, secondary ranks, save failure and retry, reopening, cached
  suggestions not re-running inference, a superseded domain's response being discarded, and a late response not
  overwriting typed text. The last two were confirmed to fail when their guards are removed.

**Files modified:**
- `lib/dashboard/planning.jsx` — Launch the wizard for a quarter with no plan note yet; an existing plan keeps its
  navigation path. Reset the wizard when the task domain changes.
- `lib/dashboard/dashboard.jsx` — Pass `taskDomainName`/`taskDomainUUID` to `PlanningCell` so the wizard receives
  the domain identity it persists under.
- `dev/dev-app.js` — Honor `filterNotes` tag and archived-group arguments for file-backed notes, and accept
  `createNote`'s third `options` argument so `{ archive: true }` is recorded in frontmatter.
- `dev/dev-server.js` — Forward the archive flag through `/api/note-create`, and add `/api/note-filter` so a
  browser client can find notes it created by tag and group.
- `lib/util/browser-dev-app.js` — Forward the archive option, and answer a tag query through the dev server, since
  tagged notes the client creates live in the notes directory rather than in the in-memory samples.

**Task:** Step 2 of `doc/plan-wizard-next-steps.md` — the wizard's first page, its hook, entry point, and tests
**Prompt summary:** "let's continue implementing the plan-wizard-next-steps"
**Scope:** ~4 new modules plus a test suite; dev-app changes confined to standard note APIs
**Notes:** Built against the plan's prose description rather than the brainstorming note's `1 of 5` mockup, which
shows a different interaction (card triage, "Sort them, don't write them") than the free-text page the
implementation plan and persistence layer describe. Confirmed with the user before building. The mockup's "Still
part of your plans?" stale-item section was deferred. `plan-wizard.scss` is deliberately not written yet: the
visual pass awaits the design. Full suite leaves only the two pre-existing failures the handoff doc names.

---

## 2026-09-06 — Implement intent evidence collection and inference

**Model:** Claude Opus 5 (1M context)
**Files created:**
- `lib/util/amplenote-rich-footnotes.js` — Host-compatible Rich Footnote parser: definitions with multiline prose
  and fenced code, empty description links, nested references with cycle protection, and reported missing
  identifiers. Kept independent of the browser-only markdown renderer.
- `lib/plan-wizard/intent-evidence.js` — Bounded evidence collection: genuinely completed domain tasks with a
  window that widens from one month to three, recent-task supplementation, dismissed/crossed-out filtering,
  personal-tag path-segment matching, calendar fallback, planning-note exclusion, and recorded coverage.
- `lib/plan-wizard/intent-inference.js` — Prompt construction that quotes evidence as data, provider invocation
  through the existing `fetch-ai-provider`, response validation into `IntentPossibility` instances, confidence
  ceilings for thin evidence, and the documented evidence-free personal defaults.
- `test/amplenote-rich-footnotes.test.js`, `test/plan-wizard-intents.test.js` — Footnote resolution, window
  widening, outcome filtering, personal-tag boundaries, sparse-evidence defaults, provider failure and malformed
  responses, and end-to-end refresh, all with deterministic provider responses.

**Files modified:**
- `lib/plan-wizard/plan-wizard-service.js` — Added `refreshPlanIntentPossibilities`, which collects evidence,
  infers both categories, and persists each snapshot through the existing merge path.
- `test/fixtures/plan-wizard-app.js` — Supported tag-less `filterNotes` queries and task-domain task retrieval.
- `lib/plan-wizard/README.md`, `doc/plan-wizard-implementation-plan.md` — Documented the new API, evidence and
  inference semantics, and the updated milestone status.
- `build/compiled.js` — Rebuilt with the existing production build and host-boundary guard.

**Validation:** 38 plan-wizard and footnote tests passed, plus the production bundle smoke test; `npm run build`
succeeded, so the new modules stay inside the host dependency boundary. Two failures in
`test/dream-task-service.test.js` and `test/proposed-agenda-widget-range.test.js` were confirmed pre-existing on
a clean `main` and are unrelated to this work. No commits were made.

**Scope:** Evidence collection and suggestion generation. The wizard UI, its hook, and the planning-card entry
point remain the next milestone, so inference is currently reachable only through the service API.

---

## 2026-09-06 — Implement first-pass goal storage and retrieval

**Model:** OpenAI GPT-6
**Files created:**
- `lib/plan-wizard/plan-models.js` — Native `GoalSet` and `IntentPossibility` classes with validating constructors,
  JSON serialization checks, record UUIDs, and explicit/default planning periods.
- `lib/plan-wizard/plan-wizard-service.js` — Read goals, upsert timestamped human choices, and save independent
  category-specific suggestion snapshots using the existing host app or generic embed proxy.
- `lib/plan-wizard/vision-guide-markdown.js` — Heading/fence-aware JSON storage, annual skeletons, and preservation
  of prose surrounding owned payloads; no duplicated markdown table parser.
- `lib/plan-wizard/vision-guide-merge.js` — Ranked goal uniqueness, stable identities, newest-capture wins,
  deletion tombstones, and independent inference snapshots.
- `lib/plan-wizard/vision-guide-notes.js` — Archived guide discovery by metadata, stable scope tags for interrupted
  initialization, and exclusively section-targeted writes.
- `lib/plan-wizard/vision-guide-repository.js` — Serialized local read/merge/write operations, ancestor recovery,
  validation, and write verification.
- `lib/plan-wizard/README.md` — Consumer API examples, current scope, storage semantics, and concurrency limits.
- `test/fixtures/plan-wizard-app.js` and four `test/plan-wizard-*.test.js` suites — Model, markdown, repository,
  generic embed bridge, and standalone host compatibility coverage.

**Files modified:**
- `CLAUDE.md`, `doc/code_conventions.md` — Updated the attribution convention at the user's direction: authorship
  belongs only in this log. Removed attribution labels from this task's new files and methods.
- `doc/plan-wizard-implementation-plan.md` — Recorded the implemented first slice, validating native classes,
  and generic bridge integration; `doc/amplenote-rich-footnotes.md` retains its guidance without attribution labels.
- `lib/plugin.js` — Documentation cleanup only; no new `onEmbedCall` cases or runtime imports.
- `build/compiled.js` — Rebuilt with the existing production build and host-boundary guard.

**Validation:** All 28 datastore tests and 21 plugin/production smoke tests passed. `npm run build` succeeded.
The standalone service was bundled, checked with the host dependency guard, and exercised in a VM without React,
browser globals, or a module loader. A dedicated archived Amplenote API-verification note confirmed headingless
initialization, parent/child replacement, sibling preservation, and literal JSON round trips. `git diff --check`
passed. No commits were made.

**Scope:** Top-level chosen goals and supplied intent possibilities. Project/task lifecycle persistence, inference
generation, wizard UI, history rollover, and template population are subsequent work. Local queues do not provide
cross-device transactions; malformed/ambiguous storage throws instead of being overwritten.

---

## 2026-09-05 — Record Proposed Agenda approvals/rejections and feed them back to the LLM

**Model:** Claude claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/proposed-agenda-decision-log.js` (created) — Archived, Task-Domain-scoped note holding one month
  heading + table per month (`| DateTime | Approved/rejected | Task suggested | Proposed agenda theme or prompt |`),
  with append (de-duplicated), parse, and a trailing-two-month markdown read for the prompt.
- `lib/dashboard/proposed-agenda-archive.js` — `updateProposedTaskStatuses` now returns the keys whose status
  actually changed, so a decision is logged exactly once per real transition.
- `lib/dashboard/proposed-agenda-llm-generator.js` — Every widget schedule/approve/dismiss writes its decision rows.
- `lib/dashboard/proposed-agenda-service.js` — Replays the last two months of decisions into the schedule prompt,
  and detects suggestions accepted outside the widget (the calendar reports no accept callback) by noticing a
  still-pending cached suggestion whose task has since been committed to the day.
- `lib/util/date-utility.js`, `lib/dashboard/energy-per-habit-analysis.js` — Moved `monthKeyFromMonthLabel` /
  `monthLabelFromMonthKey` into the shared date utility (re-exported for habit callers) so the host-side decision
  log does not import the habit analysis module.
- `test/proposed-agenda-decision-log.test.js`, `test/proposed-agenda-decision-prompt.test.js` (created) — Note
  naming/format, monthly sections, de-duplication, pipe escaping, the two-month look-back in the prompt, and
  calendar-side approval detection.

**Task:** Keep a durable record of which Proposed Agenda suggestions the user approved and rejected, and let the
LLM learn from the last two months of it.
**Validation:** `npm run build` succeeded; the full Jest suite passed 428/429 (the one failure, a live-LLM
`dream-task-service` plan-name assertion, fails identically on the unmodified tree), plus the host-boundary and
production-bundle smoke tests.

---

## 2026-09-05 — Remove the production React require and log calendar suggestion requests

**Model:** OpenAI GPT-6
**Files created/modified:**
- `lib/util/calendar-utility.js`, `lib/hooks/use-external-calendar-events.js` — Moved calendar normalization
  helpers out of the React hook so host-side services can use them without importing React.
- `lib/dashboard/proposed-agenda-obligations.js`, `lib/recommendation-context/day-recommendation-context.js`,
  `test/calendar-events.test.js` — Updated normalization imports to the shared utility.
- `esbuild.js` — Reject external runtime imports in the host bundle before writing the production artifact.
- `lib/plugin.js` — Log incoming suggestion ranges, task domain, and task counts through the console logging setting.
- `test/production-plugin.test.js` (created) — Evaluate the shipped bundle without a module loader and verify
  suggestion request logging with logging enabled and disabled.
- `build/compiled.js` — Rebuilt the production plugin without the dynamic require helper.

**Cause:** Commit `766ee89` introduced the host-side suggestion action, which transitively imported calendar
normalization from a React hook. The host build externalizes packages, so esbuild emitted `__require("react")`.
**Task:** Remove the production-breaking dynamic require at its source and add suggestion request diagnostics.
**Validation:** Production build succeeded; 103 tests passed across 11 related suites, including isolated bundle
evaluation without `require`. The existing live-LLM integration suite was excluded.

---

## 2026-09-05 — Simplify Proposed Agenda calendar-range integration

**Model:** OpenAI GPT-5.6
**Files modified:**
- `lib/dashboard/proposed-agenda-range.js` — Reused shared date parsing/midnight helpers, applied the day cap after
  weekend filtering, inlined the single-use heading formatter, and shortened method documentation.
- `lib/dashboard/proposed-agenda-suggest-action.js` — Inlined single-use priority/result helpers, removed an
  unnecessary merge, and prevented a supplied past-only range from falling back outside the visible window.
- `lib/dashboard/proposed-agenda-llm-generator.js` — Made `proposedTaskKey` the shared row-key implementation and
  inlined single-use status-writing and state-application helpers.
- `lib/dashboard/proposed-agenda-archive.js`, `lib/dashboard/proposed-agenda-service.js`,
  `lib/dashboard/proposed-agenda.jsx`, and `lib/plugin.js` — Trimmed duplicated implementation commentary.
- `test/proposed-agenda-date-range.test.js` — Added regressions for weekend-aware capping and past-only ranges.
- `build/compiled.js` — Rebuilt generated plugin output.

**Task:** Reduce duplication and commentary without changing the Proposed Agenda calendar integration's features.

---

## 2026-09-05 — Expose the Proposed Agenda through Amplenote's `suggestScheduledTasks` action

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/proposed-agenda-range.js` (created — turns a `{ endAt, startAt }` calendar window into the days
  worth planning (`proposedAgendaDaysInRange`: past days dropped, weekends skipped unless the window holds nothing
  else, capped), drives `generateProposedAgenda` once per day with an `onDayComplete` hook, stamps each day's
  obligations with `targetMidnightSeconds`, and merges the per-day results back into the single shape the widget
  renders. Also groups merged rows into per-day blocks for the widget's day headings)
- `lib/dashboard/proposed-agenda-suggest-action.js` (created — the plugin-side action body: seeds the settings
  singleton from plugin-side `app.settings`, reads the "Today's priority" theme the user last chose on the
  Dashboard, builds each day's immovable obligations from the host's `scheduledTasks`, publishes each day through
  `app.context.setScheduledTasks` as it lands, and returns `{ endAt, explanation, startAt, taskUUID|task }`)
- `lib/plugin.js` (modified — the `suggestScheduledTasks` action, which never throws: a failure degrades to no
  suggestions rather than surfacing an error inside the user's calendar)
- `lib/dashboard/proposed-agenda.jsx` (modified — an optional `dateRange` prop threaded into generation, keyed off a
  primitive so a fresh object literal cannot re-trigger a range of LLM calls; rows render as per-day blocks, headed
  only when more than one day is planned; schedule/dismiss decisions route to the record for the row's own day)
- `lib/dashboard/proposed-agenda-llm-generator.js` (modified — `activityKey` is day-aware, `mergedAgendaRows` orders
  by day before time and confines the "already elapsed" cutoff to today, `runProposedAgendaGeneration` plans every
  day of an optional range, and `recordProposedRowStatuses` writes each row's status to its own day's record. Also
  adds the `logIfEnabled` import the file used but never imported)
- `lib/dashboard/proposed-agenda-archive.js` (modified — `proposedTaskKey` gained the same day prefix, so restored
  scheduled/dismissed decisions still line up with the rows on screen)
- `lib/dashboard/proposed-agenda-service.js` (modified — every validated activity now carries a duration (30m when
  the model omits one) and a one-sentence explanation (a slot-based sentence when the model omits one), and the
  prompt marks `startTime`, `durationMinutes`, and `reason` as required)
- `lib/dashboard/styles/proposed-agenda.scss` (modified — day-block spacing and the uppercase day heading)
- `test/proposed-agenda-date-range.test.js` (created — window expansion (weekday/weekend/past/cap/absent), the
  suggestion contract (start, duration-derived end, task, explanation), theme selection and its default, progressive
  publishing, obligation avoidance, the duration/explanation fallbacks, and day-aware keying/ordering/grouping)
- `test/proposed-agenda-widget-range.test.js` (created — the widget renders one un-headed block without a range,
  one headed block per day with one, a duration-bearing row per day, and does not regenerate on an equivalent range)
- `build/compiled.js` (rebuilt), `AI_CONTRIBUTIONS.md` (modified — this entry)

**Task:** Integrate the Proposed Agenda with `suggestScheduledTasks` so Amplenote's calendar can ask the plugin what
to do with the days it is showing.
**Prompt summary:** "Adapt the proposed-agenda.jsx to accept an optional date range, which is passed from
suggestScheduledTasks; use the theme as was last specified on the Dashboard to inform the nature of the suggestions;
ensure that each suggested task has both a start time and duration; include a one-sentence explanation for why the
suggestion is worth affirming; use app.context.setScheduledTasks to progressively add the tasks."
**Notes:** The calendar and the widget share one generator, so they cannot drift on theme, obligation avoidance, or
the archived record of what was proposed. The window is planned at most 3 days deep from the action (one LLM round
trip per day, with the host waiting), which is why the progressive publish matters: day one reaches the calendar
while later days are still drafting. Full suite: 403 passing; the one failure
(`dream-task-service.test.js` plan-note name pattern) predates this change and is unrelated.

---

## 2026-08-07 — Collapse the mobile Task Domain bar behind an expand toggle

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/task-domains.jsx` (modified — an `expanded` state plus a `RefreshDomainsButton` helper; every pill
  still renders, with the selected one (or the first, when the active uuid matches nothing) marked
  `task-domain-item--mobile-visible`, so collapsing is a class flip rather than a conditional render. Picking a
  domain collapses the bar again)
- `lib/dashboard/styles/task-domains.scss` (modified — a `breakpoint($breakpoint-tablet)` block hides the unselected
  pills, reveals the expand toggle, and swaps the worded refresh label for a muted glyph. The toggle mirrors
  `.task-domain-item` font size, padding, and border so it is exactly as tall as the pill beside it)
- `test/task-domains-mobile.test.js` (created — mobile-visible marking and its fallback, the expand/collapse class
  flip, collapse-on-select, no toggle for a single domain, and both refresh spellings)
- `build/compiled.js` (rebuilt), `AI_CONTRIBUTIONS.md` (modified — this entry)

**Task:** On mobile, show only the selected Task Domain, an expand icon that reveals the rest, and a refresh icon as
the least prominent of the three.
**Prompt summary:** "hide all Task Domains behind an 'Expand' icon, besides the selected Task Domain" — followed by
"that expand icon is very tiny indeed" and "make it the same height as the selected task domain next to it".
**Notes:** Verified in the dev server at a 400px viewport: collapsed bar, expanded bar, collapse-on-select, and an
unchanged 1400px desktop bar.

---

## 2026-08-07 — Close the remaining embed reporting gaps (boot, bridge calls, stalled init)

**Model:** Cursor Opus 5
**Files created/modified:**
- `lib/embed-html.js` (modified — the Sentry loader now installs window error listeners synchronously, ahead of the
  client bundle, and queues events until `Sentry.init` runs, so a failure during module evaluation or first mount is
  reported rather than dropped; it drains that queue itself when the client bundle is what failed)
- `lib/util/sentry-reporting.js` (revised — queue-aware capture with tag/extra separation, `capturePluginFailure` which
  rebuilds an Error from plugin-side frames, `observeEmbedCall` for passive bridge-call observation, and
  `installDashboardSentryReporting`/`drainSentryQueue` to adopt and flush the loader's queue)
- `lib/plugin.js` (modified — `onEmbedCall` resolves an `{ embedCallFailed, error, errorAction, errorStack }` envelope so
  the embed can tell a real bridge failure from a service result carrying an `error` key, and can report a useful stack;
  dropped the unconditional `console.error` that duplicated `logIfEnabled`)
- `lib/dashboard/dashboard-load.jsx` (modified — the production `app` Proxy routes every call through `observeEmbedCall`,
  giving per-method failure counts for calls whose results widgets never inspect)
- `lib/dashboard/dashboard.jsx` (modified — init failures report with plugin-side stacks, and a 30s watchdog reports an
  init that never settles, which previously produced an indefinite spinner and no telemetry at all)
- `lib/data-service.js` (modified — `initFailures` records carry the stack; removed a defensive try/catch around
  `setLoggingEnabled` that could only swallow, never help)
- `test/sentry-reporting.test.js`, `test/plugin.test.js` (modified — cover queueing before init, stack preservation,
  bridge observation including the "result merely has an error key" case, and the error envelope shape)
- `build/compiled.js` (rebuilt), `AI_CONTRIBUTIONS.md` (modified — this entry)

**Task:** Review the preceding Sentry work for coverage gaps, report anything that could plausibly fail without wrapping
calls that have no failure mode, and bring comment/JSDoc width back in line with `doc/code_conventions.md`.
**Prompt summary:** "Are there any ways you would improve the changeset — use Sentry to report any errors that could
plausibly occur, but not wrap calls where there is no known opportunity to fail."
**Notes:** Amplenote's `renderEmbed` fallback stays unreported on purpose: it returns static HTML with no JavaScript, and
string concatenation has no plausible failure mode worth instrumenting. Default Sentry integrations remain disabled so
the SDK does not wrap console/DOM/fetch on the memory-constrained devices where OOM kills already occur.

---

## 2026-08-07 — Mobile embed error handling + Sentry reporting

**Model:** Cursor Grok 4.5
**Files created/modified:**
- `lib/plugin.js` (modified — keep all of `onEmbedCall` inside try/catch and always resolve
  `{ error }` so mobile hosts that do not reject `callAmplenotePlugin` still surface failures)
- `lib/data-service.js` (modified — soft-fail mood/tasks/plans/settings branches during init so a
  single Amplenote API failure cannot take down the whole dashboard load)
- `lib/util/sentry-reporting.js` (created — embed-side capture helpers over `window.Sentry`)
- `lib/embed-html.js` (modified — optional async Sentry CDN loader when `SENTRY_DSN` is set)
- `lib/dashboard/dashboard-load.jsx` (modified — install window error / rejection handlers)
- `lib/dashboard/dashboard.jsx` (modified — report init `{ error }` / rejects and widget boundary
  crashes to Sentry + Plausible `dashboardInitError`)
- `esbuild.js`, `dev/dev-server.js`, `.env.example` (modified — inject optional `SENTRY_DSN`)
- `test/plugin.test.js`, `test/sentry-reporting.test.js` (modified/created — soft-fail + `{ error }`
  return path and Sentry helper coverage)
- `AI_CONTRIBUTIONS.md` (modified — this entry)

**Task:** Follow Amplenote plugin-API author guidance for mobile: never rely on thrown
`onEmbedCall` exceptions rejecting the embed bridge; return `{ error }` and add embed-side Sentry
for visibility into exceptions inside the plugin iframe.
**Prompt summary:** "Adjust our mobile error handling & reporting per the suggestions from the
author of the plugin API we are integrating with"

---

## 2026-08-04 — Task Domain-specific Goal Coach and Proposed Agenda caches

**Model:** OpenAI GPT-5.6
**Files created/modified:**
- `lib/dashboard/dashboard.jsx` and `lib/dashboard/dream-task.jsx` (modified — pass the active Task
  Domain name/UUID into Goal Coach, include the domain name in its daily data-note title, reload on
  domain changes, and ignore stale async results from the prior domain)
- `lib/dashboard/dream-task-internals.js` (modified — remove the single-caller date-only note-name helper)
- `lib/dashboard/proposed-agenda.jsx`, `lib/dashboard/proposed-agenda-llm-generator.js`, and
  `lib/dashboard/proposed-agenda-service.js` (modified — carry domain identity through generation,
  cache reads/writes, and scheduled/dismissed lifecycle updates)
- `lib/dashboard/proposed-agenda-archive.js` (modified — include Task Domain name in monthly note
  titles and Task Domain UUID in each cache-record identity and proposal-history lookup)
- `test/dream-task-actions.test.js` and `test/proposed-agenda-archive.test.js` (modified — verify
  domain-specific Goal Coach naming and cross-domain Proposed Agenda cache isolation)
- `build/compiled.js` (rebuilt)
- `AI_CONTRIBUTIONS.md` (modified — this entry)

**Task:** Prevent Goal Coach and Proposed Agenda from reading cached results generated for a different
Task Domain.
**Prompt summary:** "Since quarterly-plan is task domain-specific, Goal Coach and Proposed Agenda are
as well; incorporate the Task Domain name into their data notes so caches cannot cross domains."

---

## 2026-08-04 — Domain-scoped quarterly plans + Goal Coach completed-task filter

**Model:** Cursor Grok 4.5
**Files created/modified:**
- `lib/util/quarterly-plan-notes.js` (created — `${label} ${domain} Plan` naming, legacy
  `${label} Plan` lookup, and `setNoteName` migration onto the default/Work domain)
- `lib/util/task-domain-utility.js` (modified — `activeTaskDomainInfo`, `defaultDomainUuid`,
  `migrationDomainNameFromDomains`)
- `lib/dream-task-service.js` (modified — skip cached suggestions whose Amplenote task is already
  completed/dismissed/missing; load the domain-scoped quarterly plan; dedupe by task UUID/title and
  exclude still-open cached UUIDs from regeneration candidates so Complete top-ups cannot double-card)
- `lib/data-service.js` (modified — `_findQuarterlyPlans` / create-plan helpers are Task Domain-
  specific; `switchTaskDomain` returns refreshed `quarterlyPlans`)
- `lib/dashboard/proposed-agenda-service.js` (modified — domain-scoped quarterly plan load)
- `lib/dashboard/planning.jsx` (modified — widget/card labels include the Task Domain; reset month
  UI when the domain changes)
- `lib/dashboard/dashboard.jsx` (modified — apply domain-switch quarterly plan payload)
- `test/quarterly-plan-notes.test.js`, `test/dream-task-completed-filter.test.js` (created)
- Related proposed-agenda / DreamTask test stubs updated for `QN YYYY Work Plan` names
- `AI_CONTRIBUTIONS.md` (modified — this entry)

**Task:** Stop Goal Coach from re-suggesting completed tasks, and scope quarterly planning notes
(and their consumers) to the active Task Domain with one-time legacy rename.
**Prompt summary:** "ensure Goal Coach confirms the task has not already been completed; update
Goal Coach, proposed-agenda, and quarterly goals to be Task Domain-specific; migrate legacy plans"

---

## 2026-08-03 — Note Peek list styling and clickable title

**Model:** Cursor Grok 4.5
**Files created/modified:**
- `lib/dashboard/styles/note-peek.scss` (modified — `bullet-list-item` / `number-list-item` /
  `check-list-item` with `indent-N` markers and counters matching ample-editor-app; hide
  material-icon heading anchors and link icons that otherwise render as raw text; title-link hover)
- `lib/dashboard/note-peek.jsx` (modified — widget title and note-name subtitle become
  `app.navigate` links to the chosen note once a selection exists)
- `test/note-peek-widget.test.js` (modified — cover title/subtitle navigation)
- `AI_CONTRIBUTIONS.md` (modified — this entry)

**Task:** Make Note Peek render host list HTML like the editor, and open the note from the header.
**Prompt summary:** "ensure bullet-list-item and indent-n are interpreted akin to ample-editor-app;
update the title of the note-peek widget to be a clickable link that navigates to the note"

---

## 2026-08-03 — Registry-derived widget headers and a shared source of truth for widget sizing

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/styles/widget-sizings.scss` (created — the grid's column count and the height a cell
  takes per unit of the user's vertical size setting, plus `widget-minimum-height()` /
  `widget-maximum-height()` and the mixins that emit the `horizontal-N-cell`/`vertical-N-cell` geometry)
- `lib/dashboard/widget-wrapper.jsx` (modified — `icon`, `title`, and `subtitle` now default to what
  `WIDGET_REGISTRY` says about `widgetId`; an explicit prop still wins)
- `lib/constants/settings.js` (modified — `widgetIconFromId` tolerates an unregistered id instead of
  throwing; new `widgetSubtitleFromId` for a widget's fixed tagline)
- `lib/dashboard/layout-profiles.js` (modified — `visibleSubtitle` on the Goal Coach entry, and the
  Revisit Candidate icon set to the 📝 its header was already showing rather than a second 📌)
- `lib/dashboard/styles/dashboard.scss` (modified — `.grid-cell` and the mobile reset include the shared
  sizing mixins; the grid's `repeat()` reads the shared column count)
- `lib/dashboard/styles/note-peek.scss` (modified — dropped its own per-cell width/height floors, which
  restated the cell's; its mobile clipping bound now reads the shared per-cell heights)
- `lib/dashboard/{agenda,calendar,day-sketch,debug-console,dream-task,energy-per-habit,graveyard,`
  `layout-picker,mood,no-config-upsell,note-peek,peak-hours,planning,proposed-agenda,quick-actions,`
  `quotes,recent-notes,shared-notes,victory-value}.jsx` (modified — 32 `WidgetWrapper` calls no longer
  pass `icon`/`title`, `NoConfigUpsell` no longer forwards them, and Goal Coach's local `widgetIcon()`
  registry lookup is gone; calls short enough to fit one line were collapsed)
- `test/widget-wrapper-defaults.test.js` (created — registry icon/title/subtitle defaults, `visibleTitle`
  preference, per-prop overrides, and the unregistered-widgetId fallback)
- `build/compiled.js` (rebuilt)

**Task:** Default the widget header from the registry, and give per-cell sizing one home.
**Prompt summary:** "Update WidgetWrapper so that it sets default title, icon and subtitle props based on
the widgetId ... so they don't need to include icon/title/subtitle, only the props that are unique to a
particular widget"; "note-peek.scss looks to be setting CSS variables for height & other
component-sizing properties that I expect already have a source of truth in another stylesheet ... a good
home for such data that could be found & reused by components might be widget-sizings.scss"
**Notes:** The compiled `.grid-cell` geometry is byte-identical after the SCSS refactor, so no widget
changed size. Two header icons move to what the registry says: Debug Console gains 🐛 (it passed none)
and Energy Per Habit shows 🔋 rather than ⚡, which also stops it colliding with Quick Actions in the
layout popup. Note Peek's old mobile floor had leaked outside its media query (the large-phone fallback
prefixed only the last selector of a comma list, so 260px applied at every width); the rewrite ends that.

---

## 2026-08-03 — Note Peek widget

**Model:** claude-opus-5[1m]
**Files created/modified:**
- `lib/dashboard/note-peek.jsx` (created — widget: whole-body note chooser before a note is picked, the
  host-rendered note HTML afterwards, plus a title-bar settings icon that changes the note)
- `lib/dashboard/note-peek-service.js` (created — note selection read/write through the widget's setting,
  the `type: "note"` selector prompt, and note HTML resolved via `app.htmlFromContent`)
- `lib/dashboard/styles/note-peek.scss` (created — min width/height floors keyed off the
  `horizontal-N-cell`/`vertical-N-cell` classes, `overflow: hidden` clipping, and element styles for the
  host's `ample-editor` markup, whose editor stylesheet is not present inside the embed)
- `lib/dashboard/layout-profiles.js` (modified — `note-peek` registry entry, up to 4x2 tiles)
- `lib/dashboard/dashboard.jsx` (modified — Note Peek cell wired into the widget grid)
- `lib/data-service.js` (modified — include the Note Peek selection in the init settings snapshot so the
  widget can read its note synchronously on mount)
- `lib/util/browser-dev-app.js` (modified — dev shims for `htmlFromContent` and the `type: "note"` prompt
  input, plus Note Peek config parsing at init)
- `test/note-peek-widget.test.js` (created — chooser/prompt/persistence, stored-note render on mount, note
  switching, cancellation, host render failure, and empty-note coverage)
- `build/compiled.js` (rebuilt)

**Task:** Add a Note Peek dashboard widget that displays the rendered contents of a note the user chooses.
**Prompt summary:** "new NotePeek component that displays the markdown-rendered contents of a note; use
app.htmlFromContent; overflow: hidden what does not fit; use the automatically applied module class names
to define min height/width; clicking an unconfigured widget pops an app.prompt with a note selector, and
afterwards a settings icon in the title bar changes the note; store the choice in app.setSetting."
**Notes:** All rendering is the host's — `app.htmlFromContent` returns HTML, so no markdown is parsed
plugin-side. The dev app has no host to ask, so its `htmlFromContent` shim approximates it with marked.
The selection lives in `widgetConfigKey("note-peek")` as `[noteUUID, noteName]`.

---

## 2026-08-02 — Shared recommendation context for Goal Coach and Proposed Agenda

**Model:** GPT-5.5
**Files created/modified:**
- `lib/recommendation-context/day-recommendation-context.js` (created — shared derivation of prior same-weekday
  completion patterns, all-day event context, travel/conference/vacation classification, research-note snippets,
  date-named note exclusion, and cache fingerprints)
- `lib/recommendation-context/recommendation-instructions.js` (created — converts shared context into LLM prompt
  instructions with all-day travel overrides taking precedence over routine completion patterns)
- `lib/util/calendar-utility.js`, `lib/util/json-utility.js`, and `lib/util/task-domain-utility.js` (created —
  reusable target-date calendar lookup, stable JSON serialization, and task-domain UUID helpers extracted from the
  recommendation context)
- `lib/util/date-utility.js` (modified — add reusable `localMidnightFromDateInput`)
- `lib/dream-task-service.js` (modified — sends source-note UUIDs and shared day recommendation instructions to
  the Goal Coach LLM on fresh generation)
- `lib/dashboard/proposed-agenda.jsx`, `lib/dashboard/dashboard.jsx`, and
  `lib/dashboard/proposed-agenda-llm-generator.js` (modified — pass dashboard calendar events through and resolve
  the actual schedule target date before deriving obligations/context)
- `lib/dashboard/proposed-agenda-obligations.js` (modified — derive target-date obligations from supplied calendar
  events and fetch enough external-calendar days for non-today fallback targets)
- `lib/dashboard/proposed-agenda-service.js` (modified — adds shared prompt instructions, source-note signals,
  context-aware cache identity, and travel-mode null-UUID invented activities that can be scheduled into a research
  or fallback travel note)
- `lib/dashboard/proposed-agenda-archive.js` (modified — persist and match recommendation-context fingerprints)
- `test/recommendation-context.test.js` and `test/dream-task-recommendation-context.test.js` (created — focused
  shared-context and Goal Coach prompt coverage)
- `test/proposed-agenda-llm-generator.test.js` (created — confirms unexpected Proposed Agenda generation errors
  propagate while loading state is cleared)
- `test/proposed-agenda-occupied-times.test.js` and `test/proposed-agenda-archive.test.js` (modified — all-day
  travel prompt/validation/scheduling coverage and structured context-key cache miss coverage)
- `CLAUDE.md` (modified — add guidance against dense return statements that compound array/hash transformations;
  `AGENTS.md` already carries the matching guidance)
- `build/compiled.js` (rebuilt)

**Task:** Add shared recommendation context that lets Goal Coach and Proposed Agenda consider prior same-weekday
source-note completions plus all-day travel/vacation/conference events when choosing today's recommendations.
**Prompt summary:** "Update dream-task-service and proposed-agenda so recommendations consider tasks completed
from each non-date-named note on the past two matching weekdays, and all-day travel/conference/vacation context."
**Notes:** Proposed Agenda keeps the existing existing-task-only validation by default; null-UUID invented
activities are accepted only when all-day travel/vacation/conference context is active. Generic date/calendar/task
domain helpers now live in `lib/util/` instead of the recommendation-specific module.

---

## 2026-07-30 — Swap Background and Leave Feedback quick actions

**Model:** opus-5
**Files created/modified:**
- `lib/hooks/use-background-swap.js` (created — session-only background override plus the preload,
  cross-fade, and commit state machine; picks a splash index guaranteed to differ from the current one)
- `lib/util/background-splash-images.js` (modified — add `SPLASH_IMAGE_COUNT` and
  `backgroundSplashUrlFromIndex`, and refactor `backgroundSplashUrl` to delegate to it)
- `lib/dashboard/quick-actions.jsx` (modified — add Swap Background and Leave Feedback buttons; move
  action routing and the button list into `performQuickAction`/`quickActionDescriptors`)
- `lib/dashboard/dashboard.jsx` (modified — extract `backgroundLayerStyle`, render the cross-fade
  overlay layer, and pass `onSwapBackground` down to the quick-actions cell)
- `lib/dashboard/styles/dashboard.scss` (modified — `.dashboard-background-fade` overlay,
  `dashboard-background-fade-in` keyframes, and a `prefers-reduced-motion` opt-out)
- `test/background-splash-images.test.js` (created — index wrap-around, distinctness, size fallback)
- `test/app.test.js` (modified — assert both new buttons render, that Leave Feedback navigates to the
  plugin homepage, and that a swap fades in an overlay then commits it as the base background)
- `build/compiled.js` (rebuilt)

**Task:** Add a "Swap background" quick action that animates a transition to another image from the
curated splash array, and a "Leave feedback" quick action that navigates to the plugin's homepage
**Prompt summary:** "Add two new items to the lib/dashboard/quick-actions.js: one for 'Swap
background', which animates a transition to a new background from our array. The other should be
'Leave feedback,' which uses 'app.navigate' to send the user to the homepage for the plugin"
**Notes:** The swap is intentionally NOT persisted to `SETTING_KEYS.BACKGROUND_IMAGE_URL`, so it never
clobbers a user-uploaded background; reloading the dashboard restores the configured image. The fade
duration has a single definition (`BACKGROUND_FADE_DURATION_MS`) that is applied inline as the CSS
animation shorthand and reused by the timer that promotes the overlay to the base layer.

---

## 2026-07-19 — Widget load completion events for memory measurement

**Model:** GPT-5.5
**Files created/modified:**
- `lib/dashboard/dashboard-load-tracking.js` (modified — add `dashboard:widget-loaded`, a one-shot
  `useWidgetLoadedEvent` hook, and a dispatcher for structured widget load outcomes)
- `lib/dashboard/dashboard.jsx` and `lib/hooks/use-completed-tasks.js` (modified — expose parent-fed
  readiness for agenda/calendar/mood/victory-value/sync widgets while keeping existing mount-settle
  analytics unchanged)
- `lib/dashboard/day-sketch.jsx`, `lib/dashboard/dream-task.jsx`, `lib/dashboard/energy-per-habit.jsx`,
  `lib/dashboard/graveyard.jsx`, `lib/dashboard/peak-hours.jsx`, `lib/dashboard/planning.jsx`,
  `lib/dashboard/proposed-agenda.jsx`, `lib/dashboard/recent-notes.jsx`, and
  `lib/dashboard/shared-notes.jsx` (modified — report first-load data readiness or handled error)
- `lib/dashboard/widget-memory-measurement-popup.jsx` (modified — wait for the selected widget's
  loaded event before post-load heap sampling)
- `test/dashboard-load-tracking.test.js` (modified — verify one-shot loaded/error CustomEvent behavior)
- `build/compiled.js` (rebuilt)

**Task:** Emit a load-completion CustomEvent for each widget and use it to delay memory measurement
until the selected widget's initial data load settles
**Prompt summary:** "set up each widget to broadcast a CustomEvent upon finishing loading; use this
event to only begin memory management after the component has finished loading"

---

## 2026-07-18 — Expand abbreviated energy-per-habit names

**Model:** Cursor Grok 4.5
**Files created/modified:**
- `lib/dashboard/energy-per-habit-analysis.js` (modified — rename `agg*`/`rep`/`dk` locals to full words; add
  `habitKeyFromLabel` so short full-content labels key by whole text)
- `lib/dashboard/energy-per-habit-cache.js` (modified — re-derive row keys via `habitKeyFromLabel`)
- `lib/dashboard/energy-per-habit.jsx` (modified — rename `eph-*` CSS class usage to multi-word `habit-*` names)
- `lib/dashboard/styles/energy-per-habit.scss` (modified — same class/variable renames; `--pos`/`--neg` → `--positive`/`--negative`)
- `test/energy-per-habit-dev-integration.test.js` (modified — temp-dir prefix)
- `CLAUDE.md` / `AGENTS.md` (modified — add non-abbreviated naming + two-word class-name rule)

**Task:** Remove abbreviated identifiers (`agg*`, `eph*`) from the Energy Per Habit analysis path and document the naming rule
**Prompt summary:** "Fix abbreviated variable names like agg* and eph*; class names at least two words; add to AGENTS.md if missing"

---

## 2026-07-18 — Energy Per Habit: per-month caching, text-based habit discovery, axis fix

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/dashboard/energy-per-habit-analysis.js` (modified — group completed tasks into habits by normalized text
  instead of requiring an RRULE (`task.repeat`), so tasks re-completed many times surface; new eligibility is
  ≥5 completions/year with mood on ≥3 done-days; added month-key helpers, a shared aggregation core, per-month
  aggregate builder, and cache-row aggregator)
- `lib/dashboard/energy-per-habit-cache.js` (created — archived "Energy Per Habit Data" note holding one table per
  month (`## May 2026` …): `| Task | Completions | Mood on done days | Mood on off days |`; parse/serialize with
  escaped-pipe handling, and section-scoped `replaceNoteContent` to refresh the current month in place)
- `lib/dashboard/energy-per-habit-service.js` (created — cache-first orchestration: read the cache note before
  fetching, fetch/recompute only the current + un-cached recent months (stop once a cached past month is reached),
  persist changed months, then aggregate a full year of cached + fresh months into the widget's habit rows)
- `lib/dashboard/energy-per-habit.jsx` (modified — load via the service; drop the old direct 6-month fetch)
- `lib/dashboard/styles/energy-per-habit.scss` (modified — fixed the misplaced zero axis: a fixed-width value
  column makes the neg/pos grid boundary a knowable percentage, and the full-height zero line now derives from
  the same variables so it lands exactly on each row's divider)
- `dev/dev-app.js` (modified — extend the dev mood fixture from 183 to 365 days so every cached month has coverage)
- `test/energy-per-habit-analysis.test.js` (modified) + `test/energy-per-habit-cache.test.js`,
  `test/energy-per-habit-service.test.js`, `test/energy-per-habit-dev-integration.test.js` (created — 20 tests:
  content grouping, completion/mood eligibility, month keys, per-month tables, cache round-trip + in-place section
  replace, cache-first fetch-window, and an end-to-end run against the real dev app)

**Task:** Evolve the Energy Per Habit widget: discover all repeatedly-completed tasks, cache per-month data in an
archived note to cut a ~20s load, and fix the misplaced habit-row border
**Prompt summary:** "build a per-month, per-task completion table so any repeatedly-completed task shows up; cache
per-month data from the past year in an archived note (look it up before fetching, stop at a cached month, refresh
the current month via replaceNoteContent with a section); eligibility ≥5 completions with ≥3 mood ratings on done
days; fix the misplaced border"

---

## 2026-07-17 — Energy Per Habit widget (mood delta per recurring-task habit)

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/dashboard/energy-per-habit.jsx` (created — self-fetching widget: retrieves ALL completed tasks over the
  trailing 365 days and six months of mood ratings, each with `performance.now()` timing logs via `logIfEnabled`;
  renders the "Mood delta per habit" diverging-bar list — icon, label, `N/365 days · X-day streak`, and signed
  delta — matching the provided mockup, with a "Read with care" correlation caveat)
- `lib/dashboard/energy-per-habit-analysis.js` (created — pure analysis: groups recurring tasks (`task.repeat`
  RRULE present) into habits by normalized content, averages mood per day, and computes each habit's mood
  delta = avg mood on days done − avg mood on days not done; plus streak, min-days filter, and delta formatting)
- `lib/dashboard/styles/energy-per-habit.scss` (created — diverging olive/magenta bar layout around a zero axis,
  theme-token driven for light/dark)
- `lib/constants/settings.js` (modified — registered the `energy-per-habit` widget in `WIDGET_REGISTRY`)
- `lib/dashboard/dashboard.jsx` (modified — import, `EnergyPerHabitCell`, and `CELL_COMPONENTS` wiring, passing `app`)
- `dev/dev-app.js` (modified — dev fixture: a year of recurring habit completions with `repeat` RRULEs plus six
  months of correlated daily mood ratings via a latent-good-day model, so the widget renders mockup-like, cleanly
  ordered deltas; `task` shape now defaults `repeat: null`)
- `test/energy-per-habit-analysis.test.js` (created — 9 tests: recurrence gating, normalized grouping, delta math,
  streak, min-days filter, sort order, delta formatting)

**Task:** Add an "energy-per-habit" component implementing the "Mood delta per habit" design
**Prompt summary:** "new energy-per-habit component; retrieve all completed tasks (as victory-value) and 6 months of
mood ratings (as mood.jsx); add logging to evaluate the timing of the task & mood retrieval; a habit task is
differentiated by the presence of recurrence (`task.repeat`)"
**Scope:** ~430 lines of new logic across 3 lib files + tests, plus dev fixture data
**Notes:** Habit = a completed task with a non-null `repeat` RRULE (per the Amplenote task schema), grouped by
emoji/punctuation/case-normalized content. The day-done-vs-day-not-done estimator is inherently confounded when
habits co-occur (hence the mockup's "correlation isn't causation" note); the dev fixture uses a latent-mood model
(habits more likely on good-mood days) so the widget recovers a clean, well-ordered gradient. Verified end-to-end
in the running dev app (light + dark), timing logs firing (`completed tasks: 911 in 44ms`, `mood ratings: 183 in
17ms`); the 5 unrelated pre-existing test failures (call-plugin-fallback, graveyard-widget) are untouched.

## 2026-06-29 — Honor any provider's dev LLM token (Grok/Anthropic/Gemini), not just OpenAI

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/constants/settings.js` (modified — added `DEV_ENV_TOKEN_VAR_NAMES`, `devTokenFromProvider` (reads each
  token via a literal `process.env.X` access so esbuild's `define` substitution applies in the browser bundle),
  `devTokenPresent`, and `devLlmOverride` (first-available-token resolution, preference order
  openai→anthropic→grok→gemini, dev-only))
- `lib/dream-task-service.js` (modified — `_buildLlmOptions` now uses `devLlmOverride` instead of an OpenAI-only
  `process.env.OPEN_AI_ACCESS_TOKEN` check gated on `dashboardBucket === "openai"`)
- `lib/dashboard/proposed-agenda-service.js` (modified — `_llmOptions` switched to the same `devLlmOverride`;
  dropped now-unused `IS_DEV_ENVIRONMENT` import)
- `lib/dashboard/dream-task.jsx` (modified — `hasLlmConfig` now derives from `devTokenPresent()` rather than an
  OpenAI-only env read, so the widget no longer short-circuits to the no-config state when only a Grok token is
  set; config-snapshot debug reports `hasDevToken` instead of `envApiKeyLength`)
- `lib/dashboard/no-config-upsell.jsx` (modified — replaced `href="javascript:void(0)"` with `href="#0"` on the
  Ample Agent Pro promo buttons, carrying forward the "Shush the javascript: notification" fix after the inline
  DreamTask NoConfigState was replaced by this shared component)
- `dev/dev-server.js` (modified — `define` block now injects all four provider dev tokens via `devTokenDefines()`,
  not just `OPEN_AI_ACCESS_TOKEN`)

**Task:** Suggestions never appeared in dev despite `GROK_AI_ACCESS_TOKEN` being set
**Prompt summary:** "dev environment isn't showing any suggested tasks from dream-task-service / proposed-agenda in spite of having GROK_AI_ACCESS_TOKEN present"
**Scope:** ~70 lines across 6 files
**Notes:** Three independent OpenAI-only assumptions all had to be fixed: (1) the dev server only compiled
`OPEN_AI_ACCESS_TOKEN` into the bundle — every other `process.env.X` resolved to undefined in the browser; (2)
both services' dev-token override only fired for the `openai` bucket; (3) DreamTask's `hasLlmConfig` gate read
only the OpenAI env token, so the widget bailed before calling the service. Tokens are read via literal env
accesses because esbuild's `define` only substitutes literal member expressions, not `process.env[dynamicKey]`.
Verified the Grok token now appears in a dev-mode bundle; `dream-task-service` and `proposed-agenda` tests pass.

## 2026-06-28 — Proposed Agenda provider recovery, persisted Priority/LLM, key-gated provider chooser

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/constants/settings.js` (modified — added `SETTING_KEYS.PROPOSED_AGENDA_PRIORITY` and
  `SETTING_KEYS.PROPOSED_AGENDA_LLM` for persisting the widget's "Today's priority" and AI-provider choices; added
  `configuredProviderEms(settings)` which returns the provider buckets that currently hold a non-empty API key)
- `lib/dashboard/llm-provider.js` (modified — added `selectableProviderOptions({ allowKeyless, configuredProviderEms,
  currentProviderEm })`: returns all providers when an Ample Agent Pro fallback can run any provider, otherwise only
  providers with a configured key plus the current one, falling back to the full list so the chooser is never empty)
- `lib/dashboard/llm-provider-selector.jsx` (modified — accepts `allowKeylessProviders` + `configuredProviderEms`,
  renders only `selectableProviderOptions`, and keeps the initial radio selection within the visible set)
- `lib/dashboard/proposed-agenda.jsx` (modified — (1) Recovery: `runGeneration` now depends on `providerApiKey` and a
  new effect adopts the dashboard-configured provider when the user has made no in-widget choice, so configuring an
  AI provider in Dashboard Settings re-triggers generation instead of staying stuck on "No AI provider configured".
  (2) Persistence: seeds the initial priority/provider from `SETTING_KEYS.PROPOSED_AGENDA_PRIORITY`/`_LLM` and writes
  them back via `app.setSetting` + `updatePluginSetting` on change. (3) Detects Ample Agent Pro via `findNote` and
  passes `allowKeylessProviders`/`configuredProviderEms` to the chooser)
- `lib/dashboard/dream-task.jsx` (modified — detects Ample Agent Pro and passes `allowKeylessProviders` +
  `configuredProviderEms` to its reseed provider chooser, so keyless providers are hidden unless a fallback exists)
- `test/dashboard-llm-provider-mapping.test.js` (modified — added `configuredProviderEms` tests: trims
  whitespace-only keys, lists only keyed providers, tolerant of empty/undefined settings)
- `test/llm-provider.test.js` (modified — added `selectableProviderOptions` tests: key-gated filtering with the
  current provider preserved, allow-all under Agent Pro, and empty-config fallback to the full list)

**Design notes:**
- The "No AI provider configured" stickiness was a stale-state bug: the widget's generation effect never re-ran when
  a key was added (DreamTask recovers via its `hasLlmConfig` effect; Proposed Agenda had no equivalent). Fixed by
  re-running on `providerApiKey` change and syncing the in-widget provider to the dashboard provider prop.
- Keyless providers stay visible only when Ample Agent Pro is installed, because that fallback accepts any provider
  as an argument; otherwise picking a keyless provider would simply fail, so those options are hidden.

## 2026-06-28 — Proposed Agenda monthly record + LLM-call cache

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/dashboard/proposed-agenda-archive.js` (created — persists a per-date, per-priority, per-LLM record of what
  the widget recommended into a monthly archived note "[Month] [Year] Dashboard Proposed Tasks" tagged
  `plugins/dashboard` (same find-before-create + `{ archive: true }` pattern as graveyard/recent-notes). Each
  record carries `dateKey`/`priorityKey`/`providerEm` plus a `proposedTasks` array; every entry records its
  `taskUuid`, lifecycle `scheduledEm` (pending/scheduled/dismissed), and `time`, alongside the fields needed to
  re-render the activity from cache. Serializes via a fenced JSON block like recent-notes-service. Exposes
  `loadCachedProposedAgenda`, `storeProposedAgenda` (replaces any existing record for the coordinate),
  `updateProposedTaskStatuses`, plus `proposedAgendaNoteNameFromDate`/`proposedTaskKey`)
- `lib/dashboard/proposed-agenda-service.js` (modified — `generateProposedAgenda` now resolves the concrete
  provider enum, checks the monthly note for an existing date+priority+LLM record BEFORE doing any task selection
  or LLM call (returning the cached activities + restored scheduled/dismissed keys), and stores/replaces the
  record after a fresh generation. Added `forceRegenerate` (Reseed) to bypass the cache and `_resolveProviderEm`)
- `lib/dashboard/proposed-agenda-llm-generator.js` (modified — threads `forceRegenerate`, restores cached
  scheduled/dismissed key sets and the resolved provider into widget state, and persists status changes back onto
  the record via a new `recordProposedTaskStatus` helper used by schedule/approve/dismiss flows)
- `lib/dashboard/proposed-agenda.jsx` (modified — Reseed now force-regenerates (replacing today's saved set);
  tracks the resolved record provider and builds a `recordCoord` so schedule/dismiss/dismiss-all/approve write the
  `scheduledEm` status back to the right record)
- `test/proposed-agenda-archive.test.js` (created — monthly note naming, store→load round trip, cache misses on a
  different date/priority/LLM, record replacement (no duplication) on re-store, distinct records per
  priority/LLM, status persistence, and an end-to-end `generateProposedAgenda` test proving an identical request
  is served from the note with no second LLM call while Reseed forces regeneration and replaces the record)

**Task:** Keep a per-date/priority/LLM record of proposed tasks in a monthly archived note and use it to avoid
duplicate LLM calls; Reseed replaces the entry. Test the regeneration case.
**Prompt summary:** "create a per-date, per-priority, per-LLM record of what tasks were recommended ... Before
calling to an LLM, check if the LLM+date+priority already exists within our data note ... Reseed ... replace the
entry ... test the case where proposed tasks are regenerated"
**Scope:** ~210 lines new archive module + ~50 lines of service/generator/widget wiring + ~190 lines of tests
**Notes:** The persisted entry extends the requested `[task uuid, scheduledEm, time]` tuple to a named-key object
so a cached agenda (including LLM-proposed supporting activities that have no task UUID) can be re-rendered without
the LLM. Cache lookup/store are `.catch`-wrapped so a note failure degrades to a normal LLM generation. Full
suite: no new regressions (the 6 failing day-sketch/graveyard/call-plugin tests pre-date this work).

## 2026-06-27 — Proposed Agenda real-LLM integration tests + gap enforcement

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `test/proposed-agenda-integration.test.js` (created — drives the real `generateProposedAgenda` service against
  the live OpenAI API, gated behind `OPEN_AI_ACCESS_TOKEN` via `itIfKey` (skips when absent, like
  `llm-integration.test.js`); stubs only the note/task surface so the actual prompt, real LLM call, and the
  service's validation are exercised. Asserts the response is usable: parseable HH:MM start times, in-range
  startMinutes, non-empty titles, taskUuids that are null or real fixture UUIDs, chronological ordering with a
  >=60min gap between activities, and that existing activities expose the owning note UUID from the candidate task)
- `lib/dashboard/proposed-agenda-service.js` (modified — added an optional `aiModelOverride` option threaded through
  `generateProposedAgenda` → `_generateScheduleFromLlm` → `_llmOptions` (a testing seam so the integration test can
  pin the cheap `gpt-4o-mini` model, since model strings are sent verbatim); added `_enforceGap` so the >=1hr
  inter-activity gap is guaranteed in output rather than merely requested in the prompt)

**Task:** Add tests that actually call the LLM and confirm the proposed schedule is usable
**Prompt summary:** "needs tests that actually call LLM to confirm usable response"
**Scope:** ~110 lines of new test logic plus ~25 lines of service changes (model override + gap enforcement)
**Notes:** Verified the assertion body and gap enforcement with a temporary mocked-transport test (since no live key
is present locally) — a deliberately 30-min-apart pair was correctly pushed to a full >=1hr gap; that scratch test
was removed after confirming. Full suite: no new regressions (the 6 failing day-sketch/graveyard/call-plugin tests
pre-date this work).

## 2026-06-27 — Proposed Agenda widget (LLM hour-by-hour schedule)

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/dashboard/proposed-agenda-service.js` (created — retrieves the active task domain following the volume rules
  (>=200 most-recent open tasks, or all tasks in notes updated in the past month, capped at 1,000), shapes compact
  `{ duration, important, noteUuid, taskText, taskUuid }` records, loads the current quarter's plan note, and prompts
  the configured LLM (with Ample Agent Pro fallback) for an hour-by-hour schedule that leaves >=1hr between activities;
  also exports `scheduleProposedActivity` / `approveProposedAgenda` to persist startAt via updateTask/insertTask)
- `lib/dashboard/proposed-agenda.jsx` (created — widget rendering each proposed activity with a "Schedule HH:MM" link
  and a bottom "Approve schedule" button, plus loading/error/reseed states and LLM attribution)
- `lib/dashboard/styles/proposed-agenda.scss` (created — activity-row, schedule-link, and approve-button styles)
- `lib/constants/settings.js` (modified — added the `proposed-agenda` entry to WIDGET_REGISTRY)
- `lib/dashboard/dashboard.jsx` (modified — imported the widget, added ProposedAgendaCell, registered in CELL_COMPONENTS)

**Task:** Add a Proposed Agenda widget that turns recent tasks + the quarterly plan into an approvable schedule
**Prompt summary:** "create proposed-agenda; retrieve recent task-domain tasks, submit with the quarterly plan to an
LLM for an hour-by-hour schedule with >=1hr gaps; per-activity schedule link + a bottom approve button"
**Scope:** ~430 lines of new logic across 3 new files, plus 2 registration edits
**Notes:** Mirrors dream-task-service's domain/LLM-option resolution; the service falls back gracefully when no
default note is available for newly-invented (non-existing) activities. Build passes; no new test regressions.

## 2026-06-27 — Shared Notes collaborators via app.getPeople (avatars)

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/shared-notes-service.js` (modified — replaced the scaffolded `collaboratorNamesFromNoteHandle` retrieval with real `app.getPeople()` support: added `buildPeopleIndexByNote`, `fetchPeopleIndexByNote`, `avatarTextFromName`, and `collaboratorsForNote`; `findCollaboratorUpdatedNotes` now fetches the people index concurrently with filterNotes and attaches `{ name, avatar }` collaborators per note)
- `lib/dashboard/shared-notes.jsx` (modified — added a `CollaboratorAvatar` component and an avatar stack on the meta line; renders `avatar.image` as an `<img>`, otherwise `avatar.text`/initials as a badge)
- `lib/dashboard/styles/shared-notes.scss` (modified — added `.shared-note-avatars` / `.collaborator-avatar` overlapping-circle styling)
- `lib/util/dev-sample-notes.js` (modified — added `SAMPLE_PEOPLE` fixture whose `sharing.notes` reference the shared sample notes, mixing image and text avatars)
- `lib/util/browser-dev-app.js` & `dev/dev-app.js` (modified — added `getPeople()` shims returning `SAMPLE_PEOPLE`)
- `test/shared-notes-service.test.js` (modified — tests for the index builder, fetch helper, initials, fallback, and getPeople-derived collaborators)
- `test/shared-notes-widget.test.js` (modified — test asserting image vs. text avatar rendering)

**Task:** Now that `app.getPeople()` is documented, build a noteUUID => person index from each person's `sharing.notes` and use the person's `avatar` ({ image } or { text }) to render collaborator avatars in the Shared Notes widget.
**Prompt summary:** "there is now documentation: app.getPeople. We need to build and store an index of notesUUID => person, and use the person to show their avatar when present"
**Scope:** ~120 lines of new service/widget logic + ~40 lines SCSS + dev fixtures and tests
**Notes:** Degrades gracefully — hosts without `getPeople` (or that throw) yield an empty index and fall back to the dev-fixture `shareAccess` names. All shared-notes tests pass; build is clean. Pre-existing failures in call-plugin-fallback/graveyard-widget/day-sketch are unrelated.

## 2026-06-26 — DreamTask no-config promo redesign (Ample Agent Pro marketing card)

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/dashboard/dream-task.jsx` (modified — rewrote `NoConfigState` as a marketing card; removed the `CopyLink` import and its usage; `NoConfigState` now takes no props)
- `lib/dashboard/styles/dream-task.scss` (modified — replaced `.dream-task-no-config-text` styling with `.dream-task-promo-*` badge/headline/feature-pill/button styles)

**Task:** Match the supplied design for the DreamTask no-config state — brand + price badges, "Unlock 21 AI features" headline, a 2-column feature-pill grid, "+ 15 more features included", a divider, two CTA buttons, and a "no API key required" footnote. Both CTAs are plain `<a>` links straight to `/plugins/ample_agent_pro` (CopyLink no longer needed).
**Prompt summary:** "Update NoConfigStat to match this design. We no longer need CopyLink, we can just use a standard link to connect straight to /plugins/ample_agent_pro"
**Scope:** ~45 lines of new component markup + ~120 lines of SCSS
**Notes:** Feature pills collapse to a single column below the large-phone breakpoint. `.dream-task-settings-link` retained since `ErrorState` still uses it. All 22 dream-task tests pass; build is clean.

## 2026-06-26 — Shared Notes widget (collaborator-updated notes)

**Model:** claude-opus-4-8[1m]
**Files created/modified:**
- `lib/shared-notes-service.js` (created — filterNotes query + timestamp/collaborator/label helpers)
- `lib/dashboard/shared-notes.jsx` (created — widget component with a "Has tasks" checkbox)
- `lib/dashboard/styles/shared-notes.scss` (created — two-line note row layout)
- `test/shared-notes-service.test.js` (created — service + helper unit tests)
- `test/shared-notes-widget.test.js` (created — widget render + toggle interaction tests)
- `lib/constants/settings.js` (modified — added `shared-notes` to `WIDGET_REGISTRY`, default 2-wide)
- `lib/dashboard/dashboard.jsx` (modified — import, `SharedNotesCell` factory, `CELL_COMPONENTS` entry)
- `lib/dashboard/layout-profiles.js` (modified — added `shared-notes` to the Day-to-Day profile; the Goal-Oriented profile picks it up automatically via `goalOrientedWidgets()`)

**Task:** Show which notes were recently updated by collaborators. Uses `app.filterNotes` with group `"shared"` (and optionally `"hasTasks"` via a checkbox), filtered by the active task domain and ordered by `"updated"`, keeping noteHandles whose `updated` timestamp is greater than `changed` (i.e. another collaborator edited after the current user). Shows up to 5 notes when 1 cell tall, 10 when 2 tall.
**Prompt summary:** "build a new component to show which notes have been recently updated by collaborators (dashboard/shared-notes), 2 wide by 1 tall, with a checkbox to limit to notes with tasks"
**Scope:** ~270 lines of new logic/markup across 3 source files + 2 test files, plus 3 registration touch-points
**Notes:** Component file uses the `.jsx` extension (per project convention for widgets) rather than the `.js` named in the prompt. The documented Amplenote `noteHandle` exposes only a boolean `shared` flag and no recipient list, so `collaboratorNamesFromNoteHandle` defensively reads any richer sharing fields a host may attach (`shareAccess`/`sharedWith`/`collaborators`/`people`/`shareRecipients`) and the widget falls back to a generic "Shared with collaborators" label when none are present. The "Has tasks" checkbox is local component state (not persisted across reloads).

## 2026-05-27 — Migrate component rendering from createElement to JSX

**Model:** claude-4.7-opus
**Files created/modified:**
- `esbuild.js` (modified — added `jsx: 'automatic'`, `jsxImportSource: 'react'`, and `loader: { '.jsx': 'jsx' }` to both the client and plugin build configs; updated client entry to `dashboard-load.jsx`)
- `dev/dev-server.js` (modified — same JSX config and entry update for the watch context)
- `lib-imports-plugin.js` (modified — extensionless imports now try `.jsx` before `.js`)
- `jest.config.js` (modified — added `@swc/jest` transformer with automatic JSX runtime, `module.type: 'es6'`, and `extensionsToTreatAsEsm: ['.jsx']` so .jsx lib files load as ESM during tests)
- `package.json` (modified — added `@swc/jest` and `@swc/core` as devDependencies)
- 25 widget/component files in `lib/dashboard/` renamed from `.js` → `.jsx` and converted from `createElement(...)` / `h(...)` to JSX (`agenda`, `calendar`, `config-popup`, `copy-link`, `dashboard`, `dashboard-layout-popup`, `dashboard-load`, `dashboard-settings-popup`, `dashboard-tooltip-tippy`, `day-sketch`, `debug-console`, `draggable-heading`, `dream-task`, `graveyard`, `layout-picker`, `mood`, `note-editor`, `peak-hours`, `planning`, `quick-actions`, `quotes`, `recent-notes`, `task-domains`, `victory-value`, `widget-wrapper`)
- Helper functions that previously took `h` as a parameter (e.g. `renderTaskCard(h, …)` in graveyard, `renderItem(h, …)` in dashboard-layout-popup, `renderMetricCard(h, …)` in peak-hours, `renderSparkline(h, …)` in mood, `renderHourLine(h, …)` in day-sketch) were refactored into JSX component functions (e.g. `TaskCard`, `LayoutItem`, `MetricCard`, `Sparkline`, `HourLine`)
- Test files updated to import the renamed `.jsx` source files: `test/agenda.test.js`, `test/app.test.js`, `test/calendar-events.test.js`, `test/day-sketch.test.js`, `test/dream-task-actions.test.js`, `test/dream-task-retry.test.js`, `test/graveyard-widget.test.js`

**Task:** Translate the entire dashboard plugin's component rendering from imperative `createElement` calls to JSX syntax while preserving all behavior.
**Prompt summary:** "translate this project to render components with JSX instead"
**Scope:** ~6,000 lines touched across 30+ files (build config, resolver, Jest config, and 25 component files renamed/rewritten)
**Notes:**
- Uses React 17+ **automatic** JSX runtime (esbuild auto-imports `react/jsx-runtime`); no source file needs to `import { createElement }` solely for JSX.
- `lib/util/browser-dev-app.js` keeps its 21 `document.createElement(...)` calls — those are real DOM creation, not React.
- `renderTaskTooltipContent` in `graveyard.jsx` still returns an HTML template string because tippy.js's `content` prop takes raw HTML, not React.
- `embed-html.js` produces a raw HTML string for the plugin embed shell and was not touched.
- Build verified: `npm run build` produces a 705 KB `build/compiled.js` with the expected `return plugin;\n})()` IIFE footer.
- Tests verified: full Jest suite passes apart from the two suites that were already failing on `main` before the migration (`test/call-plugin-fallback.test.js` and `test/graveyard-widget.test.js` — both pre-existing test-mock issues, not JSX-related).

---

## 2026-05-21 — Rank Graveyard candidates by nine-month proximity

**Model:** gpt-5.5
**Files created/modified:**
- `lib/graveyard-service.js` (modified — replaced age-bucket/oldest-first selection with value minus log weekly distance from nine months old)
- `test/graveyard-service.test.js` (modified — added regression coverage that scores all discovered tasks before selecting the top five)

**Task:** Rewrite Graveyard candidate suitability scoring to prefer high-value tasks created close to nine months ago
**Prompt summary:** "rewrite graveyard task heuristic to subtract log weekly distance from nine months ago before selecting top 5"
**Scope:** ~75 lines changed across candidate ranking and focused Jest coverage
**Notes:** Fresh discovery and cached row hydration both attach `graveyardHeuristicScore` before returning candidates.

---

## 2026-05-15 — Replace dead Unsplash background image URLs

**Model:** claude-opus-4-7
**Files created/modified:**
- `lib/util/background-splash-images.js` (modified — replaced 4 photo IDs whose Unsplash URLs now 404)

**Task:** Audit every background image URL in the splash/meadow pools and swap any that no longer resolve
**Prompt summary:** "the graveyard background URL resolves blank — double-check all background images still exist"
**Scope:** 4 single-line URL substitutions across the SPLASH_IMAGE_BASE_URLS and GRAVEYARD_MEADOW_BASE_URLS arrays
**Notes:** Verified all 60 URLs via `curl ... ?w=600&h=600&fit=crop&auto=format`. Four returned HTTP 404 (the Unsplash photographer presumably deleted the originals): `photo-1493244040629-...` (aerial river), `photo-1517821365201-...` (mountain lake), `photo-1416889580510-...` (wildflower meadow), `photo-1455541504462-...` (golden-hour green hills — the one Bill flagged). Replacements were sourced from current Unsplash search results for the same themes and re-verified. Note that no Unsplash photo URL carries a permanence guarantee — photographers can delete at any time — so periodic re-checks remain necessary.

---

## 2026-05-15 — Stop shadowing app.settings/app.context on the embed proxy

**Model:** claude-opus-4-7
**Files created/modified:**
- `lib/plugin-data.js` (created — embed-side singleton store for plugin settings/context with setPluginData, pluginSettings, pluginContext, updatePluginSetting)
- `lib/dashboard/dashboard-load.js` (modified — stripped production Proxy to a pure call-router; no settings/context fields)
- `lib/dashboard/dashboard.js` (modified — populate plugin-data store from init payload; replace app.settings[X]=Y writes with updatePluginSetting; read configParams/pluginContext for render)
- `lib/data-service.js` (modified — embed-side exports switchTaskDomain, refreshTaskDomains, isPluginRecentlyInstalled, createQuarterlyPlan, createOrAppendMonthlyPlan, createOrAppendWeeklyPlan, fetchQuotes now read from pluginSettings(); fetchDashboardData and plugin-side `_helper` callees keep using the real app.settings)
- `lib/dream-task-service.js` (modified — `_buildLlmOptions`, `_dreamTaskResolvedModel`, `_llmAttributionFooterFresh`, `_generateSuggestionsFromLlm`, `_getActiveDomainUuid` read settings from pluginSettings())
- `lib/providers/ai-provider-settings.js` (modified — preferredModels() reads from pluginSettings() with no app arg; apiKeyFromApp still takes app to surface alerts)
- `lib/providers/fetch-ai-provider.js` (modified — drop app arg from preferredModels() call)
- `lib/constants/settings.js` (modified — parseWidgetConfig drops app param, reads from pluginSettings())
- `lib/dashboard/dream-task-internals.js` (modified — _loadSeenUuidsMap drops app param; requestDreamTaskRefreshExcludingRecent drops app param)
- `lib/dashboard/dream-task.js` (modified — call sites for _loadSeenUuidsMap, requestDreamTaskRefreshExcludingRecent, configuredProvidersFromSettings updated)
- `lib/dashboard/dream-task-provider-selection.js` (modified — chooseReseedProvider reads settings from pluginSettings())
- `lib/dashboard/mood.js`, `lib/dashboard/victory-value.js` (modified — parseWidgetConfig call sites)
- `test/call-plugin-fallback.test.js`, `test/dream-task-provider-selection.test.js`, `test/dream-task-actions.test.js`, `test/dream-task-retry.test.js`, `test/dream-task-service.test.js`, `test/llm-integration.test.js` (modified — populate plugin-data store via setPluginData instead of stuffing settings onto mock app)

**Task:** Stop the embed from mutating `app.settings` / `app.context`; move denormalized settings into a clearly-named local store
**Prompt summary:** "all mocking that modifies the app object should happen exclusively in dev harness; make a distinct setting like pluginSettings or pluginData"
**Scope:** New 45-line module, ~40 call sites updated across ~15 source files plus 6 test files
**Notes:** Production embed Proxy is now a pure call-router — every property access returns a function routed to window.callAmplenotePlugin. The embed-side cache of plugin settings/context lives in lib/plugin-data.js (module singleton), populated once from the init payload and updated via updatePluginSetting after embed-side setSetting calls. Dual-purpose data-service.js functions: fetchDashboardData and its internal `_helper` callees still read from the real app.settings on the plugin side; all exported functions called from embed widgets switched to pluginSettings(). Pre-existing graveyard-service / graveyard-widget test failures (mocks missing app.getTask after a recent graveyard refactor) are unrelated and remain.

---

## 2026-05-15 — Parallelize dashboard init fetches and add load-time logging

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/data-service.js` (modified — restructured fetchDashboardData to parallelize domain resolution with mood/plans/settings; domain tasks now chain off domain resolution; added timing logs throughout)
- `lib/dashboard/dashboard.js` (modified — added app.init() and DashboardSettingNote load timing logs to useEffect)
- `lib/dashboard/dashboard-load.js` (created — standalone init entry point; dev uses createBrowserDevApp, production uses minimal proxy)
- `lib/dashboard/client-entry.js` (modified — reduced to thin redirect import for backward compat; real logic moved to dashboard-load.js)
- `esbuild.js` (modified — entry point updated to dashboard-load.js)
- `dev/dev-server.js` (modified — entry point updated to dashboard-load.js)

**Task:** (1) Add logIfEnabled timing coverage to diagnose "Loading dashboard" latency on mobile; (2) fix sequential bottleneck where _resolveTaskDomains blocked all other parallel fetches; (3) move init complexity out of client-entry.js into standalone dashboard-load.js
**Prompt summary:** "add logIfEnabled coverage for loading latency; fix red flags; move app.init() paradigm to dashboard-load.js with IS_DEV_ENVIRONMENT guard"
**Scope:** ~50 lines changed/added across 6 files
**Notes:**
- Key fix: `_resolveTaskDomains` previously ran alone before any parallel fetch; now it runs in parallel with mood/plans/settings while domain tasks chain off it with `.then()` — strictly better in all timing scenarios
- Timing logs in `fetchDashboardData`, `_resolveTaskDomains`, `_findQuarterlyPlans`, `_fetchTasksForDomain`, and the `DashboardApp` init `useEffect` now provide full visibility into which fetch phase is slow
- `dashboard-load.js` production path: minimal proxy to `callAmplenotePlugin` + React mount (no dev code ships in prod due to IS_DEV_ENVIRONMENT tree-shaking)
- Removed `_settledValueOr` helper (no longer needed after switching from Promise.allSettled to Promise.all with .catch())

---

## 2026-05-15 — Track human-edited vs auto-populated lines in DaySketch

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/day-sketch.js` (modified — adds per-hour human-edited tracking and async refresh of auto-populated rows)

**Task:** Record whether each DaySketch row was auto-populated or human-edited; restore only human-edited rows on load, then re-validate auto rows from current tasks/events; never overwrite human-edited rows
**Prompt summary:** "record whether each line was auto-populated or human-edited; on load clear auto rows and let prefill refresh them; human-edited lines are permanent for the day"
**Scope:** ~60 lines changed across 8 functions/hooks in one file
**Notes:**
- `parseNoteContent` now returns `{ entries, humanEditedHours }` (Set); note footer `human-edited: 6,9,14` stores which hours the user directly edited
- `buildNoteBody` appends the human-edited footer when any hours are marked
- On load, only human-edited rows are restored; auto-populated rows start blank so prefill re-validates them against current tasks/events (satisfies the async re-confirm requirement)
- `entriesPrefilledFromTasks` and `entriesPrefilledFromCalendarEvents` both accept `humanEditedHours` and skip those hours
- `handleInputChange` adds the edited hour to `humanEditedHours` immediately; subsequent prefill runs will not touch it

---

## 2026-05-13 — Add DebugConsole widget gated behind DEBUG_CONSOLE setting

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/debug-console.js` (created — new DebugConsoleWidget that subscribes to logIfEnabled messages and renders them in a scrollable list)
- `lib/dashboard/styles/debug-console.scss` (created — styles for the debug console widget)
- `lib/util/log.js` (modified — added ring buffer, `getLogBuffer`, `addLogListener`, `removeLogListener` exports)
- `lib/constants/settings.js` (modified — added `SETTING_KEYS.DEBUG_CONSOLE`; added debug-console entry to `WIDGET_REGISTRY` with `debugOnly: true`; filtered `debugOnly` entries from `DEFAULT_DASHBOARD_COMPONENTS`)
- `lib/dashboard/dashboard-layout-popup.js` (modified — added `excludeWidgetIds` prop; `deriveInitialIds`, `deriveInitialSizing`, and `onReset` all respect excluded widget ids)
- `lib/dashboard/dashboard.js` (modified — imported and registered `DebugConsoleWidget`; computes `layoutPopupExcludeWidgetIds` from `DEBUG_CONSOLE` setting and passes it to `DashboardLayoutPopup`)

**Task:** Add a DebugConsole dashboard widget that captures all `logIfEnabled` messages and displays them in a scrollable div, visible in the layout config popup only when `SETTING_KEYS.DEBUG_CONSOLE` is set to `"true"`, and excluded from all default layouts
**Prompt summary:** "Add a new DebugConsole component that is only available to a user if they have SETTING_KEYS.DEBUG_CONSOLE equal to 'true'; capture all logIfEnabled messages in a scrollable div; not in any default layout but visible in the layout config popup when its setting is 'true'"
**Scope:** ~130 lines of new logic across 2 new files; ~60 lines modified across 4 existing files
**Notes:** `logIfEnabled` now pushes each entry to a 200-entry ring buffer and notifies registered listeners; the DebugConsole component initialises from the buffer snapshot and appends via listener; the layout popup's `excludeWidgetIds` prop makes the widget invisible in both the Components and Sizing tabs when the setting is absent or non-"true"

---

## 2026-05-11 — Fix Recent Notes widget deadlock and add domain tags to sample note handles

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/recent-notes-service.js` (modified — `staleCandidatesFromScan` now falls back to a full rescan when `visitedByDay` covers all notes and `staleCandidates` is empty, breaking the deadlock that caused the widget to show nothing)
- `dev/dev-app.js` (modified — added `id` field to `SAMPLE_DOMAINS` matching each domain's `uuid` so `domain.id` in the service resolves correctly instead of `undefined`)
- `lib/util/browser-dev-app.js` (modified — same `id` field addition to `_SAMPLE_DOMAINS_WITH_NOTES`)
- `lib/util/dev-sample-notes.js` (modified — added `tags` array to every entry in `SAMPLE_NOTE_HANDLES` using the domain-specific tag, e.g. `["work"]`, `["personal"]`, `["side-projects"]`)
- `notes/bfcc5a78-fd6f-47dc-ab33-620169bc4adf.md` (modified — cleared stuck `visitedByDay` state so the widget rescans immediately)

**Task:** Restore Recent Notes widget functionality in dev environment after it stopped showing any notes
**Prompt summary:** "component no longer finds notes in dev environment — revise note construction adding each note to a tag present in the task domain"
**Scope:** ~10 lines of logic added to service; minor additions to 3 dev/fixture files
**Notes:** Root cause was a two-part deadlock: (1) dev domain objects lacked `id`, so `domain.id` was `undefined` and every `filterNotes` call returned all 35 notes at once, flooding `visitedByDay` in a single pass; (2) with `staleCandidates` empty and all notes visited, the existing reset path (`staleCandidates.length > 0 && filteredCandidates.length === 0`) never fired. The new fallback in `staleCandidatesFromScan` catches the `notes.length === 0 && state.staleCandidates.length === 0` case and forces a full rescan, which also populates `staleCandidates` for subsequent runs.

## 2026-05-11 — Fast-path cached DreamTask suggestions without loading all domain tasks

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dream-task-service.js` (modified — added `_loadTaskContextForCachedTasks`; reordered `analyzeDreamTasks` to check cached undismissed count before calling `_loadTaskContext`)

**Task:** Skip `getTaskDomainTasks` (loading 1000+ tasks) when the note already has enough cached suggestions for today
**Prompt summary:** "check for existent+undismissed tasks before querying task domain; evaluate what consumes 14393ms in fetchDreamTaskSuggestions"
**Scope:** ~20 lines added, ~3 lines restructured in `analyzeDreamTasks`
**Notes:** Cached path now calls `app.getTask` only for the 2-5 UUIDs in cached suggestions; full domain load only occurs when generation is needed

## 2026-05-10 — Layout profile extraction, profile selector in popup, and dismiss link

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/layout-profiles.js` (created — standalone module exporting `goalOrientedWidgets`, `LAYOUT_PROFILES`, `layoutMatchesProfile`, `getProfileById`)
- `lib/constants/settings.js` (modified — added `SELECTED_LAYOUT_PROFILE` to `SETTING_KEYS`)
- `lib/dashboard/layout-picker.js` (modified — imports from `layout-profiles`; passes `profile.id` to `onLayoutApply`; adds `headerActions` dismiss button)
- `lib/dashboard/dashboard-layout-popup.js` (modified — imports `LAYOUT_PROFILES`/`getProfileById`; adds `selectedLayoutProfile` prop, `selectedProfileId` state, profile selector `<select>` above tabs; scopes reset to active profile; passes `selectedProfileId` to `onSave`)
- `lib/dashboard/dashboard.js` (modified — adds `handleProfileApply` useCallback; wires `onLayoutApply` to `handleProfileApply`; passes `selectedLayoutProfile` to `DashboardLayoutPopup`; updates `handleLayoutSave` to accept and forward `profileId`)

**Task:** Extract layout profile data into a shared module, allow the layout popup to remember and reset to a chosen profile, and let users dismiss the layout-picker widget from its header
**Prompt summary:** "move profile definitions to layout-profiles.js; add profile selector and profile-scoped reset to dashboard-layout-popup; add dismiss link to layout-picker header; wire profile ID persistence through dashboard.js"
**Scope:** ~130 lines of new/changed logic across 5 files
**Notes:** `handleProfileApply` explicitly distinguishes `null` (clear profile) from `undefined` (no change) so the setting is not accidentally wiped when only a layout reorder is saved.

---

## 2026-05-10 — Layout Picker widget with one-click dashboard profile presets

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/layout-picker.js` (created — Layout Picker widget with three profile buttons)
- `lib/dashboard/styles/layout-picker.scss` (created — styles for profile card layout)
- `lib/constants/settings.js` (modified — added `layout-picker` entry to WIDGET_REGISTRY)
- `lib/dashboard/dashboard.js` (modified — import, cell registration, `onLayoutApply` prop, and `activeTaskDomain?.uuid` → `activeTaskDomain` fix)

**Task:** Add a Layout Picker widget with three clickable profile presets that immediately rearrange all dashboard components
**Prompt summary:** "add Layout Picker widget with Goal Oriented / Day-to-Day / Mindful Achiever profile buttons that rearrange all components"
**Scope:** ~110 lines of new logic across 4 files
**Notes:** Profiles call `handleLayoutPersist` with `isReset=true` so sizes are applied cleanly; "Goal Oriented" derives its widget list from WIDGET_REGISTRY at runtime so it stays current automatically

---

## 2026-05-10 — Graveyard header refresh repopulation

**Model:** GPT-5.4
**Files created/modified:**
- `lib/dashboard/graveyard.js` (modified — adds a title-bar refresh link and wires it to force a fresh graveyard candidate reload)
- `lib/graveyard-service.js` (modified — adds a force-refresh option that bypasses the current day's cache row and replaces it with new candidates)
- `test/graveyard-widget.test.js` (modified — verifies the header refresh link repopulates the rendered graveyard task list)
- `test/graveyard-service.test.js` (modified — verifies force-refresh bypasses the cached today row and persists a fresh replacement set)

**Task:** Add a graveyard header refresh action that repopulates the widget's visible task slots with a fresh candidate set
**Prompt summary:** "Update @lib/dashboard/graveyard.js so that its title bar includes a refresh link that will repopulate the five task slots in the component"
**Scope:** ~70 lines across 2 production files and 2 tests
**Notes:** Refresh now bypasses the current day's cached graveyard row, excludes already-shown candidates from reselection, and rewrites the day row with the newly discovered tasks.

## 2026-05-10 — Graveyard hover tooltip and compact date stamp

**Model:** GPT-5.4
**Files created/modified:**
- `lib/dashboard/graveyard.js` (modified — adds 500ms hover tooltip with markdown-rendered task content, note metadata, locale-aware created date, score badge, and compact 1-column date labels)
- `lib/graveyard-service.js` (modified — persists task-to-note metadata in the graveyard cache so note labels survive cached reloads without extra note lookups)
- `lib/dashboard/styles/graveyard.scss` (modified — styles the hover tooltip, score badge, and narrow-card layout tweaks)
- `test/graveyard-widget.test.js` (created — verifies delayed tooltip rendering and 1-column date stamp behavior)
- `test/graveyard-service.test.js` (created — verifies cached graveyard rows roundtrip task-to-note metadata)

**Task:** Add a delayed graveyard hover tooltip with full task metadata and tighten the visible date stamp when the widget is only one column wide
**Prompt summary:** "update graveyard.js so hovering task text for 500ms shows markdown content, note name, locale created date, and score dot; omit 'Created' in 1-wide stamps"
**Scope:** ~180 lines across 3 modified files and 1 new test
**Notes:** Tooltip content uses the shared Amplenote markdown renderer, score colors map to gray/blue/yellow/red based on the requested thresholds, and the graveyard data note now caches per-task note metadata for later hydration.

## 2026-05-09 — Desktop widget focus mode

**Model:** GPT-5.4
**Files created/modified:**
- `lib/dashboard/draggable-heading.js` (modified — exposes desktop-only icon buttons that request widget focus mode)
- `lib/dashboard/focus-widget.js` (created — owns widget-focus transforms, event handling, and clear/reset behavior behind exported helpers)
- `lib/dashboard/dashboard.js` (modified — delegates widget-focus state to the new utility module instead of embedding the logic inline)
- `lib/dashboard/styles/dashboard.scss` (modified — animates non-selected widgets offscreen and styles the restore backdrop/icon button)
- `test/app.test.js` (modified — integration coverage for enter/exit behavior and desktop-only gating)

**Task:** Add a desktop-only widget focus interaction that centers the clicked widget and animates all other widgets out of view until the background is clicked
**Prompt summary:** "when the user clicks on the icon for a particular component, animate the others out and center it; clicking the background should restore the grid"
**Scope:** ~120 lines of new logic and tests across 1 new file and 4 existing files
**Notes:** Focus mode is gated to widths above the tablet breakpoint, exits on background click, and now lives in a dedicated utility module that also clears automatically on resize, popup transitions, and widget drag mode.

## 2026-05-09 — Tighten layout save API

**Model:** GPT-5.4
**Files created/modified:**
- `lib/dashboard/dashboard.js` (modified — split popup-close behavior from raw layout persistence and removed focus control from `saveLayout`)
- `lib/hooks/use-dashboard-layout.js` (modified — uses the raw persistence callback for init-time layout syncing)
- `lib/dashboard/dashboard-layout-popup.js` (modified — calls layout save with explicit `isReset` and `sizing` params instead of an options bag)

**Task:** Replace the undocumented layout-save options object with explicit parameters and remove imperative focus control from the low-level layout persistence function
**Prompt summary:** "Break up handleLayoutSave so it consumes specific params, and remove setFocus as a param to saveLayout"
**Scope:** ~20 lines changed across 3 files
**Notes:** `handleLayoutPersist` now serves drag/init flows, while the popup-specific `handleLayoutSave` closes focus state explicitly after persistence succeeds.

**Model:** GPT-5.4
**Files created/modified:**
- `lib/util/new-component-popin.js` (created — parses/merges `COMPONENTS_SEEN` and derives recent-widget pop-in behavior)
- `lib/constants/settings.js` (modified — added `COMPONENTS_SEEN` setting key and `introducedAt` metadata for Graveyard)
- `lib/data-service.js` (modified — hydrates parsed `COMPONENTS_SEEN` into init settings)
- `lib/dashboard/dashboard.js` (modified — delays layout derivation until seen-setting load, persists init-time seen ids, and saves seen ids alongside layout changes)
- `test/new-component-popin.test.js` (created — unit tests for seen-setting parsing, merging, and pop-in derivation)
- `test/app.test.js` (modified — integration test covering init-time `COMPONENTS_SEEN` persistence)

**Task:** Track which dashboard widgets have ever been shown and auto-pop a newly introduced unseen widget into the visible layout for one week after launch
**Prompt summary:** "store shown components in COMPONENTS_SEEN, only auto-show recent unseen widgets after the setting loads, and manage the derivation in a standalone util"
**Scope:** ~140 lines of new logic across 2 new files, ~50 lines modified across 4 existing files
**Notes:** `COMPONENTS_SEEN` is stored as a sorted unique array of widget ids; init and layout-save flows both merge currently visible ids into that setting so recent widgets only pop in once per user.

## 2026-05-09 — Task Graveyard widget

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/graveyard-service.js` (created — discovers aged tasks and persists candidates in monthly archived note)
- `lib/dashboard/graveyard.js` (created — React widget component with send-to-graveyard/keep actions)
- `lib/dashboard/styles/graveyard.scss` (created — widget styles)
- `lib/constants/settings.js` (modified — added graveyard to WIDGET_REGISTRY)
- `lib/dashboard/dashboard.js` (modified — imported GraveyardWidget, added GraveyardCell, registered in CELL_COMPONENTS, passed taskDomainUUID to all cells)

**Task:** Add a Graveyard dashboard widget that surfaces tasks in the 90th percentile of age (by createdAt), shows them as dismissal candidates, and persists the daily candidate list in a monthly archived note keyed by date
**Prompt summary:** "add graveyard.js component that discovers old tasks eligible for dismissal, caches candidates in 'Graveyard tasks of Month Year' archived note as a date-keyed table, and renders them with Send to graveyard / Keep actions"
**Scope:** ~280 lines of new logic across 3 new files, ~20 lines modified across 2 existing files
**Notes:** Task discovery uses filterNotes(sort: opened) in reverse order to favor least-recently-opened notes; applies 6-month → 3-month → any-age cascade. "Send to graveyard" calls app.updateTask with dismissedAt. Cached UUID rows are hydrated via getTaskDomainTasks on subsequent same-day loads.

## 2026-05-01 — Hide Schedule for already scheduled native tasks

**Model:** GPT-5.5
**Files created/modified:**
- `lib/dream-task-service.js` (modified — attaches native Amplenote task objects to DreamTask suggestions by UUID)
- `lib/dashboard/dream-task.js` (modified — distinguishes `dreamTask` suggestions from native `task` objects during render)
- `test/dream-task-actions.test.js` (modified — covers native-task enrichment and Schedule link hiding)

**Task:** Hide DreamTask's Schedule action when the underlying native Amplenote task already has `startAt`
**Prompt summary:** "DreamTask render receives a DreamTask-specific task; pass the native Amplenote task through so Schedule can hide when native startAt exists"
**Scope:** ~80 lines changed across 3 files
**Notes:** Existing suggestions now carry `nativeTask` from the active task domain context; rendered cards use that native task's `startAt` while keeping DreamTask metadata separate.

---

## 2026-05-01 — Schedule DreamTask suggestions with startAt

**Model:** GPT-5.5
**Files created/modified:**
- `lib/hooks/use-dashboard-task-updates.js` (created — listens for task-update events and refreshes task-domain state)
- `lib/dashboard/dashboard.js` (modified — delegates task-update event handling to the hook)
- `lib/dashboard/dream-task.js` (modified — routes Schedule through a helper that validates startAt and reports failures)
- `lib/dashboard/dream-task-internals.js` (modified — persists created task UUIDs into cached DreamTask suggestions)
- `lib/dashboard/dream-task-schedule.js` (modified — normalizes picker dates and creates invented tasks with startAt)
- `lib/util/date-utility.js` (modified — consolidates date parsing into `dateFromDateInput`)
- `test/dream-task-actions.test.js` (modified — covers Unix-second formatting and insert/update scheduling payloads)
- `build/compiled.js` (modified — rebuilt plugin bundle)

**Task:** Ensure DreamTask Schedule creates or updates Amplenote tasks with a valid Unix-second `startAt` and refreshes scheduled-task widgets
**Prompt summary:** "When schedule creates a DreamTask, preserve the picker start time and match app.updateTask formatting"
**Scope:** ~140 lines changed across source, tests, and compiled output
**Notes:** Invented tasks now receive `startAt` in the `app.insertTask` payload, are linked back to their created UUID in the DreamTask cache, and broadcast a task-update event so Agenda and DaySketch refresh.

---

## 2026-04-29 — Complete DreamTask suggestions in Amplenote

**Model:** GPT-5.5
**Files created/modified:**
- `lib/util/task-util.js` (created — general task completion helper for existing tasks and completed markdown insertion)
- `lib/dashboard/dream-task-internals.js` (modified — keeps DreamTask-specific metadata persistence separate from completion)
- `lib/dashboard/dream-task.js` (modified — routes Complete link through the shared task completion helper)
- `test/dream-task-actions.test.js` (modified — covers app.updateTask and daily-jot insertNoteContent completion paths)

**Task:** Mark DreamTask suggestions complete through Amplenote task APIs instead of only updating widget cache metadata
**Prompt summary:** "when Complete is clicked, use app.updateTask for existing tasks and insert a completed task into today's daily jot for new tasks"
**Scope:** ~120 lines changed across 4 files
**Notes:** Existing tasks receive a Unix-second `completedAt`; inserted tasks append completed task markdown to a provided note UUID, with a helper for resolving today's `daily-jots` note.

---

## 2026-04-29 — Normalize mobile calendar event dates

**Model:** GPT-5.5
**Files created/modified:**
- `lib/hooks/use-external-calendar-events.js` (modified — normalizes external event start/end values into Date instances)
- `lib/dashboard/agenda.js` (modified — guards event duration rendering against serialized date strings)
- `test/calendar-events.test.js` (modified — added mobile serialized-date regression coverage)

**Task:** Prevent Agenda from crashing when mobile calendar events contain serialized date values
**Prompt summary:** "After restoring the ability of mobile to retrieve calendar events, agenda errors on mobile"
**Scope:** ~55 lines changed across 3 files
**Notes:** Calendar events are normalized at the hook boundary, and Agenda now calculates event duration through its existing timestamp-normalization path.

---

## 2026-04-29 — Add shared large-phone breakpoint helper

**Model:** GPT-5.5
**Files created/modified:**
- `lib/dashboard/client-entry.js` (modified — named large-phone fallback constants and documented the iOS iframe class)
- `lib/dashboard/styles/breakpoints.scss` (modified — added `breakpoint` mixin with the large-phone root-class fallback)
- `lib/dashboard/styles/calendar.scss` (modified — uses the shared breakpoint mixin for mobile calendar spacing)
- `lib/dashboard/styles/dream-task.scss` (modified — uses the shared breakpoint mixin for mobile title/header layout)

**Task:** Centralize large-phone responsive styling so component styles use one breakpoint include
**Prompt summary:** "document the iOS breakpoint fallback constants and support @include breakpoint($breakpoint-large-phone)"
**Scope:** ~50 lines changed across client bootstrap and SCSS
**Notes:** The mixin emits both the normal media query and, for phone-sized breakpoints, the iOS iframe root-class fallback.

---

## 2026-04-29 — Reuse same-day Recent Notes selections

**Model:** GPT-5.5
**Files created/modified:**
- `lib/recent-notes-service.js` (modified — reuses persisted same-day selected notes once enough notes exist to render)
- `test/recent-notes-service.test.js` (modified — added same-day multi-client reuse regression coverage)

**Task:** Ensure later clients reuse the first device's current-day Recent Notes selection before scanning task-domain notes
**Prompt summary:** "confirm clients reuse today's found notes; update recent-notes.js so new devices load existing first"
**Scope:** ~35 lines changed across 2 files
**Notes:** The service already loaded the archived daily note before scanning; this change prevents taller/new clients from scanning again just because their `maxNotes` is higher than the saved selection count.

---

## 2026-04-29 — Stack DreamTask headers on compact cards

**Model:** GPT-5.5
**Files created/modified:**
- `lib/dashboard/styles/breakpoints.scss` (created — shared large-phone, tablet, laptop, desktop variables)
- `lib/dashboard/styles/theme-tokens.scss` (modified — forwards shared breakpoint variables to widget styles)
- `lib/dashboard/styles/dashboard.scss` (modified — uses shared tablet breakpoint for mobile dashboard layout)
- `lib/dashboard/styles/dream-task.scss` (modified — viewport-breakpoint responsive card header layout)

**Task:** Improve DreamTask card header layout at low widths by placing task text above note title
**Prompt summary:** "Update DreamTask styling so low-width breakpoints show task text first, note title second, hide rating, and use shared breakpoint variables"
**Scope:** ~35 lines of SCSS
**Notes:** Applies below the large-phone breakpoint, defined as the iPhone 15 Pro Max CSS viewport width.

---

## 2026-04-29 — Persist Recent Notes state in daily archived notes

**Model:** GPT-5.5
**Files created/modified:**
- `lib/recent-notes-service.js` (created — daily archived-note state, previous-day seeding, visited-note tracking, selected-note caching)
- `lib/dashboard/recent-notes.js` (modified — delegates stale-note discovery to the service and refreshes on reseed)

**Task:** Store Recent Notes recently visited notes and current-date selections in archived dashboard notes
**Prompt summary:** "revise recent-notes.js to use an archived note for recently visited notes and selected notes; seed new days from previous day data"
**Scope:** ~430 lines of new service logic plus a focused widget refactor
**Notes:** Daily notes are tagged `plugins/dashboard`, created archived, and contain a fenced JSON state block.

---

## 2026-04-29 — Sort Agenda tasks and events by time

**Model:** GPT-5.5
**Files created/modified:**
- `lib/dashboard/agenda.js` (modified — merges visible tasks and calendar events before sorting by timestamp)
- `test/agenda.test.js` (modified — added mixed task/event ordering regression coverage)

**Task:** Sort tasks and events within each Agenda day by ascending time of day
**Prompt summary:** "Task Agenda is not correctly interspersing events and tasks by the time of day"
**Scope:** ~45 lines changed across 2 files
**Notes:** All-day events sort to the start of their date; tasks/events without a timestamp remain at the end with stable source order.

---

## 2026-04-19 — Add Schedule link to DreamTask cards and AI-rank stale notes in Recent Notes

**Model:** claude-opus-4.7
**Files created/modified:**
- `lib/dashboard/recent-notes-ai.js` (created — plugin-first, LLM-fallback ranker for stale-note candidates)
- `lib/dashboard/recent-notes.js` (modified — accepts `providerApiKey`; applies AI ranking before seed-based rotation)
- `lib/dashboard/dashboard.js` (modified — passes `providerApiKey` into `RecentNotesCell`)
- `lib/dashboard/dream-task-schedule.js` (created — `buildAvailableTimeSlots`, `fetchSchedulingOccupancy`, `startAtSecondsFromDateAndMinutes`)
- `lib/dashboard/dream-task.js` (modified — shortened "Mark complete" label to "Completed"; added "📅 Schedule" card action; `useDreamTaskActions` now accepts `defaultNoteUUID` and exposes `onScheduleTask`)

**Task:** Mirror DreamTask's Ample-Agent-Pro-first-then-user-LLM pattern in the Recent Notes widget to rank stale-task notes by importance, and add a Schedule action to DreamTask suggestions that prompts for a date and conflict-free 30-minute time slot before writing `startAt`. Existing invented tasks are created via `app.insertTask` before their `startAt` is set.
**Prompt summary:** "recent-notes mirror dream-task by calling Ample Agent Pro before user API keys; dream-task shorten 'Mark complete' to 'Completed' and add a Schedule link that uses app.prompt to pick an unoccupied time"
**Scope:** ~260 lines of new logic across 5 files (2 new, 3 modified)
**Notes:** AI ranking is silent-fail — if Ample Agent Pro returns falsy and no `providerApiKey` is available (or the LLM call throws), Recent Notes keeps its deterministic seed-based order. Scheduling occupancy merges `app.getExternalCalendarEvents({ days: 30 })` with every domain's `getTaskDomainTasks` startAt values; time slots run 6 AM–10 PM in 30-minute increments and exclude any slot overlapping a calendar event or scheduled task. If the user changes the date after the dialog opens, the shown conflict list still reflects today (app.prompt is not reactive) — the prompt message explains this trade-off.

---

## 2026-04-16 — Inline calendar events into DaySketch hour rows and agenda task list

**Model:** claude-4.6-opus
**Files created/modified:**
- `lib/util/browser-dev-app.js` (modified — added `getExternalCalendarEvents` mock returning two events)
- `lib/dashboard/day-sketch.js` (modified — replaced separate "Today's Calendar" panel with hour-row prefill via `hoursFromCalendarEvent`, `entriesPrefilledFromCalendarEvents`, `useDaySketchCalendarPrefill`)
- `lib/dashboard/agenda.js` (modified — added `calendarEventsForDateKey` filter; calendar events now render with same `agenda-task-row` formatting as tasks; non-today events excluded)
- `test/calendar-events.test.js` (modified — updated sample events with start/end Dates; new tests for prefill, date filtering, duration display)

**Task:** Place calendar events inline at scheduled times in DaySketch and Agenda, with same formatting as tasks and date-based filtering
**Prompt summary:** "place calendar events in day sketch at scheduled time; agenda events use same formatting as tasks; filter out non-today events"
**Scope:** ~80 lines of new logic across 4 files
**Notes:** Dev environment now returns "Birthday party" (4pm today) and "Quarterly Review Sync" (11:25am in two days). DaySketch prefills hour rows for today-only events. Agenda filters calendar events by date key and renders them with `priority-normal` indicator and duration. All 14 calendar-events tests pass.

## 2026-04-15 — Wire calendarEvents into DaySketch and Agenda rendering

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/day-sketch.js` (modified — added `formatCalendarEventTime` and `renderCalendarEventsPanel` helpers; panel rendered below notebook)
- `lib/dashboard/agenda.js` (modified — calendar events now display `start` time for non-allDay events using existing `formatTime`)

**Task:** Update both widgets to consume the normalized calendar event shape `{ allDay, calendar, color, end, start, title }` where `start`/`end` are `Date` objects
**Prompt summary:** "Update day-sketch.js to utilize calendarEvents array; ensure agenda.js uses the same event structure"
**Scope:** ~55 lines of new logic across 2 files
**Notes:** `DaySketchWidget` renders a "Today's Calendar" panel (`.day-sketch-calendar-events`) below the notebook; hidden when array is empty or null. `AgendaWidget` now shows `formatTime(event.start)` for non-allDay events; existing `toMillis` handles `Date` instances. All 13 calendar-events tests pass.

## 2026-04-10 — DaySketch Shift+Arrow line selection

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/day-sketch.js` (modified — updated `handleInputKeyDown` in `useDaySketchInputNavigation`)

**Task:** When Shift+Up/Down is pressed in a DaySketch hour input, select all text on the current line instead of navigating to the adjacent row. Shift+Up leaves cursor at the beginning; Shift+Down leaves cursor at the end.
**Prompt summary:** "if the user presses up or down while holding shift, highlight all text on the current line with cursor at beginning (up) or end (down)"
**Scope:** ~10 lines changed in 1 function
**Notes:** Uses `setSelectionRange(0, len, "backward"/"forward")` to control which end the cursor lands on after selecting all text.

## 2026-04-09 — Global Time & Date format settings via DashboardSettingNote

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/dashboard-setting-note.js` (created — DashboardSettingNote class for finding/creating/parsing a plugin settings note with locale detection)
- `lib/dashboard/dashboard-settings-popup.js` (modified — added Time & Date Format section with radio buttons for time format and week format)
- `lib/dashboard/dashboard.js` (modified — added timeFormat/weekFormat useState, DashboardSettingNote loading on init, pass props to all widgets)
- `lib/dashboard/day-sketch.js` (modified — formatHourLabel supports 24h format via timeFormat prop)
- `lib/dashboard/calendar.js` (modified — removed local week-start config popup, uses weekFormat prop, Configure opens global Dashboard Settings)
- `lib/dashboard/peak-hours.js` (modified — hour labels respect timeFormat prop for meridian vs 24h display)
- `lib/dashboard/agenda.js` (modified — formatTime respects timeFormat prop for 12h vs 24h display)
- `lib/dashboard/victory-value.js` (modified — week chart respects weekFormat prop for Sunday vs Monday start)
- `lib/util/date-utility.js` (modified — added optional weekStartDay parameter to weekStartFromDateInput, weekEndFromDateInput, weekBoundariesFromDateInput, weekDateSlotsFromDateInput; added weekStartDayFromFormat helper)
- `jest.config.js` (modified — added dashboard-setting-note to module name mapper)

**Task:** Add global time/date format settings persisted to a dedicated plugin settings note, with locale-aware defaults
**Prompt summary:** "add Time & Date format section to dashboard settings popup, create DashboardSettingNote class, propagate settings to all time/week-rendering components"
**Scope:** ~180 lines of new logic across 10 files
**Notes:** Settings are stored in an archived note named "Mission Control Dashboard: plugin settings" (same pattern as dream-task daily notes). Locale detection uses Intl.DateTimeFormat and Intl.Locale APIs. Calendar's local week-start config was removed in favor of the global setting.

---

## 2026-04-09 — DaySketch logic extraction into hooks/helpers + enable up/down arrows

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/day-sketch.js` (modified — extracted persistence/loading flow, agenda prefill, keyboard navigation, row renderer, and save-button builder out of component body)

**Task:** Refactor DaySketch to avoid a large monolithic component body by moving behavior into standalone hooks/local functions
**Prompt summary:** "Revise day-sketch.js so logic isn't a huge block in component body; move as much as possible into hooks/local functions"
**Scope:** ~180 lines reorganized across 1 file (logic moved, behavior preserved)
**Notes:** `DaySketchWidget` now composes `useDaySketchEntries`, `useDaySketchAgendaPrefill`, and `useDaySketchInputNavigation`, with rendering delegated to focused local helpers.

---

## 2026-04-05 — DreamTask card actions and replacement flow

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/dream-task.js` (modified — added action links per card, preserve toggle, complete/remove fade-and-replace behavior, confetti trigger, and split render-vs-generate counts usage)
- `lib/dashboard/dream-task-internals.js` (modified — introduced `_taskGenerateCount`, changed `_maxTasksFromGrid` to visible-card count, added metadata update bridge helper)
- `lib/dream-task-service.js` (modified — added suggestion IDs + metadata parsing/serialization, filtered dismissed tasks from cache/fresh merge, exported note metadata updater)
- `lib/dashboard/styles/dream-task.scss` (modified — card action-row styles and dismissal fade animation)
- `package.json` (modified — added `canvas-confetti`)
- `package-lock.json` (modified — lockfile update for `canvas-confetti`)

**Task:** Add per-card DreamTask links for preserve/complete/remove with note-backed metadata and replacement from pre-generated task pool
**Prompt summary:** "after each explanation add preserve/mark complete/remove links; complete/remove should fade out and show next task; split max visible from generation count"
**Scope:** ~220 lines of new/changed logic across 4 source files + dependency update
**Notes:** Preserve status is persisted via suggestion metadata in the daily note; complete/remove mark metadata and immediately remove the card from UI so the next pre-generated suggestion fills in when available.

---

## 2026-04-05 — DreamTask reseed provider chooser

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/dream-task-provider-selection.js` (created — provider-key detection + reseed chooser prompt)
- `lib/dashboard/dream-task.js` (modified — reseed flow now prompts for provider when multiple keys are configured and passes provider override to analysis)
- `lib/dashboard/dream-task-internals.js` (modified — forwards provider override through refresh/fetch helpers)
- `lib/dream-task-service.js` (modified — supports provider override via `providerEmOverride` in LLM options and attribution resolution)
- `test/dream-task-provider-selection.test.js` (created — unit tests for configured-provider detection and chooser behavior)

**Task:** On DreamTask "Reseed", ask which provider to use when multiple AI API keys are configured
**Prompt summary:** "When clicking Reseed, detect multiple keys and let the user pick which LLM provider to use"
**Scope:** ~120 lines of new/changed logic across 4 source files plus 1 new test file
**Notes:** The chooser appears only when more than one provider key is configured; canceling the dialog aborts reseed; single-key and zero-key setups continue without a prompt.

---

## 2026-04-05 — DreamTask widget LLM attribution footer

**Model:** claude-opus-4-6
**Files created/modified:**
- `lib/dream-task-service.js` (modified — `llmAttributionFooter` on analyze results; fresh vs cached strings)
- `lib/dashboard/dream-task-internals.js` (modified — `applyDreamTaskAnalysisResult` sets footer state)
- `lib/dashboard/dream-task.js` (modified — footer under task list)
- `lib/dashboard/styles/dream-task.scss` (modified — `.dream-task-llm-attribution`)

**Task:** Show which provider/model produced suggestions below the cards
**Prompt summary:** "print which LLM provider generated the suggestions at the bottom of the widget"
**Scope:** ~60 lines across 4 files
**Notes:** Fresh runs use `Generated by {Provider} · {model}`; cached note path uses dashboard AI name because the note does not store the original provider.

---

## 2026-04-04 — Per-provider API key storage, providerApiKey prop, settings auto-populate

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/providers/ai-provider-settings.js` (modified — `apiKeyFromApp` reads per-provider keys via `apiKeyFromProvider`, falls back to legacy `"LLM API Key"`)
- `lib/dashboard/dashboard.js` (modified — `saveSettings` persists API key to per-provider setting key, computes `providerApiKey` from `configParams` and passes to all widget cells)
- `lib/dashboard/dream-task.js` (modified — accepts `providerApiKey` prop instead of `llmApiKey`, no default args mixed with named args, no direct `app.settings` reads for AI config)
- `lib/dashboard/dashboard-settings-popup.js` (modified — auto-populates API key when provider dropdown changes, sends `apiKeyProvider` to save handler, reads per-provider keys from `configParams`)
- `lib/dashboard/quotes.js` (modified — accepts `providerApiKey` prop, passes to `fetchQuotes`)
- `lib/data-service.js` (modified — `fetchQuotes` accepts `{ apiKey, provider }` parameter, `_readDashboardSettings` reads all per-provider API keys)
- `test/dream-task-retry.test.js` (modified — uses `providerApiKey` prop and `SETTING_KEYS.LLM_API_KEY_ANTHROPIC`)
- `test/dream-task-service.test.js` (modified — uses `SETTING_KEYS.LLM_API_KEY_OPENAI`)
- `test/llm-integration.test.js` (modified — uses `SETTING_KEYS.LLM_API_KEY_OPENAI`)
- `test/dev-app.test.js` (modified — uses `SETTING_KEYS.LLM_API_KEY_OPENAI`)

**Task:** Store API keys per-provider, pass `providerApiKey` prop to AI-using widgets, auto-populate key on provider switch
**Prompt summary:** "store API key per provider (LLM_API_KEY_ANTHROPIC etc.), widgets use providerApiKey prop not app.settings, auto-populate on provider change"
**Scope:** ~80 lines of new/changed logic across 6 source files, ~10 lines across 4 test files
**Notes:** The old generic `LLM_API_KEY` setting key was already removed from SETTING_KEYS (per-provider keys like `LLM_API_KEY_ANTHROPIC` and `apiKeyFromProvider` were already present). This change completes the migration: `apiKeyFromApp` reads per-provider keys, `saveSettings` persists to per-provider keys, widgets receive the resolved key as `providerApiKey` instead of reading `app.settings` directly, and the settings popup auto-fills the stored key when the user switches providers.

---

## 2026-03-25 — Bright link colors in dark mode

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/styles/theme-light.scss` (modified — added `--dashboard-color-link` token)
- `lib/dashboard/styles/theme-dark.scss` (modified — added `--dashboard-color-link` with brighter `#60a5fa`)
- `lib/dashboard/styles/theme-tokens.scss` (modified — added `$color-link` variable)
- `lib/dashboard/styles/agenda.scss` (modified — switched `a` and `.agenda-note-link` from `$color-blue` to `$color-link`)
- `lib/dashboard/styles/amplenote-markdown-render.scss` (modified — switched `a` from `$color-accent` to `$color-link`)
- `lib/dashboard/styles/dream-task.scss` (modified — switched `.dream-task-settings-link` to `$color-link`)
- `lib/dashboard/styles/dashboard-settings-popup.scss` (modified — switched `.dashboard-settings-api-key-link` to `$color-link`)
- `lib/dashboard/styles/planning.scss` (modified — switched `.create-month-plan-link` and `.create-week-plan-link` to `$color-link`)

**Task:** Make anchor tags and link-styled elements brighter and more vivid in dark mode
**Prompt summary:** "Update anchor tags to be bright-colored in dark mode"
**Scope:** New `--dashboard-color-link` / `$color-link` design token; 7 SCSS files updated to use it
**Notes:** Light mode uses same blue (`#5b7bbf`) as before; dark mode uses a more saturated `#60a5fa` instead of the pastel `#8fb2ff`

## 2026-03-25 — Fix task UUID visible in DreamTask widget

**Model:** claude-4.6-opus-high-thinking
**Files modified:**
- `lib/dream-task-service.js` (modified — changed UUID note format from markdown italic to HTML comment; rewrote `_parseCachedTasks` to extract and strip UUID markers from body text)

**Task:** Hide task UUIDs from rendered DreamTask output; only show task text and explanation
**Prompt summary:** "task UUID should not be shown to the user — only the text and reasoning"
**Scope:** ~15 lines changed in 2 functions
**Notes:** The old `*[task:uuid]*` format was markdown italic, which could leak visibly into the explanation field if Amplenote normalized the markdown on read-back. New format uses `<!-- task:uuid -->` HTML comments. Parser supports both formats for backward compatibility with existing notes.

---

## 2026-03-24 — DreamTask round-trip integration test (write→read via real LLM)

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `test/dream-task-service.test.js` (modified — rewrote to make real OpenAI calls and verify write→read round-trip)

**Task:** Replace hard-coded `noteContent` with a round-trip integration test that makes a real LLM call via `OPEN_AI_ACCESS_TOKEN`, lets the service write suggestions to the note, then verifies the service can parse them back from cache
**Prompt summary:** "use OPEN_AI_ACCESS_TOKEN for real LLM calls; mock only the app interface, not the AI"
**Scope:** ~130 lines rewritten in 1 test file (2 test cases)
**Notes:** Uses `dotenv` + `isomorphic-fetch` + `OPEN_AI_ACCESS_TOKEN` for real OpenAI API calls; uses `SAMPLE_TASKS` fixture and mocked quarterly plan note; `itIfKey` pattern skips gracefully when no key is available; 90s timeout per test; structural assertions accommodate non-deterministic LLM output while verifying the round-trip is lossless

---

## 2026-03-24 — Shared splash image utility for quotes and dashboard fallback

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/util/background-splash-images.js` (created — centralized curated splash image list and deterministic `backgroundSplashUrl(size, seed, variant)` selector)
- `lib/dashboard/quotes.js` (modified — removed inline `BG_IMAGES`, added mount-stable background seed, and switched quote tile backgrounds to shared helper URLs)
- `lib/dashboard/dashboard.js` (modified — added deterministic date-based fallback large splash background when no user image is configured)

**Task:** Move quote background image list into a shared utility and use deterministic seeding for stable quote backgrounds plus daily-rotating dashboard fallback backgrounds
**Prompt summary:** "move BG_IMAGES into util/background-splash-images.js; keep quotes stable across rerenders with a seed; use large splash for dashboard when user has no uploaded background, changing by date"
**Scope:** ~55 lines of new utility + ~15 lines of integration changes across 3 files
**Notes:** Quote tiles now remain visually stable for the lifetime of a widget mount via a one-time seed. Dashboard fallback background is deterministic per date key (`currentDate` when available) and is automatically superseded as soon as a user-configured background URL exists.

---

## 2026-03-21 — Widget error boundary and resilient data fetching

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/dashboard.js` (modified — added `WidgetErrorBoundary` class component and wrapped each widget cell in it)
- `lib/dashboard/styles/dashboard.scss` (modified — added `.widget-error-fallback` styles)
- `lib/data-service.js` (modified — wrapped `_resolveTaskDomains` in try/catch, switched `Promise.all` to `Promise.allSettled` with `_settledValueOr` helper, hardened `_fetchTasksForDomain` and `_resolveTaskDomains` against bad API responses)
- `lib/dashboard/recent-notes.js` (modified — wrapped `getTaskDomains` call in try/catch, added null guards on domain iteration)
- `lib/dashboard/quick-actions.js` (modified — wrapped `getTaskDomains` call in try/catch, added null guards)
- `lib/dashboard/ai-plugins.js` (modified — wrapped `getTaskDomains` call in try/catch, added null guards)

**Task:** Isolate widget rendering and data fetching failures so one crash doesn't take down the entire dashboard
**Prompt summary:** "wrap each component load in try...catch so failure to render one widget does not disrupt others"
**Scope:** ~90 lines of new logic across 6 files
**Notes:** Two layers of resilience: (1) React error boundary around each widget cell catches render crashes and shows a retry-able fallback, (2) `fetchDashboardData` uses `Promise.allSettled` so a failing Amplenote API call (e.g. `getTaskDomainTasks` throwing internally) returns graceful defaults instead of blocking the entire init. The `getTaskDomains()` call is also guarded in all consumer sites (recent-notes, quick-actions, ai-plugins) since it can throw when domain UUIDs map to missing internal entries.

---

## 2026-03-18 — DaySketch multi-hour scheduled task prefills

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/day-sketch.js` (modified — added duration-aware hour mapping so scheduled tasks can prefill multiple DaySketch rows based on `startAt` and `endAt`)
- `test/day-sketch.test.js` (modified — added regression test asserting a task from 10:16am to 1:18pm pre-fills `10am`, `11am`, and `12pm` rows)

**Task:** Show multi-hour scheduled tasks in multiple hourly DaySketch rows for the current date
**Prompt summary:** "update day-sketch and test so a task from 10:16am to 1:18pm appears in 10am, 11am, and 12pm rows"
**Scope:** ~45 lines of logic and test coverage across 2 files
**Notes:** Prefill logic continues to avoid overwriting non-empty rows and still strips markdown/footnote syntax from task text.

---

## 2026-03-18 — Recent Notes weekly UUID exclusion history

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/recent-notes.js` (modified — added persisted weekday UUID history, past-week exclusion filtering, and automatic reset when all stale candidates have been shown)
- `lib/data-service.js` (modified — includes `dashboard_recent-notes_config` in dashboard settings hydration so history is available after init)

**Task:** Persist day-by-day UUIDs of shown Recent Notes candidates and avoid re-suggesting notes shown within the last week
**Prompt summary:** "persist to app settings a Monday/Tuesday... map of shown note UUIDs; skip UUIDs from the past week; clear past-week values when all eligible notes are exhausted"
**Scope:** ~90 lines of logic added across 2 files
**Notes:** History is stored at `dashboard_recent-notes_config` in `{ Monday: [...], ... }` shape and updated after each successful suggestion fetch.

---

## 2026-03-16 — DaySketch: notebook-paper day planner widget

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/day-sketch.js` (created)
- `lib/dashboard/styles/day-sketch.scss` (created)
- `lib/constants/settings.js` (modified — added day-sketch to WIDGET_REGISTRY)
- `lib/dashboard/dashboard.js` (modified — imported DaySketchWidget, created DaySketchCell, added to CELL_COMPONENTS)

**Task:** Create a DaySketch widget that renders a notebook-paper-style day planner with one text input per hour (6am–9pm), persists entries to a "Day Sketch [date]" note with the dashboard plugin tag, pre-loads from existing notes, pre-fills empty hours from agenda tasks, and auto-saves via 10-second debounce or on blur
**Prompt summary:** "create a DaySketch component with notebook paper background, hour-by-hour inputs, note persistence"
**Scope:** ~220 lines of component logic + ~130 lines of SCSS + registry/dashboard wiring
**Notes:** Uses debounced auto-save (10s idle) plus blur-triggered save. Save button in header shows dirty state. Supports up to 4 wide × 2 tall grid cells, defaults to 2 wide × 1 tall.

---

## 2026-03-16 — DreamTask: 50% existing tasks + click-to-create for invented tasks

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dream-task-service.js` (modified — restructured `analyzeDreamTasks` to fetch domain tasks before cache check; added `_findBusiestNoteUUID`, `_enforceExistingTaskMinimum`; updated `_validateTasks` to track existing vs invented tasks by UUID; updated `_buildPrompt` to require at least 50% existing tasks with UUIDs; updated `_parseCachedTasks` and `_formatTasksForNote` to persist UUID metadata)
- `lib/dashboard/dream-task.js` (modified — updated `handleTaskClick` to navigate to existing tasks in their notes or create invented tasks via `app.insertTask` in the busiest note; added `defaultNoteUUID` state; updated `renderTaskList` with visual indicators for invented tasks)
- `lib/dashboard/styles/dream-task.scss` (modified — added `.dream-task-card--invented` and `.dream-task-new-badge` styles)

**Task:** Ensure at least 50% of DreamTask suggestions are existing tasks from `getTaskDomainTasks`; clicking invented tasks creates them in the note with the most tasks
**Prompt summary:** "at least 50% of suggested tasks should be existing tasks; clicking on non-existing task creates it in the busiest note via app.insertTask"
**Scope:** ~120 lines of new/modified logic across 3 files
**Notes:** The LLM prompt now requires existing task UUIDs in responses; `_enforceExistingTaskMinimum` supplements with top-ranked tasks if the LLM under-delivers; task-to-note mapping built from `task.noteUUID` enables direct navigation to existing tasks

---

## 2026-03-15 — Peak Hours widget: fetch full month of completed tasks

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/peak-hours.js` (modified — replaced `completedTasksByDate` prop with `app`/`selectedDate`/`currentDate`; widget now fetches all completed tasks for the full month via `app.getCompletedTasks`)
- `lib/dashboard/dashboard.js` (modified — updated PeakHoursCell to pass `app`, `selectedDate`, `currentDate` instead of `completedTasksByDate`)

**Task:** Make Peak Hours widget retrieve ALL tasks completed during the currently selected month instead of only the ~7-day window provided by the dashboard's weekly fetch
**Prompt summary:** "peak-hours should retrieve ALL tasks completed during the month that is currently selected"
**Scope:** ~30 lines changed across 2 files
**Notes:** Uses `monthBoundaries()` helper to compute month start/end as Unix seconds; caches by month key to avoid duplicate fetches; footer now shows full month name

---

## 2026-03-14 — Peak Hours widget: rewrite as project-native component

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/peak-hours.js` (rewritten — replaced web-sourced prototype with project-native widget using createElement, WidgetWrapper, and completedTasksByDate from dashboard)
- `lib/dashboard/styles/peak-hours.scss` (created — standalone stylesheet using theme tokens; responsive chart heights for grid size variants)
- `lib/constants/settings.js` (modified — added peak-hours entry to WIDGET_REGISTRY)
- `lib/dashboard/dashboard.js` (modified — added PeakHoursWidget import, PeakHoursCell, and CELL_COMPONENTS entry)

**Task:** Rewrite peak-hours.js into a project-convention widget that receives completed tasks from the dashboard and analyzes createdAt/completedAt timestamps in the user's local time zone
**Prompt summary:** "rewrite peak-hours.js to match project conventions with standalone stylesheet; receive all tasks from dashboard; translate createdAt and completedAt to user's local time zone"
**Scope:** ~250 lines of new/rewritten logic across 4 files
**Notes:** Canvas chart reads CSS custom properties at draw time for theme-aware colors (light/dark mode). Timestamps are treated as unix seconds and converted to local Date objects via `new Date(ts * 1000)`, so `getHours()` returns the hour in the user's local time zone. Falls back to `startAt` when `createdAt` is unavailable.

---

## 2026-03-14 — Amplenote Rich Footnote rendering with tippy popups

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/util/amplenote-markdown-render.js` (created)
- `lib/dashboard/styles/amplenote-markdown-render.scss` (created)

**Task:** Render Amplenote Rich Footnotes as interactive links with content-type indicator icons (image, video, URL, text) and tippy popups that display the footnote content
**Prompt summary:** "implement rich footnotes rendering with icons and tippy popups for text, images, video, URL"
**Scope:** ~250 lines of new logic across 2 files
**Notes:** `amplenoteMarkdownRender(markdown)` is a drop-in replacement for `renderMarkdown` that parses `[^N]:` footnote definitions, replaces `[text][^N]` references with enhanced links, and adds data attributes for popup content. `attachFootnotePopups(containerEl)` must be called after DOM insertion to wire up tippy instances. Supports images, video (YouTube/Vimeo/direct), URLs, and description text.

---

## 2026-03-14 — Update mood visualization scale from 1–5 to -2..+2

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/mood.js` (modified — removed `toVizScale()` mapping layer; changed `VISUALIZATION_MOOD_COLORS` and `VISUALIZATION_MOOD_EMOJIS` to use -2..+2 keys; updated WaveGraph y-axis labels from 1–5 to -2..+2 with `+` prefix for positive values; updated all y-position formulas in WaveGraph and RadialRing to use `(val + 2) / 4` instead of `(val - 1) / 4`)

**Task:** Display mood wave and ring visualizations on the native -2 to +2 scale instead of an internal 1–5 mapping
**Prompt summary:** "update the mood wave visualization to be on a scale from -2 to +2 instead of 1 to 5"
**Scope:** ~30 lines changed across 6 locations in 1 file
**Notes:** The plugin already stored mood values as -2..+2; this removes the unnecessary intermediate 1..5 scale that was only used for rendering

---

## 2026-03-14 — Rename settings state to configParams; fix API key not persisting

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/dashboard.js` (modified — renamed `settings`/`setSettings` state to `configParams`/`setConfigParams`; `DashboardSettingsPopup` now receives `configParams` as a prop; removed `app.settings` mirroring hack)
- `lib/dashboard/dashboard-settings-popup.js` (modified — reads initial values from `configParams` prop instead of `app.settings`)
- `build/compiled.js` (rebuilt)

**Task:** Disambiguate component state from `app.settings` and fix API key persistence bug
**Prompt summary:** "rename the component's state variable to configParams; ensure app.setSetting is used per API docs"
**Scope:** ~20 lines changed across 2 files
**Notes:** Root cause: `DashboardSettingsPopup` read its initial values from `app.settings`, an in-memory Proxy object. Per the Amplenote API docs, `app.settings` is "not guaranteed to be updated" after `app.setSetting` calls. The popup now reads from a `configParams` React state prop that is always up to date. The `settings`→`configParams` rename eliminates the naming collision between the React state and the Amplenote `app.settings` API property.

---

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/draggable-heading.js` (modified — replaced mixed JSX/createElement subtitle markup with clean `widget-title__label` / `widget-title__subtitle` elements)
- `lib/dashboard/styles/dashboard.scss` (modified — added flex layout to `.widget-title` and styled `.widget-title__subtitle` with muted color, smaller font, no uppercase)
- `lib/dashboard/widget-wrapper.js` (modified — added `@param` JSDoc for `subtitle` prop)

**Task:** Allow a subtitle string to appear to the right of the widget module title with lighter, smaller text
**Prompt summary:** "allow a subtitle as a string with lighter color text that resides to the right of the module title"
**Scope:** ~15 lines changed across 3 files
**Notes:** Subtitle uses `$color-text-muted`, `0.75rem`, normal weight, and no uppercase transform; title uses `align-items: baseline` so short and tall text stay optically aligned

---

## 2026-03-14 — DreamTask: grid-based task count, reseed link, and seen-UUID exclusion

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/dream-task.js` (modified — `gridWidthSize` prop; `maxTasks = width × height`; seen-UUIDs tracking; reseed header link)
- `lib/dream-task-service.js` (modified — `excludeUuids` param; filters candidate tasks before LLM; bypasses cache on reseed; returns `shownUuids`)
- `lib/dashboard/styles/dream-task.scss` (modified — `.dream-task-header-actions` flex row for multiple header links)
- `lib/dashboard/dashboard.js` (modified — pass `gridWidthSize` to `DreamTaskCell`)

**Task:** Show tasks equal to grid cell count; add reseed link that excludes recently-shown task UUIDs
**Prompt summary:** "show as many tasks as cells; add reseed link that excludes seen UUIDs; store daily UUID hash in app.setSetting"
**Scope:** ~80 lines changed/added across 4 files
**Notes:** Seen UUIDs stored under `dashboard_dream-task_seen_uuids` as `{ [YYYY-MM-DD]: [uuid, ...] }`. Entries older than 7 days are pruned on each load. The "Reseed" header link feeds the full 7-day exclusion set to `analyzeDreamTasks`, which bypasses the daily cache and filters the task candidate pool before ranking and sending to the LLM. The service returns `shownUuids` (the ranked candidates sent to the LLM) so the widget can record them — the LLM-suggested tasks themselves may not carry UUIDs.

---

## 2026-03-14 — DreamTask: pointer cursor and click-to-navigate on task text

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/dream-task.js` (modified — task title clickable, navigates to task in note via section anchor)
- `lib/dashboard/styles/dream-task.scss` (modified — pointer cursor and hover styles for clickable task title)

**Task:** Hovering on task text shows pointer cursor; clicking navigates to the task in its note
**Prompt summary:** "Hovering on the task text should show a pointer cursor, and clicking on the task text in dream-task.js should navigate to the task in its note"
**Scope:** ~25 lines across 2 files
**Notes:** Uses Amplenote section anchor format (heading text with spaces→underscores) for deep-link navigation. In dev mode, opens NoteEditor same as Note link.

---

## 2026-03-14 — DreamTask: call analyzeDreamTasks directly instead of app.dreamTaskAnalyze bridge

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/dream-task.js` (modified — removed duplicate note lifecycle functions, import and call `analyzeDreamTasks` directly from `dream-task-service`)
- `lib/dream-task-service.js` (modified — dropped unused `plugin` parameter from `analyzeDreamTasks`)
- `lib/plugin.js` (modified — removed `dreamTaskAnalyze` bridge case and `analyzeDreamTasks` import)
- `lib/util/browser-dev-app.js` (modified — removed `dreamTaskAnalyze` mock method)

**Task:** `dreamTaskAnalyze` was not a real `app` method in the native Amplenote plugin environment — it only worked via the `onEmbedCall` bridge in `plugin.js`. Refactored so `dream-task.js` imports and calls `analyzeDreamTasks` from `dream-task-service.js` directly, eliminating the bridge indirection and ~100 lines of duplicate note lifecycle code (`initializeMonthlyNote`, `checkExistingAnalysis`, `writeTodayAnalysis`, `runDreamTaskAnalysis`).
**Prompt summary:** "dreamTaskAnalyze is not a method of app within the native plugin environment. Revise the implementation so that it is functional in either the native production environment or the dev environment."
**Scope:** ~100 lines removed from `dream-task.js`, minor edits to 3 other files
**Notes:** `llmPrompt` in `fetch-ai-provider.js` does not use its `plugin` parameter, so `analyzeDreamTasks` now passes `null` for it. The widget calls `analyzeDreamTasks(app)` directly in both dev and production environments.

---

## 2026-03-14 — DreamTask service: remove abbreviations from variable and method names

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dream-task-service.js` (modified — expanded all abbreviated names)

**Task:** Replace abbreviated variable and method names with full descriptive names
**Prompt summary:** "Update lib/dream-task-service.js not to use abbreviations for any variable or method names"
**Scope:** ~25 renames across the file
**Notes:** Changes include: `t`→`task`, `n`→`note`, `s`→`scoredEntry`, `taskJsons`→`taskJsonObjects`, `err`→`error`, `raw`→`rawValue`, `stored`→`parsedSettings`, `match`→`regexMatch`, `firstTaskIdx`→`firstTaskIndex`, `dlSec`→`deadlineSeconds`, `nowSec`→`nowSeconds`, `startSec`→`startSeconds`, `a,b`→`first,second`, `i`→`index`, `uuid`→`uniqueIdentifier`, `json`→`taskJsonObject`, `_buildTaskJson`→`_buildTaskJsonObject`

---

## 2026-03-14 — DreamTask: goals summary, task ranking, and full task JSON for LLM

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dream-task-service.js` (modified — added goals summary generation, weekly plan fetching, task ranking by attributes, full task JSON for LLM evaluation)
- `lib/dashboard/dream-task.js` (modified — parse and display goals summary from cached/fresh results)
- `lib/util/browser-dev-app.js` (modified — added goalsSummary to dreamTaskAnalyze mock)
- `lib/dashboard/styles/dream-task.scss` (modified — added goals summary styling)

**Task:** Enhance DreamTask analysis to summarize quarter/month/week goals before task recommendations, rank tasks by all attributes (important, urgent, score/value, deadline), and send top candidate task JSONs to the LLM
**Prompt summary:** "begin date content with goals summary, consider all task attributes, send top 10%/50 tasks as JSON to LLM"
**Scope:** ~130 lines of new logic across 4 files
**Notes:** Task ranking uses a weighted scoring system (important +20, urgent +15, overdue +25, high score +15/+8). Top min(10%, 50) tasks sent as Amplenote task-type JSON objects. Goals summary capped at 500 chars, written to note before task list.

---

## 2026-03-14 — Remove underscore prefix from component SCSS filenames

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/styles/_agenda.scss` → `agenda.scss`
- `lib/dashboard/styles/_calendar.scss` → `calendar.scss`
- `lib/dashboard/styles/_config-popup.scss` → `config-popup.scss`
- `lib/dashboard/styles/_dashboard-layout-popup.scss` → `dashboard-layout-popup.scss`
- `lib/dashboard/styles/_dashboard-settings-popup.scss` → `dashboard-settings-popup.scss`
- `lib/dashboard/styles/_dashboard-tippy.scss` → `dashboard-tippy.scss`
- `lib/dashboard/styles/_dream-task.scss` → `dream-task.scss`
- `lib/dashboard/styles/_mood.scss` → `mood.scss`
- `lib/dashboard/styles/_planning.scss` → `planning.scss`
- `lib/dashboard/styles/_quick-actions.scss` → `quick-actions.scss`
- `lib/dashboard/styles/_quotes.scss` → `quotes.scss`
- `lib/dashboard/styles/_recent-notes.scss` → `recent-notes.scss`
- `lib/dashboard/styles/_theme.scss` → `theme.scss`
- `lib/dashboard/styles/_theme-dark.scss` → `theme-dark.scss`
- `lib/dashboard/styles/_theme-light.scss` → `theme-light.scss`
- `lib/dashboard/styles/_theme-tokens.scss` → `theme-tokens.scss`

**Task:** Remove the SCSS partial underscore prefix from all component stylesheets
**Prompt summary:** "ensure we have renamed any stylesheets for a component not to be prefixed by the underscore"
**Scope:** 16 file renames
**Notes:** Sass `@use` and `@forward` resolve both `_foo.scss` and `foo.scss`, so no import changes needed

---

## 2026-03-14 — Replace global callPlugin with app object abstraction

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/util/create-app.js` (deleted — production app factory was unnecessary; the real Amplenote app flows through the callAmplenotePlugin bridge)
- `lib/util/browser-dev-app.js` (modified — expanded from partial DreamTask mock to full dev app simulating all Amplenote plugin API methods)
- `lib/dashboard/client-entry.js` (modified — dev creates simulated app via createBrowserDevApp; production uses a Proxy over callAmplenotePlugin)
- `lib/dashboard/dashboard.js` (modified — accepts app prop, passes to all widgets, extracted helper functions accept app parameter)
- `lib/util/goal-notes.js` (modified — all functions accept app as first parameter instead of calling callPlugin)
- `lib/dashboard/agenda.js` (modified — accepts app prop, uses app.navigateToTask/navigateToNote)
- `lib/dashboard/calendar.js` (modified — accepts app prop, uses app.saveSetting)
- `lib/dashboard/mood.js` (modified — accepts app prop, uses app.recordMoodRating/saveMoodNote/saveSetting)
- `lib/dashboard/note-editor.js` (modified — accepts app prop, passes to goal-notes functions)
- `lib/dashboard/planning.js` (modified — accepts app prop, passes to goal-notes functions)
- `lib/dashboard/quotes.js` (modified — accepts app prop, uses app.fetchQuotes)
- `lib/dashboard/quick-actions.js` (modified — accepts app prop, uses app.navigateToUrl/randomNote/quickAction)
- `lib/dashboard/recent-notes.js` (modified — accepts app prop, uses app.getTaskDomains/getNoteTasks/navigateToNote)
- `lib/dashboard/ai-plugins.js` (modified — accepts app prop, uses app.getTaskDomains/getNoteTasks/navigateToNote)
- `lib/dashboard/task-domains.js` (modified — accepts app prop, uses app.refreshTaskDomains/setActiveTaskDomain/navigateToUrl)
- `lib/dashboard/victory-value.js` (modified — accepts app prop, uses app.saveSetting)
- `lib/dashboard/widget-wrapper.js` (modified — accepts app prop, uses app.configure)
- `lib/dashboard/dream-task.js` (modified — passes app to NoteEditor)
- `lib/dashboard/dashboard-settings-popup.js` (modified — accepts app prop, passes to useBackgroundUploadFields)
- `lib/hooks/use-completed-tasks.js` (modified — accepts app parameter, uses app.getCompletedTasks)
- `lib/hooks/use-background-upload-fields.js` (modified — accepts app in options, uses app.uploadBackgroundImage)
- `lib/embed-html.js` (modified — removed callPlugin global injection script tag)
- `dev/index.html` (modified — removed mock-data.js script tag)
- `dev/mock-data.js` (deleted — functionality absorbed into browser-dev-app.js)

**Task:** Replace the global `callPlugin` function pattern with a structured `app` object interface. In production, the real Amplenote `app` (passed to `renderEmbed`) flows through the `callAmplenotePlugin`/`onEmbedCall` bridge — the client uses a lightweight Proxy to call methods by name. In development, `browser-dev-app.js` provides a full simulation via the dev server's REST API. All widgets, hooks, and utility modules now receive `app` as a prop or parameter instead of calling a global function.
**Prompt summary:** "rewrite plugin so widgets receive app object directly instead of using callPlugin"
**Scope:** ~500 lines of modified logic across 24 files (2 deleted, 22 modified)
**Notes:** No `createProductionApp` factory is needed — in production, the Amplenote `app` is passed to every invocation method including `renderEmbed`, and the embed's `callAmplenotePlugin` bridge routes calls to `onEmbedCall(app, ...)`. The `callPlugin` global is no longer injected or referenced in client code. Prop drilling was chosen over React Context to match existing codebase patterns.

---

## 2026-03-14 — Extract drag-reorder logic into useDashboardDrag hook

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/draggable-heading.js` (modified — added `useDashboardDrag` hook, `moveWidgetBefore`, `widgetRectsById`, `animateReorderedWidgets`, `widgetOrder`, and FLIP animation utilities)
- `lib/dashboard/dashboard.js` (modified — removed drag utility functions and all drag-related state/effects from `DashboardApp`, replaced with single `useDashboardDrag` hook call)

**Task:** Move all widget drag-reorder functionality out of `dashboard.js` into `draggable-heading.js`, consolidating the `DraggableHeading` component (long-press event emitter) with the drag state management, mouse tracking, FLIP animations, and layout persistence into a single module. The `useDashboardDrag` custom hook encapsulates all drag state (`draggingWidgetId`, `displayedComponents`) and five `useEffect`/`useLayoutEffect` hooks previously scattered through `DashboardApp`.
**Prompt summary:** "move as much of the widget dragging functionality as possible out of dashboard and into draggable-heading.js"
**Scope:** ~130 lines moved/refactored across 2 files; dashboard.js reduced by ~90 lines
**Notes:** Grid-cell layout helpers (`gridCellStyle`, `gridCellClassName`, `gridCellContainerProps`) remain in `dashboard.js` since they serve the widget cell factory, not drag logic specifically.

---

## 2026-03-14 — Animate widget repositioning during drag reorder

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/dashboard.js` (modified — added FLIP-based reorder animation: captures cell rects before reorder and animates non-dragged widgets to new positions)
- `lib/dashboard/styles/dashboard.scss` (modified — added CSS transform variables for flip offset and drag scale; moved drag-shift effect to `--drag-scale`)
- `build/compiled.js` (modified — rebuilt bundle via `npm run build` to include reorder animation changes)
- `AI_CONTRIBUTIONS.md` (modified — added this entry)

**Task:** Smoothly animate widgets into their new positions while dragging a widget through the grid.
**Prompt summary:** "Animate the repositioning of widgets when a widget is dragged from one place to another"
**Scope:** ~55 lines of animation logic and style changes across dashboard source files, plus compiled bundle refresh
**Notes:** Reordering now uses a FLIP transition on affected grid cells so neighbors slide into place instead of snapping; the actively dragged widget is excluded from the FLIP step.

---

## 2026-03-14 — Long-press draggable widget headings with persisted dashboard reordering

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/draggable-heading.js` (created — new shared heading component with `useEffect` long-press detection and drag-ready event dispatch)
- `lib/dashboard/widget-wrapper.js` (modified — all widgets now render a common `DraggableHeading` heading bar)
- `lib/dashboard/dashboard.js` (modified — listens for drag-ready events, reorders widgets during drag, and persists layout order on mouse release)
- `lib/dashboard/styles/dashboard.scss` (modified — added heading/drag classes plus wobble and drag-shift animations)
- `AI_CONTRIBUTIONS.md` (modified — added this entry)

**Task:** Add a new DraggableHeading component and implement long-press (2s) drag reordering behavior for dashboard widgets, including visual drag affordances and persisted layout order.
**Prompt summary:** "Create DraggableHeading with a useEffect that monitors long mousedown, wobble when ready, slide other widgets, and persist layout order on release"
**Scope:** ~140 lines across 4 dashboard files + documentation update
**Notes:** Long-press detection is centralized in `DraggableHeading` via a `dashboard:widget-drag-ready` custom event; DashboardApp performs live reorder by hovering over other widget cells while the mouse remains down, then calls `saveLayout` with the reordered widget IDs when the mouse is released.

---

## 2026-03-14 — Dev app: filterNotes searches /notes directory frontmatter; notesDir parameterized for tests

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `dev/dev-app.js` (modified — `createDevApp` accepts optional `notesDir`; all note file I/O uses it; `filterNotes` stub replaced with real frontmatter scan)
- `test/dev-app.test.js` (modified — each test uses isolated `tmpNotesDir`; new `filterNotes` describe block with 5 cases)

**Task:** Make `app.filterNotes` work in dev mode by scanning `/notes` files for frontmatter title matches, and add tests that write fixture files into a temp directory to confirm the lookup works
**Prompt summary:** "add a dev-environment test that places a file in the notes/ directory for the test, then confirms that the note is located when app.filterNotes is subsequently called"
**Scope:** ~40 lines modified in dev-app.js, ~80 lines added in test
**Notes:** `notesDir` defaults to `NOTES_DIR` so production dev-server usage is unchanged; tests are fully isolated using `os.tmpdir()` scratch directories cleaned up in `afterEach`

---

## 2026-03-14 — Planning widget: shared goal-notes library, Month class, weekly plan, dev note editor

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/constants/quarters.js` (modified — added `Month` class, `getUpcomingWeekMonday`, `formatWeekLabel`, `defaultWeekTemplate`)
- `lib/util/goal-notes.js` (created) — shared library for reading/writing goal notes via callPlugin
- `lib/dashboard/note-editor.js` (created) — dev-mode inline textarea editor with save/back
- `lib/dashboard/planning.js` (modified — refactored to use goal-notes library, added weekly plan section for 2-tall, integrated dev note editor)
- `lib/dashboard/dream-task.js` (modified — uses `navigateToNote` from goal-notes, dev note editor support)
- `lib/dashboard/dashboard.js` (modified — passes `gridHeightSize` to PlanningWidget)
- `lib/dashboard/styles/_planning.scss` (modified — added weekly plan section and note editor styles)
- `lib/data-service.js` (modified — added `createOrAppendWeeklyPlan` function)
- `lib/plugin.js` (modified — added `createOrAppendWeeklyPlan` dispatch)
- `dev/dev-server.js` (modified — added note CRUD API endpoints: note-content, note-create, note-append, note-find)
- `dev/mock-data.js` (modified — added handlers for getNoteContent, replaceContent, getNoteSections, getMonthlyPlanContent, createQuarterlyPlan, createOrAppendMonthlyPlan, createOrAppendWeeklyPlan)

**Task:** Refactor planning infrastructure: formalize Month type, extract shared goal-note library, add weekly planning, and build dev-mode note editor
**Prompt summary:** "expand month into class, shared goal-note library for planning+dream-task, weekly plan section when 2-tall, dev note editor with save/back"
**Scope:** ~350 lines of new logic across 11 files
**Notes:** The `Month` class in quarters.js makes the month object shape explicit. The `goal-notes.js` library wraps callPlugin calls for note operations and handles dev-mode devEdit signaling. Weekly plan appears when gridHeightSize >= 2, targeting the upcoming Monday (visible from Saturday). Dev note editor intercepts navigateToNote in IS_DEV_ENVIRONMENT, showing an inline textarea backed by /notes/ files via new dev-server API endpoints.

---

## 2026-03-14 — Bundle size analysis document

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `doc/size_analysis.md` (created)

**Task:** Analyze the compiled plugin bundle size and break down each library/module that contributes more than 1 KB, with necessity and removability assessment
**Prompt summary:** "Create doc/size_analysis.md breaking down compiled plugin size, libraries/components, and whether each >1KB module could be removed"
**Scope:** Analysis document — no code changes
**Notes:** Measured from `build/compiled.js` (908 KB) and `dev/bundle.js` (1.33 MB) using esbuild section headers. Production bundle is ~86% base64-encoded client bundle. Largest single opportunity is enabling minification (one commented-out line in esbuild.js).

## 2026-03-14 — File-backed notes for dev environment (createNote, findNote, replaceContent)

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `.gitignore` (modified — added `/notes` to ignored paths)
- `dev/dev-app.js` (modified — added `crypto` import, `NOTES_DIR` constant, frontmatter helpers `_ensureNotesDir`, `_buildFrontmatter`, `_parseFrontmatter`, `_readAllNoteFiles`; rewrote `createNote` to write UUID-named `.md` files with YAML frontmatter; added `findNote` to scan notes directory by name/uuid; added `replaceContent` to replace content below frontmatter; upgraded `insertNoteContent` and `getNoteContent` to read/write from note files)
- `lib/plugin.js` (modified — added `replaceContent` case to `onEmbedCall` switch)

**Task:** Enable dev-mode note persistence via the filesystem so the quarterly goals module can read real content
**Prompt summary:** "when app.createNote is called in dev environment, create a file with a random uuid in the /notes directory; findNote loops over files; replaceContent appends content below frontmatter"
**Scope:** ~120 lines of new logic across 3 files
**Notes:** Notes are stored as `notes/<uuid>.md` with YAML frontmatter (title, uuid, version, created, updated, tags). The `/notes` directory is gitignored. `replaceContent` updates the `updated` timestamp in frontmatter when writing.

---

## 2026-03-14 — DreamTask widget with agentic LLM-powered task suggestions

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dream-task-service.js` (created — agentic loop: gathers tasks, plans, previous analyses, calls LLM, writes monthly note)
- `lib/dashboard/dream-task.js` (created — React widget component with settings gate, loading/error states, 1-tall/2-tall rendering)
- `lib/dashboard/styles/_dream-task.scss` (created — card layout, rating badges, loading/error/no-config states)
- `lib/constants/settings.js` (modified — added `dream-task` to `WIDGET_REGISTRY`)
- `lib/dashboard/dashboard.js` (modified — imported DreamTaskWidget, added memoized DreamTaskCell, added switch case)
- `lib/plugin.js` (modified — imported `analyzeDreamTasks`, added `dreamTaskAnalyze` bridge action)
- `lib/data-service.js` (modified — added `LLM_PROVIDER` and `LLM_API_KEY` to `_readDashboardSettings`)
- `lib/dashboard/styles/dashboard.scss` (modified — imported `dream-task` partial)
- `lib/providers/ai-provider-settings.js` (modified — fixed import path from `constants/provider` to `constants/llm-providers`, added `defaultProviderModel` and `preferredModels` exports, fixed `apiKeyFromApp` to read `LLM_API_KEY` instead of `LLM_PROVIDER`)

**Task:** Create a DreamTask widget that uses an agentic loop to suggest 3-5 tasks
aligned with the user's quarterly and monthly goals, writes results to a monthly
planning note, and renders the top-rated suggestions in the widget.
**Prompt summary:** "Create a new widget, DreamTask, that retrieves all tasks from
getTaskDomainTasks, uses an agentic loop to interpret the user's quarterly/monthly plan,
suggests goal-aligned tasks with ratings, writes to a monthly note, and renders in widget"
**Scope:** ~350 lines of new logic across 3 new files; ~30 lines of modifications across
6 existing files
**Notes:** The agentic service reads prior analyses from the monthly note to avoid
repetition. Today's results are cached in the note and returned without re-calling the
LLM on subsequent loads. Widget shows 1 task when 1-tall, 2 tasks when 2-tall, sorted
by rating. If no LLM provider/key is configured, the widget shows a link to open the
settings dialog. Also fixed pre-existing build errors in ai-provider-settings.js.

---

## 2026-03-09 — Extract handler/response functions to module scope in dashboard.js

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/dashboard.js` (modified — extracted 6 handler functions to module scope)

**Task:** Move response/handler functions out of `DashboardApp` component body into
module-scope local functions that receive setters and values as explicit arguments,
keeping `useCallback` wrappers inside the component as thin one-liner delegations.
**Prompt summary:** "move response/handler functions outside main component to be local functions that receive arguments"
**Scope:** ~130 lines of handler logic extracted; 6 `useCallback` bodies replaced with
one-line delegations to `handleInitResult`, `fetchMoodRatingsForDate`, `applyDomainChange`,
`saveLayout`, `saveSettings`, and `appendMoodRating`.
**Notes:** No behavioral change — identical runtime semantics. Component body reduced
from ~160 lines of mixed state+logic to ~100 lines of state+thin wrappers+render.

---

## 2026-03-09 — Fall back to previous week in VictoryValue when current week is sparse

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/util/date-utility.js` (modified — added `isCurrentWeekEarly()` helper)
- `lib/hooks/use-completed-tasks.js` (modified — merge multi-week data instead of replacing; Set-based dedup with domain-change reset)
- `lib/dashboard/dashboard.js` (modified — compute `victoryReferenceDate` with early-week fallback; fetch both weeks' completed tasks; extend mood rating range)

**Task:** When the current week has fewer than 3 full elapsed days (Mon/Tue/Wed), automatically show the previous week's data in the VictoryValue chart instead of a nearly empty current week
**Prompt summary:** "when beginning of new week with less than 3 full days of stats, show previous week"
**Scope:** ~40 lines of new/modified logic across 3 files
**Notes:** Only applies on default view (no explicit date selection); user can still navigate to the current week via the right arrow. useCompletedTasks now accumulates data across multiple week fetches so both Calendar and VictoryValue have their respective weeks' data.

## 2026-03-09 — Replace hand-rolled tooltips with Tippy.js

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/dashboard-tooltip-tippy.js` (created — `DashboardTippy` React component and `useCanvasTippy` hook wrapping tippy.js)
- `lib/dashboard/styles/_dashboard-tippy.scss` (created — base tippy positioning CSS, dashboard theme, tooltip content classes)
- `lib/dashboard/victory-value.js` (modified — replaced `DashboardTooltip` component with `useCanvasTippy` hook; tooltip content now rendered as HTML string)
- `lib/dashboard/mood.js` (modified — replaced custom `renderMoodTooltip` with `useCanvasTippy` in both RadialRing and WaveGraph)
- `lib/dashboard/planning.js` (modified — replaced native `title` attribute on plan indicator with `DashboardTippy` component)
- `lib/dashboard/styles/dashboard.scss` (modified — swapped `@use 'tooltip'` for `@use 'dashboard-tippy'`)
- `lib/dashboard/styles/_mood.scss` (modified — removed `.mood-viz-tooltip*` styles, now in `_dashboard-tippy.scss`)
- `lib/dashboard/tooltip.js` (deleted — hand-rolled tooltip component no longer needed)
- `lib/dashboard/styles/_tooltip.scss` (deleted — hand-rolled tooltip styles no longer needed)

**Task:** Consolidate three separate tooltip implementations (DashboardTooltip component, mood viz tooltip, native `title` attributes) into a single tippy.js-based system
**Prompt summary:** "replace hand-rolled tooltips with tippy.js, separated into its own component and stylesheet"
**Scope:** ~90 lines of new wrapper code; ~150 lines of old tooltip code removed; tippy.js added as bundled dependency
**Notes:** Tippy.js adds ~42 KB minified / ~14 KB gzipped to the client bundle (plus @popperjs/core). The `useCanvasTippy` hook uses tippy's virtual element API for positioning tooltips on canvas visualizations. The `DashboardTippy` component provides a declarative wrapper for DOM element tooltips.

## 2026-03-09 — Quarter card created-plan styling and monthly-details indicator

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/planning.js` (modified — added `quarter-card--has-plan` class, status row layout, ✅/🚧 icon with tooltip)
- `lib/data-service.js` (modified — `_findQuarterlyPlans` now sets `hasAllMonthlyDetails`; added `_quarterMonthNames` and `_hasAllMonthSections` helpers)
- `lib/dashboard/styles/_planning.scss` (modified — `--has-plan` modifier styles, `.quarter-status-row`, `.quarter-plan-indicator`)
- `lib/dashboard/styles/_theme.scss` (modified — added `$color-plan-created-bg` and `$color-plan-created-border` tokens)
- `lib/dashboard/styles/_theme-light.scss` (modified — added light-mode plan-created color values)
- `lib/dashboard/styles/_theme-dark.scss` (modified — added dark-mode plan-created color values)
- `dev/mock-data.js` (modified — added `hasAllMonthlyDetails: false` to mock quarterly plans)

**Task:** When a quarterly plan has been created, change its card to solid green border + light-green background; show a ✅ or 🚧 icon (with tooltip) indicating whether all 3 months have been detailed
**Prompt summary:** "solid border + green bg when quarterly plan exists; checkmark or WIP icon based on monthly details"
**Scope:** ~50 lines of new/changed logic across 7 files
**Notes:** `hasAllMonthlyDetails` is computed at fetch time via `app.getNoteSections`; icon uses host-app `text_in_tip tooltip` classes with `title` for the tooltip text

---

## 2026-03-08 — VictoryValue tooltip direction-aware positioning

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/victory-value.js` (modified — added `getTooltipDirection`, updated `renderTooltip`)
- `lib/dashboard/tooltip.js` (modified — added `direction` prop, applies `--below` modifier class)
- `lib/dashboard/styles/_tooltip.scss` (modified — added `.dashboard-tooltip--below` variant)

**Task:** Make the hover tooltip on VictoryValue bars pop above or below the chart depending on which side of the full dashboard window has more available pixels, preventing occlusion of the Victory Value graph
**Prompt summary:** "calculate whether there is more space above or below the chart and pop the tooltip on whichever side has more available pixels"
**Scope:** ~25 lines of new/changed logic across 3 files
**Notes:** `getTooltipDirection` uses `canvas.getBoundingClientRect()` + `window.innerHeight` to compare `rect.top` (space above) against `window.innerHeight - rect.bottom` (space below). Direction is re-evaluated on every render while hovering. The `--below` SCSS modifier flips `bottom`/`top` and inverts the arrow border triangle.

---

## 2026-03-08 — Mood widget: Fix over-animating, add tooltips

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/mood.js` (modified — three feature changes)
- `lib/dashboard/styles/_mood.scss` (modified — tooltip styles, overflow fix)

**Task:** Fix animations re-triggering on Configure dialog open/close; add date labels below day-of-week on both viz types; add hover tooltip showing full date, individual ratings with times, and notes
**Prompt summary:** "fix animation re-animate on configure dialog, show dates for each rating, add hover tooltip with full date/ratings/times/notes"
**Scope:** ~120 lines of new/changed logic across 2 files
**Notes:** Animation stability achieved by using JSON.stringify of moodData as effect dependency instead of reference equality. Tooltip uses HTML overlay with absolute positioning relative to canvas wrapper. Notes display depends on mood rating API returning notes on the rating object.

---

---

## 2026-03-08 — Month plan display improvements (markdown, lists, overflow)

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/util/utility.js` (modified — added `renderBlockMarkdown` using `marked.parse` for block-level markdown)
- `lib/dashboard/planning.js` (modified — switched to `dangerouslySetInnerHTML` with `renderBlockMarkdown`, added console.log for raw markdown)
- `lib/dashboard/styles/_planning.scss` (modified — added `overflow: hidden`, tightened line spacing, added `ol`/`ul`/`li`/`p` styles)

**Task:** Improve the monthly plan content display: hide overflow, render numbered items as proper `<ol>` lists, eliminate extra line spacing, and apply full markdown formatting via `marked.parse`. Added debug logging of raw markdown content.
**Prompt summary:** "hide overflow, render numeric items as ol list, no extra space between lines, ensure markdown formatting, console.log the markdown"
**Scope:** ~25 lines of new/modified logic across 3 files
**Notes:** The existing `renderMarkdown` uses `marked.parseInline` which strips block-level constructs; the new `renderBlockMarkdown` uses `marked.parse` to support lists and paragraphs.

---

## 2026-03-08 — Monthly plan content expansion in Quarterly Planning widget

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/constants/quarters.js` (modified — added `FULL_MONTH_NAMES`, `getQuarterMonths`, `extractMonthSectionContent`, `defaultMonthTemplate`)
- `lib/data-service.js` (modified — added `getMonthlyPlanContent` and `createOrAppendMonthlyPlan` exports)
- `lib/plugin.js` (modified — added `getMonthlyPlanContent`, `createOrAppendMonthlyPlan`, `getNoteSections` bridge actions)
- `lib/dashboard/planning.js` (modified — month tabs now expand to show section content or "Create a plan" link)
- `lib/dashboard/styles/_planning.scss` (modified — added month-content-area, loading, header, text, empty, and create-link styles)

**Task:** When a month tab is clicked in the Planning widget, check the quarterly plan note for a matching section heading via `app.getNoteSections`. If found, extract and display the month's content using a regex on the full note markdown. If not found, show a "Create a plan for [Month] [Year]" link that either creates a new quarterly plan note with the full template or appends the month section to the existing note.
**Prompt summary:** "when a month is clicked, check the quarterly plan note for a section that corresponds with the month"
**Scope:** ~120 lines of new logic across 5 files
**Notes:** Uses `app.getNoteSections` to detect month headings, `app.getNoteContent` + regex extraction for content, `app.insertNoteContent` with `atEnd: true` for appending month sections to existing notes

---

## 2026-03-07 — Console logging setting, logIfEnabled utility, and widget load timing

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/util/log.js` (created)
- `lib/constants/settings.js` (modified — added `CONSOLE_LOGGING` to `SETTING_KEYS`)
- `lib/data-service.js` (modified — reads Console Logging setting, replaced `console.log`/`console.error` with `logIfEnabled`)
- `lib/plugin.js` (modified — initializes logging flag per `onEmbedCall`, replaced `console.error`/`console.log` with `logIfEnabled`)
- `lib/dashboard/dashboard.js` (modified — initializes logging from settings on init, replaced all `console.log`/`console.error` with `logIfEnabled`, added per-widget load timing with `performance.now()`)
- `lib/dashboard/mood.js` (modified — replaced `console.error` with `logIfEnabled`)
- `lib/dashboard/recent-notes.js` (modified — replaced `console.log`/`console.warn`/`console.error` with `logIfEnabled`)
- `lib/dashboard/victory-value.js` (modified — replaced `console.log`/`console.debug` with `logIfEnabled`)
- `lib/dashboard/dashboard-settings-popup.js` (modified — replaced `console.log`/`console.error` with `logIfEnabled`)
- `lib/hooks/use-domain-tasks.js` (modified — replaced `console.log`/`console.debug` with `logIfEnabled`)
- `lib/hooks/use-completed-tasks.js` (modified — replaced `console.error` with `logIfEnabled`)
- `lib/hooks/use-background-upload-fields.js` (modified — replaced `console.warn`/`console.log`/`console.error` with `logIfEnabled`)
- `lib/providers/fetch-ai-provider.js` (modified — replaced all `console.log`/`console.debug`/`console.error` with `logIfEnabled`)
- `lib/providers/fetch-json.js` (modified — replaced all `console.log`/`console.debug`/`console.error` with `logIfEnabled`)
- `lib/app-util.js` (modified — replaced all `console.error`/`console.debug` with `logIfEnabled`)

**Task:** Add a "Console Logging" setting label, create a `logIfEnabled` utility function gated by that setting, and replace all console logging throughout the codebase. Each widget cell in `dashboard.js` now logs when it begins loading and when it finishes (with elapsed ms via `performance.now()`).
**Prompt summary:** "add console logging setting, create logIfEnabled function, update widgets to log load start/finish with timing"
**Scope:** ~1 new file (30 lines), ~15 modified files replacing ~70 console calls with `logIfEnabled`
**Notes:** Logging is disabled by default. Setting the "Console Logging" plugin setting to "true", "yes", "1", "on", or "enabled" (case-insensitive) activates it. Client-side logging is initialized from settings returned by `init`; plugin-side logging is initialized at the start of each `onEmbedCall`. Widget timing uses `performance.now()` at render start and `useEffect` for completion.

---

## 2026-03-07 — mood.js cleanup: actual emojis, derived VIZ lookup, no abbreviations

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/mood.js` (modified)

**Task:** Three clean-up items: replace unicode escape sequences in MOODS with literal emoji characters; derive VISUALIZATION_MOOD_EMOJIS from MOODS via toVizScale instead of duplicating values; expand all abbreviated variable and function names throughout the file
**Prompt summary:** "substitute actual emojis; source VIZ_MOOD_EMOJIS from MOODS; remove abbreviations from variable/function names"
**Scope:** ~60 identifier renames and value substitutions across the file, no logic changes
**Notes:** MOODS remains the single source of truth for both emoji characters and the viz-scale emoji map; CSS class names were left unchanged as they are not JS identifiers

---

## 2026-03-07 — Mood viz: theme-aware colors and sparse-data robustness

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/mood.js` (modified — added `readThemeColors()` helper; replaced all hardcoded hex colors in `RadialRing` and `WaveGraph` with `--dashboard-color-*` CSS custom property reads; fixed WaveGraph division-by-zero with 1-point data; added guard for 0-point avg display; 2-point bezier placed at 25%/75% x positions)

**Task:** Use standardized `_theme-dark.scss` / `_theme-light.scss` CSS custom properties for canvas backgrounds and text, and make both visualizations render correctly with 0–2 mood ratings
**Prompt summary:** "utilize standardized theme-dark and theme-light colors; ensure visualizations render with 0-2 mood ratings"
**Scope:** ~80 lines changed across 1 file
**Notes:** Colors are read at draw-time via `getComputedStyle(document.documentElement)` so they respond to theme switches without re-mounting; `colorWithAlpha` appends hex alpha only for `#rrggbb` strings, falling through for `rgb()`/`rgba()` values

---

## 2026-03-07 — Mood widget: radial ring and wave graph visualizations

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/mood.js` (modified — replaced `renderSparkline` with canvas-based `RadialRing` and `WaveGraph` components; added `Configure` popup to toggle between them)
- `lib/dashboard/styles/_mood.scss` (modified — added `.mood-viz-section`, `.mood-viz-canvas-wrap`, `.mood-viz-canvas`, `.mood-viz-configure-link`, `.mood-viz-config-option`)

**Task:** Replace the plain sparkline in the Mood widget with two animated canvas visualizations — a radial ring (segments per day, colored by mood) and a wave graph (smooth bezier curve with emoji dots) — switchable via a Configure popup
**Prompt summary:** "implement separate functions to render moods as radial ring or wave graph, with a Configure link to switch between them"
**Scope:** ~250 lines of new logic across 2 files
**Notes:** Mood values are mapped from the plugin's -2..+2 scale to the 1..5 canvas scale; animations use `requestAnimationFrame` with cubic ease-out; canvas size is 220×220 CSS pixels with devicePixelRatio scaling

---

## 2026-03-07 — Quick Actions: Calendar and Random Note buttons

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/quick-actions.js` (modified) — Replaced "Amplenote Blog" with "Calendar" (navigates to calendar via navigateToUrl) and "Dashboard Plugin" with "Random Note" (picks a random task-domain note updated within the last month)
- `lib/data-service.js` (modified) — Added `randomNoteAction`: calls `app.filterNotes({ group: "task" })`, filters by `updated` within the past 30 days, navigates to a randomly selected note
- `lib/plugin.js` (modified) — Added `randomNote` case to `onEmbedCall` dispatch; imported `randomNoteAction`
- `dev/mock-data.js` (modified) — Added `randomNote` mock case that picks from sample task-domain note handles

**Task:** Replace quick-action buttons: "Amplenote Blog" → Calendar (app.navigate to calendar URL), "Dashboard Plugin" → Random Note (task-domain note picker)
**Prompt summary:** "Update Amplenote Blog to Calendar using app.navigate; update Dashboard Plugin to Random Note picking from task-domain notes updated within last month"
**Scope:** ~30 lines changed/added across 4 files
**Notes:** `randomNoteAction` falls back to the full note pool if none were updated in the last 30 days; mock picks uniformly from all sample domain notes

---

## 2026-03-07 — Add visibleTitle override and widgetTitleFromId helper

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/constants/settings.js` (modified — added `visibleTitle` key to mood entry in `WIDGET_REGISTRY`; exported `widgetTitleFromId` function that returns `visibleTitle` falling back to `name`)
- `lib/dashboard/planning.js` (modified — replaced `WIDGET_META.name` with `widgetTitleFromId('planning')`)
- `lib/dashboard/victory-value.js` (modified — replaced `WIDGET_META.name` with `widgetTitleFromId('victory-value')`)
- `lib/dashboard/mood.js` (modified — replaced `WIDGET_META.name` with `widgetTitleFromId('mood')`; now displays "How are you feeling?" via `visibleTitle`)
- `lib/dashboard/calendar.js` (modified — replaced `WIDGET_META.name` with `widgetTitleFromId('calendar')`)
- `lib/dashboard/agenda.js` (modified — replaced `WIDGET_META.name` with `widgetTitleFromId('agenda')`)
- `lib/dashboard/quotes.js` (modified — replaced `WIDGET_META.name` with `widgetTitleFromId('quotes')`)
- `lib/dashboard/recent-notes.js` (modified — replaced `WIDGET_META.name` with `widgetTitleFromId('recent-notes')`)
- `lib/dashboard/quick-actions.js` (modified — replaced `WIDGET_META.name` with `widgetTitleFromId('quick-actions')`)

**Task:** Allow per-widget display title override via `visibleTitle` in `WIDGET_REGISTRY`, with a single `widgetTitleFromId` lookup function as the source of truth for all widget titles
**Prompt summary:** "Update WIDGET_REGISTRY to include visibleTitle that can override name; export widgetTitleFromId"
**Scope:** ~10 lines new logic in settings.js; mechanical import/reference updates across 8 widget files
**Notes:** `visibleTitle` is initially set only on the mood widget ("How are you feeling?"); all other widgets fall back to their `name`

---

## 2026-03-07 — Vertical/horizontal cell-size classes and adaptive widget content

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/dashboard.js` (modified — added `gridCellClassName` helper; all Cell components now apply `horizontal-N-cell` / `vertical-N-cell` classes to grid-cell divs; `QuotesCell` and `RecentNotesCell` pass `gridHeightSize` to their widgets)
- `lib/dashboard/styles/dashboard.scss` (modified — added `vertical-1-cell` min-height 300px and `vertical-2-cell` min-height 600px rules on `.grid-cell`)
- `lib/dashboard/styles/_agenda.scss` (modified — replaced fixed `max-height` on `.agenda-list` with `flex: 1` to fill available parent height; added flex column on `.widget-body`)
- `lib/dashboard/styles/_quotes.scss` (modified — added flex column on `.widget-body` and `flex: 1` on `.quotes-grid` so tiles fill taller containers)
- `lib/dashboard/styles/_recent-notes.scss` (modified — added flex column on `.widget-body` with overflow handling; `.note-list` now uses `flex: 1` with `overflow-y: auto`)
- `lib/dashboard/recent-notes.js` (modified — `RecentNotesWidget` accepts `gridHeightSize`; fetches up to 10 candidates when 2 vertical cells instead of default 5)
- `lib/dashboard/quotes.js` (modified — `QuotesWidget` accepts `gridHeightSize`; shows 4 quote tiles with 4 background images when 2 vertical cells instead of default 2)
- `lib/dashboard/dashboard-layout-popup.js` (modified — `deriveInitialIds` and `deriveInitialSizing` use `Array.isArray` guard instead of `||` fallback)
- `test/app.test.js` (modified — added two tests verifying Layout popup opens without error, including when `dashboard_elements` is non-array)

**Task:** Apply CSS classes for user-assigned horizontal and vertical cell counts to each dashboard component, make widgets adapt their content to taller containers, and fix Layout popup crash on non-array currentLayout
**Prompt summary:** "upgrade each component in lib/dashboard to apply a class for cell counts; add min-height styles; make agenda-list, recent-notes, and quotes adapt to vertical-2-cell; fix layout popup crash"
**Scope:** ~80 lines of new logic across 9 files
**Notes:** The `vertical-N-cell` / `horizontal-N-cell` classes enable CSS-only height adaptation for all widgets. Agenda fills available height via flex. Recent Notes doubles its candidate pool. Quotes shows a 2x2 tile grid when tall. Fixed `deriveInitialIds` / `deriveInitialSizing` crash when `settings.dashboard_elements` was truthy but not an array — switched from `||` to `Array.isArray` guard in both helpers and the prop passed to `DashboardLayoutPopup`.

---

## 2026-03-07 — Consistent "plugins/dashboard" tagging for notes created by dashboard

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/constants/settings.js` (modified — added `DASHBOARD_NOTE_TAG`, `DEFAULT_PLANNING_TAG` constants)
- `lib/data-service.js` (modified — `createQuarterlyPlan` now tags with `plugins/dashboard` + configurable planning tag)
- `lib/plugin.js` (modified — `saveMoodNote` now tags with `plugins/dashboard`)
- `test/plugin.test.js` (modified — added tests for mood note tagging)

**Task:** Ensure all dashboard-created notes share a `plugins/dashboard` tag; planning notes additionally receive a configurable planning tag (defaults to `planning/quarterly`, overridden by `app.settings[PLANNING_NOTE_TAG_LABEL]`)
**Prompt summary:** "ensure both planning and mood notes get plugins/dashboard tag; planning note additionally gets planning/quarterly or whatever the setting instructs"
**Scope:** ~10 lines changed across 4 files
**Notes:** `DASHBOARD_NOTE_TAG` and `DEFAULT_PLANNING_TAG` extracted as shared constants so both call sites stay in sync

---

## 2026-03-07 — Interactive mood recording with notes and confirmation

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/mood.js` (modified — added mood selection state, textarea for notes, submit button, recording via `app.recordMoodRating`, history note via `app.createNote`/`app.insertNoteContent`, confirmation UI)
- `lib/dashboard/styles/_mood.scss` (modified — added styles for selected button state, textarea, submit button, and confirmation view)
- `lib/dashboard/dashboard.js` (modified — added `onMoodRecorded` callback, passed through `MoodCell` to `MoodWidget`)
- `lib/plugin.js` (modified — added `recordMoodRating` and `saveMoodNote` `onEmbedCall` actions)
- `test/app.test.js` (modified — added mock implementations for `recordMoodRating`, `findNote`, `createNote`, `insertNoteContent`)

**Task:** Make mood widget interactive: clicking an emoji selects it, reveals a textarea with "More details (optional)" label and a Submit button. On submit, record mood via `app.recordMoodRating`, write an entry to a "Mood rating history" note, transition to confirmation view, and update the sparkline with the new rating.
**Prompt summary:** "when a number is clicked, textarea opens with label, Submit button records mood via app.recordMoodRating, writes to 'Mood rating history' note, shows confirmation, new rating visible in layout"
**Scope:** ~60 lines new JS in mood.js, ~50 lines new SCSS, ~25 lines new JS in plugin.js, ~10 lines in dashboard.js
**Notes:** Uses `app.recordMoodRating` (integer -2 to +2) and `app.createNote`/`app.findNote`/`app.insertNoteContent` for the history note. Notes are optional — the entry is written even without them (just without a **Notes:** line).

---

## 2026-03-07 — Rename dashboard-config-popup to dashboard-layout-popup with tabbed sizing interface

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/dashboard-config-popup.js` → `lib/dashboard/dashboard-layout-popup.js` (renamed + rewritten)
- `lib/dashboard/styles/_dashboard-config-popup.scss` → `lib/dashboard/styles/_dashboard-layout-popup.scss` (renamed + rewritten)
- `lib/dashboard/dashboard.js` (modified — updated import, component reference, and `handleLayoutSave` to accept `sizing` data)
- `lib/dashboard/styles/dashboard.scss` (modified — updated `@use` import)
- `jest.config.js` (modified — added popup and missing widget bare-import mappings)

**Task:** Rename `dashboard-config-container` class and all `dashboard-config-*` references to `dashboard-layout-popup`; add a tabbed interface with "Components" (existing drag-and-drop reordering) and "Sizing" (per-widget width and vertical tile count) tabs
**Prompt summary:** "update dashboard-config.container to be dashboard-layout-popup; create a new tab for specifying width and vertical tile count per component"
**Scope:** ~310 lines new JS + ~260 lines new SCSS; ~15 lines changed across 3 other files; 2 old files deleted
**Notes:** Sizing tab reads `maxHorizontalTiles` and `maxVerticalTiles` from `WIDGET_REGISTRY` to constrain dropdowns; sizing state is initialized from `currentLayout` and passed to `handleLayoutSave` via `{ sizing }` option; reset restores registry-default sizes

---

## 2026-03-07 — Rename app.js to dashboard.js and split layout into background wrapper + content area

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/dashboard/app.js` → `lib/dashboard/dashboard.js` (renamed)
- `lib/dashboard/dashboard.js` (modified — wrapped toolbar + grid in `.dashboard-content` div)
- `lib/dashboard/styles/dashboard.scss` (modified — `.dashboard` is now full-width background; new `.dashboard-content` constrains widgets to 1200px)
- `lib/dashboard/client-entry.js` (modified — updated import path)
- `test/app.test.js` (modified — updated import path)
- `jest.config.js` (modified — updated comment)
- `README.md` (modified — updated file listing)

**Task:** Rename main app file to `dashboard.js` to match the stylesheet name; restructure layout so background covers 100% of the viewport while the widget area maxes out at 1200px
**Prompt summary:** "Update main app to be renamed dashboard.js so it matches name of stylesheet. Update background wrapper to consume 100% of window, while the area that contains the widgets maxes out at 1200px"
**Scope:** ~15 lines of new/changed SCSS, ~5 lines changed in JSX, import path updates across 4 files
**Notes:** `.dashboard` div is now the full-viewport background wrapper (carries background-image inline styles); `.dashboard-content` is a new inner div with `max-width: 1200px` and `margin: 0 auto`

---

## 2026-03-05 — Built-in inspirational quote pool for Inspiration widget

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/quotes-data.js` (created — 100 curated quotes + `getRandomQuotes` helper)
- `lib/dashboard/quotes.js` (modified — use local pool by default; LLM only when plan content present)
- `lib/data-service.js` (modified — no-API-key fallback now draws from local pool)

**Task:** Add 100 built-in inspirational quotes covering "getting things done", "taking a first step", and "treating today as a new opportunity"; widget randomly selects 2 each render without any network call unless plan content is available for LLM personalisation.
**Prompt summary:** "add a set of 100 inspirational quotes randomly picked for the Inspiration component"
**Scope:** ~120 lines of new logic + small modifications across 2 existing files
**Notes:** LLM path is still used when `planContent` is provided (personalized quotes tied to goals); on LLM failure the widget gracefully falls back to the local pool.

---

## 2026-03-05 — Seeded randomness and reseed action for Recent Notes widget

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/recent-notes.js` (modified — added PRNG helpers, buildSeed, seed-based skipping in findStaleTaskNotes, reseedCount state, reseed button in header)
- `lib/dashboard/styles/_widget-wrapper.scss` (modified — added `widget-header-action` selector alongside `widget-configure`)

**Task:** Add a "↻ Reseed" button to the Recent Notes widget header that changes the seed on click (also changes daily), causing the note selection to vary deterministically via a seeded PRNG that randomly skips up to 5 qualifying notes per pass
**Prompt summary:** "component should have a link in the top bar to reseed; seed changes daily or on reseed click; skip up to 5 notes; fall back to skipped notes if not enough found"
**Scope:** ~50 lines of new logic across 2 files
**Notes:** Uses FNV-1a hash + mulberry32 PRNG; skipped notes are kept as a fallback pool so the widget never shows fewer than MIN_NOTES entries

---

## 2026-03-05 — Fix mood overlay showing data for future dates

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/victory-value.js` (modified — `drawMoodOverlay`, `getHoveredDayMood`)

**Task:** Prevent mood rating data from being rendered on the chart or shown in tooltips for dates that have not yet occurred
**Prompt summary:** "showing mood rating data for dates that have not yet occurred"
**Scope:** ~15 lines changed across 2 functions
**Notes:** Both the canvas overlay and the hover tooltip now compare each day's date against end-of-today before rendering mood; the line segment also uses a `lineStarted` flag so it begins from the first non-future point rather than assuming index 0

---

## 2026-03-04 — Replace AI Plugins widget with Recent Notes widget

**Model:** claude-4.6-sonnet-medium-thinking
**Files created/modified:**
- `lib/dashboard/recent-notes.js` (replaced — new RecentNotesWidget component)
- `lib/plugin.js` (modified — added `getTaskDomains` and `getNoteTasks` onEmbedCall cases)
- `lib/dashboard/app.js` (modified — renamed AIPluginsCell → RecentNotesCell, updated import)
- `lib/constants/settings.js` (modified — updated WIDGET_REGISTRY entry name/description/icon)

**Task:** Replace the AI & Plugins widget with a "Recent Notes" widget that lists 3–5 notes containing open tasks where no task has a startAt timestamp newer than one week ago
**Prompt summary:** "replace AI & Plugins widget with Recent Notes showing notes whose tasks have gone stale"
**Scope:** ~100 lines new logic in recent-notes.js; ~15 lines modified across 3 other files
**Notes:** Widget self-fetches on mount via callPlugin; iterates task domains to gather all note handles, checks open tasks per note, filters by latestTaskTimestamp < one week ago; clicking a note navigates to it via navigateToNote

---

## 2026-03-01 — Memoized widget cells to prevent unnecessary re-renders

**Model:** claude-4.6-opus-high-thinking
**Files modified:**
- `lib/dashboard/app.js` (modified — replaced renderActiveComponents with 8 module-level memo'd cell components; added useMemo for agendaTasks and activeComponents)

**Task:** Replace the monolithic renderActiveComponents function with individually memoized cell components so only widgets whose data actually changed re-render
**Prompt summary:** "re-render only components whose data changed; explicitly split props by component"
**Scope:** ~120 lines added (8 memo components + gridCellStyle), ~90 lines removed (renderActiveComponents)
**Notes:** Each *Cell component receives only the props it needs. PlanningCell/MoodCell/AIPluginsCell/QuickActionsCell now skip re-renders when tasks or completed data changes. AgendaCell skips re-renders when completedTasksByDate or moodRatings change. All widget cells skip re-renders when focusState changes (opening popups).

---

## 2026-03-01 — Reduce redundant re-renders during initialization

**Model:** claude-4.6-opus-high-thinking
**Files modified:**
- `lib/dashboard/app.js` (modified — skip redundant mood refetch on initial mount)
- `lib/hooks/use-completed-tasks.js` (modified — convert loading/error from useState to useRef)

**Task:** Eliminate 2 unnecessary React re-renders during the init→fetch cascade
**Prompt summary:** "app re-renders 4 times on load; reduce cascading state updates"
**Scope:** ~15 lines changed across 2 files
**Notes:** Init already provides mood ratings, so the cascading useEffect no longer re-fetches them on first mount. The useCompletedTasks hook's loading/error states were triggering intermediate renders despite not being consumed by the render tree — converted to refs and exposed via getters for API compatibility.

---

## 2026-03-01 — Dashboard background image upload

**Model:** claude-4.6-opus-high-thinking
**Files created/modified:**
- `lib/constants/settings.js` (modified — added BACKGROUND_IMAGE_URL, BACKGROUND_IMAGE_MODE setting keys and BACKGROUND_MODE_OPTIONS array)
- `lib/dashboard/dashboard-settings-popup.js` (modified — added background image drag-and-drop upload, display mode selector, and remove image link with confirmation)
- `lib/dashboard/app.js` (modified — pass background settings to popup, apply background image inline styles to dashboard div, persist background mode on save)
- `lib/plugin.js` (modified — added uploadBackgroundImage, removeBackgroundImage, and saveBackgroundMode onEmbedCall actions)
- `lib/dashboard/styles/_dashboard-settings-popup.scss` (modified — added dropzone, preview, and remove-image styles)
- `dev/mock-data.js` (modified — added uploadBackgroundImage, removeBackgroundImage, and saveBackgroundMode mock actions)
- `dev/dev-server.js` (modified — added /api/attach-media endpoint that saves uploaded images to dev directory)
- `dev/dev-app.js` (modified — added context.pluginUUID mock and attachNoteMedia method that writes image files locally)

**Task:** Add background image upload to Dashboard Settings with display mode selector and remove option
**Prompt summary:** "add background image upload option to DashboardSettings using app.attachNoteMedia with pluginUUID, display mode selector, remove link, and dev harness mocks"
**Scope:** ~170 lines of new logic across 8 files
**Notes:** Uses app.context.pluginUUID to get the plugin note UUID, then app.attachNoteMedia to upload the image. Background mode supports cover, contain, repeat, repeat-x, repeat-y, and no-repeat. Dev harness writes uploaded images to the dev/ directory as background-image.{ext}.

---

## 2026-03-01 — Victory Value week navigation arrows

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/victory-value.js` (modified — added `shiftWeekDate` and `isCurrentWeekOrLater` helpers; imported `weekStartFromDateInput`; added `onReferenceDateChange` prop; restructured `vv-chart-container` to flex with `‹`/`›` arrow buttons flanking a new `vv-chart-wrap` div)
- `lib/dashboard/styles/_victory-value.scss` (modified — updated `.vv-chart-container` to `display: flex`; added `.vv-chart-wrap` and `.vv-nav-arrow` styles)
- `lib/dashboard/app.js` (modified — pass `onReferenceDateChange: options.onDateSelect` to `VictoryValueWidget`)

**Task:** Add left arrow to navigate to the previous week and a right arrow (disabled when already on the current week) to advance the selected date by one week in the Victory Value chart
**Prompt summary:** "add left arrow to choose the selected date minus one week; right arrow disabled unless currently selected date is earlier than the current week"
**Scope:** ~30 lines of new logic across 3 files
**Notes:** Arrows reuse the existing `onDateSelect` / `selectedDate` flow in `app.js`; right arrow disabled when `weekStart(referenceDate) >= weekStart(today)`

---

## 2026-03-01 — Victory Value date range header and month/day bar labels

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/victory-value.js` (modified — added `formatWeekDateRange` helper; pass `headerActions` with date range span to `WidgetWrapper`; updated `drawBars` to render month/day label beneath each day-of-week abbreviation on the canvas; added `dateFromDateInput` import)
- `lib/dashboard/styles/_victory-value.scss` (modified — added `.vv-date-range` style)

**Task:** Show the week date range in a lighter shade after the "Victory Value" title, and render a short-month + day-of-month label beneath each day-of-week abbreviation on the chart canvas
**Prompt summary:** "print the date range shown in a lighter shade after the Victory Value title; underneath each day-of-week label, print [short month] [day of month]"
**Scope:** ~15 lines of new logic across 2 files
**Notes:** Date range (e.g. "Feb 23 – Mar 1") is passed via `headerActions` to `WidgetWrapper` and styled with `$color-text-secondary`; month/day labels (e.g. "Feb 24") are drawn at `ht - 3` in the canvas, with the day name shifted up to `ht - 15` to make room

---

## 2026-03-01 — Refetch mood ratings when calendar date changes

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/app.js` (modified — added `fetchMoodRatings` callback and wired it into the `selectedDate`/`currentDate` effect)
- `dev/mock-data.js` (modified — added `getMoodRatings` case to mock `callPlugin`)

**Task:** Ensure VictoryValue and Mood widgets receive fresh mood ratings whenever the user clicks a new week in the calendar
**Prompt summary:** "Ensure that when calendar click changes date, that new mood ratings are retrieved for the week that is now being shown in the VictoryValue component and the Mood component"
**Scope:** ~20 lines of new logic across 2 files
**Notes:** `fetchMoodRatings` computes the selected week's Mon/Sun Unix-second boundaries and calls `callPlugin('getMoodRatings', from, to)`, then updates `moodRatings` state so both VictoryValue (indexed 0–6) and Mood (`slice(-7)`) always display the correct week's data. The dev mock returns 7 deterministic ratings seeded from the week-start timestamp.

---

## 2026-03-01 — Consolidate dev task data: dev-app.js as single source of truth

**Model:** claude-sonnet-4-6
**Files modified:**
- `dev/dev-server.js` (modified — added `handleTasksApi` and `/api/tasks` route)
- `dev/mock-data.js` (modified — removed all hardcoded/generated task helpers; replaced with `/api/tasks` fetches)

**Task:** Eliminate duplicated task data between `dev-app.js` and `mock-data.js` by exposing a `/api/tasks` REST endpoint from the dev server and having the browser-side mock fetch from it
**Prompt summary:** "consolidate mock-data.js and dev-app.js so dev-app is the single source of task truth"
**Scope:** ~80 lines removed from `mock-data.js`, ~30 lines added; ~30 lines added to `dev-server.js`
**Notes:** `/api/tasks` accepts optional `?from=X&to=Y` unix-second query params for per-day completed-task filtering; derived values (weeklyVictoryValue, dailyVictoryValues, etc.) are now computed from the live task set rather than random generators

---

## 2026-03-01 — Fix missing getCompletedTasks handler in mock-data.js

**Model:** claude-sonnet-4-6
**Files modified:**
- `dev/mock-data.js` (modified — added `case "getCompletedTasks"` handler and `_getCompletedTasksInRange` helper)

**Task:** VictoryValue widget showed no completed tasks because `callPlugin('getCompletedTasks')` fell through to the default no-op case in the browser-side mock
**Prompt summary:** "no completed tasks shown in Victory Value component"
**Scope:** ~30 lines added to `mock-data.js`
**Notes:** `_getCompletedTasksInRange` mirrors the same completed task set as `dev-app.js` and filters by the unix-second `from`/`to` window that `use-completed-tasks` passes per day

---

## 2026-03-01 — Update dev sample tasks with completed history and new open tasks

**Model:** claude-opus-4-6
**Files modified:**
- `dev/dev-app.js` (modified — rewrote `_buildSampleTasks`)

**Task:** Mark existing 10 sample tasks as completed at varying dates over the past 2 weeks; add 20 new open tasks (~half unscheduled, ~half with start times in the next 5 days)
**Prompt summary:** "existing tasks completed over past 2 weeks, plus 20 new tasks with/without start times"
**Scope:** ~140 lines rewritten in `_buildSampleTasks`
**Notes:** All existing tests continue to pass unchanged

---

## 2026-03-01 — Live reload for dev server

**Model:** claude-opus-4-6
**Files created/modified:**
- `dev/dev-server.js` (modified — added SSE live-reload infrastructure, SCSS file watcher, extracted compileSCSS helper)
- `dev/index.html` (modified — added inline EventSource client script for live reload)

**Task:** Add hot reloading to the dev server so the browser auto-refreshes on code changes
**Prompt summary:** "set up the dev version of the project to use hot reloading"
**Scope:** ~60 lines of new logic across 2 files
**Notes:** Uses Server-Sent Events (SSE) on `/esbuild-live-reload`. JS changes trigger a full page reload; SCSS-only changes hot-swap the stylesheet without a full reload. SCSS files are watched separately via `fs.watch` since they aren't part of the esbuild dependency graph.

---

## 2026-03-01 — Dev-mode persistent settings harness and sample task data

**Model:** claude-opus-4-6
**Files created/modified:**
- `dev/dev-app.js` (created) — Node.js module: createDevApp factory backed by JSON file for settings persistence, sample tasks for getTaskDomainTasks
- `dev/dev-server.js` (modified) — Added HTTP proxy with `/api/settings` GET/POST endpoints for browser-side persistence
- `dev/mock-data.js` (modified) — Wired init/saveSetting/saveLayout to persist via `/api/settings` API
- `.gitignore` (modified) — Added `/dev/settings.json`
- `test/dev-app.test.js` (created) — 10 tests covering settings persistence across instantiations, sample task shape, and domain retrieval

**Task:** Make `npm run dev` persist plugin settings to a local JSON file, emulating the Amplenote `app.settings` / `app.setSetting` interface
**Prompt summary:** "set up dev environment to persist state via JSON file, return sample tasks for getTaskDomainTasks, test setSetting persistence"
**Scope:** ~300 lines of new logic across 5 files
**Notes:** Settings stored in `dev/settings.json` (gitignored). Dev server proxies esbuild on port 3001 and serves on port 3000 with custom API routes.

---

## 2026-03-01 — Dashboard Settings popup with LLM provider and API key

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/dashboard-settings-popup.js` (created)
- `lib/dashboard/styles/_dashboard-settings-popup.scss` (created)
- `lib/dashboard/config-popup.js` (modified — added optional `submitLabel` prop)
- `lib/dashboard/app.js` (modified — added `showSettingsConfig` state, `handleSettingsSave` callback, Settings toolbar button, `DashboardSettingsPopup` render)
- `lib/dashboard/styles/dashboard.scss` (modified — added `@use 'dashboard-settings-popup'`)

**Task:** Add a "Dashboard Settings" popup accessible from the toolbar, featuring an AI Settings section with an LLM provider dropdown and an API key input with show/hide toggle. Selections are persisted to `app.settings` via `SETTING_KEYS.LLM_PROVIDER_MODEL` and `SETTING_KEYS.LLM_API_KEY` and pre-populated on subsequent visits.
**Prompt summary:** "create a dashboard settings popup linked next to the Layout button, with LLM provider dropdown and API key input persisted to app.settings"
**Scope:** ~120 lines of new logic across 5 files
**Notes:** `DashboardSettingsPopup` uses the shared `ConfigPopup` component as its modal frame (DRY with the widget config popups). The five provider options are: OpenAI ChatGPT (Default), Anthropic Claude, Anthropic Sonnet, Google Gemini, Grok. `anthropic-sonnet` reuses the Anthropic API key URL since it is a model variant rather than a separate provider.

---

## 2026-03-01 — Fix mood overlay defaulting to hidden in VictoryValue widget

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/victory-value.js` (modified — added `parseShowMoodSetting` helper; defaulted `showMood` to `true` when no saved config exists; applied same helper in `handleConfigCancel`)

**Task:** Ensure the daily mood line and dots are visible in the VictoryValue chart by default
**Prompt summary:** "ensure that the daily mood line + dot is visible in VictoryValue component"
**Scope:** ~8 lines changed across 1 file
**Notes:** The root cause was `useState(currentConfig[1] === 'true' || ...)` evaluating to `false` when no config is saved (since `undefined === 'true'` is `false`). A new `parseShowMoodSetting(value)` helper treats a missing/null value as `true` (on by default), while still respecting an explicitly saved `'false'`.

---

## 2026-03-01 — Add descriptions to WIDGET_REGISTRY for DashboardConfig drag list

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/constants/settings.js` (modified — added `description` field to each WIDGET_REGISTRY entry)
- `lib/dashboard/dashboard-config-popup.js` (modified — `renderItem` wraps name + description in an info column)
- `lib/dashboard/styles/_dashboard-config-popup.scss` (modified — added `.dashboard-config-item-info` and `.dashboard-config-item-description` styles)

**Task:** Show a one-line description for each widget in the DashboardConfig popup drag list
**Prompt summary:** "Update WIDGET_REGISTRY to include a one line description for each component that is shown in the DashboardConfig list when dragging the components"
**Scope:** ~20 lines changed across 3 files
**Notes:** Description text is truncated with ellipsis when the popup is narrow; the info wrapper takes `flex: 1` so the actions column stays right-aligned

---

## 2026-03-01 — Consolidate DEFAULT_DASHBOARD_COMPONENTS into WIDGET_REGISTRY

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/constants/settings.js` (modified — added `defaultGridWidthSize` to each `WIDGET_REGISTRY` entry; replaced hardcoded `DEFAULT_DASHBOARD_COMPONENTS` with a derived version mapped from the registry)
- `lib/dashboard/dashboard-config-popup.js` (modified — added `hasReset` state to `useLayoutState`; `onReset` now sets the flag; Save button passes `{ isReset }` to `onSave`)
- `lib/dashboard/app.js` (modified — `handleLayoutSave` accepts `{ isReset }` option; when `isReset` is true, per-widget sizes are taken from `WIDGET_REGISTRY.defaultGridWidthSize` instead of the existing saved layout)

**Task:** Remove the duplicate size data in `DEFAULT_DASHBOARD_COMPONENTS` by adding `defaultGridWidthSize` to `WIDGET_REGISTRY` and deriving the default layout from it; ensure "Reset to defaults" also restores default widget sizes
**Prompt summary:** "consolidate DEFAULT_DASHBOARD_COMPONENTS and WIDGET_REGISTRY by incorporating the default horizontal tile size for each widget into WIDGET_REGISTRY, and using that default widget size when the user resets their dashboard"
**Scope:** ~20 lines changed across 3 files
**Notes:** `DEFAULT_DASHBOARD_COMPONENTS` is kept as a derived export for backwards-compatible use in `data-service.js` and `renderActiveComponents`

---

## 2026-02-28 — Rename date utility API to *From* style

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/util/date-utility.js` (modified) — Renamed helper exports from `fromDate*` to `<returnValue>FromDateInput` naming and updated examples/docs
- `lib/hooks/use-completed-tasks.js` (modified) — Updated import/use of week boundaries helper
- `lib/dashboard/victory-value.js` (modified) — Updated import/use of date key, tooltip label, and week slot helpers
- `lib/data-service.js` (modified) — Updated import/use of week start/end helpers
- `test/app.test.js` (modified) — Updated test helper imports to renamed date utility functions
- `AI_CONTRIBUTIONS.md` (modified) — Added authorship log for this rename

**Task:** Align date utility naming with convention “what is returned from what input” instead of starting names with `from`
**Prompt summary:** "The function convention is not to begin methods with 'from', but rather describe what is returned from what arguments are provided"
**Scope:** ~35 lines of API rename and callsite updates across 5 code files + tests
**Notes:** Function behavior is unchanged; this is a naming convention alignment only

---

## 2026-02-28 — Consolidate shared date helpers

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/util/date-utility.js` (created) — Centralized date parsing, key formatting, week start/end, week boundaries, week date slots, and tooltip date label helpers
- `lib/hooks/use-completed-tasks.js` (modified) — Replaced local week boundary logic with shared `date-utility` helper imports
- `lib/dashboard/victory-value.js` (modified) — Replaced local date key/slot/tooltip format logic with shared `date-utility` helper imports
- `lib/data-service.js` (modified) — Replaced local week start/end helpers with shared `date-utility` imports
- `test/app.test.js` (modified) — Reused shared week-start/date-key helpers in calendar propagation test helper
- `AI_CONTRIBUTIONS.md` (modified) — Added authorship log for this consolidation

**Task:** Consolidate repeated date-interpreting logic into a shared utility module and standardize function names on `from*`
**Prompt summary:** "Consolidate all date functions into lib/util/date-utility.js, ensuring each uses from instead of to in function names"
**Scope:** ~110 lines of shared utility and callsite refactors across 5 code files + tests
**Notes:** New helper names avoid `to*` prefixes and consistently use Monday-based week semantics used by existing dashboard flows

---

## 2026-02-28 — Calendar-driven VictoryValue week selection

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/app.js` (modified) — Propagates calendar `selectedDate` into VictoryValue reference date and week-based completed-task refreshes
- `lib/hooks/use-completed-tasks.js` (modified) — Fetches completed tasks for Monday-Sunday week of a reference date and skips redundant same-week/domain fetches
- `lib/dashboard/victory-value.js` (modified) — Builds chart day slots from selected reference week and maps completed tasks to those dates
- `test/app.test.js` (modified) — Updates week-fetch expectation and adds integration test asserting calendar click triggers week refetch

**Task:** Ensure calendar date clicks control which week VictoryValue renders and fetches completed tasks for
**Prompt summary:** "When the user clicks a date on the calendar, propagate that date to VictoryValue and refetch completed tasks for that week when week start changes"
**Scope:** ~120 lines of logic and tests across 4 files
**Notes:** Uses Monday as week start consistently in both data fetch and VictoryValue chart date slots

---

## 2026-02-28 — Recompute Victory Value chart from completed tasks

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/victory-value.js` (modified) — Added derived daily chart values from `completedTasksByDate` and switched chart/tooltip/total to use them
- `AI_CONTRIBUTIONS.md` (modified) — Added authorship log for this fix

**Task:** Fix Victory Value chart staying blank despite completed tasks being fetched
**Prompt summary:** "VictoryValue widget is receiving completedTasksByDate but never renders graph"
**Scope:** ~25 lines of new logic and prop flow updates in 1 widget file
**Notes:** The chart previously rendered from `dailyValues` only; it now derives rendered bars from `completedTasksByDate` keyed by each day in `dailyValues`, so the canvas updates when completed-task fetches complete.

---

## 2026-02-28 — DashboardApp component unit tests

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `test/app.test.js` (created)
- `test/stubs/client-bundle.js` (created — Jest stub for esbuild virtual module)
- `test/stubs/css-content.js` (created — Jest stub for esbuild virtual module)
- `jest.config.js` (modified — added `hooks/*`, bare widget name, and virtual module mappings)

**Task:** Write integration tests for the DashboardApp React component — real hooks, real widgets, app object mocked with sample tasks
**Prompt summary:** "mock the app object so hooks receive real sample task data, with dates relative to current date"
**Scope:** 18 test cases across 5 describe blocks; ~290 lines of new test logic; ~20 lines of config/stub changes
**Notes:** No module mocks at all — both hooks and all widgets run for real; a `SAMPLE_TASKS` const of 17 tasks (matching real Amplenote console output) drives `app.getTaskDomainTasks` and `app.getCompletedTasks` with all timestamps relative to `Date.now()`; `callPlugin` routes through the real `mockPlugin().onEmbedCall(mockApp, ...)` so the full plugin data path is exercised; two task domains enable a real domain-switch click test; canvas 2d context stubbed for jsdom; `client-bundle` / `css-content` esbuild virtual modules stubbed via jest.config moduleNameMapper

---

## 2026-02-28 — Inline one-line Victory Value helpers

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/victory-value.js` (modified) — Inlined one-line helper logic into call sites and removed tiny helper wrappers
- `AI_CONTRIBUTIONS.md` (modified) — Added authorship log for this refactor pass

**Task:** Inline as many one-line local functions as practical without changing behavior
**Prompt summary:** "Inline as many one-line local functions as possible"
**Scope:** ~30 lines changed in 1 widget file
**Notes:** Preserved larger extracted helpers and retained existing debug task logging behavior

---

## 2026-02-28 — Fix task start date epoch misinterpretation

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/hooks/use-domain-tasks.js` (modified — fixed `formatDateKey` to convert Unix seconds to milliseconds)

**Task:** Fix agenda widget grouping all tasks under January 1970 dates
**Prompt summary:** "tasks' start dates are not being properly interpreted — all showing 1970-01-20/21"
**Scope:** 3-line fix in `formatDateKey`
**Notes:** Task `startAt`/`deadline` values are Unix timestamps in seconds; `new Date(n)` treats numbers as milliseconds. Fix applies the conventional `< 1e10` heuristic to detect seconds vs milliseconds before constructing the Date.

---

## 2026-02-28 — Add useCompletedTasks hook for per-day completed task fetching

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/hooks/use-completed-tasks.js` (created)

**Task:** Fetch completed tasks for each of the past 7 days in parallel and group them by ISO date key for the VictoryValue component
**Prompt summary:** "add use-completed-tasks hook that fetches completed tasks in parallel for each of the past 7 days and groups them by date for VictoryValue"
**Scope:** ~120 lines across 1 new file
**Notes:** Calls `app.getCompletedTasks(from, to)` once per day (7 parallel calls via `Promise.all`). Day boundaries are computed as Unix timestamps in seconds. The resulting `{ 'YYYY-MM-DD': [task, ...] }` shape matches the `completedTasks` prop expected by `VictoryValueWidget`.

---

## 2026-02-28 — Fix getMoodRatings timestamp unit and extend range to two weeks

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/data-service.js` (modified — fixed timestamp unit passed to `getMoodRatings` and widened range to 14 days)

**Task:** Fix mood ratings returning empty results and extend query window to two weeks
**Prompt summary:** "Is our current mood rating lookup going to retrieve all ratings from the past two weeks? Currently it does not show any ratings"
**Scope:** ~5 lines changed in `fetchDashboardData` and `_safeMoodRatings`
**Notes:** `Date.getTime()` returns milliseconds; `getMoodRatings` expects Unix timestamps in seconds. The old code passed ms values ~1000× too large, causing the API to see future dates and return nothing. Also changed the window from "current week only" to "last 14 days → now" using `Math.floor(Date.now() / 1000)`.

---

## 2026-02-22 — SCSS styles refactor: alphabetize, constants, themed colors

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/styles/dashboard.scss` (modified) — Added layout constants; alphabetized declarations; replaced magic numbers
- `lib/dashboard/styles/_config-popup.scss` (modified) — Constants for dimensions/shadow; themed overlay colors; alphabetized
- `lib/dashboard/styles/_widget-wrapper.scss` (modified) — Alphabetized declarations
- `lib/dashboard/styles/_ai-plugins.scss` (modified) — Badge size constant; $color-text-on-accent; alphabetized
- `lib/dashboard/styles/_victory-value.scss` (modified) — Alphabetized declarations
- `lib/dashboard/styles/_quotes.scss` (modified) — Quote tile min-height constant; $color-text-on-accent; alphabetized
- `lib/dashboard/styles/_mood.scss` (modified) — Constants for button size, dot size/gap/radius, sparkline height, transition; alphabetized
- `lib/dashboard/styles/_planning.scss` (modified) — Border/transition constants; $color-text-on-accent; alphabetized
- `lib/dashboard/styles/_quick-actions.scss` (modified) — Transition constant; alphabetized
- `lib/dashboard/styles/_task-domains.scss` (modified) — Transition constant; $color-text-on-accent-muted; alphabetized
- `lib/dashboard/styles/_calendar.scss` (modified) — Constants for gap, dot size, outline, transition; $color-text-on-accent; alphabetized
- `lib/dashboard/styles/_agenda.scss` (modified) — Constants for indicator, list height, transition; alphabetized
- `lib/dashboard/styles/_tooltip.scss` (modified) — Constants for dimensions, shadow, arrow; themed tooltip colors; alphabetized
- `lib/dashboard/styles/_theme.scss` (modified) — Added overlay, text-on-accent, tooltip color tokens
- `lib/dashboard/styles/_theme-light.scss` (modified) — Added new tokens; alphabetized :root declarations
- `lib/dashboard/styles/_theme-dark.scss` (modified) — Added new tokens; alphabetized :root declarations

**Task:** Refactor all SCSS: alphabetize declarations, replace magic numbers with constants, use themed colors instead of hex
**Prompt summary:** "Visit the /styles/ directory and update every style declaration: alphabetize within rules, declare SCSS constants for magic numbers, remove unnecessary defaults, replace hex colors with themed colors"
**Scope:** ~16 SCSS files modified
**Notes:** New theme tokens: $color-text-on-accent, $color-text-on-accent-muted, $color-overlay-backdrop, $color-overlay-shadow, $color-tooltip-* (bg, text, border, accent, shadow, text-muted)

---

## 2026-02-22 — DashboardTooltip component and Victory Value hover tooltips

**Model:** claude-opus-4-6
**Files created/modified:**
- `lib/dashboard/tooltip.js` (created) — Self-contained `DashboardTooltip` component accepting `left`, `visible`, and `children` props; renders a dark positioned popup with arrow inside a `position: relative` parent
- `lib/dashboard/styles/_tooltip.scss` (created) — Full tooltip stylesheet: shell positioning, dark background, arrow, and all content slot classes (`dashboard-tooltip-header`, `dashboard-tooltip-section`, `dashboard-tooltip-row` with `-label`/`-value`, `dashboard-tooltip-empty`)
- `lib/dashboard/styles/dashboard.scss` (modified) — Added `@use 'tooltip'` import
- `lib/dashboard/victory-value.js` (modified) — Added `completedTasks` prop, canvas mousemove/mouseleave hover detection, and tooltip rendering showing date header, mood rating, and completed tasks sorted by victoryValue descending
- `lib/dashboard/styles/_victory-value.scss` (modified) — Added `.vv-chart-container` with `position: relative` for tooltip anchoring
- `lib/dashboard/app.js` (modified) — Passed `completedTasks` from `widgetData` to VictoryValueWidget props

**Task:** Add hover tooltips to Victory Value chart bars showing completed tasks and mood for each day
**Prompt summary:** "show a tooltip listing tasks finished sorted by victoryValue, with mood rating, when hovering on a date in VictoryValue; extract tooltip into standalone reusable component"
**Scope:** ~120 lines of new logic across 6 files
**Notes:** Tooltip is fully self-contained — all styling lives in the tooltip's own stylesheet. Canvas hover detection maps mouse position to bar zones using the same geometry as the canvas drawing code. Mood uses the same -2..2 emoji mapping as the Mood widget.

---

## 2026-02-22 — Inline ConfigPopup component for widget settings

**Model:** claude-opus-4-6
**Files created/modified:**
- `lib/dashboard/config-popup.js` (created) — Reusable popup component with `onSubmit`, `onCancel`, and `children` props
- `lib/dashboard/styles/_config-popup.scss` (created) — Overlay, modal card, form field, and action button styles
- `lib/dashboard/styles/dashboard.scss` (modified) — Added `@use 'config-popup'` import
- `lib/dashboard/widget-wrapper.js` (modified) — Added `onConfigure` callback prop to override default plugin-based configure
- `lib/dashboard/victory-value.js` (modified) — Integrated ConfigPopup with time range and mood overlay settings
- `lib/dashboard/calendar.js` (modified) — Integrated ConfigPopup with week-start-day setting
- `lib/plugin.js` (modified) — Added `saveSetting` action to persist config from inline popup

**Task:** Implement inline settings popup for Victory Value and Calendar widgets
**Prompt summary:** "popup component that pops up setting options upon clicking Configure, with onSubmit/onCancel and content props"
**Scope:** ~120 lines of new logic across 7 files
**Notes:** ConfigPopup renders as a fixed overlay modal; widgets manage their own config state and render the popup conditionally when Configure is clicked

---

## 2026-02-22 — Scope dashboard SCSS under component parents

**Model:** gpt-5.3-codex
**Files created/modified:**
- `lib/dashboard/styles/_agenda.scss` (modified) — wrapped agenda selectors under `.widget-agenda`
- `lib/dashboard/styles/_calendar.scss` (modified) — wrapped calendar selectors under `.widget-calendar`
- `lib/dashboard/styles/_task-domains.scss` (modified) — wrapped task-domain selectors under `.dashboard`
- `lib/dashboard/styles/_quick-actions.scss` (modified) — wrapped quick-action selectors under `.widget-quick-actions`
- `lib/dashboard/styles/_planning.scss` (modified) — wrapped planning selectors under `.widget-planning`
- `lib/dashboard/styles/_mood.scss` (modified) — wrapped mood selectors under `.widget-mood`
- `lib/dashboard/styles/_quotes.scss` (modified) — wrapped quotes selectors under `.widget-quotes`
- `lib/dashboard/styles/_victory-value.scss` (modified) — wrapped victory-value selectors under `.widget-victory-value`
- `lib/dashboard/styles/_ai-plugins.scss` (modified) — wrapped AI plugin selectors under `.widget-ai-plugins`
- `lib/dashboard/styles/_config-popup.scss` (modified) — wrapped popup selectors under `.dashboard`
- `lib/dashboard/styles/_widget-wrapper.scss` (modified) — wrapped shared widget chrome selectors under `.dashboard`
- `lib/dashboard/styles/dashboard.scss` (modified) — scoped layout/reset selectors to `.dashboard` and updated responsive nesting
- `lib/dashboard/styles/_theme-light.scss` (modified) — scoped light theme variables under `.dashboard`
- `lib/dashboard/styles/_theme-dark.scss` (modified) — scoped dark theme variables under `.dashboard`

**Task:** Scope dashboard stylesheets to parent component wrappers to avoid global style bleed
**Prompt summary:** "Update all of the files in the dashboard/styles directory so that they are wrapped by a parent class for the component that is including the stylesheet"
**Scope:** ~14 SCSS files updated with parent wrappers and scoped theme variables
**Notes:** Widget partials now key off `WidgetWrapper` classes (`.widget-<id>`), while shared and dashboard-level styles are scoped to `.dashboard`

---

## 2026-02-22 — Split DashboardApp state + useDomainTasks hook

**Model:** claude-opus-4-6
**Files created/modified:**
- `lib/hooks/use-domain-tasks.js` (created) — Custom hook managing taskDomains, activeTaskDomain, tasksFetchedAt, openTasks, completedTasks state; contains formatDateKey, groupOpenTasksByDate, groupCompletedTasksByDate internal helpers; exposes initializeDomainTasks, handleDomainChange, buildAgendaTasksByDate
- `lib/dashboard/app.js` (modified) — Replaced monolithic `data` state with individual state variables (moodRatings, quarterlyPlans, settings, dailyVictoryValues, weeklyVictoryValue, currentDate); integrated useDomainTasks hook; removed formatDateKey and buildAgendaTasksByDate; updated renderActiveComponents to accept widgetData object; loading check uses `!settings` instead of `!data`
- `lib/dashboard/calendar.js` (modified) — Replaced flat `tasks` prop with `openTasks` + `completedTasks` grouped objects; updated task-counting loop to iterate date-keyed groups by month prefix

**Task:** Extract task domain state and grouping logic into a custom hook; split monolithic data state into individual variables
**Prompt summary:** "Replace monolithic data state in DashboardApp with individual state variables; extract task parsing/grouping into useDomainTasks hook; split tasks into openTasks and completedTasks grouped by date"
**Scope:** ~110 lines of new logic in hook, ~40 lines changed in app.js, ~10 lines changed in calendar.js
**Notes:** Tasks are now grouped at the React layer: openTasks keyed by startAt/deadline date, completedTasks keyed by completedAt date. data-service.js continues returning flat arrays unchanged.
---

## 2026-02-21 — Standardize navigation through app.navigate actions

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/data-service.js` (modified) — Updated task deep-link URL to `highlightTaskUUID`; added `navigateToUrl()` and `runQuickAction()` wrappers that route through `app.navigate`
- `lib/plugin.js` (modified) — Added `navigateToUrl` and `quickAction` action handlers backed by `app.navigate`
- `lib/dashboard/task-domains.js` (modified) — Replaced direct anchor navigation with plugin-driven `navigateToUrl` action for task-domain settings
- `lib/dashboard/styles/_task-domains.scss` (modified) — Updated settings control styles to support button semantics
- `dev/mock-data.js` (modified) — Replaced navigation logging stubs with an `app.navigate`-style mock that validates Amplenote note URLs

**Task:** Ensure note/section links and task deep-links use `app.navigate`
**Prompt summary:** "replace navigateToTask mock with app.navigate behavior and ensure other note/section links (like quick links) use app.navigate"
**Scope:** ~90 lines changed across 5 files
**Notes:** Task deep-links now use `https://www.amplenote.com/notes/NOTE_UUID?highlightTaskUUID=TASK_UUID`

---

## 2026-02-21 — Agenda grouped task navigation and rendering updates

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/app.js` (modified) — Alphabetized `renderActiveComponents` switch cases and passed agenda `tasks` grouped by `YYYY-MM-DD` keys (up to 3 days)
- `lib/dashboard/agenda.js` (modified) — Reworked rendering to date-labeled sections, scrollable task list, clickable task deep-link behavior, note links, and explicit no-tasks-today state
- `lib/dashboard/styles/_agenda.scss` (modified) — Added date section styles, scroll container, clickable row styles, note link styles, and italic lighter empty-today text
- `lib/data-service.js` (modified) — Added `navigateToTask(app, noteUUID, taskUUID)` helper for task-level navigation
- `lib/plugin.js` (modified) — Added `navigateToTask` embed action dispatch
- `dev/mock-data.js` (modified) — Added `navigateToTask` mock action and note metadata on generated mock tasks

**Task:** Improve Agenda widget task grouping, navigation, and list usability
**Prompt summary:** "alphabetize renderActiveComponents cases; pass agenda tasks keyed by date; support task/note click navigation; support >4 tasks; show explicit no-tasks-today messaging"
**Scope:** ~170 lines changed across 6 files
**Notes:** Agenda now receives grouped tasks from domain task data rather than `todayTasks`; task links deep-link into notes via `highlightTaskUUID`

---

## 2026-02-21 — Split light/dark theme token files

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/styles/_theme-light.scss` (created) — Added light-theme CSS custom properties for all dashboard color tokens
- `lib/dashboard/styles/_theme-dark.scss` (created) — Added dark-theme CSS custom properties for all dashboard color tokens under `prefers-color-scheme: dark`
- `lib/dashboard/styles/_theme.scss` (modified) — Refactored color tokens to consume CSS custom properties from split light/dark theme files
- `lib/dashboard/styles/_agenda.scss` (modified) — Switched to unified agenda priority tokens and removed file-local dark override block
- `lib/dashboard/styles/_quick-actions.scss` (modified) — Replaced Sass color adjustment with theme token hover color

**Task:** Separate color definitions into dedicated light and dark theme files
**Prompt summary:** "Create _theme-light.scss and _theme-dark.scss with separate text/agenda/other color definitions from _theme.scss"
**Scope:** ~90 lines changed across 5 style files
**Notes:** Existing component styles continue using the same `$color-*` tokens through `_theme.scss`, while runtime color values now switch by color scheme

---

## 2026-02-21 — Agenda priority classes with theme-aware colors

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/agenda.js` (modified) — Replaced inline priority color styles with semantic priority classes
- `lib/dashboard/styles/_agenda.scss` (modified) — Added class-based priority indicator styling plus dark mode overrides
- `lib/dashboard/styles/_theme.scss` (modified) — Added light/dark agenda priority color tokens

**Task:** Replace hard-coded agenda priority colors with class-driven themed styling
**Prompt summary:** "apply a class based on task properties and map to light/dark themed priority colors"
**Scope:** ~35 lines changed across 3 files
**Notes:** Uses `@media (prefers-color-scheme: dark)` for dark-mode color mapping while preserving existing priority semantics

---

## 2026-02-21 — Config-driven dashboard component rendering

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/constants/settings.js` (modified) — Added `DASHBOARD_COMPONENTS` key and `DEFAULT_DASHBOARD_COMPONENTS` layout definition
- `lib/data-service.js` (modified) — Added initialization/persistence logic for `DASHBOARD_COMPONENTS` when missing and included it in returned dashboard settings
- `lib/dashboard/app.js` (modified) — Added `renderActiveComponents()` method that renders widgets from persisted layout using a `switch` and dynamic grid spans

**Task:** Move widget rendering to a dedicated function driven by persisted component layout settings
**Prompt summary:** "break out rendering into renderActiveComponents; read which widgets and grid sizes from app.settings; initialize default DASHBOARD_COMPONENTS; use switch for component props"
**Scope:** ~80 lines of logic changed across 3 files
**Notes:** Default component order and sizing matches prior hardcoded dashboard grid; per-widget configuration payload is now available on each component entry under `settings`

---

## 2026-02-21 — JSDoc parameter documentation for WidgetWrapper

**Model:** claude-sonnet-4-6
**Files created/modified:**
- `lib/dashboard/widget-wrapper.js` (modified — added full JSDoc block for all parameters)

**Task:** Add full JSDoc documentation for each parameter of the `WidgetWrapper` component
**Prompt summary:** "Update WidgetWrapper with full JSDoc for each of its parameters"
**Scope:** ~15 lines of documentation added; no logic changes

---

## 2026-02-21 — AI authorship documentation (this entry)

**Model:** claude-opus-4-6
**Files created/modified:**
- `AI_CONTRIBUTIONS.md` (created) — This log file
- All files listed above (modified) — Added `[Claude-authored file]` headers and inline `[Claude]` annotations per CLAUDE.md standards
- `README.md` (modified) — Added development, build, test, and project structure documentation

**Task:** Document AI authorship across all project files per CLAUDE.md standards
**Prompt summary:** "add file headers, inline annotations, and AI_CONTRIBUTIONS.md covering all Claude-authored code"
**Scope:** Annotation headers and comments added to 28 files
**Notes:** Covers sections 1, 2, 4, and 5 of CLAUDE.md; commit messages (section 3) and PR descriptions (section 6) applied at commit/PR time

---

## 2026-02-21 — Task Domain selector with caching and domain-filtered tasks

**Model:** claude-opus-4-6
**Files created/modified:**
- `lib/constants/settings.js` (modified) — Added `TASK_DOMAIN_SETTING` and `TASK_DOMAIN_STALE_MS` constants
- `lib/data-service.js` (modified) — Added task domain resolution with 24h caching, `switchTaskDomain()`, `refreshTaskDomains()`, domain-filtered task fetching; replaced all-domain fetch with single-domain fetch
- `lib/plugin.js` (modified) — Added `setActiveTaskDomain` and `refreshTaskDomains` actions to onEmbedCall dispatch
- `lib/dashboard/task-domains.js` (created) — React component listing available domains as pills, with selection state, settings link to task_calendar, and refresh button
- `lib/dashboard/app.js` (modified) — Added `handleDomainChange` callback, integrated `TaskDomains` component, passes domain-dependent data to child widgets
- `lib/dashboard/styles/_task-domains.scss` (created) — Pill-style domain selector bar with active state, settings icon, and refresh link
- `lib/dashboard/styles/dashboard.scss` (modified) — Added `@use 'task-domains'` import
- `dev/mock-data.js` (modified) — Added mock task domains array and handlers for `setActiveTaskDomain`/`refreshTaskDomains`

**Task:** Allow user to choose which Task Domain their dashboard focuses on
**Prompt summary:** "add a Task Domain selector that caches domains in settings, refreshes when stale (>24h), defaults to Work, and filters all task-dependent widgets to the selected domain"
**Scope:** ~200 lines of new logic across 8 files
**Notes:** Domains cached via `app.setSetting` as JSON with `{domains, selectedDomainUuid, lastRetrieved}`. Auto-defaults to "Work" domain. Each domain pill has a gear icon linking to amplenote.com/task_calendar for domain configuration.

---

## 2026-02-21 — Local dev server for rapid iteration

**Model:** claude-opus-4-6
**Files created/modified:**
- `dev/dev-server.js` (created) — esbuild context with watch + serve, SCSS compilation on each rebuild, serves on port 3000
- `dev/index.html` (created) — HTML shell with dashboard-root div, loads styles.css, mock-data.js, bundle.js
- `dev/mock-data.js` (created) — Global callPlugin mock handling init, fetchQuotes, configure, navigateToNote, quickAction with realistic sample data
- `package.json` (modified) — Added "dev" script

**Task:** Run the dashboard React app in a browser without the Amplenote plugin context
**Prompt summary:** "dev server with esbuild watch, SCSS recompilation, and mock callPlugin data on localhost:3000"
**Scope:** ~170 lines across 3 new files + 1 modified
**Notes:** Uses esbuild.context() with watch + serve; mock data shape mirrors data-service.js output

---

## 2026-02-21 — SCSS design system and widget styles

**Model:** claude-sonnet-4-5-20250929
**Files created/modified:**
- `lib/dashboard/styles/_theme.scss` (created) — Design tokens: colors, spacing, radii, fonts, card mixin
- `lib/dashboard/styles/_widget-wrapper.scss` (created) — Base widget card styles: header bar, icon, title, body, configure button
- `lib/dashboard/styles/_planning.scss` (created) — Planning widget: quarter cards, month tabs
- `lib/dashboard/styles/_victory-value.scss` (created) — Victory value: header total, chart canvas
- `lib/dashboard/styles/_mood.scss` (created) — Mood: emoji buttons, summary, sparkline dots
- `lib/dashboard/styles/_calendar.scss` (created) — Calendar: navigation, 7-column grid, day cells, task-density dots
- `lib/dashboard/styles/_agenda.scss` (created) — Agenda: task list, priority indicator bar, time, duration
- `lib/dashboard/styles/_quotes.scss` (created) — Quotes: 2-column image tile grid, serif text overlay
- `lib/dashboard/styles/_ai-plugins.scss` (created) — AI plugins: list items with icon, label, circular badge
- `lib/dashboard/styles/_quick-actions.scss` (created) — Quick actions: 2x2 button grid with icon and label
- `lib/dashboard/styles/dashboard.scss` (created) — Master stylesheet: imports all partials, global resets, 4-column grid, responsive breakpoints

**Task:** Implement the complete SCSS design system for the dashboard
**Prompt summary:** "create SCSS styles matching the dashboard mockup with design tokens and per-widget partials"
**Scope:** ~350 lines across 11 SCSS files
**Notes:** Uses SCSS @use modules, responsive breakpoints at 800px and 480px

---

## 2026-02-20 — Build system, embed HTML, client entry, and tests

**Model:** claude-sonnet-4-5-20250929
**Files created/modified:**
- `esbuild.js` (created) — Production build: SCSS compilation, client bundle as base64 IIFE, plugin bundle with virtual modules
- `lib/embed-html.js` (created) — Generates self-contained HTML with inlined CSS and base64-encoded client JS
- `lib/dashboard/client-entry.js` (created) — React entry point: creates root and renders DashboardApp into #dashboard-root
- `test/plugin.test.js` (created) — Jest integration tests for renderEmbed, onEmbedCall actions, and appOption definitions
- `package.json` (modified) — Added build/test scripts, dependencies (esbuild, sass, react, react-dom)

**Task:** Set up the esbuild build pipeline, embed HTML generator, client entry point, and plugin tests
**Prompt summary:** "configure esbuild to compile SCSS, bundle React client as base64, and produce compiled.js; add tests"
**Scope:** ~200 lines across 5 files
**Notes:** esbuild uses virtual module plugins for client-bundle and css-content injection

---

## 2026-02-17 — Initial dashboard plugin architecture and widget components

**Model:** claude-sonnet-4-5-20250929
**Files created/modified:**
- `lib/plugin.js` (created) — Plugin entry point with appOption, renderEmbed, onEmbedCall dispatch
- `lib/data-service.js` (created) — Data fetching/shaping layer: tasks, mood, quarterly plans, quotes
- `lib/constants/quarters.js` (created) — Quarter date math utilities (getCurrentQuarter, getNextQuarter, quarterLabel)
- `lib/constants/settings.js` (created) — Plugin name and setting key constants
- `lib/dashboard/app.js` (created) — Root React component: fetches data via callPlugin, renders 4-column widget grid
- `lib/dashboard/widget-wrapper.js` (created) — Reusable widget chrome: header, icon, title, optional configure button
- `lib/dashboard/planning.js` (created) — Planning widget: quarterly plan cards and month tab navigation
- `lib/dashboard/victory-value.js` (created) — Victory value widget: canvas bar chart with mood overlay line
- `lib/dashboard/mood.js` (created) — Mood widget: emoji selector, 7-day average, sparkline
- `lib/dashboard/calendar.js` (created) — Calendar widget: month grid with task-density colored dots
- `lib/dashboard/agenda.js` (created) — Agenda widget: today's tasks with priority colors and durations
- `lib/dashboard/quotes.js` (created) — Quotes widget: LLM-generated quotes on Unsplash background tiles
- `lib/dashboard/recent-notes.js` (created) — AI & Plugins widget: action list with badge counts
- `lib/dashboard/quick-actions.js` (created) — Quick actions widget: 2x2 shortcut button grid

**Task:** Build the full Amplenote dashboard plugin with React widget components and data layer
**Prompt summary:** "build an Amplenote dashboard plugin with planning, victory value, mood, calendar, agenda, quotes, AI plugins, and quick action widgets"
**Scope:** ~700 lines of new logic across 14 files
**Notes:** Uses React createElement (no JSX), communicates with Amplenote via callPlugin/onEmbedCall bridge

---

STOP. Do not add summaries here. Add them to top of list.
