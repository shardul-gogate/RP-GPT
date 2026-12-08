# RP-GPT: Stories

Each story is one working change delivered as a vertical slice: code and the tests that prove it. Status lives in [TICKETS.md](TICKETS.md). Rules for writing stories are in [ai/storying.md](ai/storying.md).

## 1. Pipeline, branching and gates

Suggested order: **S1 → S4 → S3 → S5 → S2 → S6**. S1 is the most visible bug. S4 and S3 clean up the repo before tests. S5 gives a safety net before the larger S2 and S6 changes.

**One story in flight at a time.**

**Branching.** Each story works on `feature/sNN-short-name`. Until `docs/agents-and-tracking` merges to `main`, branch from `docs/agents-and-tracking`; after that, branch from `main`. (Temporary: delete this sentence in the commit that merges the docs branch.) Merge by pull request (squash).

**Gates before a story merges:**
1. `CI=true npm test` at the repo root passes. Until S5 adds tests the root has none, and Jest exits 1 with "No tests found". That failure is expected before S5; use `CI=true npm test -- --passWithNoTests` for those stories.
2. `npm run build` at the repo root succeeds.
3. Once S5 lands: `npm test` in `node/` passes too.
4. Where the story touches the UI: manual check of its acceptance items in the browser with Ollama running.

**Each story must** include its own tests (S1 onward add tests for what they change; CRA's setup exists but the repo has no tests until then), keep earlier stories working, and update its ticket in [TICKETS.md](TICKETS.md).

## 2. Stories

### S1: Load Game refreshes the UI
**Problem:** `src/hooks/useFullSave.js` posts `/api/loadgame`, which overwrites the JSON files in `node/data`. The UI state (`gameState`, `plotPoints`, `quests`, `summary`, `messages`) is never re-fetched, so the screen shows old data until the page is refreshed.

**Scope:** After a successful load, re-fetch every resource and replace the live `messages` in `GameMaster.jsx`. No backend change expected.

**Acceptance:**
- [ ] After Load Game, game state (day/time) shows the loaded values without a page refresh
- [ ] Plot points, quests and summary show the loaded values
- [ ] The message transcript shows the loaded game's messages
- [ ] A failed load leaves the current UI state unchanged and shows the error
- [ ] `npm test` and `npm run build` pass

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
- [ ] `npm test` and `npm run build` pass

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
- [ ] `npm test` and `npm run build` pass

### S4: Commit lockfiles
**Problem:** `package-lock.json` is in `.gitignore` for both the root and `node/`, so installs are not reproducible.

**Scope:** Remove both lockfile entries from `.gitignore`, generate the lockfiles with `npm install` and commit them.

**Acceptance:**
- [ ] `package-lock.json` no longer appears in `.gitignore` (root and `node/`)
- [ ] `package-lock.json` is committed at the root and in `node/`
- [ ] `npm ci` works in both locations
- [ ] `npm test` and `npm run build` pass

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
- [ ] `npm test` and `npm run build` pass
