# RP-GPT: Tickets

This file is the **single source of truth for status**. The specification of each story is in [STORIES.md](STORIES.md); this file records where each story stands and holds the tick-off checklists. Jira is not used.

**Statuses:** `Todo` · `In progress` · `In review` (PR open) · `Blocked` · `Done` (merged) · `Dropped`. Only one story may be `In progress` or `In review` at a time.

**Before changing anything here, read [ai/ticketing.md](ai/ticketing.md).**

## Status

**Stories merged: 7 of 7.** Current story: none. Suggested order: S1, S4, S3, S5, S2, S6, S7.

| ID | Story | Status | PR | Started | Merged | Notes |
|---|---|---|---|---|---|---|
| S1 | Load Game refreshes the UI | Done | | 2026-12-08 | 2026-12-08 | Merged locally (squash) |
| S4 | Commit lockfiles | Done | | 2026-12-08 | 2026-12-08 | Merged locally (squash). typescript pinned to 5.x via devDependency + override |
| S3 | Untrack live game data | Done | | 2026-12-08 | 2026-12-08 | Merged locally (squash). Seeds in `node/data/seed/` |
| S5 | Tests | Done | | 2026-12-08 | 2026-12-08 | Merged locally into main (squash). `useSettings` is covered; `useOllama`, the modal hooks and the ollama routes were deferred (blocked by B-003). S6 then added `useOllama`, `useOllamaStatus` and the health-route tests; the models, generate-stream and stop routes are still untested end to end (only the credential redaction of their error bodies is). Backend data dir injectable via `RPGPT_DATA_DIR`. 2 todo tests mark a postStream error-handling bug |
| S2 | Saved-game browser | Done | | 2026-12-08 | 2026-12-08 | Merged locally into main (squash). `validGameName` now also rejects `.`. Symlinked files inside a save are refused with 409. Server wiring lives in `node/app.js` (tested) |
| S6 | Ollama unreachable banner | Done | | 2026-12-08 | 2026-12-08 | Merged locally into main (squash). Fixes B-003. Browser check of the banner with a real Ollama stop/start still pending |
| S7 | Move live data into `node/data/live/` | Done | | 2026-12-08 | 2026-12-08 | Merged locally into main (squash). No migration; existing users move legacy `node/data/*.json` by hand |

## Story tickets

Branch names follow `feature/sNN-short-name`; fixes use `fix/sNN-short-name`.

### S1: Load Game refreshes the UI
Depends on: none · Branch: `feature/s01-load-refresh` · Spec: STORIES.md S1
- [x] After Load Game, game state (day/time) shows the loaded values without a page refresh
- [x] Plot points, quests and summary show the loaded values
- [x] The message transcript shows the loaded game's messages
- [x] A failed load leaves the current UI state unchanged and shows the error
- [x] A root test covers the refresh after Load Game
- [x] Gates in STORIES §1 pass

### S4: Commit lockfiles
Depends on: none · Branch: `feature/s04-lockfiles` · Spec: STORIES.md S4
- [x] `package-lock.json` no longer appears in `.gitignore` (root and `node/`)
- [x] `package-lock.json` is committed at the root and in `node/`
- [x] `npm ci` works in both locations
- [x] `npm test` and `npm run build` pass

### S3: Untrack live game data
Depends on: none · Branch: `feature/s03-untrack-data` · Spec: STORIES.md S3
- [x] `git ls-files node/data` lists only the seed files
- [x] `.gitignore` covers the live data files
- [x] A fresh clone starts with working data files created from the seeds
- [x] Existing files are never overwritten by the seeds
- [x] README or AGENTS.md mentions the seed location
- [x] Gates in STORIES §1 pass

