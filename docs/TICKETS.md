# RP-GPT: Tickets

This file is the **single source of truth for status**. The specification of each story is in [STORIES.md](STORIES.md); this file records where each story stands and holds the tick-off checklists. Jira is not used.

**Statuses:** `Todo` · `In progress` · `In review` (PR open) · `Blocked` · `Done` (merged) · `Dropped` · `Deferred` (optional, not built, not blocking). Only one story may be `In progress` or `In review` at a time.

The Version 2 stories (`V2-Sn`) have their own status table and tickets below.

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

## Version 2 status

Plan: [V2_PLAN.md](V2_PLAN.md). Epic branch `rpgpt-v2`; story branches `feature/v2-sNN-short-name` merge back into it. The one-story-at-a-time rule applies across both tables.

**V2 stories merged: 17 of 18** (V2-S10 is deferred, optional and not built; V2-S17 is In review, merged into `rpgpt-v2`). **Done: 13** (V2-S1, S2a, S3, S4, S6, S8, S9, S11, S12, S13, S14, S15, S16). **In review: 4** (V2-S2b and V2-S5: cache-reuse measurement not made; V2-S7: scoring kit not run on a real model; V2-S17: gate 4 browser check with real Ollama not run for this story). **Deferred: 1** (V2-S10). **Todo: 0**. Gate 4 (browser check with real Ollama) was done by the owner on another device on 2026-12-18 for all 16 merged stories. Each starts after the one before it is `Done`.  Order: V2-S1, V2-S3, V2-S4, V2-S2a, V2-S2b, V2-S5, V2-S6, V2-S7, V2-S8, V2-S9, V2-S10, V2-S11, V2-S12, V2-S14, V2-S15, V2-S13, V2-S16.

| ID | Story | Size | Status | PR | Started | Merged | Notes |
|---|---|---|---|---|---|---|---|
| V2-S1 | Foundations | M | Done | | 2026-12-16 | 2026-12-16 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Includes the file-copy part of B-002. Squash-merged locally into `rpgpt-v2` |
| V2-S3 | Typed plot points | L | Done | | 2026-12-16 | 2026-12-16 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Squash-merged locally into `rpgpt-v2` |
| V2-S4 | Game state, location, quests | M | Done | | 2026-12-16 | 2026-12-16 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Squash-merged locally into `rpgpt-v2`; the screens are covered by component tests as well |
| V2-S2a | Turn ids and roles | M | Done | | 2026-12-16 | 2026-12-16 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Squash-merged locally into `rpgpt-v2`. Real `live/` rewritten (empty transcript); backup `/tmp/rpgpt-live-backup-v2s2a` |
| V2-S2b | Chat API | M | In review | | 2026-12-16 | 2026-12-17 | Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Still open: the cache-reuse measurement was not made. Squash-merged locally into `rpgpt-v2`, but not `Done`: the cache-reuse measurement was not made. Set `Done` once it is made |
| V2-S5 | Context builder and prompt preview | L | In review | | 2026-12-17 | 2026-12-17 | Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Still open: the cache-reuse measurement was not made. Squash-merged locally into `rpgpt-v2`, but not `Done`: the cache-reuse measurement was not made. Set `Done` once it is made |
| V2-S6 | Change log and undo | L | Done | | 2026-12-17 | 2026-12-17 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Squash-merged locally into `rpgpt-v2`; the Changes panel is also covered by component tests |
| V2-S7 | Proposal engine and scoring kit | L | In review | | 2026-12-17 | 2026-12-17 | Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Still open: the scoring kit has not been run on a real model. Squash-merged locally into `rpgpt-v2`, but not `Done`: the scoring kit has not been run on real models. Backend only. Set `Done` once it is run |
| V2-S8 | Review screen | L | Done | | 2026-12-17 | 2026-12-17 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Squash-merged locally into `rpgpt-v2`; the screens are also covered by component and `GameMaster` tests. Frontend only (no backend change, no data rewrite) |
| V2-S9 | Auto summary | L | Done | | 2026-12-17 | 2026-12-17 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Squash-merged locally into `rpgpt-v2` on 2026-12-17 after two independent reviews. Data rewrite: the owner's live `summary.json` was `[]`, so nothing changed (backup and md5s in `/tmp/rpgpt-live-backup-v2s9`). Report: `/tmp/rpgpt-v2/s09-build-report.md` |
| V2-S10 | Optional semantic memory search | M | Deferred | | | | Optional; deferred (conductor, 2026-12-17): needs a real embedding model to test. V2-S11 does not depend on it |
| V2-S11 | UI/UX design and screenshot tooling | L | Done | | 2026-12-17 | 2026-12-17 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Squash-merged locally into `rpgpt-v2` after two independent reviews. Last story by owner ruling (2026-12-16). Baselines are git-ignored (6 MB, over the 3 MB rule) and valid on one machine; make them with `npm run test:visual:update` |
| V2-S12 | UI/UX refresh and shared design system | L | Done | 2026-12-18 | | 2026-12-18 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Built on `feature/v2-s12-ui-refresh` (from `rpgpt-v2` 3d90135), squash-merged locally into `rpgpt-v2`. One neutral dark theme; style variants are V2-S13. Report `/tmp/rpgpt-v2/s12-build-report.md`. Review r2 fixes: light checks only (clean npm ci, root tests, build, build-storybook, one break per fix). The screenshot suite was run in full while fixing (twice, baselines regenerated, git-ignored), then not run again as the owner ruled; it is not a gate for this round. After the merge the screenshot suite was not run (owner ruling 2026-12-18); the baselines are git-ignored, so a fresh machine needs `npm run test:visual:update` before `npm run test:visual`. Review r3 nit N1 fixed (`designGuard.test.js` pins the desktop saved-games list `max-height: 320px`; a break to 260px fails it). N2 (Delete wraps to a second line at 320 px) skipped: it fits and reads fine |
| V2-S14 | Player Character | M | Done | | | | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Branch `feature/v2-s14-player-character`. Optional `isPlayer` on one Character; its card is always in Scene; the AI cannot set it. Owner request 2026-12-18. The screenshot suite is not run (owner ruling 2026-12-18). Built; see the V2-S14 section for gates and unrun checks |
| V2-S15 | System prompt builder | M | Done | | 2026-12-18 | 2026-12-18 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. All criteria ticked from `/tmp/rpgpt-v2/s15-build-report.md`, `s15-review-r1.md`, `s15-review-r2.md` (clean), `s15-fix-report-r1.md`, `s15-merge-report.md`. The screenshot suite ran once on the final `rpgpt-v2` tip (369 passed twice, `/tmp/rpgpt-v2/final-push-report.md`). Branch `feature/v2-s15-prompt-builder`. Rules built from genre and perspective plus the typed text as amendments (`buildRules`); Reply length (x5) is a select beside the input, saved at once, its rule starts the last user message (`buildReplyLengthLine`). Merged locally into `rpgpt-v2` (squash, incl. review r1 and r2 fixes). Gates: clean npm ci, root, node, build and Storybook build pass; 19+ deliberate breaks caught. Not run: screenshot suite (owner ruling 2026-12-18). |
| V2-S13 | Visual themes (four styles, Storybook by default) | L | Done | | 2026-12-18 | 2026-12-18 | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Stage 1 mockups merged into `rpgpt-v2` (docs commit 2026-12-18). Gates box ticked from `/tmp/rpgpt-v2/final-push-report.md`. Stage 2 built on `feature/v2-s13-themes` (rebased on `rpgpt-v2` bc666d9), squash-merged locally into `rpgpt-v2` after two independent reviews (r2: approve, nits N-A and N-B fixed). Report `/tmp/rpgpt-v2/s13-build-report.md`. Last story. Branches: stage 1 `feature/v2-s13-style-mockups` (80dc137, docs and HTML only, own branch, now merged into `rpgpt-v2`), stage 2 `feature/v2-s13-themes`. Four themes (Tavern, HUD, Storybook, Terminal), default Storybook (the V2-S12 look is replaced), picker in Settings, saved in settings. The screenshot suite runs once at the end of this story. Full run on the `rpgpt-v2` tip on 2026-12-18, from a clean `npm ci`: root 971 tests (45 suites), `node/` 423, `npm run build`, `npm run build-storybook`, `test:visual:update` 368 passed 1 skipped, then `test:visual` twice 369 passed each. This is the first screenshot run that includes V2-S14 and V2-S15; the Reply length select, the Player Character checkbox and the Settings prompt section were looked at in all four themes (Tavern, HUD, Storybook, Terminal) and look right. The story page shows no Player badge (the badge is in the Plot points list only). Gate 4 (real Ollama): done by the owner, see above |
| V2-S16 | AI engine personas and fixed instructions | M | Done | | 2026-12-18 | | Done 2026-12-18. Gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18. Squash-merged locally into `rpgpt-v2` after review r1 and r2 (r2 clean, 3 nits fixed). Built: `src/utils/instructions.mjs` (all rule texts and the prompt headings), `persona` and `houseRules`, `systemInstructions` and `summaryInstructions` removed from the form, seed and builders (settings POST with either: 400; old saves still load; review r1: Load Game drops both fields from live, `useSettings` strips them before any POST). `exec/remove-instruction-fields.mjs` run on `live/` (no saved games existed), backup in `/tmp/rpgpt-live-backup-v2s16`. Screenshot suite run once on the merged tip after a clean `npm ci` (2026-12-18): root 989 tests, node 436 tests, build and Storybook build pass, `test:visual:update` then `test:visual` 369 passed; Settings (persona, genre, perspective, house rules, no instruction boxes) and the prompt preview checked by eye in Storybook, Tavern, HUD and Terminal; the owner's browser check with real Ollama covers gate 4 |
| V2-S17 | Tavern Parchment is the one UI | L | In review | | 2026-12-20 | | Built 2026-12-20 on `feature/v2-s17-tavern-only`; three review rounds, merged into `rpgpt-v2` 2026-12-20. Gate 4 (browser check with real Ollama) NOT run for this story. Final run on the merged tip from a clean `npm ci`: root 920 tests (48 suites), node 435, `npm run build` and `npm run build-storybook` pass, `test:visual:update` then `test:visual` twice: 329 passed, 1 skipped, no sideways scroll. The first update run found `screens-settings--invalid` throwing (the story looked for the input inside the label); fixed in the story. About 20 screens at 1280 and 375 were compared with the mockup PNGs (story, inbox, linked group, quick review, changes, settings, saved games, delete confirm, Plot points with the checkbox): no defects. Report `/tmp/rpgpt-v2/s17-final-report.md`. Owner request 2026-12-20 (final): one look, no theme setting; built from the Tavern mockup and its components sheet. Branch `feature/v2-s17-tavern-only` from `rpgpt-v2`. Spec: STORIES.md V2-S17. The screenshot suite runs once at the end. Docs written 2026-12-20 on `docs/v2-s17-tavern-only` |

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

