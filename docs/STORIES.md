# RP-GPT: Stories

Each story is one working change delivered as a vertical slice: code and the tests that prove it. Status lives in [TICKETS.md](TICKETS.md). Rules for writing stories are in [ai/storying.md](ai/storying.md).

## 1. Pipeline, branching and gates

Housekeeping stories S1 to S7 (all done) were built in this order: **S1 → S4 → S3 → S5 → S2 → S6 → S7**. S1 is the most visible bug. S4 and S3 clean up the repo before tests. S5 gives a safety net before the larger S2 and S6 changes.

**One story in flight at a time.**

**Version 2.** The V2 stories (§3) have ids `V2-Sn`. Their order is **V2-S1 → V2-S3 → V2-S4 → V2-S2a → V2-S2b → V2-S5 → V2-S6 → V2-S7 → V2-S8 → V2-S9 → V2-S10 → V2-S11 → V2-S12 → V2-S14 → V2-S15 → V2-S13 → V2-S16 → V2-S17**. V2-S10 is **deferred** (optional; it needs a real embedding model to test), and V2-S11 to V2-S15 do not depend on it. V2-S13 (themes) was the last story by owner ruling (UI polish comes last); V2-S16 (owner request, 2026-12-18) comes after it, because it changes the Settings form once more and the screenshot suite then runs once at its end. They branch from the epic branch `rpgpt-v2` as `feature/v2-sNN-short-name` (for example `feature/v2-s02a-turn-ids`), merge back into `rpgpt-v2` (squash), and never touch `main` before release. The design is in [V2_PLAN.md](V2_PLAN.md).

**Branching (S1 to S7).** Each story worked on `feature/sNN-short-name`, branched from `main`, and merged by squash.

