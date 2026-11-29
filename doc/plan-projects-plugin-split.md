# Plan: split Projects, ideas, and calendar suggestions into a separate projects-plugin

Written November 29, 2026. This plan records the research done so far and is meant to be followed as a recipe once
the split goes ahead. It is not a specification. Every phase should leave the suite green, `npm run build` passing,
and the production bundle smoke test passing, in each repo that phase touches.

## Status (November 29, 2026)

Research is done and the main decisions are made (see [Decisions](#decisions)). No code has moved yet.

## Why

`build/compiled.js` is about 1.1 MB, which makes it slow to paste into a plugin note, and the repo now contains two
products that share a bundle:

1. **The Dashboard**: the presentation layer, made up of widgets, layout, theme, and settings.
2. **The Projects engine**: it guides the user to pick Projects (the Plan Wizard), generates ideas for each project,
   rates every task and idea for quality, actionability, and relevance, ranks them, and presents suggestions on the
   Calendar.

Several Dashboard widgets need the engine's output: Agenda, Day Sketch, Planning, Proposed Agenda, Victory Value,
Energy per Habit, and the Quarter Retrospective. After the split they will get it through `app.callPlugin`.

---

## Research findings

### What the plugin API allows

Checked against `~/src/ample-web` and `~/src/ample-mobile` on November 29, 2026.

| Question | Answer | Where |
|---|---|---|
| Can one plugin install another? | **No.** No `app` method installs a plugin. | `ample-web/app/javascript/lib/ample-plugin-sandbox/app-interface.js` (`APP_INTERFACE_FUNCTION_NAMES`) |
| Can a plugin send the user to a plugin's install page? | **Yes.** `app.navigate("https://www.amplenote.com/plugins/<token>")` is allowlisted. Web opens the directory page in a new tab. Mobile routes to the in-app plugin page. The user still clicks Install. | web: `use-get-app-interface.js` `navigate()`; mobile: `lib/open-note.js` (`pluginPageParamsFromURL`) |
| Can one plugin call another? | **Yes, on web and mobile.** `app.callPlugin(targetPlugin, ...args)` runs the target's `onPluginCall(app, sourcePlugin, ...args)`. `targetPlugin` is `{ source: <publicNoteToken> }` or `{ uuid: <installedNoteUUID> }`. | web: `use-get-app-interface.js` `callPlugin()`; mobile: `components/plugins.js` `callPlugin` |
| Does the target know who is calling? | **Yes.** It receives `sourcePlugin = { source, uuid }` in its check function and as its first run argument, so it can allowlist callers. | same |
| Can the host install a plugin from a token internally? | **Yes, but plugins can't reach it.** Mobile has `installPlugin(token)`, which `install-mission-control-dashboard.js` uses for the Dashboard. Web installs from the directory page, or from a note with `installPluginFromNote`. | mobile: `actions/install-plugin.js`; web: `ample-notes-store/actions/install-plugin-from-note.js` |
| How does the host pick a plugin for calendar suggestions? | It calls every enabled plugin that implements `suggestScheduledTasks`. No `callPlugin` is involved. | web: `calendar-pane/calendar-suggestions-button.js` |
| Is the LLM license shared between plugins? | **No.** `buildAppInterface` gates `callLLM` and `callDecisionModel` on the *calling* plugin's license, or the account LLM license, or a `userApiKey`. | `app-interface.js` `buildAppInterface` |

### Things to watch with `callPlugin`

1. **A missing plugin looks the same as a return of `undefined`.** When no plugin matches, `callPlugin` silently
   resolves `undefined`. Every projects-plugin method must return a result object, so that `undefined` reliably
   means "not installed or disabled".
2. **Web dev installs have no source token.** Matching by `source` needs `source.token` in the account's plugin
   setting. Mobile `installPlugin` writes it. Web `installPluginFromNote`, the dev path, does not. The client must
   fall back to a configured dev UUID.
3. **No timeout and no progress channel.** Long runs should use the existing start-then-poll pattern
   (`idea-run-progress-relay.js`), not one long call.
4. **Arguments and results are copied between sandboxes.** Class instances lose their getters, the same issue
   `plainLlmResponse` handles in `lib/plugin.js` today. Use plain objects only.
5. **`app.settings` belongs to each plugin.** Saved API keys, key health, and engine settings must be migrated to
   the projects-plugin.
6. **Error handling on mobile.** `onEmbedCall` returns an `{ embedCallFailed }` result object because mobile does
   not reliably pass on rejections. Assume `onPluginCall` has the same problem and never let it throw.

### Proposed host API additions

These are optional. The split works without them, using an install card that calls `app.navigate`.

- `app.installPlugin(sourceToken)`: asks the user to confirm, because it installs code, then returns `{ uuid, name }`
  or `{ error }`. On mobile it can wrap `actions/install-plugin.js`. Web needs an equivalent of the directory-page
  install. Add the name to `APP_INTERFACE_FUNCTION_NAMES` and to the mobile app interface.
- `app.getPlugin({ source })`: returns `{ installed, enabled, uuid, version }`, so a caller can tell "not installed"
  from "disabled" without probing.

`ample-util` and `ample-notes-store` are shared subrepos, so make these changes in one host repo and bring them into
the other with a subrepo pull.

### Coupling measured in this repo

- The code that would move totals about 30k lines across `lib/plan-wizard` (6.1k), `stack-rank` (3.6k),
  `dashboard/plan-wizard` (5.1k), `proposed-agenda` (5.4k), `suggestions` (3.7k), `work-queue` (5.3k, of which
  `jobs` is 2.5k), `project-tasks` (1.9k), `idea-generation` (1.1k), and `projects` (0.8k).
- Hooks, widgets, and the work queue import project and suggestion modules at about 50 places. The most-imported
  are `plan-wizard/plan-models` (8), `plan-wizard/vision-guide-notes` (7), `work-queue/jobs/project-job-requests`
  (7), `plan-wizard/vision-guide-markdown`, `plan-wizard/intent-evidence`, `work-queue/jobs/prepare-day-ranking`
  (3 each), and `dashboard/projects/completed-task-project-ledger` (3).
- The job and service code takes `app` as an argument, and grepping for `window.` and `document.` in those
  directories found only comments. So the engine can run in the projects-plugin's host sandbox, where its note reads
  go straight to the host instead of through the embed bridge.
- The browser-only part of the work queue is idle detection, interaction tracking, and lag monitoring
  (`browser-work-driver.js`, `interaction-tracker.js`, `main-thread-lag-monitor.js`). The plugin sandbox has no
  equivalent, so this part stays in the Dashboard and decides *when* background work runs.
- `lib/plugin.js` `suggestScheduledTasks` already runs in the host
  (`proposed-agenda/proposed-agenda-suggest-action.js`), so it moves as-is.

---

## Decisions

Made November 29, 2026.

| Decision | Choice |
|---|---|
| Where the Plan Wizard UI lives | **In the projects-plugin.** It renders its own embed, and the Dashboard opens it with `callPlugin(projects, "openPlanWizard")`. The cost is a second copy of React, in exchange for a much smaller API. |
| How LLM calls are licensed | **The projects-plugin gets its own** plugin LLM license and Agent Pro fallback. Saved API keys migrate to its settings. |
| How shared code is shared | **A git-subrepo** named `ample-plugin-common`, mounted at `lib/common/` in both repos. Edit it in one repo and pull it into the other. |
| Who handles calendar suggestions | **The projects-plugin** implements `suggestScheduledTasks` and, once it ships, `onScheduledTaskSuggestionDecision`. The Dashboard drops both. |
| Who runs background work | **The projects-plugin** owns the jobs and the queue state. The Dashboard's browser driver calls `runBackgroundWork({ budgetMs })` when the page is idle. |

---

## Target layout

### New repo: `~/src/projects-plugin`

| New location | Moved from |
|---|---|
| `lib/plugin.js` | New: `onPluginCall` router, `suggestScheduledTasks`, `renderEmbed` (wizard, idea-run progress, re-roll prompt), a "Plan my quarter" `appOption` |
| `lib/api/protocol.js` | New: method names and `PROTOCOL_VERSION` |
| `lib/api/plugin-call-router.js` | New: method dispatch, caller allowlist (the Dashboard's source token plus a dev UUID), and the result wrapper |
| `lib/api/handlers/*.js` | New: one file per API method |
| `lib/plan/` | `lib/plan-wizard/*` (everything except `stack-rank/`), `lib/quarterly-plan-service.js`, `lib/goal-coach-service.js` |
| `lib/ranking/` | `lib/plan-wizard/stack-rank/*` |
| `lib/project-tasks/` | `lib/dashboard/project-tasks/*` |
| `lib/completed-work/` | `lib/dashboard/projects/*` |
| `lib/quarter-projects/` | `lib/dashboard/quarter-project*.js`, `project-agenda-suggestions.js`, `project-plan-quarter.js`, `project-progress-model.js`, `project-progress-service.js`, `project-refresh-policy.js`, `build-plan-quarter.js`, `task-destination-notes.js` |
| `lib/ideas/` | `lib/dashboard/idea-generation/*.js`, `lib/idea-run-progress-embed.js`, `lib/idea-run-progress-relay.js` |
| `lib/calendar-suggestions/` | `lib/dashboard/suggestions/*`, the non-JSX files in `lib/dashboard/proposed-agenda/`, `lib/recommendation-context/*`, `lib/suggestion-reroll-embed.js` |
| `lib/work/` | `lib/dashboard/work-queue/jobs/*`, `quarter-project-work-planner.js`, `prepared-day-ranking.js`, `day-preparation-trigger.js`, and the queue engine: `dashboard-work-{job,repository,scheduler,policy,runtime,handlers,features,diagnostics,diagnostics-store}.js`, `durable-work-runner.js`, `scheduled-work-job.js`, `dashboard-resource-budget.js`, `dashboard-task-snapshot.js`, `dashboard-task-snapshot-store.js` |
| `lib/ui/` | `lib/dashboard/plan-wizard/*.jsx` and its `*-fields.js`, `idea-generation/idea-run-progress.jsx`, `provider-key-gate.jsx`, `llm-provider-selector.jsx`, and the hooks only they use: `use-plan-wizard`, `use-idea-generation-run`, `use-project-note-candidates`, `use-project-note-synopsis`, `use-user-edited-plan-note`, `use-llm-provider-access` |
| `lib/ui/styles/` | `plan-wizard.scss`, `idea-run-progress.scss`, `provider-key-gate.scss`, `llm-provider-selector.scss`, plus the theme files the embed needs |
| `test/` | The tests for every moved module |

Rename the `dashboard-` prefixes on moved work-queue files once they are in the new repo (for example
`dashboard-work-job.js` → `work-job.js`). Do this in a separate step from the move, so that git history follows the
files.

### Stays in the Dashboard

- Every widget and its stylesheet, including `proposed-agenda.jsx`, `proposed-agenda-popover.jsx`, and its date and
  priority controls. They become consumers of the API.
- Layout, settings, theme, the debug console, and the dev pages.
- `lib/dashboard/quarter-retrospective/`. It is presentation, but at 6.8k lines it may be worth a later split. It
  reads project payoff and completed-work data through the API.
- The browser driver for the work queue: `browser-work-driver.js`, `interaction-tracker.js`,
  `main-thread-lag-monitor.js`, `widget-mount-coordinator.js`, `work-timers.js`, `dashboard-work-context.jsx`,
  and the queue inspector UI (`dashboard-queue-inspector*.jsx`, `dashboard-queue-inspector-model.js`). The inspector
  reads its data from `getWorkDiagnostics`.

New in the Dashboard:

- `lib/projects-client/projects-plugin-client.js`: works in the host and in the embed. It resolves the target (the
  production source token, falling back to a dev UUID setting), checks `PROTOCOL_VERSION` from `describe`, unwraps
  result objects, and maps `undefined` to `{ installed: false }`.
- `lib/dashboard/projects-install-card.jsx`: shown in place of widgets that depend on the engine when the
  projects-plugin is missing. It calls `app.navigate(PLUGIN_PAGE_URL_PREFIX + token)`, or `app.installPlugin`
  if that ships.

### Shared subrepo: `ample-plugin-common`, mounted at `lib/common/`

- `lib/providers/*`
- The generic `lib/util/*` modules: `date-utility`, `log`, `json-utility`, `markdown-table`,
  `amplenote-rich-footnotes`, `amplenote-rich-footnote-writing`, `amplenote-markdown-escapes`, `note-handles`,
  `task-util`, `task-domain-utility`, `concurrency`, `bounded-note-content`, `plausible`, `plausible-host`,
  `text-digest`, `utility`, `sentry-*`, and `dev-environment`
- `lib/constants/llm-providers.js` and `lib/constants/quarters.js`
- `dashboard-json-note.js` and `dashboard-note-writer.js`, renamed `json-note.js` and `note-writer.js`
- Build tooling: `esbuild.js` (made configurable per repo), `host-plugin-boundary.js`, `inline-script-safety.js`,
  `payload-compression.js`, `scss-plugin.js`, `lib-imports-plugin.js`

Check each util for Dashboard-specific imports before moving it. A module that imports from `dashboard/` stays
behind or gets split.

---

## API surface: `onPluginCall(app, sourcePlugin, method, params)`

Every method returns `{ ok: true, protocolVersion, data }` or `{ ok: false, protocolVersion, error, errorStack }`.

| Method | Returns | Used by |
|---|---|---|
| `describe()` | `{ version, protocolVersion, capabilities }` | The client, to check the plugin is installed and its protocol version |
| `getPlan({ quarterKey })` | Quarter projects, plan models, vision guide summary | Planning, Month Focus Plan, Goal Coach, Quarterly Plan Entry |
| `getProjectTasks({ projectUuid, limit })` | Ranked tasks, ideas, and ratings | Project widgets, Proposed Agenda |
| `getRankedSuggestions({ date, count, taskDomainUuid })` | Day-ranked task suggestions | Agenda, Day Sketch, Proposed Agenda |
| `getCompletedWork({ from, to })` | The completed-task project ledger, with classification and colors | Victory Value, Energy per Habit, Quarter Retrospective |
| `startIdeaRun({ projectUuids })` | `{ runId }` | The "Generate ideas" button |
| `getIdeaRunProgress({ runId })` | A progress snapshot | Idea-run progress window |
| `runBackgroundWork({ budgetMs, features })` | `{ ranJobs, remainingJobs, nextDueAt }` | The Dashboard's browser work driver |
| `getWorkDiagnostics()` | Queue state for the inspector | Queue inspector |
| `openPlanWizard({ step })` | `true` once the wizard embed is open | Every "Plan your quarter" entry point |

Derive the final list from the `projectsClient` facade built in Phase 2. Whatever methods that facade turns out to
need is the real API.

---

## Phases

### Phase 0: host API additions (optional, can run alongside the others)

1. Add `app.installPlugin(sourceToken)` and `app.getPlugin({ source })` to ample-web and ample-mobile, with a
   confirmation step before installing.
2. Document both in the plugin API help pages.
3. In the Dashboard, check for them with `typeof app.installPlugin === "function"` and fall back to `navigate`.

### Phase 1: extract the shared code in place

1. Move the shared modules listed above into `lib/common/` in this repo and update imports. Resolve them through
   `lib-imports-plugin.js` so that specifiers like `common/util/log` work.
2. Move the build tooling under `lib/common/build/` and make `esbuild.js` read its entry points and output names
   from repo-level config.
3. Verify: Jest, `npm run build`, and the production smoke test.
4. Split `lib/common/` into the `ample-plugin-common` subrepo.

### Phase 2: put a facade in front of the engine

1. Create `lib/projects-client/projects-client.js`, with one method per row of the API table. At first it calls the
   engine modules directly, inside the same process.
2. Rewrite each widget, hook, and work-queue import from the engine to go through the facade. All 50 or so import
   sites end up here. Hooks pass `app`, which in the embed is the bridge app.
3. Add a boundary guard, alongside `host-plugin-boundary.js`, that fails the build when anything outside the engine
   directories and the facade imports an engine module.
4. Make the facade's results plain objects that survive copying between sandboxes. Add a test that round-trips each
   result through `structuredClone`.
5. Verify: suite, build, smoke test, and a manual dashboard pass on the dev server at `localhost:3030`.

### Phase 3: create the projects-plugin repo

1. `~/src/projects-plugin`, with `CLAUDE.md`, `AGENTS.md`, `AI_CONTRIBUTIONS.md`, and `doc/code_conventions.md`
   copied from this repo, plus `ample-plugin-common` pulled in at `lib/common/`.
2. Use `git mv` within this repo first, so the moved files are easy to review, then copy them across. Or use
   `git filter-repo` with path filters if keeping file history in the new repo matters.
3. Write `lib/plugin.js`, `lib/api/*`, and the embeds. Move the tests.
4. Publish the plugin note to dev and record its public token and dev UUID.

### Phase 4: switch the facade to `callPlugin`

1. Re-implement `projects-client.js` on `app.callPlugin`. The embed reaches it through the existing `onEmbedCall`
   pass-through, which forwards any `app` method.
2. Remove `suggestScheduledTasks` and the re-roll and idea-progress embed views from the Dashboard's `lib/plugin.js`.
3. Remove the job handlers from the Dashboard's work queue. The browser driver now calls `runBackgroundWork`.
4. Add `projects-install-card.jsx` and gate engine-dependent widgets on `describe()`.
5. Delete the moved directories from this repo and re-measure `build/compiled.js` in `doc/size_analysis.md`.

### Phase 5: migrate settings and data

1. **Settings:** on first run, the projects-plugin asks the Dashboard for its engine settings, including saved API
   keys, with `callPlugin(dashboard, "exportEngineSettings")`. It stores them with its own `app.setSetting`. The
   Dashboard then clears its copies.
2. **Notes:** the engine's archived JSON notes and plan notes belong to the account, not to a plugin, so both
   plugins can still read them. Confirm that the projects-plugin finds them by the same name and tag lookups, and
   that only the projects-plugin writes to them from now on.
3. **LLM license:** set up the projects-plugin's plugin license and Agent Pro fallback, and update the key
   retirement logic (`providers/api-key-health.js`) to match.

---

## Open items

- Does `app.openEmbed` work from inside an `onPluginCall` run? `openPlanWizard` depends on it. Test this early in
  Phase 3. If it doesn't work, the Dashboard can navigate to the projects-plugin's embed URL instead.
- Does the plugin sandbox keep running timers between actions? This matters if the projects-plugin should ever run
  background work without being called by the Dashboard.
- How much latency does going embed → Dashboard host → projects-plugin add? Measure `getRankedSuggestions` before
  and after Phase 4. If it is noticeable, cache results in the Dashboard per day.
- Should `quarter-retrospective/` move in a later phase? Decide once Phase 4 is done and the Dashboard's size is
  re-measured.
