# RP-GPT: Tickets

This file is the **single source of truth for status**. The specification of each story is in [STORIES.md](STORIES.md); this file records where each story stands and holds the tick-off checklists. Jira is not used.

**Statuses:** `Todo` · `In progress` · `In review` (PR open) · `Blocked` · `Done` (merged) · `Dropped`. Only one story may be `In progress` or `In review` at a time.

**Before changing anything here, read [ai/ticketing.md](ai/ticketing.md).**

## Status

**Stories merged: 0 of 6.** Suggested order: S1, S4, S3, S5, S2, S6.

| ID | Story | Status | PR | Started | Merged | Notes |
|---|---|---|---|---|---|---|
| S1 | Load Game refreshes the UI | In progress | | 2026-12-08 | | Gates pass (Node 22; build needs typescript@5 locally, see B-001); browser check of refresh items pending |
| S4 | Commit lockfiles | In review | | 2026-12-08 | | Gates pass from clean `npm ci` against registry.npmjs.org (Node 22); typescript pinned to 5.x via devDependency + override; branch cut from S1 head, not merged |
| S3 | Untrack live game data | Todo | | | | |
| S5 | Tests | Todo | | | | |
| S2 | Saved-game browser | Todo | | | | |
| S6 | Ollama unreachable banner | Todo | | | | |

## Story tickets

Branch names follow `feature/sNN-short-name`; fixes use `fix/sNN-short-name`.

### S1: Load Game refreshes the UI
Depends on: none · Branch: `feature/s01-load-refresh` · Spec: STORIES.md S1
- [ ] After Load Game, game state (day/time) shows the loaded values without a page refresh
- [ ] Plot points, quests and summary show the loaded values
- [ ] The message transcript shows the loaded game's messages
- [x] A failed load leaves the current UI state unchanged and shows the error
- [x] `npm test` and `npm run build` pass

### S4: Commit lockfiles
Depends on: none · Branch: `feature/s04-lockfiles` · Spec: STORIES.md S4
- [x] `package-lock.json` no longer appears in `.gitignore` (root and `node/`)
- [x] `package-lock.json` is committed at the root and in `node/`
- [x] `npm ci` works in both locations
- [x] `npm test` and `npm run build` pass

### S3: Untrack live game data
Depends on: none · Branch: `feature/s03-untrack-data` · Spec: STORIES.md S3
- [ ] `git ls-files node/data` lists only the seed files
- [ ] `.gitignore` covers the live data files
- [ ] A fresh clone starts with working data files created from the seeds
- [ ] Existing files are never overwritten by the seeds
- [ ] README or AGENTS.md mentions the seed location
- [ ] `npm test` and `npm run build` pass

### S5: Tests
Depends on: none · Branch: `feature/s05-tests` · Spec: STORIES.md S5
- [ ] Tests cover `buildGamePrompt`, `getContextMessages`, `getTriggeredPlotPoints` and `buildSummaryPrompt`
- [ ] Tests cover the main hooks (fetch on mount, save, error)
- [ ] Backend tests cover `validGameName`, `readFile`/`writeFile` and the full save/load routes
- [ ] Backend tests use a temporary data directory, never `node/data`
- [ ] `npm test` passes at the root and in `node/`
- [ ] AGENTS.md "Commands" describes the backend tests

### S2: Saved-game browser
Depends on: S1, S5 · Branch: `feature/s02-saved-games` · Spec: STORIES.md S2
- [ ] The dialog lists existing saves
- [ ] Load, rename and delete work from the list, with a confirm step for delete
- [ ] Saving a new game still accepts a new name
- [ ] Names containing `..`, `/` or `\` are rejected by every endpoint
- [ ] Renaming onto an existing name is rejected, not overwritten
- [ ] Backend tests cover the new endpoints
- [ ] `npm test` and `npm run build` pass

### S6: Ollama unreachable banner
Depends on: none · Branch: `feature/s06-ollama-banner` · Spec: STORIES.md S6
- [ ] The banner shows when Ollama cannot be reached and stays until it can
- [ ] A retry button re-checks immediately
- [ ] The app re-checks on its own at an interval
- [ ] The banner disappears when Ollama is reachable again
- [ ] Generation errors no longer rely on a toast alone
- [ ] `npm test` and `npm run build` pass

## Other tickets

Bugs (`B-nnn`) and backlog ideas (`X-nnn`) that are not planned stories.

| ID | Title | Status | Notes |
|---|---|---|---|
| B-001 | `npm run build` fails on a fresh install without a lockfile | In review | npm resolves typescript 7, which breaks eslint-plugin-jest (`jest/globals` unknown). Workaround: `npm install --no-save typescript@5`. Fix in S4 (unmerged): lockfiles committed and typescript pinned to ^5.9.3 (devDependency + `overrides`). The override can go when react-scripts is replaced (its peer range is typescript ^3.2.1 || ^4). Install with `--registry https://registry.npmjs.org/` if your npm config points at a mirror. |
