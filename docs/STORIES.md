# RP-GPT: Stories

Each story is one working change delivered as a vertical slice: code and the tests that prove it. Status lives in [TICKETS.md](TICKETS.md). Rules for writing stories are in [ai/storying.md](ai/storying.md).

## 1. Pipeline, branching and gates

Suggested order: **S1 → S4 → S3 → S5 → S2 → S6 → S7**. S1 is the most visible bug. S4 and S3 clean up the repo before tests. S5 gives a safety net before the larger S2 and S6 changes.

**One story in flight at a time.**

**Branching.** Each story works on `feature/sNN-short-name`. Until `docs/agents-and-tracking` merges to `main`, branch from `docs/agents-and-tracking`; after that, branch from `main`. Merge by pull request (squash).

(Temporary: delete this paragraph and the branching sentence about `docs/agents-and-tracking` in the commit that merges the docs branch.)

**Gates before a story merges:**
1. `CI=true npm test` at the repo root passes. S1 adds the first root test. If a story runs before any root test exists, Jest exits 1 with "No tests found"; use `CI=true npm test -- --passWithNoTests` then.
2. `npm run build` at the repo root succeeds.
3. Once S5 lands: `npm test` in `node/` passes too.
4. Where the story touches the UI: manual check of its acceptance items in the browser with Ollama running.

**Each story must** include its own tests (S1 adds the first root test; later stories add tests for what they change), keep earlier stories working, and update its ticket in [TICKETS.md](TICKETS.md).

## 2. Stories

### S1: Load Game refreshes the UI
**Problem:** `src/hooks/useFullSave.js` posts `/api/loadgame`, which overwrites the JSON files in `node/data`. The UI state (`gameState`, `plotPoints`, `quests`, `summary`, `messages`) is never re-fetched, so the screen shows old data until the page is refreshed.

**Scope:** After a successful load, re-fetch every resource and replace the live `messages` in `GameMaster.jsx`. No backend change expected.

**Acceptance:**
- [ ] After Load Game, game state (day/time) shows the loaded values without a page refresh
- [ ] Plot points, quests and summary show the loaded values
- [ ] The message transcript shows the loaded game's messages
- [ ] A failed load leaves the current UI state unchanged and shows the error
- [ ] A root test covers the refresh after Load Game
- [ ] Gates in §1 pass

### S2: Saved-game browser
**Problem:** The save/load dialog (`src/components/SmallModal.jsx`) takes a free-text name. Users must remember names, and cannot rename or delete saves.

**Scope:** Replace the text field with a list of saves in `node/data/saved_games`, with load, rename and delete. Add backend list, rename and delete endpoints in `node/routes/fullSave.js`. Every name goes through `validGameName` (path-traversal checks).

**Acceptance:**
- [ ] The dialog lists existing saves
- [ ] Load, rename and delete work from the list, with a confirm step for delete
- [ ] Saving a new game still accepts a new name
- [ ] Names containing `..`, `/` or `\` are rejected by every endpoint
- [ ] Renaming onto an existing name is rejected, not overwritten
- [ ] Backend tests cover the new endpoints
- [ ] Gates in §1 pass

**Depends on:** S1, S5 (backend test setup).

### S3: Untrack live game data
**Problem:** `node/data/*.json` is the live game state but is tracked in git, so playing the game dirties the working tree.

**Scope:** `git rm --cached node/data/*.json`, add them to `.gitignore`, keep the current files as seed templates (for example `node/data/seed/`), and copy the seeds on first run when a file is missing. `node/data/saved_games` stays ignored.

**Acceptance:**
- [ ] `git ls-files node/data` lists only the seed files
- [ ] `.gitignore` covers the live data files
- [ ] A fresh clone starts with working data files created from the seeds
- [ ] Existing files are never overwritten by the seeds
- [ ] README or AGENTS.md mentions the seed location
- [ ] Gates in §1 pass

### S4: Commit lockfiles
**Problem:** `package-lock.json` is in `.gitignore` for both the root and `node/`, so installs are not reproducible.

**Scope:** Remove both lockfile entries from `.gitignore`, generate the lockfiles with `npm install` and commit them.

**Acceptance:**
- [ ] `package-lock.json` no longer appears in `.gitignore` (root and `node/`)
- [ ] `package-lock.json` is committed at the root and in `node/`
- [ ] `npm ci` works in both locations
- [ ] Gates in §1 pass

### S5: Tests
**Problem:** There are no tests for the prompt logic, the hooks or the backend. `npm test` in `node/` is a stub that fails.

**Scope:** Frontend: Jest and React Testing Library (via `react-scripts`) for the prompt-building utils (`src/utils/prompt.js`) and the hooks. Backend: add a test setup (for example `node:test`, or Jest with supertest) for the routes, `fileHelpers` and `validator`. Wire `npm test` in `node/`.

**Acceptance:**
- [ ] Tests cover `buildGamePrompt`, `getContextMessages`, `getTriggeredPlotPoints` and `buildSummaryPrompt`
- [ ] Tests cover the main hooks (fetch on mount, save, error)
- [ ] Backend tests cover `validGameName`, `readFile`/`writeFile` and the full save/load routes
- [ ] Backend tests use a temporary data directory, never `node/data`
- [ ] `npm test` passes at the root and in `node/`
- [ ] AGENTS.md "Commands" describes the backend tests

### S6: Ollama unreachable banner
**Problem:** When Ollama is down, the user sees a one-off toast that disappears, and nothing says when it is back.

**Scope:** Show a persistent banner while Ollama is unreachable, with a retry button and an automatic re-check. Hide the banner when it responds.

**Acceptance:**
- [ ] The banner shows when Ollama cannot be reached and stays until it can
- [ ] A retry button re-checks immediately
- [ ] The app re-checks on its own at an interval
- [ ] The banner disappears when Ollama is reachable again
- [ ] Generation errors no longer rely on a toast alone
- [ ] Gates in §1 pass

### S7: Move live play data into a dedicated folder
**Problem:** The live JSON files sit directly in `node/data/`, next to `seed/` and `saved_games/`. Ignore rules and "what is live data" are spread over a mixed folder.

**Scope:** Live files move to `node/data/live/` (git-ignored). `seed/` stays tracked and `saved_games/` stays in `node/data/`. `RPGPT_DATA_DIR` keeps meaning the data root (default `node/data`), which holds `live/` and `saved_games/`. On startup, a missing `live/<name>.json` is created from the seed. There is no migration code: the server reads and writes only `live/`, and an existing user moves their old files once by hand (`cd node/data && mkdir -p live && mv gamestate.json ollamasettings.json plotpoints.json progress.json quests.json summary.json live/`). Old `node/data/*.json` stay git-ignored. Saved games keep their layout, so saves made before S7 still load.

**Acceptance:**
- [x] A fresh clone creates `node/data/live/` from the seeds
- [x] Legacy `node/data/*.json` files are ignored by the server and never touched; an existing `live/` file is never overwritten
- [x] A symlinked `live/` or a symlink at `live/<name>.json` stops startup with a clear error
- [x] Full save, load and the saved-game browser work with the new layout, and a pre-S7 save loads
- [x] `.gitignore` covers `node/data/live/` and the legacy `node/data/*.json`
- [x] AGENTS.md describes the new layout and `RPGPT_DATA_DIR`
- [x] Backend tests cover the seeding and guard cases, against temp directories only
- [x] Gates in §1 pass