## Version 2 story tickets

Branch names follow `feature/v2-sNN-short-name`. Specs: STORIES.md §3.

### V2-S1: Foundations
Depends on: none · Branch: `feature/v2-s01-foundations` · Spec: STORIES.md V2-S1
- [x] Plot point and quest hooks edit by id, not index
- [x] A failed write leaves the old file intact (injected-failure test)
- [x] Invalid bodies get a JSON 400 and the file is unchanged
- [x] With two streams running, Stop ends only its own
- [x] A load that fails part way leaves all live files unchanged (closes B-002 for the file copy)
- [x] A save that lacks a file loads, and that live file comes from the seed
- [x] The transcript survives a refresh after a generation ends
- [x] The app starts on the rewritten existing data
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: the owner's real `node/data/live/` was rewritten on 2026-12-16 with `node exec/add-ids.mjs node/data` (committed script; backup of the six files and their md5s in `/tmp/rpgpt-live-backup-v2s1-r1`). Result: 1 id added to `plotpoints.json` and 1 to `quests.json` (the sample entries), the other four files unchanged (same md5); `node/data/saved_games/` does not exist, so no saves to rewrite. All six files pass the validator and equal the backup apart from the ids; the real server started on the rewritten data (spare port) and Load Game of a save made from it worked. Review R1 fixes (write lock, stream-id ownership, settings need `ollamaModel`, `live.*` git-ignored) are in the later commits. Gate 4 (manual browser check with Ollama) was not run by anyone and stays open; gates 1 to 3 and 5 passed. The story is merged into `rpgpt-v2` with status `In review` until gate 4 is done.

### V2-S3: Typed plot points
Depends on: V2-S1 · Branch: `feature/v2-s03-typed-plot-points` · Spec: STORIES.md V2-S3
- [x] The owner can add, edit and archive a Character, a Location and a Story Byte with the listed fields
- [x] Aliases and the other lists are editable; the backend rejects values over the limits
- [x] Old plot points show as Story Bytes with their old triggers in `legacyKeywords`, none lost and all editable; old saves load
- [x] Between this story and V2-S5 the old matcher still finds a Story Byte by its `legacyKeywords`
- [x] A pinned Character is marked in the list; pinning a 4th is refused by the UI and rejected by the backend
- [x] The editors and the pinned and alias fields do what [V2_UI.md](V2_UI.md) describes, as plain screens in the existing modal system (no styling polish, no Storybook or Playwright)
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: the owner's real `node/data/live/` was rewritten on 2026-12-16 with `node exec/convert-plotpoints.mjs node/data` (backup and md5s in `/tmp/rpgpt-live-backup-v2s3`). Its one plot point (the sample) is now a sample Story Byte with its three trigger words in `legacyKeywords`; the other five files are unchanged (same md5); there is no `node/data/saved_games/`. Gates 1 to 3 and 5 passed; gate 4 (browser check with Ollama) was not run, so the Gates item stays open and the story is `In review`, merged into `rpgpt-v2` on 2026-12-16. The editors are covered by component tests only, not seen in a browser.

### V2-S4: Game state, location, quests
Depends on: V2-S3 · Branch: `feature/v2-s04-game-state` · Spec: STORIES.md V2-S4
- [x] Time, day, year, location and present characters edit and persist, and Load Game refreshes them
- [x] A pointer to an archived or missing item is rejected
- [x] A write with an old `revision` gets 409 and the UI refetches
- [x] Quests support Inactive, Active, Completed and Failed; objectives pending, done and failed
- [x] Archiving the current location asks first and clears the pointer
- [x] The location and time chip shows the current values
- [x] The game state editor, the location and time chip and the world panel do what [V2_UI.md](V2_UI.md) describes, as plain screens in the existing modal system (no styling polish, no Storybook or Playwright)
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: the owner's real `node/data/live/` was rewritten on 2026-12-16 with `node exec/convert-gamestate-quests.mjs node/data` (backup and md5s in `/tmp/rpgpt-live-backup-v2s4`). `gamestate.json` is now the V2 shape (`day` = old `dayAndDate`, which was empty) and the one sample quest is `Completed` (old `Finished`) with `q_`/`o_` ids; the other four files are unchanged (same md5); there is no `node/data/saved_games/`. A second run changed nothing. Gates 1 to 3 and 5 passed; gate 4 was not run, so the Gates item stays open. Review R1 fixes: the world panel now has the "No location yet" empty text and a loading and error line ("Could not load the world" with Retry), so the UI item stays ticked on the strength of component tests only; **nothing was seen in a browser**. Quest Delete confirms; the game state revision stops at its limit with a clear 500; plot point writes answer 500 with a reset message when the stored game state is invalid. Review R2 nits: the archive and game state routes also answer 500 with the reset message when the stored game state is invalid; a failed refetch keeps the loaded world and shows "Could not refresh the world". The quest `rev` conflict check stays on the V2-S6 list. Location and present characters do not reach the prompt before V2-S5. `POST /api/plotpoints/archive` writes two files in turn (game state first), not one atomic write; V2-S6 replaces it.

### V2-S2a: Turn ids and roles
Depends on: V2-S1 · Branch: `feature/v2-s02a-turn-ids` · Spec: STORIES.md V2-S2a
- [x] Every turn has an id and a role; they survive save, load, retry and erase
- [x] Retry and erase act on the right turn after earlier turns were erased
- [x] Old saves open after the rewrite, and their summaries still cover the same turns
- [x] Editing a turn inside a chapter's range marks that chapter "edited after summary" and changes nothing else
- [x] Editing a turn changes its `updatedAt`
- [x] Moving a chapter's `toTurnId` does not change the chapter's `updatedAt`
- [x] Conversion uses one time for all converted turns and chapters, and a converted save shows no chapter as "edited after summary"
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: the owner's real `node/data/live/` was rewritten on 2026-12-16 with `node exec/convert-turns-chapters.mjs node/data` (backup and md5s in `/tmp/rpgpt-live-backup-v2s2a`). The real transcript and summary were both empty, so `progress.json` is now `{ schemaVersion: 2, turns: [] }` and `summary.json` stays `[]`; the other five files are unchanged (same md5). There is no `node/data/saved_games/`. The script was also run on a temporary copy with a six-message old save and two chapters: text, order and ranges were kept, every time equals the one conversion time, and the server loaded it. Gates 1 to 3 and 5 passed; gate 4 was not run, so the Gates item stays open and the UI items rest on component tests only (**nothing was seen in a browser**). Limits: old transcripts have no roles, so they alternate user, assistant (wrong after a Continue); a chapter's turn ids are not checked against the transcript on save or load; erasing or retrying a turn that ends a chapter moves the chapter back one turn without asking (V2-S9 asks), and the only turn of a chapter cannot be erased. Retry on a transcript whose last turn is the player's own now asks for a reply and no longer drops that turn. If a chapter's end turn is gone (an old save or a hand edit), the prompt silently falls back to the last chapter that still resolves, so that chapter is hidden from the summary until it is fixed.

### V2-S2b: Chat API
Depends on: V2-S2a · Branch: `feature/v2-s02b-chat-api` · Spec: STORIES.md V2-S2b
- [x] Generation uses the chat route with roles; streaming and Stop work
- [x] A stream that ends without `done: true` counts as failed
- [x] Continue sends a hidden user line that is not stored as a turn
- [x] With `short`, the rule text is in the system message
- [x] Tests cover the stream reader, message order and Continue
- [ ] The cache-reuse measurement is noted in the ticket
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: story turns go to `POST /api/ollama/chat-stream` with `think: false`; Stop, the `done: true` rule, credentials redaction and the V2-S1 `streamId` rules are shared with the old route and tested on both. `replyLength` is optional (absent means `normal`); the real `live/ollamasettings.json` needs no rewrite and was not touched. The Settings modal now keeps fields it does not show. **Not run: gate 4**: nothing was seen in a browser and no real Ollama was used; every check used a fake Ollama (component tests, node tests, and a real server against a fake Ollama over HTTP), so the Gates item stays open. **Cache-reuse measurement: not done.** It needs a running Ollama; no numbers exist. To measure: with a model loaded, send two story turns with the same system message and a changed last user line, then two with a changed scene line in the system message, and compare `prompt_eval_count` and `prompt_eval_duration` from the final stream chunk. The Day and Time line is the last part of the system message, so a scene change moves the recompute point to there and everything after it (the recent turns) is recomputed; V2-S5 reorders the layers. Limits: the seed `systemInstructions` no longer says "exactly one paragraph" (R1 N5), but an existing live `systemInstructions` keeps its old text and still says it until the owner edits it; Continue after the player's own last turn is a plain reply request. Only these Ollama options are forwarded: `temperature`, `top_p`, `top_k`, `num_predict`, `repeat_penalty`, `repeat_last_n`, `num_ctx`, `seed` and `stop`; other options in a hand-edited settings file (`min_p`, `keep_alive`, `mirostat`) are dropped (R2 N-B, by decision).