### S5: Tests
Depends on: none · Branch: `feature/s05-tests` · Spec: STORIES.md S5
- [x] Tests cover `buildGamePrompt`, `getContextMessages`, `getTriggeredPlotPoints` and `buildSummaryPrompt`
- [x] Tests cover the main hooks (fetch on mount, save, error)
- [x] Backend tests cover `validGameName`, `readFile`/`writeFile` and the full save/load routes
- [x] Backend tests use a temporary data directory, never `node/data`
- [x] `npm test` passes at the root and in `node/`
- [x] AGENTS.md "Commands" describes the backend tests

### S2: Saved-game browser
Depends on: S1, S5 · Branch: `feature/s02-saved-game-browser` · Spec: STORIES.md S2
- [x] The dialog lists existing saves
- [x] Load, rename and delete work from the list, with a confirm step for delete
- [x] Saving a new game still accepts a new name
- [x] Names containing `..`, `/` or `\` are rejected by every endpoint
- [x] Renaming onto an existing name is rejected, not overwritten
- [x] Backend tests cover the new endpoints
- [x] Gates in STORIES §1 pass

### S6: Ollama unreachable banner
Depends on: none · Branch: `feature/s06-ollama-banner` · Spec: STORIES.md S6
- [x] The banner shows when Ollama cannot be reached and stays until it can
- [x] A retry button re-checks immediately
- [x] The app re-checks on its own at an interval
- [x] The banner disappears when Ollama is reachable again
- [x] Generation errors no longer rely on a toast alone
- [x] Gates in STORIES §1 pass

### S7: Move live play data into a dedicated folder
Depends on: S3 · Branch: `feature/s07-live-data-dir` · Spec: STORIES.md S7
- [x] A fresh clone creates `node/data/live/` from the seeds
- [x] Legacy `node/data/*.json` files are ignored by the server and never touched; an existing `live/` file is never overwritten
- [x] A symlinked `live/` or a symlink at `live/<name>.json` stops startup with a clear error
- [x] Full save, load and the saved-game browser work with the new layout, and a pre-S7 save loads
- [x] `.gitignore` covers `node/data/live/` and the legacy `node/data/*.json`
- [x] AGENTS.md describes the new layout and `RPGPT_DATA_DIR`
- [x] Backend tests cover the seeding and guard cases, against temp directories only
- [x] Gates in STORIES §1 pass

Notes: no migration code. Existing users move their old files once by hand: `cd node/data && mkdir -p live && mv gamestate.json ollamasettings.json plotpoints.json progress.json quests.json summary.json live/`. To reset a file, delete `live/<name>.json` and restart.

## Other tickets

Bugs (`B-nnn`) and backlog ideas (`X-nnn`) that are not planned stories.

| ID | Title | Status | Notes |
|---|---|---|---|
| B-001 | `npm run build` fails on a fresh install without a lockfile | Resolved | npm resolved typescript 7, which breaks eslint-plugin-jest. Fixed in S4: lockfiles committed and typescript pinned to ^5.9.3 (devDependency + `overrides`). The override can go when react-scripts is replaced. Install with `--registry https://registry.npmjs.org/` if your npm config points at a mirror. |
| B-002 | Load Game can leave live data files mixed | Todo | `node/routes/fullSave.js` load copies files one by one; a save missing a file returns 500 after some live files were overwritten. Fix: check all sources exist before copying. Also, fire-and-forget POSTs sent just before a load could land after it, and the `useSettings` refetch can overwrite loaded `settings.json`. Found in S1 review. |
| B-003 | `api.postStream` swallows errors | Resolved | `postStream` calls `handleError`/`handleResponse` without returning them, so `useOllama`'s catch never runs and the rejection is unhandled. Found in S5 (two `test.todo` in `src/utils/api.test.js`). Fixed in S6: `postStream` rejects, the todos are real tests. |
| B-004 | Deferred S6 review nits (optional) | Todo | Round-2 findings left as backlog because they are pre-existing or rare: (1) a malformed `OLLAMA_URL` crashes startup with a stack trace (`node/utils/ollamaClient.js`); (2) no timeout on the models and generate calls, and a models failure is silent when health is true; (3) `redact()` misses fully percent-encoded credentials in text. |
