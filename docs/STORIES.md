# RP-GPT: Stories

Each story is one working change delivered as a vertical slice: code and the tests that prove it. Status lives in [TICKETS.md](TICKETS.md). Rules for writing stories are in [ai/storying.md](ai/storying.md).

## 1. Pipeline, branching and gates

Housekeeping stories S1 to S7 (all done) were built in this order: **S1 → S4 → S3 → S5 → S2 → S6 → S7**. S1 is the most visible bug. S4 and S3 clean up the repo before tests. S5 gives a safety net before the larger S2 and S6 changes.

**One story in flight at a time.**

**Version 2.** The V2 stories (§3) have ids `V2-Sn`. Their order is **V2-S1 → V2-S3 → V2-S4 → V2-S2a → V2-S2b → V2-S5 → V2-S6 → V2-S7 → V2-S8 → V2-S9 → V2-S10 → V2-S11 → V2-S12 → V2-S13**. V2-S10 is **deferred** (optional; it needs a real embedding model to test), and V2-S11, V2-S12 and V2-S13 do not depend on it. They branch from the epic branch `rpgpt-v2` as `feature/v2-sNN-short-name` (for example `feature/v2-s02a-turn-ids`), merge back into `rpgpt-v2` (squash), and never touch `main` before release. The design is in [V2_PLAN.md](V2_PLAN.md).

**Branching (S1 to S7).** Each story worked on `feature/sNN-short-name`, branched from `main`, and merged by squash.

**Gates before a story merges:**
1. `CI=true npm test` at the repo root passes. S1 adds the first root test. If a story runs before any root test exists, Jest exits 1 with "No tests found"; use `CI=true npm test -- --passWithNoTests` then.
2. `npm run build` at the repo root succeeds.
3. `npm test` in `node/` passes too.
4. Where the story touches the UI: manual check of its acceptance items in the browser with Ollama running.
5. V2 stories also: AGENTS.md, the Architecture sections of AGENTS.md and both `constants.js` files are updated when paths, routes or file formats change. A story that changes a file format also rewrites the existing `live/` and `saved_games/` data once, done by the worker as part of the story, after copying the originals to `/tmp` as a backup (never into `node/data/`): no migration code in the server and no stray files in `node/data/`.
6. Visual tests: V2-S11 added them; V2-S12 and V2-S13 update them. For a story that touches the UI, `npm run test:visual` passes against the baselines made by `npm run test:visual:update` on the same machine. The baseline folder (`e2e/__screenshots__/`, about 6 MB) is over the 3 MB limit, so it is git-ignored, not committed (decision recorded in V2-S11's ticket). Stories V2-S1 to V2-S10 had no visual gate.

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

Design and decisions: [V2_PLAN.md](V2_PLAN.md) (section numbers below point there). Gates are those in §1, plus item 5 (and item 6 for V2-S11, V2-S12 and V2-S13). Sizes: M about a day, L several days. Functionality comes first and UI/UX polish last (owner ruling, 2026-12-16). The screens of V2-S3 to V2-S9 are plain, working, accessible-enough screens built in the existing modal system (`useSmallModal`, `useLargeModal`): they do what [V2_UI.md](V2_UI.md) (a draft design) says each screen must do, with no styling polish and no Storybook or Playwright dependency. V2-S11 designs and polishes the UI of everything built. Unless a story says otherwise, new backend files get a seed in `node/data/seed/` and an entry in the full-save file list.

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

### V2-S13: Visual style exploration and theme
**Problem:** V2-S12 built one neutral dark theme on shared tokens and components. The owner wants to see different looks before choosing one ("bake it with design components later in a new story; in that story, explore different styles using different mockups").

**Scope:** Two parts, in this order. No behaviour change, no backend change, no new data, no new runtime dependency.
1. **Mockups.** Build 3 to 4 clearly different styles (different palette, type, surface depth, corner and line treatment, and mood; not recolours of one another) as static HTML mockups: `docs/mockups/style-a.html`, `style-b.html`, `style-c.html` and optionally `style-d.html`. Each is one self-contained file (inline CSS, no network, no web fonts, no scripts needed) built on the V2-S12 token names and component shapes from [V2_UI.md](V2_UI.md) section 12. Each shows the key screens at desktop (1280 wide) and phone (375 wide) width: story view, world panel, review inbox, change log and Settings. An index (`docs/mockups/README.md`) lists the styles in one line each. The owner picks one style, or a mix, and says so in the ticket.
2. **Apply.** The chosen style is applied by changing the `:root` tokens in `src/App.css` and the component styles in `src/components/ui/ui.css` only. No JSX behaviour changes (a markup change is allowed only where a style needs a wrapper element, and each is listed in the ticket). `contrast.test.js` and `designGuard.test.js` keep passing; new colour pairs are added to the contrast test.
- **Theme by tokens:** the look is a set of token values, so another style can later be a second token set. A theme setting the owner can switch is **out of scope** unless the owner asks for it.
- **Screenshots:** this is the story where `npm run test:visual` runs. Baselines are regenerated once with `npm run test:visual:update` after the style is applied, then the suite passes twice in a row.
- **Not in this story:** new features, a theme switcher, new component props, images over 50 KB, web fonts.

**Acceptance:**
- [ ] 3 or 4 mockup files exist in `docs/mockups/`, each opens offline in a browser with no network request and no script error, and shows the five key screens at 1280 and 375 width (a `grep` finds no `http://` or `https://` in them, apart from `xmlns`)
- [ ] The styles differ in palette, type and surface treatment; `docs/mockups/README.md` names each and states how
- [ ] Every mockup text and background pair meets WCAG AA (4.5:1 for text), checked by a script or by the existing contrast helper, result in the ticket
- [ ] The owner's pick (one style or a named mix) is recorded in the ticket before any code changes
- [ ] The picked style is applied by changes in `src/App.css` `:root` and `src/components/ui/ui.css` only (the diff lists any other file, and each markup change)
- [ ] `contrast.test.js` covers the new token pairs and the focus ring (AA); `designGuard.test.js` passes
- [ ] No behaviour change: every existing root and `node/` test passes, none deleted, skipped or loosened
- [ ] `npm run test:visual:update` then `npm run test:visual` pass twice in a row, and one deliberate token change fails it
- [ ] `npm run build` and `npm run build-storybook` work; `package.json` `dependencies` is unchanged
- [ ] [V2_UI.md](V2_UI.md) section 12 names the chosen style and its token values
- [ ] Gates in §1 pass

**Depends on:** V2-S12.