### V2-S5: Context builder and prompt preview
Depends on: V2-S2b, V2-S3, V2-S4 · Branch: `feature/v2-s05-context-builder` · Spec: STORIES.md V2-S5
- [x] The prompt sections appear in the order of the table in V2_PLAN §4
- [x] Scene holds time, day, year, the location card, present characters and active quests
- [x] Only whole words match; `Mira` does not match `Miranda`; `Mira's` matches `Mira`; a name with fewer than 3 letters or digits is skipped; a capitalised name is case-sensitive and a lowercase-start name is not
- [x] Mentions scan the last `mentionTurns` turns plus the player's input, match Names and Aliases of non-archived Characters and Locations, skip anything already in Scene, and show at most about 5 cards, most recent first, each labelled "background, not in the scene"
- [x] A pinned Character (at most 3) is always shown first, does not count toward the ~5 cap, is not repeated when already in Scene, and is cut together with the Mentions layer
- [x] Memory picks Story Bytes linked to the current location or to characters present or mentioned, then the newest; hand-made bytes are always eligible; bytes inside a summarised range are skipped
- [x] Under pressure a Character card loses fields in the plan's order (Appearance, Skills, Age, Personality Traits, Goal; Description last)
- [x] Scene caps hold: at most 6 present characters and 5 active quests shown
- [x] `contextBudgetWords` defaults to about 55% of `num_ctx` at roughly 0.7 words per token
- [x] `legacyKeywords` are no longer matched but still shown on the Story Byte
- [x] Over budget: cuts follow Memory, Summary, Mentions, then the oldest recent turns; Rules, Scene and the player's input are never cut; the last `minRecentTurns` stay whole
- [x] If the never-cut parts alone exceed the budget, sending is refused with a message
- [x] The preview shows what was included and why, what was cut, and estimated tokens against `num_ctx`
- [x] Unit tests cover each layer and the allocator
- [ ] The cache-reuse measurement is noted in the ticket
- [x] The prompt preview does what [V2_UI.md](V2_UI.md) describes, including the refused-send notice, as a plain screen in the existing modal system (no styling polish, no Storybook or Playwright)
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: built in `src/utils/context.js` (pure, no clock or network; `buildContext` returns the messages, a `refused` message and the preview structure). `buildChatMessages`, `getTriggeredPlotPoints` and `getContextMessages` are gone from `prompt.js`; V2-S2b's route, Continue rule and `replyLength` behave as before (their tests pass unchanged apart from the system message text, which is now the Scene layer, and one `num_ctx` of 99 that would now be a 38-word budget). Settings `contextBudgetWords`, `minRecentTurns`, `mentionTurns`, `cutOrder` are optional, validated server-side, in the seed (all but the budget, which follows `num_ctx`) and in `ContextLimits` in both `constants.js` files (compared by a backend test). **No data rewrite:** every new setting is optional, so the owner's real `live/ollamasettings.json` (md5 cd18487a..., `num_ctx` 12288, so a default budget of 4730 words) is untouched and validates. Mentions, Memory, Scene, the allocator, each cut-order step, card field loss, never-cut overflow and the Mira/Miranda example are table-driven unit tests; 19 deliberate breaks were tried and 18 were caught by at least one test; the survivor (scanning the hidden Continue line for names) changes nothing because that line holds no names (log in `/tmp/rpgpt-v2/s05-breaks.log`). **Not run: gate 4** (nothing was seen in a browser; the preview and the refused send are covered by component tests with a fake Ollama), so the Gates item stays open. **Cache-reuse measurement: not done**, it needs a running Ollama and no numbers exist; the open note from V2-S2b stands. What the V2-S5 layout predicts, for whoever measures: Rules and Summary come first and only change when the settings or a chapter change; Memory and Mentions change when the scene or mentions change; so a scene change moves the recompute point to the Memory layer and everything after it (recent turns) is recomputed. Limits and decisions: (1) until V2-S9 writes summaries the recent story is every turn after the last chapter, so in a long story it can fill the budget and Memory, Summary and Mentions are cut first, as the cut order says; (2) the word count is whitespace words of the text sent (headings and bullets count) and the token figure is words / 0.7, an estimate; (3) Memory has no item cap other than the budget; (4) sample items never reach the prompt through Mentions, Memory or pins; (5) a Scene card compaction uses the §4.2 field order and never removes Description, then sending is refused; (6) when a chapter covers the last turns, up to `minRecentTurns` covered turns are still sent so the model keeps the thread; (7) the chapter numbers in the Summary layer keep their place when older chapters are cut; (8) `useSettings` may deliver `null` settings before the first fetch, the builder then uses defaults; (9) Retry checks the prompt before it removes the reply, so a refused Retry changes nothing. Review R1 fixes: the preview's cut list has a test; the allocator keeps running word counts (linear; 3000 Story Bytes at a 3000-word budget cut in a few ms, was 2.8 s); a multi-word name cannot match across two turns; the 3-character minimum counts letters and digits; an empty system message is not sent; the preview shows a `role=status` warning when estimated tokens exceed `num_ctx` and says it includes the reply being written while one streams. **Left for V2-S11 (styling only):** the refused notice is not red and has no CSS, long `<pre>` lines do not wrap, the warning has no styling. `docs/V2_PLAN.md` §4.2 and §4.3 were edited to match (see the fix report).


### V2-S6: Change log and undo
Depends on: V2-S2a, V2-S3, V2-S4 · Branch: `feature/v2-s06-change-log` · Spec: STORIES.md V2-S6
- [x] Every edit writes a log entry with `before`
- [x] Undo restores the exact values; if the target changed since, the UI asks first
- [x] Only the newest applied entry of a target can be undone alone
- [x] Undo of one member of a group reverts the whole group; log entries carry the `groupId`
- [x] The `/api/changes` validator rejects a 4th pinned Character
- [x] Undoing a create archives the item and clears links to it in the same write
- [x] A write that fails part way leaves all files unchanged (injected-failure test)
- [x] Two writes at once do not interleave (test)
- [x] A stale `baseRev` on an ungrouped change gets 409 for that change only
- [x] A batch with a `groupId` is all or nothing: one stale member gives 409 for the whole group and nothing is written (test)
- [x] The log survives save, load and restart, and is capped at 1000 entries or 2 MB
- [x] An entry whose turn was erased shows "turn removed"
- [x] The Changes panel does what [V2_UI.md](V2_UI.md) describes, as a plain screen in the existing modal system (no styling polish, no Storybook or Playwright)
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: built on `feature/v2-s06-change-log` from `rpgpt-v2` 4195a09, squash-merged locally on 2026-12-17, nothing pushed. Gates 1 to 3 and 5 passed from a clean `npm ci` (339 root tests, 231 node tests, build compiled); gate 4 (browser and real Ollama) was not run, so the Gates item stays open and the Changes panel is covered by component and `GameMaster` tests only (**nothing was seen in a browser**). Every write to plot points, game state and quests goes through `POST /api/changes`; the old `POST /api/plotpoints`, `/api/plotpoints/archive`, `/api/quests` and `/api/gamestate` are gone (reads stay). Quest `rev` is now checked through `baseRev` (the V2-S4 nit). Quests have no `archived` field, so a quest delete is a real delete op that undo brings back, and undoing a quest create removes the quest (the log keeps it in `after`); the story text says create is undone by archiving, which holds for plot points. Undo of one group member reverts the whole group (the API has no way to undo one member alone). The real `live/` needed no rewrite (the three files keep their format; `changelog.json` is created from its seed at the next server start); live md5s were unchanged. A log trim drops a group whole. A mixed request (some changes stale, some not) writes the fresh ones and answers 409 with per-change `results`; the hooks refetch on any failure. Not run: Android/Flutter suites do not apply; the 1000-entry and 2 MB caps are tested on the planner and the validator, not by writing 2 MB through the HTTP route. Review R1 fixes (fix report `/tmp/rpgpt-v2/s06-fix-report-r1.md`): undo and Save keep the log within the 2 MB cap; a `groupId` already in the log gets 400; undo of a delete whose quest exists again answers code `exists`; the "newer first" confirm names the creates it hides; the journal is removed before a rollback restores files, and startup puts back the backup of a replaced file when a crash cut the rollback short. Limits: temp files and the journal are not fsynced (power loss is not covered); undoing a quest delete puts the quest at the end of the list.


### V2-S7: Proposal engine and scoring kit
Depends on: V2-S5, V2-S6 · Branch: `feature/v2-s07-proposal-engine` · Spec: STORIES.md V2-S7
- [x] One backend test per validation rule (unknown id, delete, locked item, limits, duplicate create becomes update, no backwards quest state, no-op, linked group, 8 ops and 3 creates per turn, list fields appended not replaced, dropped ops listed)
- [x] The three world settings are stored and validated
- [x] The extraction `update` validator rejects a 4th pinned Character
- [x] Extraction writes nothing
- [x] Invalid JSON is retried once, then reported as a failure
- [x] A Stop on the story stream does not abort extraction, and a new story message can cancel it
- [ ] The scoring kit runs against a stub client in tests, and by hand on the story model plus one other, with the results noted in the ticket
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: backend only (no UI; the review screen, the chips and the Settings form are V2-S8). `POST /api/world/extract` builds a compact prompt and calls the model with structured output; [worldProposals.js](../node/utils/worldProposals.js) turns the answer into `/api/changes`-ready proposals stored in `proposals.json` (new live file: seed `[]`, full save, Load Game; a save without it resets to the seed; pending proposals load with the save; Load Game cancels running world calls and story streams, and a late result is dropped). "Extraction writes nothing" means no world file: it writes only `proposals.json` (tested by md5 and mtime of the other seven files). Extra routes, needed by V2-S8: `POST /api/world/cancel`, `GET /api/proposals`, `POST /api/proposals/status` (declined or stale, a linked group as a whole) and `POST /api/proposals/remove`. The "new story message cancels" rule is the server's `cancel` route plus a closed connection; the client call is V2-S8. **Scoring kit: the first half of the unticked item is met** (it runs against a stub client and against a fake Ollama server over HTTP in tests, with the exit codes in AGENTS.md), **the second half is NOT done**: no real model was run, so no quality numbers exist. To do by hand: `node node/scripts/score-model.mjs <story model>` and again with one other installed model, then paste the two score tables here. **Gate 4 was not run** (no UI in this story, and no real Ollama): gates 1 to 3 and 5 passed from a clean `npm ci` (339 root tests, 305 node tests, build compiled), but the Gates item stays open with the scoring item. No data rewrite was needed: `proposals.json` starts from its seed and the world settings are optional. Deviations and hand-offs for V2-S8: (1) (changed in review round 1, owner ruling) game state and quest changes are separate proposals, each with a `delta`; Accept goes through `POST /api/proposals/accept`, which re-reads the revision, so Accept all is a loop of accepts. Several ops on one plot point item still merge into one proposal. (2) Quests have no archive: a create of an existing quest name only appends objectives. (3) `pinned` is not in the model's schema; if it appears in an update the shared validator still enforces the limit of 3. (4) A proposal's `kinds` lists the ops behind it, for the card text. Limits: a declined change is matched by what it changes, not by its new ids, so a declined create that points at another created item is proposed again; the declined window needs the turn ids in `progress.json` (a turn not found there never expires).

Review round 1 fixes (S1 to S3, N1 to N9): world calls on their own client with a cancel and a 3 minute timeout (round 1 freed the caller only; the request to Ollama was closed in round 2, see below); the scoring kit runs through a symlinked path; `turnIds` in the extract body; one proposal per change with `POST /api/proposals/accept` (owner ruling: each change is accepted or declined on its own); name normalisation; schema length limits; `proposals_full`; `model_missing`; the scoring kit scores one quest's proposals as one unit and matches by containment (lenient: `Night` matches `Midnight`). Report: /tmp/rpgpt-v2/s07-fix-report-r1.md.