**Gates before a story merges:**
1. `CI=true npm test` at the repo root passes. S1 adds the first root test. If a story runs before any root test exists, Jest exits 1 with "No tests found"; use `CI=true npm test -- --passWithNoTests` then.
2. `npm run build` at the repo root succeeds.
3. `npm test` in `node/` passes too.
4. Where the story touches the UI: manual check of its acceptance items in the browser with Ollama running.
5. V2 stories also: AGENTS.md, the Architecture sections of AGENTS.md and both `constants.js` files are updated when paths, routes or file formats change. A story that changes a file format also rewrites the existing `live/` and `saved_games/` data once, done by the worker as part of the story, after copying the originals to `/tmp` as a backup (never into `node/data/`): no migration code in the server and no stray files in `node/data/`.
6. Visual tests: V2-S11 added them; V2-S12 and V2-S13 update them. V2-S14 and V2-S15 do not run them, and V2-S16 and V2-S17 run them once, at the end of the story, not in review rounds (owner ruling 2026-12-18: the screenshot suite runs only in a story whose work is screenshots, and their tickets say it was not run). For a story that touches the UI, `npm run test:visual` passes against the baselines made by `npm run test:visual:update` on the same machine. The baseline folder (`e2e/__screenshots__/`, about 6 MB) is over the 3 MB limit, so it is git-ignored, not committed (decision recorded in V2-S11's ticket). Stories V2-S1 to V2-S10 had no visual gate.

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

## 3. Version 2 stories

Design and decisions: [V2_PLAN.md](V2_PLAN.md) (section numbers below point there). Gates are those in §1, plus item 5 (and item 6 for V2-S11, V2-S12 and V2-S13; V2-S14 and V2-S15 skip the screenshot suite; V2-S16 runs it once at the end). Sizes: M about a day, L several days. Functionality comes first and UI/UX polish last (owner ruling, 2026-12-16). The screens of V2-S3 to V2-S9 are plain, working, accessible-enough screens built in the existing modal system (`useSmallModal`, `useLargeModal`): they do what [V2_UI.md](V2_UI.md) (a draft design) says each screen must do, with no styling polish and no Storybook or Playwright dependency. V2-S11 designs and polishes the UI of everything built. Unless a story says otherwise, new backend files get a seed in `node/data/seed/` and an entry in the full-save file list.

### V2-S1: Foundations
**Problem:** Hooks edit plot points and quests by array index. A failed write can leave a half-written file. Resource routes accept any body. `activeStream` in `node/routes/ollama.js` is one global, so Stop can end the wrong stream. Load Game copies files one by one, fails on a save that lacks a file, and can leave the live files mixed (B-002). The transcript is saved only on demand. The prompt is written to the console.

**Scope:** Ids on plot points and quests; hooks edit by id. `writeFile` writes a temp file and renames. Resource routes validate the body (array or object, size) and answer a JSON 400. Stop uses a per-request id. Load Game copies into a temp folder, checks, then renames (all or nothing); a file missing from a save resets the live file to its seed (V2_PLAN §7). The transcript autosaves after each finished generation. Remove the prompt `console.log`. The existing data is given ids once by the worker.

**Acceptance:**
- [ ] Plot point and quest hooks edit by id, not index
- [ ] A failed write leaves the old file intact (injected-failure test)
- [ ] Invalid bodies get a JSON 400 and the file is unchanged
- [ ] With two streams running, Stop ends only its own
- [ ] A load that fails part way leaves all live files unchanged (closes B-002 for the file copy)
- [ ] A save that lacks a file loads, and that live file comes from the seed
- [ ] The transcript survives a refresh after a generation ends
- [ ] The app starts on the rewritten existing data
- [ ] Gates in §1 pass

### V2-S3: Typed plot points
**Problem:** Plot points are free text with trigger words, so the AI and the owner cannot tell a character from a place or a past event.

**Scope:** V2_PLAN §3.1: types Character, Location and Story Byte with their fields and limits, `rev`, `locked`, `archived`. Editor forms and filters in `PlotPointsModal`. Trigger lists are removed from the UI. Every old plot point becomes a Story Byte, and its old trigger words are kept on it as the optional `legacyKeywords` list (editable; data rewritten once by the worker). Aliases exist on Characters and Locations only; old triggers do not become aliases. Pinned is set by hand, at most 3 Characters (the UI refuses a 4th; the shared validator rejects it; the validator lives in `node/utils/` and is reused by V2-S6 and V2-S7). The old matcher stays until V2-S5 and reads `legacyKeywords`. From V2-S5 on `legacyKeywords` are not matched; they stay visible so the owner can copy them into a Character or Location's aliases.

**Acceptance:**
- [ ] The owner can add, edit and archive a Character, a Location and a Story Byte with the listed fields
- [ ] Aliases and the other lists are editable; the backend rejects values over the limits
- [ ] Old plot points show as Story Bytes with their old triggers in `legacyKeywords`, none lost and all editable; old saves load
- [ ] Between this story and V2-S5 the old matcher still finds a Story Byte by its `legacyKeywords`
- [ ] A pinned Character is marked in the list; pinning a 4th is refused by the UI and rejected by the backend
- [ ] The editors and the pinned and alias fields do what [V2_UI.md](V2_UI.md) describes, as plain screens in the existing modal system (no styling polish, no Storybook or Playwright)
- [ ] Gates in §1 pass

**Depends on:** V2-S1.

### V2-S4: Game state, location, quests
**Problem:** Game state has only time and a date line. The scene has no location or characters, and quests have no real states.

**Scope:** V2_PLAN §3.2 and §3.3: game state with Time of Day, Day, Year, `currentLocationId`, `presentCharacterIds` and `revision`; editor pickers; a chip beside the input showing the location and time. Quests get states and objective states. The renames (`dayAndDate` to `day`, quest `status` to `state`, objectives to `{ id, text, state }`) and the data rewrite are done here. Archiving the current location or a present character clears the pointer in the same write.

**Acceptance:**
- [ ] Time, day, year, location and present characters edit and persist, and Load Game refreshes them
- [ ] A pointer to an archived or missing item is rejected
- [ ] A write with an old `revision` gets 409 and the UI refetches
- [ ] Quests support Inactive, Active, Completed and Failed; objectives pending, done and failed
- [ ] Archiving the current location asks first and clears the pointer
- [ ] The location and time chip shows the current values
- [ ] The game state editor, the location and time chip and the world panel do what [V2_UI.md](V2_UI.md) describes, as plain screens in the existing modal system (no styling polish, no Storybook or Playwright)
- [ ] Gates in §1 pass

**Depends on:** V2-S3.

### V2-S2a: Turn ids and roles
**Problem:** Messages are plain strings found by array index, so summaries, undo and retry break when turns are erased or edited.

**Scope:** V2_PLAN §2: a turn is `{ id, role, text, createdAt, updatedAt }` (`updatedAt` changes when the text is edited; conversion uses one single time for every converted turn (`createdAt`, `updatedAt`) and chapter (`updatedAt`); the mark uses strictly newer); `progress.json` becomes `{ schemaVersion: 2, turns }`. Edit, erase and retry work by id (`Canvas`, `UserInput`, `GameMaster`). Retry makes a new turn id. Summary chapters switch from `lastIndex` to `{ id, fromTurnId, toTurnId, text, updatedAt }` (old chapters converted once; V2-S9 adds `source` and `edited`). Editing the text of a turn marks a chapter that covers it "edited after summary": the mark is derived (a covered turn's `updatedAt` is newer than the chapter's) and is separate from the chapter's `edited` flag. Existing `progress.json` and saves are rewritten once by the worker. The prompt content and the model call do not change.

**Acceptance:**
- [ ] Every turn has an id and a role; they survive save, load, retry and erase
- [ ] Retry and erase act on the right turn after earlier turns were erased
- [ ] Old saves open after the rewrite, and their summaries still cover the same turns
- [ ] Editing a turn inside a chapter's range marks that chapter "edited after summary" and changes nothing else
- [ ] Editing a turn changes its `updatedAt`
- [ ] Moving a chapter's `toTurnId` does not change the chapter's `updatedAt`
- [ ] Conversion uses one time for all converted turns and chapters, and a converted save shows no chapter as "edited after summary"
- [ ] Gates in §1 pass

**Depends on:** V2-S1.

### V2-S2b: Chat API
**Problem:** Story generation sends one prompt string to `/api/generate`, so the model cannot tell rules from story.

**Scope:** V2_PLAN §2: `POST /api/ollama/chat-stream` with roles, `think: false`, the `done: true` failure rule, the Continue rule, and the `replyLength` setting with its validation (until V2-S8 adds the Settings form, the owner sets it in the settings file). The prompt content is the old builder's output, split into one `system` message and the turns. The summary modal keeps using the old `generate-stream` route (V2-S9 removes it). Measure whether Ollama reuses its cache when only the end changes, and note the result in the ticket.

**Acceptance:**
- [ ] Generation uses the chat route with roles; streaming and Stop work
- [ ] A stream that ends without `done: true` counts as failed
- [ ] Continue sends a hidden user line that is not stored as a turn
- [ ] With `short`, the rule text is in the system message
- [ ] Tests cover the stream reader, message order and Continue
- [ ] The cache-reuse measurement is noted in the ticket
- [ ] Gates in §1 pass

**Depends on:** V2-S2a.

### V2-S5: Context builder and prompt preview
**Problem:** The trigger matcher puts plot points in the prompt by substring, with no notion of scene or budget.

**Scope:** V2_PLAN §4: the layers, the allocator, the settings (`contextBudgetWords`, `minRecentTurns`, `mentionTurns`, `cutOrder`) with their validation, pinned cards, and a prompt preview panel. Measure cache reuse after a scene change and note it in the ticket. `getTriggeredPlotPoints` is removed. The preview data is a plain structure that tests read.

**Acceptance:**
- [ ] The prompt sections appear in the order of the table in V2_PLAN §4
- [ ] Scene holds time, day, year, the location card, present characters and active quests
- [ ] Only whole words match; `Mira` does not match `Miranda`; `Mira's` matches `Mira`; a name with fewer than 3 letters or digits is skipped; a capitalised name is case-sensitive and a lowercase-start name is not
- [ ] Mentions scan the last `mentionTurns` turns plus the player's input, match Names and Aliases of non-archived Characters and Locations, skip anything already in Scene, and show at most about 5 cards, most recent first, each labelled "background, not in the scene"
- [ ] A pinned Character (at most 3) is always shown first, does not count toward the ~5 cap, is not repeated when already in Scene, and is cut together with the Mentions layer
- [ ] Memory picks Story Bytes linked to the current location or to characters present or mentioned, then the newest; hand-made bytes are always eligible; bytes inside a summarised range are skipped
- [ ] Under pressure a Character card loses fields in the plan's order (Appearance, Skills, Age, Personality Traits, Goal; Description last)
- [ ] Scene caps hold: at most 6 present characters and 5 active quests shown
- [ ] `contextBudgetWords` defaults to about 55% of `num_ctx` at roughly 0.7 words per token
- [ ] `legacyKeywords` are no longer matched but still shown on the Story Byte
- [ ] Over budget: cuts follow Memory, Summary, Mentions, then the oldest recent turns; Rules, Scene and the player's input are never cut; the last `minRecentTurns` stay whole
- [ ] If the never-cut parts alone exceed the budget, sending is refused with a message
- [ ] The preview shows what was included and why, what was cut, and estimated tokens against `num_ctx`
- [ ] Unit tests cover each layer and the allocator
- [ ] The cache-reuse measurement is noted in the ticket
- [ ] The prompt preview does what [V2_UI.md](V2_UI.md) describes, including the refused-send notice, as a plain screen in the existing modal system (no styling polish, no Storybook or Playwright)
- [ ] Gates in §1 pass

**Depends on:** V2-S2b, V2-S3, V2-S4.

### V2-S6: Change log and undo
**Problem:** Edits to plot points, game state and quests cannot be undone, and there is no record of who changed what.

**Scope:** V2_PLAN §5 (writes, guarantee, log, undo): `POST /api/changes`, generic over a whitelist of files (plot points, game state, quests; V2-S9 adds `summary`); changes may carry a `groupId`, and a group is all or nothing; `changelog.json`; a Changes panel (newest first, filter by source and file) with Undo; undo of a single entry or of a turn's changes (undo of one member of a group reverts the whole group; entries carry `groupId`); an entry whose turn was erased shows "turn removed"; the log is capped at 1000 entries or 2 MB. The per-resource POST routes for the three files are replaced; reads stay. Quests have no `archived` field, so a quest delete is a `delete` op that undo restores, and undoing a quest create removes the quest.

**Acceptance:**
- [ ] Every edit writes a log entry with `before`
- [ ] Undo restores the exact values; if the target changed since, the UI asks first
- [ ] Only the newest applied entry of a target can be undone alone
- [ ] Undo of one member of a group reverts the whole group; log entries carry the `groupId`
- [ ] The `/api/changes` validator rejects a 4th pinned Character
- [ ] Undoing a create archives the item and clears links to it in the same write
- [ ] A write that fails part way leaves all files unchanged (injected-failure test)
- [ ] Two writes at once do not interleave (test)
- [ ] A stale `baseRev` on an ungrouped change gets 409 for that change only
- [ ] A batch with a `groupId` is all or nothing: one stale member gives 409 for the whole group and nothing is written (test)
- [ ] The log survives save, load and restart, and is capped at 1000 entries or 2 MB
- [ ] An entry whose turn was erased shows "turn removed"
- [ ] The Changes panel does what [V2_UI.md](V2_UI.md) describes, as a plain screen in the existing modal system (no styling polish, no Storybook or Playwright)
- [ ] Gates in §1 pass

**Depends on:** V2-S2a, V2-S3, V2-S4.

### V2-S7: Proposal engine and scoring kit
**Problem:** The AI cannot yet propose changes to the world.

**Scope:** V2_PLAN §5 backend: `POST /api/world/extract` (structured output, no UI), the validator, batch-local ids, `proposals.json`, the settings `worldModel`, `summaryModel` and `worldUpdates` (fields and validation; the Settings form is in V2-S8), and the extraction prompt builder (compact: only Scene and mentioned cards; same `num_ctx` as the story call). The scoring kit: about 10 synthetic sample turns, each with a world snapshot, the turn text and the expected changes, and `node/scripts/score-model.mjs <model>`, which prints valid-JSON rate, precision and recall on structured fields, drop rate and latency to stdout. No model list in code; nothing is written to `node/data`. The call fails with a clear message when Ollama is too old for `format`. Routes: `POST /api/world/extract`, `POST /api/world/cancel`, `GET /api/proposals`, `POST /api/proposals/status` and `POST /api/proposals/remove` (V2-S8 calls them); `POST /api/proposals/accept` takes one proposal or its whole linked group and writes it through the change engine. The extract body may carry `turnIds` (the story's current turn ids, oldest first, at most 1000), which the 5-turn "declined" rule uses instead of `progress.json`. The AI's game state and quest changes become one proposal per change (time, location, each entrance or exit, each quest state, objective and objective state); only a create and what points at it are linked. A world run is stopped after 3 minutes (502 `timeout`), and a cancel stops it even before Ollama has answered.

**Acceptance:**
- [ ] One backend test per validation rule (unknown id, delete, locked item, limits, duplicate create becomes update, no backwards quest state, no-op, linked group, 8 ops and 3 creates per turn, list fields appended not replaced, dropped ops listed)
- [ ] The three world settings are stored and validated
- [ ] The extraction `update` validator rejects a 4th pinned Character
- [ ] Extraction writes nothing
- [ ] Invalid JSON is retried once, then reported as a failure
- [ ] A Stop on the story stream does not abort extraction, and a new story message can cancel it
- [ ] The scoring kit runs against a stub client in tests, and by hand on the story model plus one other, with the results noted in the ticket
- [ ] Gates in §1 pass

**Depends on:** V2-S5, V2-S6.

### V2-S8: Review screen
**Problem:** The owner has no way to see, accept or decline what the AI proposes.

**Scope:** V2_PLAN §1 (decisions 1 and 3) and §5: run extraction by the `worldUpdates` setting; a proposal list under the AI turn showing before and after, Accept and Decline per change, Accept all; linked groups act together; "Update world" button; the "skipped, Update world" chip; the failure chip with Retry; a "N pending changes" counter; declined changes are not proposed again for 5 turns; an "AI" badge on AI-created items; Load Game drops proposals of the old game and cancels runs. The Settings form for `replyLength`, `contextBudgetWords`, `minRecentTurns`, `mentionTurns`, `cutOrder`, `worldUpdates`, `worldModel` and `summaryModel`, with a warning when `worldModel` differs from the story model. A stale proposal (409 on Accept, status `stale`) is marked "out of date" and offered for Decline; it is not counted in "N pending changes" and not in Accept all, and Decline keeps it as declined for 5 turns like any decline. A linked group with one stale member goes out of date as a whole. Retry or erase of a turn discards its proposals and offers undo of its applied changes.

**Acceptance:**
- [ ] Nothing is written before a change is accepted
- [ ] Accepted changes appear in the editors, the next prompt and the change log without a reload
- [ ] The AI can propose a location change and characters entering or leaving, one at a time; each is accepted or declined on its own through `POST /api/proposals/accept`, and accepting one never makes another out of date. The card shows the proposal's `kinds`; the client sends `turnIds` with every extract
- [ ] A linked group (create a location and move there) is accepted or declined as one
- [ ] `off` makes no extra call; `manual` runs only on the button; `review` runs after each reply
- [ ] Sending a message cancels a running update and shows the chip; a failure never blocks the next message
- [ ] Accept all applies every pending change that is not out of date
- [ ] AI-created items show an "AI" badge
- [ ] A declined change is not proposed again for 5 turns (stub test)
- [ ] A failed run shows a chip with Retry
- [ ] A 409 on Accept marks the proposal "out of date" and offers Decline; a linked group with one stale member goes out of date as a whole and writes nothing
- [ ] Load Game drops proposals and cancels runs; a late result from a cancelled run is dropped, and Accept checks that the turn id exists
- [ ] Retry or erase of a turn discards its pending proposals and offers undo of its applied changes
- [ ] A stale proposal is not counted in "N pending changes" and not in Accept all; Decline keeps it as declined for 5 turns, like any decline
- [ ] Settings has a form for `replyLength`, the context settings and the world settings, and a warning when `worldModel` differs from the story model
- [ ] A root test with a stub client covers the flow
- [ ] The review inbox, proposal cards, state chips, pending chip and Settings form do what [V2_UI.md](V2_UI.md) describes, as plain screens in the existing modal system (no styling polish, no Storybook or Playwright)
- [ ] Gates in §1 pass

**Depends on:** V2-S7.

### V2-S9: Auto summary
**Problem:** When the recent story outgrows its share, old turns are dropped from the prompt and the story forgets them.

**Scope:** V2_PLAN §6: chapters `{ id, fromTurnId, toTurnId, text, updatedAt, source, edited }`; an automatic draft by `recentShare`; a "Summarize now" button; the draft as an editable proposal; chapter edits through the change log (`summary` joins the whitelist); merge of older chapters as an editable proposal; the pending-summary banner; the settings `recentShare` and `summaryShare` with their validation and their fields in the Settings form; the numbers in the plan (trigger, stop point, decline pause 5 turns, draft cap 1500 words, merge rules). The old Summarize modal becomes the editor. Load Game drops a running draft. The old `generate-stream` route is removed if nothing uses it.

**Acceptance:**
- [ ] A draft appears when the recent story passes `recentShare`, and covers only turns before the last `minRecentTurns`
- [ ] Accept writes a chapter and a log entry; decline writes nothing and starts no new draft for 5 turns
- [ ] The draft is editable before accept; an accepted chapter can be edited and the edit undone
- [ ] A draft never covers more than about 1500 words; a bigger gap gives several drafts
- [ ] A merge proposal appears when Summary passes `summaryShare`, covers the oldest run and keeps the newest 2 chapters apart; undo restores the originals
- [ ] Erase or retry into a chapter's range asks first and never deletes chapter text
- [ ] A draft stops at about half of `recentShare`, so the next turn does not trigger another
- [ ] The draft call runs on `summaryModel` and only when no world update is running
- [ ] A merge reads at most about 2000 words of input
- [ ] The Settings form has `recentShare` and `summaryShare`, validated
- [ ] The banner shows which turns are pending a summary
- [ ] `recentShare` and `summaryShare` are stored and validated
- [ ] The summary editor and the pending-summary banner do what [V2_UI.md](V2_UI.md) describes, as plain screens in the existing modal system (no styling polish, no Storybook or Playwright)
- [ ] Gates in §1 pass

**Depends on:** V2-S2a, V2-S5, V2-S6, V2-S7, V2-S8.

### V2-S10: Optional semantic memory search
**Status: deferred** (conductor decision, 2026-12-17). It is optional and needs a real embedding model to test, so it is not built. V2-S11 does not depend on it.

**Problem:** Memory picks Story Bytes by location, characters and recency, so a relevant old event can be missed.

**Scope:** Optional. An `embeddingModel` setting; embed Story Bytes on save; rank Memory by similarity to the player's input and the last turn; fall back to V2-S5 behaviour when no model is set. The embedder is injected so tests use a fake.

**Acceptance:**
- [ ] With a model set, Memory order changes by relevance (fake embedder in tests)
- [ ] With none set, behaviour equals V2-S5
- [ ] Gates in §1 pass

**Depends on:** V2-S5.

### V2-S11: UI/UX design and screenshot tooling
**Problem:** V2-S3 to V2-S10 build plain, working screens (world panel, review inbox, change log, prompt preview, new editors) with no styling polish, and nothing shows what a screen looks like in each state. The app has no responsive CSS, no component stories and no visual tests. Owner ruling (2026-12-16): functionality first, UI/UX last. This is the last story, so it designs and polishes the UI of everything that was built.

**Scope:** Design and polish the UI of everything built in V2-S1 to V2-S10, add Storybook stories and screenshot baselines for the existing and new screens, and revise the screens. Docs and tooling first, then the shared components, then the revision of each screen. No backend change, no new data files, no new runtime dependency.
- **Design:** [V2_UI.md](V2_UI.md) starts as the draft design written before the screens existed; V2-S11 refines it against the built screens and marks it final. It holds (surfaces and where they sit, how they use `useSmallModal` and `useLargeModal`, narrow-screen rules, keyboard and screen-reader basics, empty, loading and error states, a layout sketch). Earlier stories change it in their own PR only when a screen cannot work as drawn.
- **Storybook:** Create React App has no Storybook framework of its own, so use the webpack 5 React framework with the CRA preset, as dev dependencies at exact versions: `storybook@10.6.10`, `@storybook/react-webpack5@10.6.10`, `@storybook/preset-create-react-app@10.6.10` (the preset's peer range is `storybook ^10.6.10` and `react-scripts >=5`; Storybook 11 exists but the preset does not list it, so stay on 10 until it does). Config in `.storybook/` (`main.js`, `preview.js` importing `src/index.css` and `src/App.css`, and CSS that turns animations and transitions off and sets a fixed fallback font stack, so screenshots do not depend on the Google Fonts that `src/App.css` loads; `src/App.css` is rewritten in this story: tokens in `:root`, the 700 px rule and the screen styles; its two Google Fonts `@import` lines were left as they were). First step is a short spike: if the preset fails with React 19, drop it and use `@storybook/react-webpack5` alone, and record that in the ticket. Check the Node version Storybook requires and note it in AGENTS.md. Stories are `src/**/*.stories.jsx`; static data is in `src/stories/fixtures.js`; no story calls the backend.
- **Playwright:** `@playwright/test@1.65.2` and `http-server@14.1.1` as dev dependencies, Chromium only (`npx playwright install chromium` once; the browser is stored outside the repo). `playwright.config.js` at the root serves the static build as its `webServer` (`npm run build-storybook`, then `npm run serve-storybook`, which runs the pinned `http-server` from `node_modules` and never `npx`, so nothing is downloaded at run time; the dev server compiles lazily and would make about 100 first screenshots flaky), and sets `snapshotPathTemplate` (for example `{testDir}/__screenshots__/{arg}{ext}`, with the viewport in the name) so file names carry no platform suffix. The spec blocks every non-local request with `page.route`, so no font or other file comes from the network. One spec, `e2e/visual.spec.js` (outside `src/`, so Jest never sees it), reads Storybook's `/index.json`, opens each story at **desktop 1280 x 800** and **phone 375 x 667**, and calls `toHaveScreenshot()` with animations disabled. The spec is generic: a new story is covered with no new test code.
- **npm scripts:** `storybook` (dev, port 6006), `build-storybook`, `serve-storybook` (`http-server storybook-static`), `test:visual`, `test:visual:update` (`playwright test --update-snapshots`).
- **Baselines:** PNG files in `e2e/__screenshots__/` (one name per story and viewport, no platform suffix because of `snapshotPathTemplate`; the owner's Chromium is the reference). They would be committed while the folder stays under **3 MB**. It came to 6.1 MB, so it is **git-ignored, not committed**: `npm run test:visual:update` generates it on the machine that runs the tests, and the size and this decision are recorded in the ticket. A guard test (`e2e/baselines.spec.js`) fails if a baseline is missing or one flat colour. The baselines are the demo material. No Chromatic or other hosted or paid service.
- **Gate:** §1 gets a line: for a story that touches the UI, `npm run test:visual` passes, and baselines are regenerated with `npm run test:visual:update` on the same machine (they are not committed) and the changed screens are listed in the ticket.
- **Shared components** (presentational only: props in, callbacks out, no hooks that call the backend; data shapes follow V2_PLAN §3 and §5): `ProposalCard`, `PendingChip`, `ChangeLogRow`, `PinnedAliasFields`, `StateChip`, `ConfirmDialog` (a shared confirm, so large modals can reuse it; `SavedGamesModal` keeps its own until a story needs to change it) and a shared large-modal shell with `role="dialog"`, `aria-modal="true"`, a label, focus moved in on open and returned on close, and Tab kept inside. V2-S11 builds them and moves the plain screens of V2-S3 to V2-S9 and the existing large modals onto them (the screens' behaviour and tests stay the same).
- **Stories to write.** Every screen built in V2-S3 to V2-S10 gets its states too (world panel, review inbox, Changes panel, prompt preview, summary editor, the three editors, Settings form). Shared pieces: ProposalCard (pending, linked group, linked group out of date, out of date, declined, accepting, AI badge), PendingChip (0 hidden, 1, many), ChangeLogRow (applied by user, applied by AI, undone, undo newer first, grouped entry with one Undo for the whole group, turn removed), ConfirmDialog (confirm, busy), large-modal shell (open with focus inside), PinnedAliasFields (no aliases, aliases, pinned, pin limit reached 3 of 3, over-limit error), StateChip ("skipped, Update world", "updating world", "world update failed, Retry"). Existing screens, rendered with static props (phone baselines show the revised layout): story view (empty, one exchange, generating with Stop, error text in the story), Ollama banner (unreachable), saved-game browser (Load list, Save, empty, loading, list failed, delete confirm), Settings (filled, loading), Quests (empty, filled), Plot points (empty, filled), Summary (no chapters, chapters, generating).
- **Revise the screens:** review every screen built in V2-S3 to V2-S10 and the existing ones in a browser, fix layout, apply the 700 px rule, keyboard and screen-reader behaviour and the empty, loading and error states from V2_UI, and add a story and a baseline for each state. Restyling existing screens is in scope here.
- **Not in this story:** the V2 data and logic (no behaviour change), visual tests in CI hosting.

**Acceptance:**
- [ ] `npm run storybook` starts and `npm run build-storybook` succeeds
- [ ] Every state named in Scope has a story, at desktop and phone width
- [ ] `npm run test:visual` passes against the baselines made on the same machine (git-ignored, not committed), twice in a row, with the network off (external requests blocked)
- [ ] One deliberate change to a story makes `npm run test:visual` fail, and reverting it makes it pass (shown in the ticket)
- [ ] All existing root tests still pass (count at the end of V2-S10); Jest runs no story or Playwright file; `npm test` in `node/` passes
- [ ] `npm run build` still works
- [ ] `package.json` gains only `devDependencies` (exact versions as above) and scripts; `dependencies` is unchanged; no new data files
- [ ] [V2_UI.md](V2_UI.md) is no longer a draft: it covers every listed surface (world panel, review inbox, pending chip, change log and undo, prompt preview, Settings form, summary editor, the three editors), the modal fit, narrow screens, keyboard and screen readers, and empty, loading and error states, and matches the built screens
- [ ] Every screen built in V2-S3 to V2-S10 has been reviewed against the built app and revised for layout, the 700 px breakpoint, keyboard use, screen readers and empty, loading and error states
- [ ] The baseline folder size and the commit-or-ignore decision are recorded in the ticket
- [ ] AGENTS.md Commands lists the Storybook and visual-test commands
- [ ] Gates in §1 pass

**Depends on:** V2-S1, V2-S2a, V2-S2b, V2-S3, V2-S4, V2-S5, V2-S6, V2-S7, V2-S8, V2-S9 (all built stories; V2-S10 is deferred and not needed).

### V2-S12: UI/UX refresh and shared design system
**Problem:** V2-S11 made every screen consistent and tested, but the look is still a plain dark form UI. It does not feel like a game master's table: the scene, the quests and the characters have no visual weight, the review and change flows take several clicks, and each screen still has some styles of its own. The shared components of V2-S11 cover proposals, change rows, modals and list fields only; buttons, inputs, chips, cards, tabs, toasts and empty or error states are plain elements styled per screen in `src/App.css`.

**Scope:** Redesign the look and the main flows, and build one shared component library that every screen uses. Docs and wireframes come first (done with this story's planning: [V2_UI.md](V2_UI.md) section 12 and [V2_WIREFRAMES.html](V2_WIREFRAMES.html)), then tokens, then components, then each screen. No backend change, no new data files, no new runtime dependency, no change to what the data or the prompt contains.
- **Look:** a game-master feel. A scene header above the story shows the location and time as a title with a calm background tone, so the owner sees where the story is at a glance. Quests, characters and locations get one recognisable card each (name, type mark, state). The accent colour marks "your move". Atmosphere comes from tokens only (colour, surface depth, type, a small set of line icons drawn in SVG in the repo); no image files over 50 KB and no web fonts (system and serif fallbacks only, so screenshots stay stable and offline).
- **Flows:** fewer steps for the common jobs: Accept or Decline a proposal from the chip's popover without opening the inbox (the inbox stays for the full list); Edit from the world panel opens the Game state editor (built as such; editing one item from its card is not built, see V2_UI 12.6); the top bar groups into Story (Prompt, Changes), World (Plot points, Quests, Game state) and Game (Save, Load, Settings, Summary) so the 11 icons are no longer one row; one place for Undo. Every flow that exists keeps working, and nothing the AI proposes looks done before the owner accepts it.
- **Design tokens** (CSS variables in `:root`, listed in [V2_UI.md](V2_UI.md) section 12): colour (surface levels, text, accent, state colours for pending, accepted, declined, out of date, error), type scale, spacing scale, radius, elevation, motion (durations and easing) with a `prefers-reduced-motion` rule that turns movement off. Changing a token changes every screen; `src/utils/contrast.test.js` is extended to all new pairs.
- **Shared component library** in `src/components/ui/`, props in, callbacks out, no backend hooks: `Button` (primary, secondary, quiet, danger; icon-only), `IconButton`, `TextField`, `TextArea`, `Select`, `Checkbox`, `Chip` (state, filter, removable), `Card` (character, location, quest, story byte, generic), `Tabs`, `Modal` (large window and small dialog, built on `ModalShell` and `ConfirmDialog`), `Toast` (replaces direct `react-hot-toast` styling), `EmptyState`, `ErrorState` (with Retry), `LoadingState`, `ListRow` and `List`, `ReviewRow` (a proposal or a change-log entry), `Badge` (AI, locked, sample, group). Existing V2-S11 components are moved into this folder or rebuilt on it, keeping their tests.
- **Rule:** no screen declares its own colours, sizes or fonts. Screen CSS only lays out shared components with spacing tokens. A test (`src/utils/designGuard.test.js`) fails when `src/components/*.jsx` (outside `ui/`) uses a native `<button>`, `<input>`, `<select>` or `<textarea>`, or when `src/App.css` outside the token block holds a hex colour.
- **Keyboard and screen reader:** each shared component documents its keys and roles in V2_UI.md; Tabs use the arrow-key pattern with `role="tablist"`; Toasts use `role="status"` (errors `role="alert"`); focus ring, 44 px phone targets and "colour is never the only signal" stay.
- **Phone and desktop:** the 700 px rule stays; the top-bar groups become a bottom bar on the phone; modals are full screen on the phone.
- **Storybook and screenshots:** one story file per shared component with every state; every screen's stories and screenshots are updated for the new look at 1280 x 800 and 375 x 667; baselines stay git-ignored.
- **Not in this story:** new features, new data, dark/light theme switching (one dark theme only), animation beyond short transitions, themes chosen by the owner.

**Acceptance:**
- [ ] Every shared component listed in Scope exists in `src/components/ui/` with a story for each state, at desktop and phone width
- [ ] Every screen (story view, world panel, review inbox and pending chip, changes log, prompt preview, Settings, plot point, character and location editors, quests, game state, summary draft and merge, saved games dialog) uses the shared components; the design guard test passes (no native form controls outside `ui/`, no hex colours outside the token block)
- [ ] No one-off styles: a grep for the old per-screen colour and size rules finds none, and `src/App.css` holds layout and tokens only (no colour, background, font, border, shadow or outline declaration outside the token block; `designGuard.test.js` checks it)
- [ ] Tokens cover colour, type, spacing, radius, elevation and motion; the contrast test covers every text and background pair and the focus ring (AA)
- [ ] With `prefers-reduced-motion: reduce`, no transition or animation runs (test on the token rule and a screenshot run with reduced motion)
- [ ] Keyboard: every control is reachable and operable; Tabs, modals, popovers and toasts follow the rules in V2_UI.md (component tests)
- [ ] Flows: Accept and Decline work from the chip popover; the top bar groups work with keyboard and touch; Undo is reachable from one place (component tests)
- [ ] Phone (375 x 667) and desktop (1280 x 800) screenshots exist for every story (the story view also at 320 x 568) and none scrolls sideways
- [ ] `npm run test:visual` passes against baselines made on the same machine, twice in a row, and one deliberate token change fails it
- [ ] Every existing root and `node/` test still passes, and none was deleted, skipped or loosened (the diff of test files shows only additions and renamed selectors, listed in the ticket)
- [ ] `npm run build` and `npm run build-storybook` work; `package.json` `dependencies` is unchanged
- [ ] [V2_UI.md](V2_UI.md) section 12 matches the built components, and [V2_WIREFRAMES.html](V2_WIREFRAMES.html) is updated where the built screens differ
- [ ] Gates in §1 pass

**Depends on:** V2-S11 (and so every built story). V2-S10 is deferred and not needed.

### V2-S14: Player Character
**Problem:** The AI is not told which Character the owner plays. The seed rules say "avoid making decisions or taking actions on player character's behalf", but nothing names that character. Scene shows a Character only when it is in `presentCharacterIds`, so the owner's own character can be missing from the prompt, or can be one NPC card among others. The extraction call (V2-S7) may propose changes to the owner's character as it does for any NPC.

**Scope:** One Character can be marked as the Player Character. Optional: a game works with none. Data, validator, editor, prompt, preview and extraction; no new file and no data rewrite.
- **Data:** an optional boolean `isPlayer` on Characters only (V2_PLAN §3.1). Absent means false, so existing `plotpoints.json` files and saves stay valid as they are.
- **Validator** (`node/utils/plotPointValidator.js`, the one shared by the editor, `/api/changes`, Load Game and extraction `update`): `isPlayer` is allowed on a Character only; at most one non-archived Character has it; an archived Character may not have it; a sample Character may not have it (samples never reach a prompt); a Character with `isPlayer: true` must have `pinned: false`. The editor disables the Player Character checkbox on a sample Character. The pinned limit of 3 does not count the Player Character.
- **Editor** (Character form in the Plot points modal): a checkbox "Player Character (the one you play)". Turning it on for a Character while another holds it asks first ("Mira is the Player Character. Make Tomas the Player Character instead?"). The switch is one `/api/changes` request with one `groupId`: update the old Player Character (`isPlayer` cleared) and update the new one (`isPlayer` on, `pinned` off). The Changes log shows the group as one row and one Undo reverts both. Turning it off is a plain update. Archiving the Player Character clears the flag in the same change (as archiving already unpins). A Character list row and card show a "Player" badge (text, not colour alone). The Pinned checkbox is disabled on the Player Character with the text "Always in the prompt".
- **Undo:** an undo that would leave two Player Characters (for example undoing the archive of the old one after the flag moved) fails validation as a whole: nothing is written and the UI shows the server's message.
- **AI:** the AI never sets or clears the flag. The extraction schema has no `isPlayer`; the validator drops the field from any `create` or `update` that carries it, lists it as dropped, and judges the rest of the op as usual. An AI `pinned: true` on the Player Character is skipped the same way (the Player Character is never pinned); the rest of the op stands. There is no archive op, so the AI cannot archive the Player Character either.
- **Prompt** (V2_PLAN §4): the Player Character's full card is always in the Scene layer, after the location card and before the present Characters, labelled "Player character (the character the player controls)", whatever `presentCharacterIds` holds. It is shown once: when the Player Character is also in `presentCharacterIds` it appears under its own label only. It does not count toward the 6 present Characters and is never a Mention or a pinned card. Scene is never cut, so its words join the never-cut floor of the allocator; under space pressure the card loses fields in the usual order (Appearance, Skills, Age, Personality Traits, Goal; Description last), and it is compacted after the present Characters' cards. With no Player Character, the whole prompt is byte for byte what V2-S5 builds today for the same inputs.
- **Preview:** the Scene section lists the card with the reason "Player character".
- **Extraction prompt** (`node/utils/worldExtract.js`): when a Player Character is set, the compact prompt says who the player controls (name and id) and the card is among the Scene cards. With none set, the prompt is unchanged.
- **Load Game, Save, undo:** the flag lives in `plotpoints.json`, so full save, Load Game (validated, all or nothing) and undo carry it. An old save has no flag, so it has no Player Character.
- **Not in this story:** more than one Player Character, a separate player sheet, adding the Player Character to the present Characters automatically, changing Memory selection (Story Bytes linked to the Player Character are not picked for that reason), the point of view of the story (V2-S15).

**Acceptance:**
- [ ] The validator rejects two non-archived Player Characters, `isPlayer` on a Location or Story Byte, an archived or sample Character with the flag, a pinned Player Character and a non-boolean value; a body with no `isPlayer` anywhere is accepted unchanged
- [ ] The pinned limit counts 3 pinned Characters whether or not one of them is the Player Character
- [ ] Setting the flag on a second Character is one `/api/changes` group that clears the first and sets the second; a stale `baseRev` writes neither; one Undo restores both
- [ ] An undo that would create two Player Characters is refused with a message and writes nothing
- [ ] Archiving the Player Character clears the flag in the same change
- [ ] An extraction `create` or `update` with `isPlayer` has the field dropped and listed; the rest of the op is unchanged; no AI proposal can set or clear the flag
- [ ] The Scene layer holds the Player Character's full card with its label when it is not in `presentCharacterIds`, and once (under its own label) when it is
- [ ] The Player Character is not counted in the 6 present Characters, is never a Mention and is not repeated as a pinned card
- [ ] Under a small budget the card compacts in the plan's field order after the present Characters, Description last; the never-cut floor includes it and a budget it alone exceeds refuses the send with the usual message
- [ ] With no Player Character, the built messages equal the V2-S5 output for the same fixtures (a golden comparison)
- [ ] The prompt preview shows the card in Scene with the reason "Player character"
- [ ] The extraction prompt names the Player Character when set and is unchanged when not set
- [ ] Load Game of a save with and without the flag shows the right state; an old save has none
- [ ] Editor tests: the checkbox, the switch confirm, the disabled Pinned checkbox, the badge, keyboard use
- [ ] [V2_UI.md](V2_UI.md) §8 and [V2_WIREFRAMES.html](V2_WIREFRAMES.html) (Character editor) are updated, and AGENTS.md if its architecture text names the plot point fields
- [ ] Gates in §1 pass. `npm run test:visual` is not run (owner ruling 2026-12-18); the ticket says so

**Limits:** one Player Character at a time; Characters only; the owner can change every default here later (the flag name, the card position in Scene, the compaction order).

**Depends on:** V2-S3 (editor, validator), V2-S5 (context), V2-S6 (change groups, undo), V2-S7 (extraction) and V2-S12 (the Character form is built on the shared components).

### V2-S15: System prompt builder
**Problem:** The owner writes the whole system prompt by hand (`systemInstructions` in the Settings text area). Common choices (how long a reply is, the genre, the point of view) are buried in that text. Only `replyLength` is an option today, with the values `normal` and `short` (`ReplyLengths` in `node/utils/validator.js` and `src/utils/settingsForm.js`); `short` adds one fixed rule to Rules (`SHORT_REPLY_RULE` in `src/utils/context.js`).

**Scope:** The Rules layer is built from options, and the owner's typed text is appended to it as amendments. No data rewrite and no migration code. **Owner change 2026-12-18 (supersedes the first text):** Reply length moves out of Settings into a control beside the player's input, and because it changes often its rule is not part of Rules but goes right before the player's input.
- **Options:**
  - **Reply length:** `very_short`, `short`, `normal`, `long`, `very_long` (stored values; `normal` is the existing default and adds nothing, `short` keeps its existing rule text word for word). The code and Ollama set no limit on these values: the length is a rule in the prompt, and the real cap is `options.num_predict` (the seed has 512), which Ollama applies as a hard stop. So `long` and `very_long` can be cut mid-sentence when `num_predict` is small. The control shows a hint, not an error, when `long` is chosen with `num_predict` under 700 or `very_long` with it under 1200 (the numbers are constants), and it does not change `num_predict`. The rule texts are constants the owner can edit later.
  - **Genre:** free text, trimmed, at most 100 characters, one line. Blank means unset.
  - **Player perspective:** `first`, `second`, `third` or unset (absent or ""). The rule says in which person the story is written.
- **Amendments (superseded by V2-S16, which removes `systemInstructions`):** the existing `systemInstructions` text, kept verbatim and appended after the options. The stored name stays `systemInstructions`, so nothing is rewritten. The owner's old text may repeat or contradict an option (the seed text already says "Always write in third person present tense" and names a genre); the model then sees both, and the form says so under the text area.
- **Reply length control:** a labelled shared `Select` ("Reply length", `ReplyLengthSelect.jsx`) beside the player's input and the send controls, with the five values, keyboard and screen reader friendly, 44px on a phone, no new styles. It saves `replyLength` in settings as soon as it changes (no Save button) and shows the stored value after a reload or Load Game. Settings no longer shows Reply length, and saving Settings keeps the stored value. It is not shown while a reply is streaming (the input area then shows the Stop control). The `num_predict` hint sits under it.
- **Two pure functions** in `src/utils/rules.js`: `buildRules(settings)` returns the Rules text and its parts (genre, perspective, amendments, each with a label), and `buildReplyLengthLine(settings)` returns the reply length rule ("" for `normal`, unset or invalid). `buildContext` and the prompt preview use both, and the Settings form calls `buildRules` with the unsaved form values for its live preview. The Rules text is the constructed block (genre, perspective, separated by a blank line) followed by a blank line and the amendments. Unset genre and unset perspective add nothing: with those and the same amendments the Rules text equals today's. The reply length line is the first line of the last `user` message (the player's input or the Continue line), followed by a blank line and the input, so a change of length leaves every earlier message, and Ollama's cache of them, untouched. An owner with `replyLength: "short"` sees the same rule words move from the end of Rules to the start of the last user message (one cache miss). The preview shows it as its own section "Reply length", just before "Player's input"; the budget counts its words as never cut.
- **Settings form** (Story section): Genre and Player perspective above a text area labelled "Amendments (added after the options)", then a read-only "Rules text sent to the model" box that updates as the fields change. Invalid values show a message under the field and disable Save, as the other fields do.
- **Server** (`validateSettings` in `node/utils/validator.js`, with its limits in `node/utils/constants.js` and `src/utils/constants.js`, compared by the existing sync test): `replyLength` is one of the five values (unchanged by the move); `genre` is a string of at most 100 characters after trimming, with no control or format characters (so no newline, no zero-width or direction marks, no U+2028 or U+2029); `perspective` is one of "", first, second, third. Anything else gets a JSON 400. `buildRules` ignores an invalid stored value as if unset and never throws.
- **Cache:** Rules is the first layer of the system message (V2_PLAN §4), so a change to the genre, the perspective or the amendments changes the first tokens and Ollama recomputes the whole prompt on the next reply once. The Settings form says this next to the preview. A change of reply length does not do this (owner ruling 2026-12-18).
- **Extraction** (V2-S7 prompt): not affected, except that when the perspective is `first` or `second` the extraction prompt adds one line saying that "I" or "you" in the story is the player's character (named, when V2-S14 has a Player Character). With `third` or unset it is unchanged. The summary prompts are not affected.
- **Not in this story:** presets or named prompts, per-game options, editing the rule texts in the UI, a length measured in words, changing `num_predict` from the length option.

**Acceptance:**
- [ ] `buildRules` with no genre and no perspective returns exactly the amendments (today's Rules); `buildReplyLengthLine` returns the existing short rule text for `short`, and "" for `normal`, unset or invalid
- [ ] Genre and perspective add their text in that order, then the amendments after a blank line; a blank or whitespace genre adds nothing; the reply length is never in Rules
- [ ] The built system message, the prompt preview's Rules section and the form's live preview show the same Rules text for the same settings (one test compares all three)
- [ ] The Reply length control beside the input renders, saves at once, shows the stored value, and the next request uses it; the line is the start of the last user message (and of the Continue line), never in the system message, and a change of length leaves every earlier message identical; the preview shows a "Reply length" section before the input
- [ ] Settings no longer shows Reply length and saving Settings keeps the stored `replyLength`
- [ ] The five reply lengths are accepted and any other value, type or case gets a JSON 400; the front and back lists are equal (sync test)
- [ ] Genre: 100 characters pass, 101 fail, an untrimmed value passes and is trimmed by the builder, and a newline, tab, NUL, ANSI escape, zero-width character, U+2028 and a direction override are each rejected by the server and the form (hostile-input tests; none reaches the prompt)
- [ ] Perspective accepts "", first, second, third and rejects anything else
- [ ] A stored invalid value (a hand-edited file) is treated as unset and the builder does not throw
- [ ] The Settings form shows the options above the Amendments text area, the explanation about repeats, the cache note and the live preview; the `num_predict` hint (shown for `long` with 512 and not with 1024) sits under the Reply length control; Save is disabled on an invalid field
- [ ] The existing `systemInstructions` text is saved and loaded unchanged; no stored file is rewritten and no migration code is added
- [ ] The extraction prompt has the perspective line for first and second person only, and is unchanged for third and unset
- [ ] [V2_UI.md](V2_UI.md) §8 and [V2_WIREFRAMES.html](V2_WIREFRAMES.html) (Settings) are updated, and AGENTS.md if its prompt text needs it
- [ ] Gates in §1 pass. `npm run test:visual` is not run (owner ruling 2026-12-18); the ticket says so

**Limits:** `systemInstructions` keeps its present checks (type and body size); no new cap is put on existing text. The rule texts and the 700 and 1200 hints are first guesses to tune with a real model. The owner can change every default later.

**Depends on:** V2-S5 (Rules layer, preview), V2-S7 (extraction prompt), V2-S12 (Settings on the shared components) and V2-S14 (the extraction line names the Player Character).

### V2-S13: Visual themes (four styles, Storybook by default)
> **Superseded by V2-S17 (2026-12-20):** the four themes, the `theme` setting, the picker and Storybook as the default are removed again; Tavern Parchment becomes the only look. This section is the record of what V2-S13 built.

**Problem:** V2-S12 built one neutral dark look on shared tokens and components. The owner wants to see different looks before choosing, and then asked for all four mockups as themes with a choice in Settings ("add all these themes and an option in the settings to choose one on the fly").

**Scope:** Two stages, in this order. This is the last story (owner ruling: UI polish last). No behaviour change, no backend change except the optional `theme` setting, no new runtime dependency.
1. **Mockups (stage 1, built):** four static HTML mockups on branch `feature/v2-s13-style-mockups` (80dc137, now in `rpgpt-v2`): `docs/mockups/style-a-tavern.html`, `style-b-hud.html`, `style-c-storybook.html`, `style-d-terminal.html`, with `README.md` and `index.html`. They stay as they are.
2. **Themes (stage 2):** all four become themes. The V2-S12 neutral look is **replaced**: there is no fifth or "Classic" theme.
   - **Themes:** `tavern` (A), `hud` (B), `storybook` (C) and `terminal` (D). The default is **Storybook**: the tokens in `:root` of `src/App.css` become Storybook's, so the look changes to Storybook once this story lands. `src/themes.css` holds one `[data-theme="tavern"]`, `[data-theme="hud"]` and `[data-theme="terminal"]` block of token values; Storybook needs no block because it is `:root`. The theme is chosen by `data-theme` on `<html>`, and no attribute (or `storybook`) means Storybook.
   - **Setting:** `theme` in `ollamasettings.json`, optional. Absent means Storybook, so a new or existing user with no saved theme gets Storybook and no data is rewritten. The server validates it against the four ids (400 otherwise); the front and back lists and the default (`ThemeLimits.default`, one constant) are compared by the existing sync test. The default is one constant, so the owner can change it later. **Load Game keeps the player's theme** (owner ruling, review r1 S1): the theme is a player preference, not game data, so the server's load writes the live file's `theme` into the loaded `ollamasettings.json` whatever the save holds (a live file with no theme gives a loaded file with none).
   - **Picker:** Settings gets an "Appearance" section with a Theme select listing the four. Choosing one applies at once, without a reload (a preview); Save keeps it in settings, and Cancel or Close puts the saved theme back. The theme is applied from settings when the app loads.
   - **Tokens:** the new tokens the mockups need (`--border-w`, `--label-case`, `--label-ls`, `--fs-story-phone`, and per theme `--paper`, `--ink`, `--paper-edge`, `--glow`, `--pop`, `--glow-text`; see the mockups README) are added to `:root` with Storybook's values, so each theme only overrides values. Skin rules (parchment, glows, outlines and hard shadows, brackets and prefixes as CSS `content`) go in `src/components/ui/ui.css` under `[data-theme]` selectors and use tokens only. System fonts only, no image over 50 KB, no web fonts. A markup change is allowed only where a skin needs a wrapper element, and each is listed in the ticket. Where a mockup shows something tokens and CSS cannot reach, the theme follows its tokens and the ticket lists the difference.
   - **Tests:** `contrast.test.js` runs every text and background pair and the focus ring (AA, 3:1) for each of the four themes, with the values read from `App.css` and `themes.css`. `designGuard.test.js` allows a hex colour only in the `:root` block and in `themes.css`, and checks that `themes.css` holds custom properties only. Reduced motion turns off every theme's animation (terminal caret, HUD pulse). Component tests cover the picker (live apply, Save, Cancel revert, default when absent, an invalid saved value falls back to Storybook).
   - **Storybook and screenshots:** a Storybook toolbar switch sets the theme for every story. The screenshot suite runs once, at the end of this story (owner ruling 2026-12-18): the existing set is regenerated for the Storybook look, and Tavern, HUD and Terminal get a reduced set (story view, review inbox, Settings and the Plot points editor, at 1280 x 800 and 375 x 667). Baselines stay git-ignored.
   - **Known limit:** the first paint uses Storybook until the settings arrive, so an owner who chose another theme sees a short flash on load. A stored copy of the choice is not added.
- **Not in this story:** new features, new component props, a light or dark switch, the owner's own colours, images, web fonts.

**Acceptance:**
- [ ] Stage 1: four mockup files exist in `docs/mockups/`, offline, with the five key screens at 1280 and 375 width, and a README naming each style (built on `feature/v2-s13-style-mockups`, merged; the contrast numbers are in the README)
- [ ] The four themes exist as token sets; there is no `classic` theme, no fifth theme and no theme id other than `tavern`, `hud`, `storybook`, `terminal`
- [ ] With no `theme` in settings, the app shows Storybook; a fresh seed and an old settings file both give Storybook, and no settings file is rewritten
- [ ] The Theme picker lists the four, applies a choice at once without a reload, keeps it on Save, reverts on Cancel, and a reload shows the saved theme
- [ ] The server rejects a `theme` that is not one of the four, and the front and back lists match (sync test)
- [ ] `contrast.test.js` passes every pair and the focus ring for each of the four themes; `designGuard.test.js` passes with hex colours only in `:root` and `themes.css`
- [ ] Skin rules in `ui.css` use tokens only; every markup change and every difference from a mockup is listed in the ticket
- [ ] No behaviour change: every existing root and `node/` test passes, none deleted, skipped or loosened (renamed selectors listed)
- [ ] Reduced motion: no animation runs in any theme (test on the rule)
- [ ] The Storybook toolbar switches the theme; `npm run build` and `npm run build-storybook` work; `package.json` `dependencies` is unchanged
- [ ] `npm run test:visual:update` then `npm run test:visual` pass twice in a row, none of the screens scrolls sideways, and one deliberate token change in each theme fails the suite
- [ ] [V2_UI.md](V2_UI.md) §12 lists the four themes, the Storybook default, the new tokens and the picker, and [V2_WIREFRAMES.html](V2_WIREFRAMES.html) shows the picker
- [ ] Gates in §1 pass

**Limits:** themes change tokens and skin rules only; the layout is the same in every theme. The owner can change the default theme, the theme names and every token value later.

**Depends on:** V2-S12, V2-S14 and V2-S15 (the Settings form, the Character card and the story view are final before the screenshots), and the stage 1 mockups merged into `rpgpt-v2`.

### V2-S16: AI engine personas and fixed instructions
**Problem:** The Rules layer still starts from free text. `systemInstructions` (Settings text area, amendments since V2-S15) holds rules the owner must write and keep right by hand, and the owner's current text mixes genre, tense and style notes with "Avoid ..." lists. The summary and chapter-merge prompts take their rules from a second free-text box, `summaryInstructions`, or from `DefaultInstructions` in `node/utils/summaryDraft.js`. Nothing tells the model how to read the prompt's own headings ("Previous story summary:", "Scene:" and so on), and there is no way to switch the style of the engine (a game master or a storyteller) without rewriting the text.

**Scope:** Owner decisions of 2026-12-18, all final. Rule texts become fixed constants in one file; the owner chooses a persona and may add a short block of house rules. Docs and code of this story are written by its builder; this entry is the specification.
- **Persona setting `persona`:** `game_master` or `storyteller`. Absent, `""` or an invalid stored value means `game_master` (no data rewrite for it). It is a select in Settings (Story section) and can be switched at any time. It changes only the persona part of Rules.
- **Fixed rule texts replace `systemInstructions`.** Rules are a common set plus a persona set, framed positively: how to read the prompt, what to do, what to write. The texts contain no "never" or "don't" lists. There is no tense option (the texts do not fix a tense for the story).
- **Order of the Rules text** (each part is separated by a blank line, an unset part adds nothing): 1 Common, 2 Persona, 3 Genre, 4 Point of view, 5 House rules. Reply length stays out of Rules: it is still the line just before the player's input (V2-S15, unchanged).
- **House rules `houseRules`:** a small optional free-text box at the bottom of Rules. Validated like `genre` (type string, trimmed, no control or format characters, no lone surrogate, no space-like character other than a plain space) with newlines allowed (the line feed `\n` only; tab, `\r`, U+2028 and U+2029 stay refused). At most 1000 characters after trimming (counted in code points, constant `PromptLimits.houseRulesMax` in both `constants.js` files, one sync test). Blank means unset. The text is added as written, after a part label of its own in the preview.
- **Summary and chapter-merge prompts** (V2-S9, `node/utils/summaryDraft.js`) use fixed texts too (`SUMMARY_RULES` and `MERGE_RULES`). The `summaryInstructions` text box is removed from Settings. Summaries get no house rules and no persona.
- **One file for all rule texts:** `src/utils/instructions.mjs`, plain constants and no imports. `src/utils/rules.js` and `node/utils/summaryDraft.js` both import it (the node side with a relative path, `../../src/utils/instructions.mjs`; `.mjs` so Node reads it as a module while the root package stays a CRA project). The builder checks in the first commit that Jest, the CRA build and Storybook accept the file. **Fallback if one of them refuses it:** `node/utils/instructions.mjs` holds a byte-for-byte copy and a sync test compares the two files (the same way the two `constants.js` files are compared). Either way the rule texts exist in one place that the owner edits, and the prompt preview shows them.
- **The heading words in the Common text come from constants.** `context.js` exports its section headings as constants (`Previous story summary:`, `Earlier events:`, `Mentioned characters and places:`, `Scene:`, `Present characters:`, `Active quests:`, and the label `PLAYER_LABEL`, "Player character (the character the player controls)"), and uses them to build the sections. The Common text is built from the same constants, so a renamed heading changes both. A test checks that every heading the Common text names appears exactly in a built prompt.
- **Draft rule texts** (the builder may tune wording with tests and a real model, and keeps the meaning; the texts are constants the owner can edit later):
  - **Common:** "You are writing the next part of a story, together with a player. How to read what follows: 'Previous story summary' and 'Earlier events' are what already happened. 'Mentioned characters and places' are background: known, but not here unless the Scene says so. 'Scene' is the present moment: where we are, who is here (the player's character and 'Present characters'), which quests are open ('Active quests'). The player's character is the one in the Scene marked as the character the player controls. The conversation is the recent story; the last message is the player's input. What to do: treat the player's input as what their character says, does or tries, and work out how the world and the other characters respond, true to how the Scene and the background describe them. What to write: only the next part of the story, showing that response. The player's character speaks and acts only through the player's input; you write the world and the other characters. Continue in the voice and style of the recent story. Stop at the moment the player's character next gets to choose. If the input ends mid-sentence, carry it on from there. After these notes come the owner's choices of persona, genre and point of view, and then the owner's own house rules. Follow all of them; where two differ, the later one wins."
  - **Storyteller:** "Write like a novel: flowing prose, mood, senses and the inner thoughts of the other characters. Let scenes breathe, and move time on when nothing is happening."
  - **Game master:** "Run the world like a fair game master. Describe what the player can see and hear. Have characters act on their own goals. Show clear results of actions, good or bad."
  - **Summary:** "You are writing one chapter of a story summary. How to read: the turns are the story in order; a line starting 'Player:' is what the player's character did, a line starting 'Story:' is what happened as a result. A section 'The story so far' is background for the new chapter. What to do: keep what matters later: events, decisions, changes in who is where, what people learned, promises or threats made. What to write: one short paragraph in past tense, naming people and places as the turns name them."
  - **Merge:** written by the builder in the same three-part shape (how to read: the chapters in order, oldest first, a chapter the owner edited holds facts to keep; what to do: keep what matters later across all chapters; what to write: one short paragraph in past tense, shorter than the chapters together). The existing check that a merged text is shorter than its input stays.
  - The Genre text ("The genre of the story is: ...") and the Point of view texts (first, second, third) stay as in V2-S15, reworded where they are not positive. The third person text adds: refer to the player's character by name.
- **Settings form** (Story section): Persona select, Genre, Player perspective (label "Point of view" is allowed), House rules text area with a character counter and the note that any change slows the next reply once, and the read-only "Rules text sent to the model" box with its parts. The Amendments text area and the Summary instructions text area are gone. The preview of Rules shows every part with its label: Common, Persona, Genre, Point of view, House rules (a part that is unset is not listed).
- **`buildRules(settings)`** (`src/utils/rules.js`) returns `{ text, parts }` as before, with the parts above. It never throws and treats an invalid stored `persona`, `genre`, `perspective` or `houseRules` as unset (persona then means `game_master`). `src/utils/context.js` and the prompt preview use it unchanged apart from the labels; the preview shows all parts in its Rules section. The extraction prompt (V2-S7) and its perspective line are not changed.
- **Server** (`validateSettings`, `node/utils/validator.js`): `persona` is `game_master` or `storyteller` (`""` is refused on write; the form never sends it); `houseRules` as above; anything else gets a JSON 400. **A POST that still contains `systemInstructions` or `summaryInstructions` gets a JSON 400** with a message that says the field was removed in V2-S16 and must be deleted from the settings. A saved game that still holds them (an old save) loads without an error: the server copies it as before, `buildRules` and the summary builder ignore both fields, and the Settings form drops them from the values it posts, so the next Save does not fail. Review r1 (S1): Load Game also drops both fields from the live settings after copying (like the theme rule), and `useSettings` strips them from what it fetches and posts, so the Reply length control and the model auto-correct do not get a 400 either. The data script still cleans the existing files. Both `constants.js` files get the persona list and the limit, compared by the existing sync test.
- **Data, done once by the builder with a script, not by the server.** `exec/remove-instruction-fields.mjs` copies `node/data/live/ollamasettings.json` and every `node/data/saved_games/<name>/ollamasettings.json` to `/tmp/rpgpt-live-backup-v2s16` (never into `node/data/`), then removes `systemInstructions` and `summaryInstructions` from each. A symlinked or non-regular file is reported and left alone, as in `exec/convert-summary-chapters.mjs`. The script is idempotent, prints each file it changed, and does not set `persona`, `genre` or `houseRules`: after it, Genre and House rules are empty and Persona is the default `game_master`. The owner's old `systemInstructions` text (including its "Medieval Fantasy" and "Mature Adult Fantasy Adventure" lines) is in the backup and is not moved anywhere; the owner may type a Genre or House rules by hand later. The seed `node/data/seed/ollamasettings.json` loses both fields and gains `"persona": "game_master"`. The builder runs the script on the real data, checks the md5 of every other file, and lists the changed files in the ticket.
- **Cache:** Common is the first text of the system message, then Persona; a change of persona, genre, point of view or house rules changes the Rules text and so costs one slow reply (as in V2-S15). The form says so.
- **Not in this story:** a tense option, per-game persona, presets or named prompts, house rules for summaries, editing the fixed texts in the UI, any change to Reply length (V2-S15), to extraction or to context budgets.

**Acceptance:**
- [ ] The `persona` values are `game_master` and `storyteller`; absent, `""` and an invalid stored value give the game master text; any other value on write gets a JSON 400; the front and back lists are equal (sync test)
- [ ] Persona switch: for the same settings, `buildRules` with `game_master` and with `storyteller` differ only in the persona part (every other part and its position are equal; one test)
- [ ] Rules text order is Common, Persona, Genre, Point of view, House rules, joined by one blank line; with no genre, no point of view and no house rules the text is exactly Common, a blank line and Persona, and nothing else is added (test on the whole string)
- [ ] The headings the Common text names ("Previous story summary", "Earlier events", "Mentioned characters and places", "Scene", "Present characters", "Active quests" and the Player character label) equal the section headings `context.js` builds; the Common text is built from the exported constants; a test builds a prompt with every section and checks each name appears in it exactly
- [ ] Rule texts are framed positively: a test fails when a rule text contains "never", "don't", "do not", "avoid" or "must not" (case-insensitive, whole words), and no tense wording is in the story texts
- [ ] `houseRules`: 1000 characters pass, 1001 fail, an untrimmed value passes and is trimmed by the builder, newlines pass, and tab, `\r`, NUL, ANSI escape, zero-width character, U+2028, U+2029 and a direction override are each rejected by the server and the form (hostile-input tests; none reaches the prompt); blank adds nothing
- [ ] `systemInstructions` and `summaryInstructions` are not in Settings, not in the seed and not read by `buildRules` or the summary builder; a POST that contains either gets a JSON 400 naming the field; loading an old save that holds them gives no error, nothing from them reaches any prompt, and the next Save from the form succeeds
- [ ] The summary draft and merge messages use the fixed `SUMMARY_RULES` and `MERGE_RULES` as the system message, with no settings text in them (tests on `buildDraftMessages` and the merge builder); the merged-text-shorter check still passes
- [ ] All rule texts are exported from the one instructions file; `rules.js` and `summaryDraft.js` import it and define no rule text of their own (grep-style test); the Jest, CRA build, Storybook and node imports of the file all work
- [ ] The built system message, the prompt preview's Rules section and the form's live preview show the same Rules text for the same settings (one test compares all three); the preview lists every part (Common, Persona, Genre, Point of view, House rules) with its label
- [ ] The Reply length line is unchanged: it is still the first line of the last user message and is not in Rules
- [ ] The Settings form shows Persona, Genre, Player perspective and House rules (with counter, cache note and live preview), shows no Amendments and no Summary instructions text area, and Save is disabled on an invalid field
- [ ] Data: after `exec/remove-instruction-fields.mjs`, `node/data/live/ollamasettings.json` and every `node/data/saved_games/*/ollamasettings.json` have neither field (a check lists each file), the backup in `/tmp/rpgpt-live-backup-v2s16` holds the originals, every other file in `node/data` has the same md5 as before, the script run a second time changes nothing, and no stray file is left in `node/data/`
- [ ] No server migration code: a grep of `node/` outside `exec/` finds no code that rewrites or deletes the two fields
- [ ] [V2_UI.md](V2_UI.md) §7 and §8, [V2_WIREFRAMES.html](V2_WIREFRAMES.html) (Settings) and [V2_PLAN.md](V2_PLAN.md) §3.4 and §4.1 match the built form; AGENTS.md describes the new Rules order and the instructions file
- [ ] Gates in §1 pass. The screenshot suite runs **once, at the end of this story** (Settings changed), not in each review round; review rounds run only a clean `npm ci`, the root and `node/` tests and `npm run build`

**Limits:** the rule texts are first guesses to tune with a real model; none of them has been run on one. The owner can change every text, the 1000-character limit and the default persona later.

**Depends on:** V2-S15 (Rules builder, Settings prompt fields), V2-S9 (summary and merge prompts), V2-S14 (the Player character label) and V2-S13 (the themes and the Settings form are final before the last screenshot run).

### V2-S17: Tavern Parchment is the one UI
**Problem:** V2-S13 built four switchable themes (Tavern, HUD, Storybook, Terminal) with Storybook as the default. The owner wants one look: "Remove switchable UI setting. 'Tavern Parchment' style from the original mockup (V2-S13 stage 1) will be the persistent UI. All iconography, styling, components will match the drafted sheet of the mockup." (2026-12-20, final.) The switch costs code and tests in every screen, and V2-S13 left parts of the Tavern mockup unbuilt (drop cap, "You" block).

**Scope:** One look, built from [docs/mockups/style-a-tavern.html](mockups/style-a-tavern.html), its pictures in [docs/mockups/tavern/](mockups/tavern/) (`style-a-tavern-*.png`, including `style-a-tavern-kit.png`, the components sheet) and V2_UI.md §12.2a. No behaviour change except the removed `theme` setting. No new runtime dependency; FontAwesome leaves.
- **Remove:** the `theme` setting; the Theme picker (`ThemePicker.jsx`) and the Appearance section of Settings; the `data-theme` attribute and runtime switching (`src/utils/theme.js`, the apply on load in `GameMaster.jsx`); `src/themes.css` and the HUD, Storybook and Terminal token sets and skin rules; `ThemeLimits` in both `constants.js` files; the Storybook toolbar theme switch (`.storybook/preview.js`); the multi-theme loops in `contrast.test.js` and `designGuard.test.js`; the `themes` block and per-theme baselines in `e2e/visual.spec.js`; `node/test/theme.test.mjs` and `src/GameMaster.theme.test.jsx` (replaced by the tests below); the Load Game rule that keeps the live theme (`liveTheme` in `node/routes/fullSave.js`).
- **Tavern becomes `:root`:** the Tavern token values move into `:root` of `src/App.css` as plain values. Everything the mockup shows becomes real: palette, fonts (system stacks only, no network, no web font, no image over 50 KB), borders (double-line frames), the **drop cap** on the first letter of the first reply, the **"You" block** (label "You" above the player's turn), the Ollama banner, chips and badges, buttons (Primary, Secondary, Quiet, Danger, Disabled, small-caps labels, the focus ring), inputs, modals, the Reply length select, the world panel, review inbox, quick review, change log, Settings, saved games with the delete confirm, Plot point and Quest editors, and the prompt preview. The V2-S13 deviations (drop cap and "You" block not built; gradient primary button, HUD and Terminal items) are closed: the drop cap and "You" block are built now; the gradient is built with tokens if the mockup shows one (the ticket says which).
- **Every shared component matches the sheet:** each component in `src/components/ui` (Button, IconButton, Chip, Badge, Card, Modal, Tabs, Popover, ReviewRow, SceneHeader, States, Toast, TopBar, Fields, List) takes its look from the tokens and rules of the sheet, with no one-off style in a screen component (the design guard stays and is tightened: no inline colour, no hex outside `:root`). A story "Foundations / Style sheet" draws the sheet from the real tokens and components (colour tokens, type scale, buttons and chips, radius, elevation) so a drift shows in the screenshots.
- **Iconography:** the 15 icons of the mockup become one shared inline-SVG `Icon` component (see V2_UI.md §12.2a). FontAwesome (`@fortawesome/*`, three packages) is removed from `package.json`; the few icons the mockup does not show (busy spinner, confirm, cancel, regenerate, delete) are drawn in the same style and listed in the ticket. **Decision beyond the owner's words (recorded):** removing FontAwesome entirely, so that no second icon style remains.
- **Screens the mockup does not draw** (Plot points and Quests editors, Game state, Prompt preview, Summary, Reply length select, Ollama banner) follow the same sheet. The ticket lists each as "no mockup picture; built from the sheet". Where a screen's real layout differs from a mockup picture, the ticket lists the difference and the reason (the layout rule from V2_UI.md stays).
- **Data** (owner's rule: no migration code in the server; the builder moves the data): `exec/remove-theme-field.mjs` copies `node/data/live/ollamasettings.json` and every `node/data/saved_games/<name>/ollamasettings.json` to `/tmp/rpgpt-live-backup-v2s17` (never into `node/data/`), then removes `theme` from each. It reports and leaves alone a symlinked or non-regular file, is idempotent, prints each file it changed, and sets nothing else (same shape as `exec/remove-instruction-fields.mjs`). The builder runs it on the real data, checks the md5 of every other file and lists the changed files in the ticket. The seed has no `theme` and stays as it is.
- **Server:** a settings POST that contains `theme` gets a JSON 400 whose message names the field and says it was removed in V2-S17 (same pattern as `removedSettingsError` for V2-S16; the check is in the POST route, so Load Game still accepts an old save). Load Game of an old save that holds `theme` loads without an error and **drops `theme` from the live settings** after copying (as V2-S16 does for the instruction fields). `useSettings` strips `theme` from what it fetches and posts, so no Save fails. The old `validateSettings` check against the four ids is deleted. No other server code mentions themes.
- **Tests and screenshots:** `contrast.test.js` keeps every text pair and the focus ring and field border for the one look and its parchment page (read from `App.css`). `designGuard.test.js` keeps its rules (hex only in `:root`, reduced motion stops every animation and transition, 44 px phone targets) without the per-theme loops. Reduced motion stays (the caret blink of the mockup is built only if it is stopped by the rule). The screenshot suite runs **once, at the end of this story** (it changes every screen), not in review rounds: `npm run test:visual:update` for the one look, then `npm run test:visual` twice in a row. Each mockup screen has a Storybook story and a baseline at 1280 x 800 and 375 x 667; the real screens are compared with the mockup PNGs by eye and the differences are listed in the ticket. Baselines stay git-ignored.
- **Docs:** `docs/mockups/README.md` says Tavern is the chosen look and B, C and D are not built (the files stay as design reference). V2_UI.md §12 (done in this docs commit, "planned"), V2_PLAN.md (decision 20 replaces 18), V2_WIREFRAMES.html (Theme field removed) and AGENTS.md describe one look; the builder changes "planned" to "built".
- **Not in this story:** a light or dark switch, other looks, the owner's own colours, new features, web fonts, images, changes to layout, copy or behaviour, a stored copy of anything for first paint (there is nothing to flash: the look is in the CSS).

**Acceptance:**
- [ ] A grep of `src`, `node`, `e2e`, `.storybook` and `public` for `data-theme`, `ThemePicker`, `themes.css`, `ThemeLimits`, `applyTheme` and `globals=theme` finds nothing, and `src/themes.css`, `src/utils/theme.js` and `src/components/ThemePicker.jsx` do not exist (the `theme-color` meta tag and manifest key are the browser's and stay)
- [ ] `:root` of `src/App.css` holds the Tavern values from the mockup (a test compares each token with the mockup's `:root` block), no other file defines a colour token, and `package.json` `dependencies` has no `@fortawesome/*`
- [ ] Settings has no Appearance section and no Theme select; the app starts in Tavern with no setting and no attribute
- [ ] Each mockup screen (story view, world panel, review inbox, quick review, change log, Settings, saved games with the delete confirm) has a Storybook story and a baseline at 1280 x 800 and 375 x 667; the ticket lists each real-versus-mockup difference
- [ ] Every item of the components sheet (colour tokens, type scale, Primary, Secondary, Quiet, Danger, Disabled, focus ring, pending and out-of-date chips, Skipped, AI and pinned badges, radius s / m / l, elevation 1 / 2 / 3, contrast table) exists as a ui component or style with a story, or is a documented gap in the ticket; the "Style sheet" story is in the baselines
- [ ] The 15 mockup icons exist in the shared `Icon` component and each screen uses the one the mockup shows (a test lists them); no `@fortawesome` import is left
- [ ] The drop cap (first letter of the first reply) and the "You" block (label "You") are built and covered by tests and baselines
- [ ] No one-off style: `designGuard.test.js` fails on a hex colour outside `:root`, on an inline colour in a component and on a phone target under 44 px (one deliberate break each is caught)
- [ ] `contrast.test.js` passes every pair, the focus ring and the field border for the one look; reduced motion stops every animation and transition (test on the rule)
- [ ] Server: a settings POST with `theme` (any value) gets a JSON 400 naming `theme` and V2-S17 and writes nothing; a test loads an old save that holds `theme`: no error, and the live settings have no `theme` afterwards; the next Save from the form succeeds
- [ ] Data: after `exec/remove-theme-field.mjs`, `node/data/live/ollamasettings.json` and every `node/data/saved_games/*/ollamasettings.json` have no `theme` (a check lists each file), the backup in `/tmp/rpgpt-live-backup-v2s17` holds the originals, every other file in `node/data` has the same md5 as before, a second run changes nothing and no stray file is left in `node/data/`; a grep of `node/` outside `exec/` finds no code that rewrites or deletes `theme` other than the load drop and the POST 400
- [ ] No behaviour change: every existing root and `node/` test passes, none deleted, skipped or loosened, except the theme tests removed above (each removal is listed in the ticket with the reason)
- [ ] `npm run build` and `npm run build-storybook` work; at the end `npm run test:visual:update` then `npm run test:visual` pass twice in a row, none of the screens scrolls sideways, and one deliberate token change fails the suite
- [ ] Phone targets are 44 px, text contrast is AA, and `prefers-reduced-motion` is kept (the checks above, plus one look at the phone frames of the story view, Settings and saved games)
- [ ] `docs/mockups/README.md` names Tavern as the chosen look; V2_UI.md §12.2a, V2_PLAN.md, V2_WIREFRAMES.html and AGENTS.md describe one look and say "built"; every link in the changed docs resolves
- [ ] Gates in §1 pass. Review rounds run only a clean `npm ci` in both folders, the root and `node/` tests, `npm run build` and `npm run build-storybook` (no screenshot suite)

**Limits:** one look only; its colours, fonts and corners are the mockup's and the owner can change a token later in one place. The mockup is a static picture, so a few real screens differ in detail and are listed. The mockup's icons are the whole set; a new icon later is drawn in the same style.

**Depends on:** V2-S16 (the Settings form and its removed-field pattern are final) and the stage 1 Tavern mockup in `docs/mockups/`.