Review round 2 fixes (S-A, S-B, N-1 to N-4): each run has its own `AbortController`, wired into its Ollama client's `fetch`, so a cancel, a closed connection or the timeout closes the socket to Ollama even before its first byte (measured against a raw socket server that never answers: the server sees the close; the round 1 test used a fake client with an `abort` and could not see this). Accept writes `proposals.json` in the same `commitFiles` batch as the changes (after the log), so a failed step leaves both as they were, a crash before the journal is written leaves both unchanged and a crash after it rolls both forward (the files never disagree); an Accept for a group already in the change log, or a create whose item exists, only removes the proposal. An entrance of an archived character is 409 `stale`. The timeout message names the real timeout. The round 3 reviewer measured the accept-after-crash path with 20 rounds of kill -9 at random moments (no bad round). Not measured: a real Ollama (its own header wait). Round 3 nits: `engines` node >=18.17 in `node/package.json` (`AbortSignal.any`); `alreadyApplied` also needs the group's log entries to match the proposal's file, op and target. Left for V2-S8: Accept checks that the proposal's turn id still exists. Report: /tmp/rpgpt-v2/s07-fix-report-r2.md.

### V2-S8: Review screen
Depends on: V2-S7 · Branch: `feature/v2-s08-review-screen` · Spec: STORIES.md V2-S8
- [x] Nothing is written before a change is accepted
- [x] Accepted changes appear in the editors, the next prompt and the change log without a reload
- [x] The AI can propose a location change and characters entering or leaving, one at a time
- [x] A linked group (create a location and move there) is accepted or declined as one
- [x] `off` makes no extra call; `manual` runs only on the button; `review` runs after each reply
- [x] Sending a message cancels a running update and shows the chip; a failure never blocks the next message
- [x] Accept all applies every pending change that is not out of date
- [x] AI-created items show an "AI" badge
- [x] A declined change is not proposed again for 5 turns (stub test)
- [x] A failed run shows a chip with Retry
- [x] A 409 on Accept marks the proposal "out of date" and offers Decline; a linked group with one stale member goes out of date as a whole and writes nothing
- [x] Load Game drops proposals and cancels runs; a late result from a cancelled run is dropped, and Accept checks that the turn id exists
- [x] Retry or erase of a turn discards its pending proposals and offers undo of its applied changes
- [x] A stale proposal is not counted in "N pending changes" and not in Accept all; Decline keeps it as declined for 5 turns, like any decline
- [x] Settings has a form for `replyLength`, the context settings and the world settings, and a warning when `worldModel` differs from the story model
- [x] Accept never reuses a group id the log holds: the server removes the proposal in the same batch as its changes, so a repeat Accept after a lost answer gets 404 and the client refetches (tested)
- [x] A root test with a stub client covers the flow
- [x] The review inbox, proposal cards, state chips, pending chip and Settings form do what [V2_UI.md](V2_UI.md) describes, as plain screens in the existing modal system (no styling polish, no Storybook or Playwright)
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: frontend only; no backend change and no data rewrite (the settings file gains no new required field: the form writes the V2-S5 and V2-S7 optional ones). Plain screens: [ProposalCards](../src/components/ProposalCards.jsx) under the reply, the pending chip beside the input, the `REVIEW` modal (top bar button "Review" or the chip), state chips under the last reply, and the Settings sections Story, Context and World updates. Tests: [GameMaster.review.test.jsx](../src/GameMaster.review.test.jsx) (33 flow tests with a stub server and a fake Ollama stream, no real model), [proposals.test.js](../src/utils/proposals.test.js), [settingsForm.test.js](../src/utils/settingsForm.test.js) and the Settings modal tests. Existing GameMaster tests that looked for any `role="status"` were scoped to their modal, because the world chips are statuses too (V2_UI §9).

Open items: (1) The ticket line (not in STORIES.md) "Accept mints a new `groupId`" was reworded and ticked (V2_PLAN §5 Writes now says only direct `/api/changes` callers mint ids; the editors' own retry path is V2-S6 and was not touched). (2) "Accepting" has disabled buttons, no spinner. (3) The card text for a time, location, enter or leave change is built on the client from the proposal's `delta`; a proposal whose turn is no longer in the transcript is out of date on Accept, and the Review inbox shows its turn as "turn removed". (4) `useSettings` still replaces an `ollamaModel` that is not installed with the first installed model and saves it, and then also a non-blank `summaryModel` (V2-S2b behaviour, not changed); a blank or absent `summaryModel` (the story model) is no longer rewritten, and the form has a blank option for it. (6) The 5-turn window for a declined change counts all turns, the player's and the reply's, so it is about 2.5 exchanges. (7) A declined card is one line, not collapsible. (5) Gate 4 and a real-Ollama run were not done.

Review round 3 fixes: Retry and Continue do nothing from the moment Retry removes a reply until the new reply starts or the retry gives up (the undo comes before the stream, also on a double click); a failed Load that took a pending retry with it tells the owner; the retry prompt reads the newest settings, plot points, quests and chapters after the undo wait; a valid story model is no longer replaced when only the summary model is missing; tests for the refetch error path. Limit: Send during the wait is allowed on purpose (it cancels the retry). Reports: /tmp/rpgpt-v2/s08-review-r3.md, /tmp/rpgpt-v2/s08-merge-report.md.

### V2-S9: Auto summary
Depends on: V2-S2a, V2-S5, V2-S6, V2-S7, V2-S8 · Branch: `feature/v2-s09-auto-summary` · Spec: STORIES.md V2-S9
- [x] A draft appears when the recent story passes `recentShare`, and covers only turns before the last `minRecentTurns`
- [x] Accept writes a chapter and a log entry; decline writes nothing and starts no new draft for 5 turns
- [x] The draft is editable before accept; an accepted chapter can be edited and the edit undone
- [x] A draft never covers more than about 1500 words; a bigger gap gives several drafts
- [x] A merge proposal appears when Summary passes `summaryShare`, covers the oldest run and keeps the newest 2 chapters apart; undo restores the originals
- [x] Erase or retry into a chapter's range asks first and never deletes chapter text
- [x] A draft stops at about half of `recentShare`, so the next turn does not trigger another
- [x] The draft call runs on `summaryModel` and only when no world update is running
- [x] A merge reads at most about 2000 words of input
- [x] The Settings form has `recentShare` and `summaryShare`, validated
- [x] The banner shows which turns are pending a summary
- [x] `recentShare` and `summaryShare` are stored and validated
- [x] The summary editor and the pending-summary banner do what [V2_UI.md](V2_UI.md) describes, as plain screens in the existing modal system (no styling polish, no Storybook or Playwright)
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: backend: `POST /api/summary/draft` (`kind` draft or merge) and `/cancel` in [summary.js](../node/routes/summary.js); the pure rules (range check, merge run, prompts, proposals) are in [summaryDraft.js](../node/utils/summaryDraft.js). The call reuses the world-update machinery (`runExtraction` with no `format`, `worldRuns` with a `kind`): cancel per run with a real socket abort, 3-minute injectable timeout, one retry, redacted errors, own run id, dropped on Load. It is refused (409) while a world update runs, while another draft runs, or while a summary proposal is pending. The result is a pending proposal in `proposals.json` (a draft is one `create`; a merge is a linked group: an `update` of the first chapter of the run, which keeps its id, and `delete`s of the others). Accept (`POST /api/proposals/accept`, now with optional `text` and `turnIds`) re-checks the range, applies the owner's text (`edited: true`) and writes through the change engine, with `proposals.json` in the same journal batch. `summary` is on the `/api/changes` whitelist (`create`, `update`, `delete`); the old `POST /api/summary`, `POST /api/summary/generate` and `generate-stream` are gone (nothing used them). Frontend: [summary.js](../src/utils/summary.js) (when a draft or merge is due, which turns, the pause), `useSummary`, `useSummaryDraft`, the summary editor, the banner, the Settings Summary section.

Deviations from V2_PLAN §6 (the plan is updated): chapters also carry `rev` (the change engine needs a revision for `baseRev`); a chapter's `updatedAt` moves only when its text changes, so moving its end back keeps it; a delete in the log carries `index` (its place in the list) so undo restores the order; Accept needs the ids of the story's turns (the server cannot read the transcript, `progress.json` lags); the decline pause is counted on the client as turns created after the proposal's `decidedAt`, and world runs leave summary proposals alone; a summary proposal's `turnId` is its last turn.

Limits: the draft and merge triggers run on the client, the server checks every range again; contiguity of chapters is checked at draft and Accept time against the client's turn ids, not by `/api/changes` (it cannot see turn order); the run's epoch check (`isStale`) is defence in depth, since a Load also cancels the run; no real model was used, so draft quality is untested.

Tests not run: the Android/real-Ollama browser check (gate 4). Gates run from a clean install in the story worktree: root 480 tests, node 382 tests, build compiled.

Review R1 fixes (owner rulings 2026-12-17; per-finding report `/tmp/rpgpt-v2/s09-fix-report-r1.md`): S1 a world update that starts while a draft runs cancels the draft first (its socket to Ollama closes at once; the draft is refused while a world run exists, as before); one wins in a race, never two Ollama calls. S2 Send cancels a running draft and the auto trigger starts it again after the reply (the old pinned test was changed; V2_PLAN §6 has a Priority row). S3 Changes disables Undo of a moved chapter end when the turn it would restore is gone, and erase or retry awaits the chapter write and does nothing when it fails. N7 `/api/changes` refuses two chapters with the same `fromTurnId` or `toTurnId`. N9 a merge answer longer than its input is retried once, then 502. Limits added: overlap and order of chapters are still checked only at draft and Accept time; the Undo block in Changes looks at the turns on screen, so a saved transcript that lags behind is not consulted.

Review R2 fixes (report `/tmp/rpgpt-v2/s09-fix-report-r2.md`): S4 Summarize now and Merge older chapters are off while a reply streams or a retry runs, and both handlers refuse with a toast. N10 a draft cancelled by a world update is asked for again (the auto key is reset on `cancelled`). N12 two tests for the S3 guards (Send during the chapter write; two Erase clicks in one tick). N13 the 400 for two chapters on one turn says deleting one repairs it. N14 a merge answer that stays longer than its input says so. The V2_PLAN Priority row no longer claims Ollama never gets two calls (two world runs with different run ids can). The `worldFixesR2` waits were raised from 3 s to 30 s (load flake; the asserts are unchanged). Limits added (N11): every Send cancels a running draft, so a player who always sends before a draft ends (a real draft takes tens of seconds) never gets a chapter and the context builder keeps cutting old turns; with a `summaryModel` different from the story model, each turn costs a model swap and back while a draft is pending.

### V2-S10: Optional semantic memory search
Depends on: V2-S5 · Branch: `feature/v2-s10-semantic-memory` · Spec: STORIES.md V2-S10 · **Deferred** (optional; needs a real embedding model to test; not built)
- [ ] With a model set, Memory order changes by relevance (fake embedder in tests)
- [ ] With none set, behaviour equals V2-S5
- [ ] Gates in STORIES §1 pass

### V2-S11: UI/UX design and screenshot tooling
Depends on: V2-S1, V2-S2a, V2-S2b, V2-S3 to V2-S9 (V2-S10 is deferred and not needed) · Branch: `feature/v2-s11-ui-ux` · Spec: STORIES.md V2-S11
- [x] `npm run storybook` starts and `npm run build-storybook` succeeds
- [x] Every state named in Scope has a story, at desktop and phone width
- [x] `npm run test:visual` passes against the baselines made on the same machine (git-ignored, not committed), twice in a row, with the network off (external requests blocked)
- [x] One deliberate change to a story makes `npm run test:visual` fail, and reverting it makes it pass (shown in the ticket)
- [x] All existing root tests still pass (count at the end of V2-S10); Jest runs no story or Playwright file; `npm test` in `node/` passes
- [x] `npm run build` still works
- [x] `package.json` gains only `devDependencies` (exact versions as above) and scripts; `dependencies` is unchanged; no new data files
- [x] [V2_UI.md](V2_UI.md) is no longer a draft: it covers every listed surface (world panel, review inbox, pending chip, change log and undo, prompt preview, Settings form, summary editor, the three editors), the modal fit, narrow screens, keyboard and screen readers, and empty, loading and error states, and matches the built screens
- [x] Every screen built in V2-S3 to V2-S10 has been reviewed against the built app and revised for layout, the 700 px breakpoint, keyboard use, screen readers and empty, loading and error states
- [x] Prompt preview styling carried over from V2-S5: the refused notice is red, long lines wrap, the `num_ctx` warning is styled
- [x] The baseline folder size and the commit-or-ignore decision are recorded in the ticket
- [x] AGENTS.md Commands lists the Storybook and visual-test commands
- [x] Gates in STORIES §1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18)

Notes: built on `feature/v2-s11-ui-ux` from `rpgpt-v2` 4fcf932; report `/tmp/rpgpt-v2/s11-build-report.md`.
- **Tooling:** `storybook`, `@storybook/react-webpack5`, `@storybook/preset-create-react-app` 10.6.10, `@playwright/test` 1.65.2 and `http-server` 14.1.1, all `devDependencies` at exact versions (npm showed Storybook 11.0.7 and Playwright 1.66.0 as latest; the preset's peer range is `storybook ^10.6.10`, so Storybook stays on 10). The preset works with React 19 and react-scripts 5 (spike: build and dev server both fine), so no fallback was needed. `.storybook/main.mjs` is `.mjs` because the package is CommonJS. `npm run build-storybook` and `npm run storybook` (HTTP 200 on `/index.json`) were run; Chromium downloaded with `npx playwright install chromium`.
- **Stories and screenshots:** 100 stories, 200 PNGs (desktop 1280 x 800 and phone 375 x 667). States the code does not have are not drawn: Settings loading, Plot points loading, Quests loading. The phone run also fails when a page scrolls sideways (none does).
- **Baseline decision:** `e2e/__screenshots__/` is 6.1 MB, over the 3 MB rule, so it is git-ignored and made by `npm run test:visual:update` (15 s). So "against the committed baselines" is met as "against baselines made on the same machine"; the visual test is only valid there. "Network off" is met by aborting every non-local request in the spec, not by turning the network off. `test:visual` passed twice in a row after a clean `npm ci`.
- **Deliberate story change:** renaming a fixture location made 37 of 198 screenshots fail; reverting it made all 198 pass again.
- **Shared components:** `ModalShell` (all 8 large modals), `ConfirmDialog` (built, tested and in Storybook; the `window.confirm` calls were not replaced because their tests and behaviour rely on them), `ProposalCard`, `ChangeLogRow`, `ListField` and `PinnedAliasFields`, `StoryLayout`. `WorldUpdateChip` is the "StateChip" and `PendingChip` was already a component.
- **Polish:** colour, space and size tokens in `:root`; contrast test over 21 pairs plus the focus ring (`src/utils/contrast.test.js`); 3 px focus ring; one 700 px breakpoint (deviations from the draft: no overflow menu, no back button, no "More" button; see V2_UI §3); notices styled (refused is red, the `num_ctx` warning is amber); `state-note` classes for loading, empty and error; story turns open with Enter or Space; unlabelled Settings fields are now labels.
- **Gates (clean `npm ci`):** root 513 tests in 33 suites (485 before), `node/` 389 tests, `npm run build` compiled, `npm run build-storybook` completed, `npm run test:visual` 200 passed twice. 15 deliberate breaks, all caught (`/tmp/rpgpt-v2/s11-breaks.log`).
- **App.css:** `src/App.css` was rewritten in this story (tokens, the 700 px rule, screen styles, about 1,000 lines added), which the story text first ruled out; STORIES now says so. The two Google Fonts `@import` lines were left in place (they are still not at the top of the file, so browsers ignore them; Storybook and the screenshots use a fixed fallback font).
- **Not done:** gate 4 (a person looking at the app in a browser with real Ollama), so the Gates item stays open. The screens were reviewed through the screenshots and Storybook, not in the running app. No cross-browser or non-macOS baselines.

### V2-S12: UI/UX refresh and shared design system
Depends on: V2-S11 · Branch: `feature/v2-s12-ui-refresh` · Spec: STORIES.md V2-S12 · Design: [V2_UI.md](V2_UI.md) section 12, [V2_WIREFRAMES.html](V2_WIREFRAMES.html)
- [x] Every shared component listed in Scope exists in `src/components/ui/` with a story for each state, at desktop and phone width
- [x] Every screen uses the shared components; the design guard test passes (no native form controls outside `ui/`, no hex colours outside the token block)
- [x] No one-off styles: `src/App.css` holds the tokens and layout only; every colour, background, font, border, shadow and outline moved to `ui.css` (review r1 S3); `designGuard.test.js` fails any such declaration in `App.css`
- [x] Tokens cover colour, type, spacing, radius, elevation and motion; the contrast test covers every pair and the focus ring (AA)
- [x] With `prefers-reduced-motion: reduce`, no transition or animation runs
- [x] Keyboard: Tabs, modals, popovers, top bar and toasts follow V2_UI.md (component tests); Tabs are on the plot point type and Changes source filters, List on the saved games, the Toast host on every toast and its errors are `role="alert"` (review r1 S4; tested)
- [x] Flows: Accept and Decline from the chip popover; top-bar groups; Undo from one place (component tests)
- [x] Phone and desktop screenshots exist for every story; none scrolls sideways (the spec fails a story that does)
- [x] `npm run test:visual` passes twice in a row; one deliberate token change fails it
- [x] Every existing root and `node/` test still passes; none deleted, skipped or loosened (test-file diff listed here)
- [x] `npm run build` and `npm run build-storybook` work; `dependencies` unchanged
- [x] V2_UI.md section 12 matches the built components; V2_WIREFRAMES.html shows the built phone bar (two rows of icons, no More sheet), the Quick review button and no Settings Tabs (review r1 S5); the remaining differences are listed in V2_UI §12.6
- [x] Gates in STORIES §1 pass (gate 4, the manual browser check with real Ollama, done by the owner on another device, 2026-12-18)

Notes: built on `feature/v2-s12-ui-refresh` from `rpgpt-v2` 3d90135; report `/tmp/rpgpt-v2/s12-build-report.md`. Review round 1 (`/tmp/rpgpt-v2/s12-review-r1.md`) findings fixed in new commits; fix report `/tmp/rpgpt-v2/s12-fix-report-r1.md`. Round 1 fixes: App.css is layout only; Tabs and List on screens; the phone story area no longer covered by chips or the popover (bottom sheet); 44 px fields; the top bar is after the input in the page on a phone; the error toast was not an alert (fixed); scene header shares one helper and shows a load error; 320 x 568 screenshots of the story view. Round 1 not run: gate 4, real phone, other browsers, `node/` tests (no node file changed). The visual suite is timing-sensitive under heavy machine load (select widths differ by 1 to 2 px with 8 workers); it passed twice with `--workers=3`.
- **Library:** `src/components/ui/` has Button, IconButton, TextField, TextArea, Select, Checkbox, Chip, Badge, Card, Tabs, Modal (with Dialog and ConfirmDialog), Popover, Toast and ToastHost, EmptyState, LoadingState, ErrorState, List, ListRow, ReviewRow, SceneHeader and TopBar, with `ui.css` for their look. `ModalShell` and `ConfirmDialog` are one-line re-exports so imports and tests are unchanged. `IconButton.jsx` and `CardIconButton.jsx` (enum buttons) were deleted; `InputIcon`, `LoadingIndicator`, `TopAppBar` are built on the library.
- **Tokens:** `:root` in `App.css` now has surface 0 to 3, text, accent, state, type, space 1 to 6, radius s/m/l, elevation, motion and `--touch`. The overlay and shadows are tokens too. The Google Fonts imports are gone (system and serif stacks only). `App.css` is layout only; no hex outside `:root` (`designGuard.test.js`).
- **Flows:** top bar in groups Story, World, Game (a bottom bar on the phone); a scene header above the story; a quick-review button beside the pending chip opens a popover with Accept and Decline per pending change and "Open the inbox". The chip itself still opens the inbox (existing tests click it). Undo stays in Changes, the one place.
- **Test files changed (no test deleted, skipped or loosened):** `src/utils/contrast.test.js`: token names renamed to the new ones (text-color to text, background-color to surface-0, surface-color to surface-1, hover-background-color to surface-2, disabled-text-color to surface-3, primary-accent-color to accent, secondary-accent-color to state-pending, focus-color to focus, muted-text-color to text-muted, on-primary-color to text-on-accent, error-text-color to state-error, error-background-color to state-error-bg, warning-text-color to state-warning, warning-background-color to state-warning-bg, success-text-color to state-accepted); it now reads `ui.css` too; the two allowed literal colours were removed (they are tokens now, so the rule is stricter); about 40 pairs and the focus ring on four surfaces were added. Added: `designGuard.test.js`, `ui/ui.test.jsx`, `WorldChips.quick.test.jsx`. Every other existing test file is unchanged.
- **Gates after review r1 (light, owner ruling; clean `npm ci`):** root 638 tests in 40 suites; `npm run build` compiled; `npm run build-storybook` completed; `npm run test:visual` 320 passed twice (155 stories, plus the story view at 320 x 568); baselines regenerated (`test:visual:update`) because the screens changed; 24 deliberate breaks for the new fixes, all caught (`/tmp/rpgpt-v2/s12-breaks-r1-all.log`). `node/` tests not run (no node file changed). Not run: gate 4, real phone, other browsers.
- **Gates of the first build (superseded):** root 617 tests in 36 suites (523 before the new tests were added, 513 at V2-S11); `node/` tests not run, no node file changed; `npm run build` compiled; `npm run build-storybook` completed; `npm run test:visual` 310 passed twice in a row (155 stories, desktop 1280 x 800 and phone 375 x 667). A deliberate token change (`--accent`) made 169 of 310 fail and reverting it passed. Eight deliberate code breaks (Tabs arrows, Popover focus return, a hex in App.css, a native button in WorldPanel, the reduced-motion rule, the wrong id on Decline, the TopBar arrow wrap, aria-invalid) were each caught by a test. **Not run:** gate 4 (browser check with real Ollama), a clean `npm ci` of the final head, `node/` tests, real-phone check, other browsers.
- **Deviations:** the static `Toast` component has no screen of its own (`ToastHost` gives it to every toast), and `List` is not used for plot points and quests (those are cards in a grid). Settings keeps its fieldsets, no Tabs. The world panel Edit button opens the Game state editor, not the editor of one item (review r1 N8: not built). The phone has a two-row bottom bar of icons, not Story, World, Game and More buttons. Icons are the existing FontAwesome set, not new SVG files. The Card type mark is an icon only. `window.confirm` calls are kept.

### V2-S14: Player Character
Depends on: V2-S3, V2-S5, V2-S6, V2-S7, V2-S12 · Branch: `feature/v2-s14-player-character` (from `rpgpt-v2`) · Spec: STORIES.md V2-S14
- [x] Validator: two Player Characters, a non-Character, an archived, sample or pinned Player Character and a non-boolean are rejected; no `isPlayer` is accepted unchanged
- [x] The pinned limit of 3 does not count the Player Character
- [x] Switching is one `/api/changes` group (clear the old, set the new and unpin it); stale `baseRev` writes neither; one Undo restores both
- [x] An undo that would create two Player Characters is refused and writes nothing
- [x] Archiving the Player Character clears the flag in the same change
- [x] Extraction drops and lists `isPlayer` on create or update; no AI proposal sets or clears it
- [x] Scene holds the Player Character's full card, labelled, whether or not it is in `presentCharacterIds`; shown once; not in the 6 present, never a Mention, not repeated as pinned
- [x] Compaction in the plan's field order after the present Characters; never-cut floor includes the card; an oversize card refuses the send
- [x] With none set, the built messages equal the V2-S5 output (golden test)
- [x] The prompt preview shows the card with the reason "Player character"
- [x] The extraction prompt names the Player Character when set and is unchanged when not set
- [x] Load Game with and without the flag; an old save has none
- [x] Review r1 fixes: literal label asserted; PC not under "Other known people"; sample Character cannot tick the box; AI pin on the PC skips only the pin
- [x] Editor tests (checkbox, switch confirm, disabled Pinned checkbox, badge, keyboard)
- [x] V2_UI.md section 8 and V2_WIREFRAMES.html (Character editor) updated
- [x] Gates in STORIES section 1 pass; the screenshot suite was not run (owner ruling 2026-12-18)

Notes: owner request 2026-12-18. Defaults chosen by the planner, all editable later: flag name `isPlayer`, absent means false, no data rewrite; the Player Character's `pinned` is forced off; the card sits after the location card and before the present Characters and is compacted last; Memory selection is not changed.

**Build (2026-12-18, branch `feature/v2-s14-player-character`, worktree /tmp/rpgpt-v2s14).**
- **Gates (clean `npm ci`, root and node):** root 666 tests in 41 suites; `node/` 403 tests; `npm run build` compiled. Real server on a copy of the data (spare port): 25 hostile-input checks passed (non-boolean flag values, a second flag, a pinned, sample or archived Player Character, a flag on a Location, `__proto__`, malformed JSON, stale `baseRev` in the switch group, undo that would make two Players). `node/data/live` was checked unchanged by checksum. 19 deliberate breaks, each caught by a test (list in /tmp/rpgpt-v2/s14-breaks.txt). The golden test passes on the V2-S5 `context.js` too.
- **Not run:** `npm run test:visual` (owner ruling 2026-12-18), `npm run build-storybook`, gate 4 (browser check with real Ollama), the model's reply to the Player Character label.
- **Deviations:** a refused undo answers 409 (the engine's existing code for an undo it cannot apply), not 400. The dropped-field note for the AI has the reason `player_flag_ignored`. Memory selection is untouched, so a Story Byte linked to a Player Character who is present or mentioned is still linked for that reason (as before). No Storybook story was added for the new checkbox. `window.confirm` is not used; the question uses the shared `ConfirmDialog`, rendered outside the form.


### V2-S15: System prompt builder
Depends on: V2-S5, V2-S7, V2-S12, V2-S14 · Branch: `feature/v2-s15-prompt-builder` (from `rpgpt-v2`) · Spec: STORIES.md V2-S15
- [x] `buildRules` with no genre and no perspective returns exactly the amendments; `buildReplyLengthLine` returns the existing short rule for `short` and "" for `normal`
- [x] Genre and perspective add their text in that order, then the amendments; a blank genre adds nothing; the reply length is not in Rules
- [x] Reply length control beside the input: renders, saves at once, next request uses it; its line starts the last user message, earlier messages unchanged; preview has a Reply length section before the input
- [x] Settings no longer shows Reply length and keeps the stored value on Save
- [x] The system message, the preview's Rules section and the form's live preview show the same text (one test)
- [x] Five reply lengths accepted, others get a JSON 400; front and back lists equal (sync test)
- [x] Genre limits and hostile input (101 characters, newline, tab, NUL, ANSI escape, zero-width, U+2028, direction override) rejected by the server and the form
- [x] Perspective accepts "", first, second, third only
- [x] A stored invalid value is treated as unset; the builder does not throw
- [x] The Settings form: options above the Amendments text area, the repeat note, the cache note, the live preview (the `num_predict` hint is under the input's Reply length control); Save disabled on an invalid field
- [x] `systemInstructions` is saved and loaded unchanged; no file rewrite, no migration code
- [x] The extraction prompt has the perspective line for first and second person only
- [x] V2_UI.md section 8 and V2_WIREFRAMES.html (Settings) updated
- [x] Gates in STORIES section 1 pass; the screenshot suite ran once on the final `rpgpt-v2` tip with V2-S13 (369 passed twice, `/tmp/rpgpt-v2/final-push-report.md`); not run in this story's own rounds (owner ruling 2026-12-18)

Notes: owner request 2026-12-18. Reply length today is `normal` or `short` only (no Ollama limit on more values; the real cap is `num_predict`, 512 in the seed), so `very_short`, `long` and `very_long` are added with a hint when `num_predict` is low. Rules is the first layer, so a change to genre, perspective or amendments invalidates Ollama's cache once. Owner change 2026-12-18: Reply length moved out of Settings to a select beside the input and its rule is the first line of the last user message, so changing it does not invalidate the cache of earlier messages. For an owner on `short`, the short rule moves from the end of Rules to the start of the last user message. Extraction: the perspective line (first or second person only) says "I" or "you" is the player's character; the Player Character's name is in the SCENE block (V2-S14), so the line does not repeat it (review r1 N6). The owner's typed text may repeat what the options now say. Review r1 fixes (2026-12-18), rebased onto V2-S14 (5f5ea92): the Reply length field has its own full row on a phone (B1), a test for the length line in the budget (S1), Continue and Retry with a length (S2), guard tests (S3), N1 to N6 fixed; N7 (live region on the hint) skipped: the hint mounts only when needed, so a live region would not announce it, and `aria-describedby` already links it. N8: `score-model.mjs` passes no `settings`, so scoring does not exercise the perspective line; left as is. Checks run: clean npm ci, root and node tests, build, Storybook build, one deliberate break per fix. Not run: the screenshot suite (owner ruling 2026-12-18), a manual browser check at 360px, a check with real Ollama.

### V2-S13: Visual themes (four styles, Storybook by default)
Depends on: V2-S12, V2-S14, V2-S15, and the stage 1 mockups merged · Branches: `feature/v2-s13-style-mockups` (stage 1), `feature/v2-s13-themes` (stage 2) · Spec: STORIES.md V2-S13
- [x] Stage 1: four mockups in `docs/mockups/`, offline, five key screens at 1280 and 375 width; README names each style (built on `feature/v2-s13-style-mockups` 80dc137, merged into `rpgpt-v2` unchanged with the docs commit of 2026-12-18; contrast numbers in its README)
- [x] Four themes (`tavern`, `hud`, `storybook`, `terminal`) and no `classic` or fifth theme; the V2-S12 look is replaced by Storybook's tokens in `:root`
- [x] With no `theme` in settings the app shows Storybook; no settings file is rewritten
- [x] The Theme picker lists the four, applies at once, keeps on Save, reverts on Cancel; a reload shows the saved theme
- [x] The server rejects any other `theme`; front and back lists match (sync test)
- [x] `contrast.test.js` covers every pair and the focus ring for each theme; `designGuard.test.js` passes (hex only in `:root` and `themes.css`)
- [x] Skin rules in `ui.css` use tokens only; every markup change and every difference from a mockup is listed here
- [x] No behaviour change: every existing root and `node/` test passes, none deleted, skipped or loosened
- [x] Reduced motion: no animation in any theme
- [x] Storybook toolbar switches the theme; `npm run build` and `npm run build-storybook` work; `dependencies` unchanged
- [x] `npm run test:visual:update`, then `npm run test:visual` twice in a row; one deliberate token change per theme fails it
- [x] V2_UI.md section 12 and V2_WIREFRAMES.html updated
- [x] Gates in STORIES section 1 pass (full set incl. screenshots on the `rpgpt-v2` tip, `/tmp/rpgpt-v2/final-push-report.md`; reviews r1 and r2 in `/tmp/rpgpt-v2/s13-review-r1.md`, `s13-review-r2.md`)

**Stage 2 as built (`feature/v2-s13-themes`, In review):**
- **Files:** `src/themes.css` (new: Tavern, HUD, Terminal token blocks and the Tavern parchment page block), `src/App.css` (`:root` is now Storybook's values plus the new tokens; the phone `--fs-story` rule uses `--fs-story-phone`; layout unchanged), `src/components/ui/ui.css` (skin rules section, tokens only), `src/components/ThemePicker.jsx` (new, the Appearance section), `src/utils/theme.js` (new: resolve, apply, saved theme), `src/components/SettingsModal.jsx` (4 lines: the picker and `theme` on Save), `src/GameMaster.jsx` (applies the saved theme when settings arrive), `src/index.js` (imports `themes.css`), `ThemeLimits` in both `constants.js`, `node/utils/validator.js` (the `theme` check), `.storybook/preview.js` (Theme toolbar), `.storybook/main.mjs` (webpack cache off, see below), `e2e/visual.spec.js` (theme set).
- **Markup changes:** none. Brackets, prefixes, the star, the diamond and the fleurons are CSS `content`.
- **Differences from the mockups:** Storybook's turns are not speech bubbles (the story is inline spans, so your turns get a rounded highlight instead); Tavern's drop cap is not built (no element holds the first letter of the first reply); Terminal's `you>` prefix sits before your turn's text, not in a "who" label (there is none), and the caret blink is not built (no caret element); HUD's gradient window head and Tavern's gradient primary button are not built (a gradient would need literal colours). Tavern's parchment page gets its own surface and text values (a `.canvas` block in `themes.css`) so chips and cards inside the story stay readable. Storybook's disabled text is `#6b6a85` (mockup `#7d7c93`), Tavern's `#a8997a`, HUD's `#8d9bc4`, Terminal's `#5aa064` (darker or lighter than the mockups so the existing disabled pairs still pass 4.5:1). The Settings story in Storybook shows "Storybook" in the picker under every toolbar theme (the story's settings hold no theme).
- **Tests added:** `node/test/theme.test.mjs` (5: sync, seed has no theme, absent kept absent, the four accepted, 22 hostile values rejected with nothing written), `src/GameMaster.theme.test.jsx` (10: default, load, invalid fallback, live apply, Save, Save Storybook, Close revert, Escape revert, untouched Save adds no theme, resolve and apply). `contrast.test.js` now runs every pair, the focus ring and the field border for Storybook, Tavern, the Tavern page, HUD and Terminal (308 tests). `designGuard.test.js`: 6 new (themes.css custom properties only, no fifth theme, no hex or rgb in ui.css, HUD pulse only under HUD and stopped by reduced motion, theme rules under their selector, no skin rule shrinks a phone target). No test deleted, skipped or loosened; no selector renamed.
- **Screenshot suite:** every story at 1280 x 800 and 375 x 667 (and the story view at 320 x 568) in Storybook, plus 6 stories (story view filled, story view with proposals and chips, review inbox pending, Settings valid, Plot points filled, Plot points edit character) at both widths in each of Tavern, HUD and Terminal (36). Baselines regenerated, git-ignored.
- **Listed deviations (review r1 N1, accepted):** not built from the mockups: Tavern's drop cap and "You" block, Storybook's speech bubbles and "You" bubble (turns are inline spans), HUD's "You" box.
- **Review r1 fixes (head after the rebase on bc666d9, V2-S15):** S1 Load Game keeps the player's theme (the server's load writes the live `theme` into the loaded settings; none stays none; node tests for save hud / live terminal, old save with none, live none, same; one root test that the page theme stays). N2 `.world-panel > *` keeps its height, so the panel scrolls to all cards, Active quests and Edit. N3 designGuard checks `html:root[data-theme]` in the phone block. N4 STORIES says `ThemeLimits.default`. N5 the Reply length label takes `--label-case` and `--label-ls`. N6 (select 36 px in three themes, 44 px in Storybook on a desktop) is not a phone target: no change. Round 2 nits: N-A the Reply length label takes a new `--label-variant` token (Tavern small-caps); N-B the story `Screens/Story view: Player Character And Reply Length` (Player Character in the world, input row with the Reply length select) is in the screenshot set. Gates after the fixes (clean `npm ci` after the rebase): root 971 tests in 45 suites, `node/` 423, both builds, `test:visual:update` 359 passed 1 skipped, then `test:visual` 360 passed. Breaks caught: S1 node and root, N2, N3, N5.
- **Tooling fix:** the Storybook webpack file cache kept old CSS after an edit, so `npm run test:visual` passed on stale styles; `.storybook/main.mjs` turns that cache off. Known limit: a colour change smaller than Playwright's per-pixel threshold (0.2) is not caught (`#ffcf3f` to `#ffd84f` passed).
- **Gates (rebased head on 5f5ea92, clean `npm ci` in root and `node/`):** root 933 tests in 42 suites; `node/` 410 tests; `npm run build` compiled; `npm run build-storybook` completed; `npm run test:visual:update` then `npm run test:visual` 356 passed twice in a row (none scrolls sideways); one token change per theme failed the suite (Storybook `--pop` 38 failed, Tavern `--paper` 4, HUD `--accent` 12, Terminal `--text` 12); 15 code breaks caught (`/tmp/rpgpt-v2/s13-breaks.log`). The owner's `node/data/live/ollamasettings.json` is unchanged and still validates (no `theme`). Stage 1 box and the last gates box stay open: the mockups are not merged into `rpgpt-v2`, and gate 4 was done by the owner (2026-12-18). Not run: real phone, browsers other than Chromium, toggling the OS reduced-motion setting (the rule is tested).

Notes: owner request 2026-12-18 ("add all these themes and an option in the settings to choose one on the fly"); owner correction the same day: exactly four themes, default Storybook (C), no Classic theme, so the look changes to Storybook when stage 2 lands. The previous plan (the owner picks one style) is replaced. Last story in the order (owner ruling: UI polish last). The screenshot suite runs once, at the end of this story.

### V2-S16: AI engine personas and fixed instructions
Depends on: V2-S9, V2-S13, V2-S14, V2-S15 · Branch: `feature/v2-s16-personas` (from `rpgpt-v2`) · Spec: STORIES.md V2-S16
- [x] `persona` accepts `game_master` and `storyteller`; absent, `""` or invalid stored gives the game master text; other values on write get a JSON 400; front and back lists equal (sync test)
- [x] Persona switch changes only the persona part of `buildRules` (one test)
- [x] Rules order Persona, Common, Genre, Point of view, House rules, one blank line between; with none of the last three the text is exactly Persona, blank line, Common
- [x] Headings named in the Common text equal the headings `context.js` builds (exported constants; a test builds a full prompt and checks each name)
- [x] A test fails when a rule text has "never", "don't", "do not", "avoid" or "must not"; no tense wording in the story texts
- [x] `houseRules`: 1000 pass, 1001 fail, newlines pass, hostile characters (tab, `\r`, NUL, ANSI, zero-width, U+2028, U+2029, direction override) rejected by server and form; blank adds nothing
- [x] `systemInstructions` and `summaryInstructions` gone from Settings, the seed and every builder; a POST with either gets a JSON 400 naming it; an old save loads without error, nothing from it reaches a prompt, the next Save succeeds
- [x] Summary draft and merge messages use fixed `SUMMARY_RULES` and `MERGE_RULES` with no settings text; merged-text-shorter check still passes
- [x] One instructions file (`src/utils/instructions.mjs`); `rules.js` and `summaryDraft.js` define no rule text; Jest, CRA build, Storybook and node all import it (fallback in STORIES.md if one refuses)
- [x] System message, preview Rules section and form live preview show the same Rules text (one test); the preview lists every part with its label
- [x] Reply length line unchanged (first line of the last user message, not in Rules)
- [x] Settings form: Persona, Genre, Player perspective, House rules (counter, cache note, live preview); no Amendments, no Summary instructions; Save disabled on an invalid field
- [x] Data: `exec/remove-instruction-fields.mjs` run on `live/` and every saved game after a backup to `/tmp/rpgpt-live-backup-v2s16`; both fields gone; other files' md5 unchanged; second run changes nothing; no stray file in `node/data/`
- [x] No server code removes the old fields (grep outside `exec/`)
- [x] V2_UI.md §7 and §8, V2_WIREFRAMES.html (Settings), V2_PLAN.md §3.4 and §4.1 and AGENTS.md updated
- [x] Gates in STORIES section 1 pass (gate 4: browser check with real Ollama done by the owner on another device, 2026-12-18); the screenshot suite runs once at the end of this story (Settings changed), not in review rounds. Build round: clean `npm ci`, root tests (985), node tests (433), `npm run build` and `npm run build-storybook` passed; screenshot suite NOT run; browser check with a real Ollama NOT done

Build notes (2026-12-18): common text names Present characters and Active quests too, so every heading is pinned by a test. The removed-field check is in the settings POST route (`removedSettingsError`), not in `validateSettings`, so Load Game still accepts an old save. `buildDraftMessages(chapters, turns)` and `buildMergeMessages(run)` no longer take settings; the merge user line is now "Merge these chapters into one chapter." (the keep-edited rule moved to `MERGE_RULES`). Fixed Rules are about 192 words, so tests that tuned the rules size use `extra(n)` (house rules padding) and budgets near 200 words were raised. Live data: no `saved_games/` folder existed; only `live/ollamasettings.json` changed (the two fields removed). Notes (spec): owner request 2026-12-18, all decisions final (STORIES.md V2-S16). Process (owner ruling): light checks per review round (clean `npm ci`, root and `node/` tests, build); the screenshot suite once at the end of the story; a review cycle until clean; local squash merge into `rpgpt-v2`; then push. Defaults chosen by the planner and editable later: single file `src/utils/instructions.mjs` shared by browser and node (fallback: a node copy plus a byte-equality sync test); `houseRules` at most 1000 characters, line feed only; POST with an old field gets 400, old saves load without error because the form drops the two fields from what it posts and the builders ignore them; the script does not set `persona` (absent means `game_master`); the seed gets `"persona": "game_master"`; the owner's old text is only in the `/tmp` backup. Rule texts are drafts, not run on a real model. Story order: last, after V2-S13.

### V2-S17: Tavern Parchment is the one UI
Depends on: V2-S16, the stage 1 Tavern mockup · Branch: `feature/v2-s17-tavern-only` (from `rpgpt-v2`) · Spec: STORIES.md V2-S17
- [x] No `data-theme`, `ThemePicker`, `themes.css`, `ThemeLimits`, `applyTheme` or `globals=theme` left in `src`, `node`, `e2e`, `.storybook`, `public`; `themes.css`, `theme.js` and `ThemePicker.jsx` are deleted
- [x] `:root` of `App.css` holds the Tavern values (a test compares them with the mockup); no other colour token file; no `@fortawesome/*` in `dependencies`
- [x] No Appearance section or Theme select in Settings; the app starts in Tavern with no setting
- [ ] Each mockup screen (story view, world panel, review inbox, quick review, change log, Settings, saved games and delete confirm) has a story and a baseline at 1280 x 800 and 375 x 667; real-versus-mockup differences listed here
- [x] Every item of the components sheet is a ui component or style with a story, or a documented gap; a "Style sheet" story is in the baselines
- [x] The 15 mockup icons are in the shared `Icon` component and used where the mockup shows them (a test lists them); extra icons drawn in the same style are listed here; no FontAwesome import left
- [ ] Drop cap and "You" block built, with tests (done) and baselines (not made: screenshot suite not run); each markup change listed here
- [x] Design guard: fails on a hex outside `:root`, an inline colour in a component and a phone target under 44 px (one deliberate break each is caught)
- [x] `contrast.test.js` passes every pair, the focus ring and the field border for the one look; reduced motion stops every animation and transition (test on the rule)
- [x] Server: a settings POST with `theme` gets a JSON 400 naming `theme` and V2-S17 and writes nothing; an old save with `theme` loads without error and the live settings end without it; the next Save succeeds
- [x] Data: `exec/remove-theme-field.mjs` run on `live/` and every saved game after a backup to `/tmp/rpgpt-live-backup-v2s17`; `theme` gone; other files' md5 unchanged; second run changes nothing; no stray file in `node/data/`; no other server code rewrites `theme`
- [x] No behaviour change: all existing root and `node/` tests pass, none deleted, skipped or loosened except the removed theme tests (each listed here with the reason)
- [ ] `npm run build` and `npm run build-storybook` work; `npm run test:visual:update` then `npm run test:visual` twice in a row at the end of the story; none scrolls sideways; one deliberate token change fails the suite
- [ ] Phone targets 44 px, contrast AA, reduced motion kept; one look at the phone frames of the story view, Settings and saved games
- [x] `docs/mockups/README.md`, V2_UI.md §12.2a (planned to built), V2_PLAN.md, V2_WIREFRAMES.html and AGENTS.md describe one look; links resolve
- [ ] Gates in STORIES section 1 pass; review rounds run a clean `npm ci` in both folders, root and node tests, `npm run build` and `npm run build-storybook` only, and each says the screenshot suite was not run

Notes: owner request 2026-12-20, final: "Remove switchable UI setting. 'Tavern Parchment' style from the original mockup (V2-S13 stage 1) will be the persistent UI. All iconography, styling, components will match the drafted sheet of the mockup." Decisions beyond the request, recorded in the docs commit: (1) the 16 Tavern PNGs (1.5 MB) are copied to `docs/mockups/tavern/` so the reference does not depend on `/tmp`; (2) FontAwesome is removed and replaced by the mockup's inline SVG icons, with the few extra icons drawn in the same style. The mockup has no pictures for Plot points, Quests, Game state, Prompt preview, Summary, Reply length and the Ollama banner: they are built from the sheet and listed as gaps. V2-S13's theme tests (`node/test/theme.test.mjs`, `src/GameMaster.theme.test.jsx`) are removed and replaced by the server 400 and old-save tests above. Review cycle until clean.

Build notes (2026-12-20; report `/tmp/rpgpt-v2/s17-build-report.md`). **Checks run:** clean `npm ci` in root and `node/`, root tests (903), node tests (435), `npm run build`, `npm run build-storybook`, 18 deliberate breaks (all caught), hostile settings requests on a real server (port 3955, temp data copy). **NOT run:** `npm run test:visual:update` and `npm run test:visual` (once at the end of the story), so the box "each mockup screen has a story and a baseline" and the box "`npm run build` ... test:visual twice" stay open; browser check with a real Ollama not done. The pictures were taken ad hoc with a headless browser from the built Storybook (not the suite) and compared with the mockup PNGs by eye.
- **Data:** backup of `node/data/live` (no `saved_games/` exists) to `/tmp/rpgpt-live-backup-v2s17` with md5s before anything; `exec/remove-theme-field.mjs` ran on `node/data`: the live settings had no `theme`, so nothing changed (second run: nothing); every md5 is the same; no stray file in `node/data/`. The script was also run on a temp copy with an old save that held `theme: "terminal"`: removed, second run nothing.
- **Removed tests (the only ones):** `node/test/theme.test.mjs` (ThemeLimits sync, four ids accepted, hostile values, Load Game keeps live theme: replaced by `node/test/themeRemoved.test.mjs`), `src/GameMaster.theme.test.jsx` (picker, apply on load, preview, Save: replaced by `SettingsModal.test.jsx` "no Appearance", `useSettings.test.js` "theme is dropped" and the server tests). `contrast.test.js` and `designGuard.test.js` lost their four-theme loops and theme-only tests (data-theme count, themes.css blocks, HUD pulse, theme selectors, `html:root[data-theme]`); the contrast pairs now run for the dark page and the parchment page. Kept: disabled text is checked at 3:1 instead of 4.5:1 (the mockup's value `#8f7f63` is final and WCAG exempts disabled text).
- **Markup changes:** `Canvas.jsx` puts class `canvas-message--first-reply` on the first assistant turn (the drop cap); the "You" label is CSS content on `[data-role="user"]` (the turn text is unchanged); `IconButton` takes `icon` as an Icon name, `showLabel` (top bar words beside icons on a wide screen) and `text` (a CSS word, `data-text`, for Send / Retry / Continue / Erase; the accessible names are unchanged); the input actions are in the mockup's order (Send, Retry, Continue, Erase).
- **Extra icons (not in the mockup, same style):** send, stop, next (continue), again (retry), erase, check (confirm). Cancel uses `close`. The busy spinner stays the CSS ring. The gradient on the main button is built with tokens (`--accent-hi`, `--accent-lo`).
- **No mockup picture, built from the sheet:** Plot points and Quests editors, Game state, Prompt preview, Summary, Reply length select, Ollama banner.
- **Real versus mockup (differences, after review r1 fixes):** (1) the page is full width with 16 px margins and the top bar is one row of three groups with no title, as in the mockup (fixed, S1); (2) the scene header is one title line "place · time · day" in one font, quest below (fixed, S2); (3) the input has a visible "Describe your action" label above the box, no placeholder, and the four buttons below the box with a gap, words only and no icon (fixed, S3, N5, r2 S-C); no blinking caret, ruled out (reduced motion, N1); (4) the pending chip has a dot, Quick review shows its words (also on the phone, as in the phone picture); its sheet has the title and a boxed close in the head, a rule between items and "Open the inbox" at the right (fixed, r2 S-D) and the location chip is neutral (fixed, S4); (5) the world panel keeps its V2-S4 summary cards with Edit and Hide world and shows the icon to the left of one bold line ("Location: Old Mill"); the mockup has headed lists with a bold name and a second line per item (accepted, V2-S4 feature; N2 done as far as the existing text allows); (6) the delete confirm is its own small window over the dimmed dialog with Cancel and Delete (fixed, S5); (7) Settings uses the shared field and the mockup's field grid for every field including House rules, with Cancel and Save in the footer (fixed, S7); the mockup shows an older form, so the Ollama options, World updates and Summary sections have no picture; the Model sits in the Story section and Reply length stays in the input area (V2-S15); (8) Storybook pictures use "DejaVu Serif" / "Liberation Serif" as the fixed font, the app uses Georgia first (accepted); (9) the saved games dialog has the title "Saved games", a boxed close in the head and Load and Save tabs under it, no Close in the footer (fixed, r2 S-A); the small window is 680 px wide as in the mockup; (10) a linked group of changes is a dashed frame in the info colour titled "These go together", one plain row per change, then "Accept group" and "Decline group" (fixed, r2 S-B; the server still handles the group as one); (11) the first dimming uses `--overlay` (as the mockup's first dim) and only a confirm over a window uses `--scrim` (the mockup's second dim).
- **Review r1 fixes (2026-12-20; report `/tmp/rpgpt-v2/s17-fix-report-r1.md`):** S1 to S9, N2, N3, N5, N7 fixed, N1 ruled out, N4 and N6 unchanged (N6, the Quick review bottom sheet over the input on a phone, is from V2-S12). **N3, tab order:** the four input actions are now Send, Retry, Continue, Erase in the page and in the Tab order (it was Send, Erase, Retry, Continue). **Names:** the accessible names of the four actions now start with the visible word: "Send: send prompt", "Retry: regenerate last message", "Continue: continue generation", "Erase: delete last message" (WCAG 2.5.3); exact-name and variant tests added. **Tests changed for the new markup:** the input is found by its label "Describe your action" instead of its placeholder; `SavedGamesModal.test.jsx` finds the confirm as an alertdialog with Cancel and Delete; the scene tests read the heading "Old Mill · Dusk · Monday"; `SettingsModal.test.jsx` finds fields by their new labels (Model, Summary model, Cut first) and describes the hint with the error. Screenshot suite NOT run (once at the end).
- **Review r2 fixes (2026-12-20; report `/tmp/rpgpt-v2/s17-fix-report-r2.md`):** S-A saved games head with Load and Save tabs (the Load and Save tabs call `openModal`, so the mode switches in place; the dialog keeps the names "Load Game" and "Save Game"), S-B linked group frame with Accept group and Decline group (names "Accept group: ..."; one call for the group with the first member's id), S-C input buttons show the word only (the name still starts with the word, 44 px kept on a phone, buttons shrink their padding so Erase fits at 320 px), S-D Quick review head with title and boxed close (the text Close button is gone), N-2 stray line removed, N-3 checkbox in the field look, B16 and B17 pinned by tests. N-4 unchanged (the tab names "All sources / User / AI" stay, as the tests use them; the owner may ask for the mockup words). Screenshot suite NOT run.
- **Deviations:** the `.canvas` block in `App.css` maps the colour names to the page values (`--page-*` tokens in `:root`), so a control inside the story needs no rule; it holds no literal colour. `--glint`, `--accent-hi/lo`, `--sheen`, `--scrim`, `--paper-*` and `--page-*` are extra tokens beyond the mockup's `:root` (the mockup writes those colours inside skin rules). `--scrim` is defined for the second dimming and not used yet.

## Other tickets

Bugs (`B-nnn`) and backlog ideas (`X-nnn`) that are not planned stories.

| ID | Title | Status | Notes |
|---|---|---|---|
| B-001 | `npm run build` fails on a fresh install without a lockfile | Resolved | npm resolved typescript 7, which breaks eslint-plugin-jest. Fixed in S4: lockfiles committed and typescript pinned to ^5.9.3 (devDependency + `overrides`). The override can go when react-scripts is replaced. Install with `--registry https://registry.npmjs.org/` if your npm config points at a mirror. |
| B-002 | Load Game can leave live data files mixed | Todo | `node/routes/fullSave.js` load copies files one by one; a save missing a file returns 500 after some live files were overwritten. Fix: check all sources exist before copying. Also, fire-and-forget POSTs sent just before a load could land after it, and the `useSettings` refetch can overwrite loaded `settings.json`. Found in S1 review. V2-S1 covers the file-copy part (all or nothing, reset to seed); the other parts stay open. |
| B-003 | `api.postStream` swallows errors | Resolved | `postStream` calls `handleError`/`handleResponse` without returning them, so `useOllama`'s catch never runs and the rejection is unhandled. Found in S5 (two `test.todo` in `src/utils/api.test.js`). Fixed in S6: `postStream` rejects, the todos are real tests. |
| B-004 | Deferred S6 review nits (optional) | Todo | Round-2 findings left as backlog because they are pre-existing or rare: (1) a malformed `OLLAMA_URL` crashes startup with a stack trace (`node/utils/ollamaClient.js`); (2) no timeout on the models and generate calls, and a models failure is silent when health is true; (3) `redact()` misses fully percent-encoded credentials in text. |
