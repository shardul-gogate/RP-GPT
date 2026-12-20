# RP-GPT: Version 2.0 plan

The decisions, data model and design behind the V2 stories. The stories are specified in [STORIES.md](STORIES.md) §3 and tracked in [TICKETS.md](TICKETS.md). Rules for changing them are in [ai/storying.md](ai/storying.md) and [ai/ticketing.md](ai/ticketing.md).

**Branching.** Epic branch `rpgpt-v2` (local, cut from `main` at fd1c86c, not pushed). Story branches `feature/v2-sNN-short-name` are cut from `rpgpt-v2` and merge back into it. `main` is untouched until release. Story ids are `V2-Sn` so they do not clash with the finished housekeeping stories S1 to S7.

**Status of the evidence.** Nothing here has been run against a live Ollama. Model behaviour is measured as follows: cache reuse in V2-S2b and V2-S5, extraction quality in V2-S7 (scoring kit). If a measurement contradicts this plan, change the plan in the same PR.

## 1. Decisions (approved by the owner)

1. **The AI proposes; the owner decides.** The AI never writes a file. It proposes changes to game state, quests and plot points. The owner accepts or declines each change. Nothing is saved before it is accepted. Auto mode is out of 2.0.
2. **Extraction is a separate call** after the story reply, using Ollama structured output (`format` = JSON schema; needs Ollama 0.5 or later). A server validator drops unknown ids, deletes, locked items and over-limit changes. A `create` of a name that already exists becomes an `update`. Linked changes (for example create a location and move there) are accepted or declined together.
3. **Setting `worldUpdates`** has three values: `off` (never run), `manual` (only when the owner presses "Update world" under a reply), `review` (after every AI reply). Sending a new message cancels a running update and shows a "skipped, Update world" chip.
4. **Two model settings,** `worldModel` and `summaryModel`. The owner picks each; they may be the same or different; both default to the story model. No model is fixed in code. V2-S7 ships a scoring kit, `node/scripts/score-model.mjs <model>`, with about 10 sample turns and their expected changes. It runs on any installed model.
5. **Story turns use Ollama `/api/chat`** with roles. Each turn has an `id` and a `role`.
6. **Prompt layout and cut order** are in §4.
7. **Triggers are replaced** by the Mentions layer (§4.2). Every old plot point becomes a Story Byte, and its old trigger words are kept on it as an optional `legacyKeywords` list (editable, nothing is lost). **Aliases exist on Characters and Locations only; old triggers do not become aliases.** Between V2-S3 and V2-S5 the old matcher reads `legacyKeywords`. From V2-S5 on they are not matched at all; they stay visible on the Story Byte so the owner can copy the useful ones into the aliases of a Character or Location.
8. **Typed plot points** (Character, Location, Story Byte) and their fields are in §3. Items are archived, never deleted. Undoing an AI-created item hides (archives) it.
9. **Game state** gains Year, current location and present characters. **Quests** gain states and per-objective states (§3.2, §3.3). The AI may propose new quests. Characters enter and leave one at a time.
10. **One change log** covers owner edits and accepted AI changes for plot points, game state and quests. Undo goes newest first. Pending proposals live in `proposals.json`, not in the capped log (§5).
11. **Load Game** also loads proposals and cancels running AI calls. A file missing from an old save resets to its seed. A load is all or nothing (§7). Existing data is rewritten once to the new format by the worker of the story that changes the format. The worker first copies the originals to `/tmp` (never into `node/data/`) as a backup. There is no server migration code, and no stray files are left in `node/data/`.
12. **Auto summary** (V2-S9) replaces dropping old turns with summarising them (§6).
13. **Story order:** V2-S1, S3, S4, S2a, S2b, S5, S6, S7, S8, S9, S10, S11, S12, S14, S15, S13, S16, S17 (themes before the last Settings change; V2-S17 then removes the themes).
14. **Embedding search** (V2-S10) stays optional.
15. **Functionality first, UI/UX last** (owner ruling, 2026-12-16; replaces "UI design first"). V2-S3 to V2-S9 build plain, working screens in the existing modal system, with no styling polish and no Storybook or Playwright dependency. [V2_UI.md](V2_UI.md) is the draft design of what each screen must do. V2-S11, the last story, designs and polishes the UI of everything built, adds Storybook stories and Playwright screenshot baselines for the existing and new screens, and revises the screens.

16. **Player Character** (V2-S14, owner request 2026-12-18): one Character may be marked `isPlayer`. Optional, at most one, absent means false (no data rewrite). Its card is always in Scene; the AI never sets or clears the flag. Defaults, all editable later: see §3.1 and §4.1.
17. **System prompt builder** (V2-S15, owner request 2026-12-18; the amendments part was replaced by V2-S16, decision 19): Rules are built from options (genre, player perspective) and, until V2-S16, the typed `systemInstructions` text was appended as amendments. The reply length (five values) is a select beside the player's input; owner change 2026-12-18: because it changes often, its rule goes right before the player's input and is not part of Rules, so changing it keeps Ollama's cache of the earlier layers. One pure function builds the text for the prompt, the preview and the Settings form. Unset options add nothing.
18. **One look: Tavern Parchment** (V2-S17, owner request 2026-12-20, final; replaces the V2-S13 stage 2 decision "four themes, Storybook default"). There is no switchable UI: no `theme` setting, no picker, no `data-theme`, no `themes.css`. The Tavern look of the V2-S13 stage 1 mockup is the only look, in `:root`, and everything on its components sheet is built (palette, system serif fonts, borders, drop cap, "You" block, chips, buttons, inputs, modals, iconography). B, C and D stay in `docs/mockups/` as reference and are not built. Data rule as before: no server migration code; the builder removes `theme` from the live and saved settings with `exec/remove-theme-field.mjs` after a backup to `/tmp`; the server then answers a settings POST with `theme` with a 400 and drops `theme` when it loads an old save. FontAwesome is replaced by the mockup's inline SVG icons (decision beyond the owner's words).
19. **AI engine personas and fixed instructions** (V2-S16, owner request 2026-12-18, all final): the setting `persona` is `game_master` (default; absent means this) or `storyteller`, switchable any time in Settings. The free-text `systemInstructions` is replaced by fixed rule texts, a common set and a persona set, framed positively (how to read the prompt, what to do, what to write; no "never" lists; no tense option). Order of Rules: Common, Persona, Genre, Point of view, House rules. House rules (`houseRules`, at most 1000 characters, newlines allowed) are a small optional box at the bottom. Reply length stays the line before the player's input (V2-S15). The summary and chapter-merge prompts become fixed texts and the `summaryInstructions` box is removed (no house rules for summaries). All rule texts live in one file, `src/utils/instructions.mjs`, imported by the browser code and by `node/utils/summaryDraft.js` (fallback: a node copy with a sync test), and the prompt preview shows them. The owner's `systemInstructions` and `summaryInstructions` are removed from live data and every saved game by a one-off script in `exec/` after a backup to `/tmp`; the server rejects them on POST (JSON 400) and, in an old save, Load Game drops them from the live settings and `useSettings` strips them before a POST. Draft texts are in STORIES.md V2-S16.

## 2. Story turns and the chat API (V2-S2a, V2-S2b)

- A turn is `{ id, role: "user" | "assistant", text, createdAt, updatedAt }`. `updatedAt` equals `createdAt` until the text is edited, then it is the time of the last edit. The id is `t_` plus 8 random characters, made by the client before the reply starts. `progress.json` becomes `{ schemaVersion: 2, turns: [...] }`.
- Summary chapters, proposals and change-log entries point at turn ids, never at array positions. V2-S2a converts old chapters (`lastIndex`) to `{ id, fromTurnId, toTurnId, text, updatedAt }` (`updatedAt` is the time the chapter was written or its text last changed; conversion uses one single time for every converted turn and chapter: it is the `createdAt` and `updatedAt` of each turn and the `updatedAt` of each chapter, so a converted save shows no chapter as "edited after summary"; the mark needs a turn's `updatedAt` strictly newer than the chapter's); V2-S9 adds `source` and `edited`.
- Retry makes a new assistant turn with a new id. The old id's pending proposals are discarded and its applied changes are offered for undo. Erase works the same way. Editing the text of a turn marks any chapter that covers it as "edited after summary" and does nothing else (V2-S2a). The mark is derived, not stored: it shows when a covered turn's `updatedAt` is newer than the chapter's `updatedAt`. It is separate from the chapter's `edited` flag (V2-S9), which means the owner edited the chapter text.
- **Continue** (no new player input) sends a hidden synthetic user line. It is not stored as a turn, so the last message is never an assistant message.
- New route `POST /api/ollama/chat-stream` calls `ollama.chat({ stream: true, messages })`. It uses the same newline-delimited stream and an absolute frontend URL on port 3001, like the old route. The frontend reads `chunk.message.content`. Every call sets `think: false` and drops any thinking text. The rule "a stream that ends without `done: true` is a failed generation" carries over.
- Stop is per request: the client sends a request id, and the story, world and summary calls each have their own abort. The old `generate-stream` route stays in V2-S2b because the summary modal still uses it; V2-S9 removed it (and `POST /api/summary/generate`); a summary draft is `POST /api/summary/draft`.
- Setting `replyLength`: `normal` or `short` (V2-S2b). `short` adds a rule to Rules: a few paragraphs, ending on the player's choice. V2-S15 extends it to `very_short`, `short`, `normal`, `long`, `very_long` (§3.4, §4.1), moves its control from Settings to the input area, and moves its rule out of Rules to the start of the last `user` message.

## 3. Data model

All files live in `node/data/live/`, are copied by full save, and have a seed in `node/data/seed/`. Ids are made on the server (turn ids on the client) and checked for format and uniqueness. Limits are checked on the backend.

### 3.1 Plot points (`plotpoints.json`, array of typed items)

Common fields: `id` (`pp_` + 8 chars; Characters, Locations and Story Bytes share this prefix), `type`, `rev` (integer, +1 on every change), `locked`, `archived`, `sample` (marks seed sample items so they can be hidden), `source` (`user` | `ai`), `createdAt`, `updatedAt`. There are no `triggers`.

| Type | Fields |
|---|---|
| Character | Name; Aliases (list); Age (free text); Skills (list of short items); Personality Traits (list); Appearance; Goal; Description (free text for anything that does not warrant its own field, for example allegiance); Pinned (true or false, set by hand); `isPlayer` (optional, V2-S14: the Player Character; absent means false) |
| Location | Name; Aliases (list); Ambience |
| Story Byte | Plot; Timestamp `{ year, day, timeOfDay }`; optional `locationId`; optional `characterIds` (list); `turnId` (empty for hand-made bytes); optional `legacyKeywords` (list of the old trigger words, editable; matched only by the stop-gap matcher between V2-S3 and V2-S5, shown but never matched from V2-S5 on) |

Limits: name 80 characters; text fields 600; lists at most 8 items of 40 characters each, except `legacyKeywords` (at most 50 items of 40 characters, so no old trigger is lost). A pinned Character card is placed first in the Mentions layer, whatever the scene, and is cut with that layer (§4.2). At most 3 Characters may be pinned; the UI refuses a 4th and the shared validator rejects a 4th; the editor, `/api/changes` and extraction `update` all use it.

**Player Character (V2-S14).** `isPlayer` is an optional boolean on Characters. At most one non-archived Character has it. An archived or sample Character may not have it, and a Player Character is not pinned (the editor unpins it when the flag is set; the pinned limit does not count it). Switching the flag to another Character is one `/api/changes` group (one undo). Archiving the Player Character clears the flag in the same change. The AI cannot set or clear it: the extraction schema has no such field and the validator drops it. An old file has no `isPlayer`, which means no Player Character.

### 3.2 Game state (`gamestate.json`)

```json
{ "schemaVersion": 2, "timeOfDay": "Evening", "day": "Third day of Harvest", "year": "412",
  "currentLocationId": "pp_e5f6a7b8", "presentCharacterIds": ["pp_a1b2c3d4"], "revision": 17 }
```

Day and Year are free text. `currentLocationId` is empty or points to a non-archived Location. `presentCharacterIds` points to non-archived Characters, at most 6. A write with an old `revision` gets 409 and the UI refetches. Archiving the current location (or a present character) is allowed only together with a write that clears the pointer; the UI shows this first.

### 3.3 Quests (`quests.json`)

`id` (`q_` + 8 chars), `rev`, `name`, `description`, `state` (`Inactive` | `Active` | `Completed` | `Failed`), `objectives` (each `{ id` (`o_` + 8 chars)`, text, state: pending | done | failed }`), `locked`, `sample`, `source`. The old `status` and `{ name, completed }` fields and the game state field `dayAndDate` are renamed in the story that changes them (V2-S4), with the data move done by the worker.

### 3.4 Settings (`ollamasettings.json`)

New: `worldUpdates` (`off` | `manual` | `review`), `worldModel`, `summaryModel`, `replyLength`, `contextBudgetWords`, `minRecentTurns` (default 3), `mentionTurns` (default 3), `cutOrder` (default `memory, summary, mentions`), `recentShare`, `summaryShare` (§6); V2-S15 `genre` (text, at most 100 characters, trimmed, one line, blank means unset) and `perspective` (`first`, `second`, `third`, or unset) and the new `replyLength` values; V2-S13 `theme` (`tavern`, `hud`, `storybook`, `terminal`; absent means `storybook`), removed again by V2-S17 (the server then answers a POST with `theme` with a 400). `systemInstructions` keeps its name and text and, from V2-S15, is the amendments appended to the built Rules; V2-S16 removes it and `summaryInstructions` (the server answers a POST that has either with a JSON 400) and adds `persona` (`game_master` or `storyteller`; absent means `game_master`) and `houseRules` (text, at most 1000 characters after trimming, newlines allowed, blank means unset). Which story adds what (storage and validation): V2-S2b `replyLength`; V2-S5 `contextBudgetWords`, `minRecentTurns`, `mentionTurns`, `cutOrder`; V2-S7 `worldUpdates`, `worldModel`, `summaryModel` (fields and validation); V2-S8 the Settings form: it shows `replyLength`, `contextBudgetWords`, `minRecentTurns`, `mentionTurns`, `cutOrder` and the three world settings, with the warning when `worldModel` differs from the story model (until then the owner edits `replyLength` and the context settings in the settings file); V2-S9 `recentShare`, `summaryShare` and their fields in the same form. `contextBudgetWords` defaults from `num_ctx` (about 55% of it, converted at roughly 0.7 words per token), so room is left for `num_predict`. V2-S5 tests the default. A word count is an estimate; the preview shows estimated tokens against `num_ctx`.

## 4. Context builder (V2-S5)

A pure module `src/utils/context.js` builds the chat messages. One `system` message holds Rules, Summary, Memory, Mentions and Scene in that order. The recent turns follow as real `user` and `assistant` messages. The player's input is the last `user` message; when `replyLength` is not `normal`, its rule is the first line of that message, a blank line before the input (V2-S15).

| Section | Position | Space | Cut order |
|---|---|---|---|
| Rules | 1st | small, fixed | never |
| Summary | 2nd | elastic | 2nd |
| Memory (old Story Bytes) | 3rd | elastic | 1st |
| Mentions | 4th | elastic, about 5 cards | 3rd |
| Scene | 5th | small, capped (§4.3) | never |
| Recent story | 6th | reserved floor of `minRecentTurns` (default 3) whole turns, then the rest of the budget | last, oldest turn first, never below the floor |
| Player's input | 7th | full | never |

**Cost.** A change of scene (time, location, present characters, quests) alters the system message, so Ollama cannot reuse its cached prompt after that point and recomputes the recent-story part. Stable parts (Rules, Summary) come first so that a turn with an unchanged scene reuses the most. This cost is accepted for better scene accuracy; V2-S2b and V2-S5 measure it and note the result in their tickets.

### 4.1 Layers

- **Rules until V2-S16:** built by one pure function `buildRules(settings)` (V2-S15): the options (genre, player perspective, in that order) followed by the `systemInstructions` text as amendments. Unset genre and unset perspective add nothing, so with no options the Rules are the old `systemInstructions` text unchanged. Rules is the first layer, so any change to the genre, the perspective or the amendments invalidates Ollama's cached prompt from the first token (one slow reply). The reply-length rule is not in Rules (it changes often): `buildReplyLengthLine(settings)` returns it and `buildContext` puts it at the start of the last `user` message, so changing it leaves the cache of every earlier message alone. The preview shows it as its own section, "Reply length", before "Player's input". Until V2-S15 the Rules are the `systemInstructions` text plus the reply-length rule.
- **Rules from V2-S16 (built):** `buildRules` joins, with one blank line, Common, Persona, Genre, Point of view and House rules; the first two are fixed texts from `src/utils/instructions.mjs`, and an unset part adds nothing. The Common text tells the model how to read the section headings below ("Previous story summary:", "Earlier events:", "Mentioned characters and places:", "Scene:", "Present characters:", "Active quests:" and the Player character label); it is built from the same heading constants as `context.js`. The `systemInstructions` amendments no longer exist. The preview's Rules section lists every part with its label. Summary and merge prompts use `SUMMARY_RULES` and `MERGE_RULES` from the same file.
- **Summary:** chapters, oldest first.
- **Memory:** Story Bytes only (not chapters). Bytes are not word-matched. Memory picks those linked to the current location or to characters present or mentioned, then the newest. Hand-made bytes (no `turnId`) are always eligible; a byte whose `turnId` lies inside a summarised range is skipped. Archived characters in `characterIds` are display only.
- **Scene:** time, day, year; the current Location card; the Player Character's card (V2-S14: always, labelled, whether or not it is in `presentCharacterIds`, shown once, not counted in the 6 present Characters, never a Mention or pinned card; compacted after the present Characters' cards); cards of present Characters; active quests with objective states. With no Player Character the prompt is unchanged.

### 4.2 Mentions

- Scan the last `mentionTurns` (default 3) turns plus the player's input.
- Match the Name and Aliases of non-archived Characters and Locations.
- Whole words only. A name that starts with a capital letter matches case-sensitively; a name that starts lowercase matches case-insensitively. A possessive (`Mira's`) counts as a whole-word match of `Mira`. Names with fewer than 3 letters or digits are skipped (punctuation and spaces do not count). A name of several words cannot match across two turns.
- Skip anything already in Scene. Most recent mention first. Cap at about 5 cards, each labelled "background, not in the scene".
- Pinned Characters (at most 3) are always included first, whatever the scene, and do not count toward the ~5 cap. A pinned Character already in Scene is not repeated. Pinned cards are cut together with the Mentions layer (third in the cut order), so they never push the never-cut parts out.
- Under space pressure a Character card loses fields in this order: Appearance first, then Skills, Age, Personality Traits, Goal; Description last.
- Aliases apply to Characters and Locations only. Old trigger words are kept as `legacyKeywords` on Story Bytes (V2-S3) and are not matched from V2-S5 on.

### 4.3 Budget

The allocator counts Rules, Scene, the floor of recent turns and the player's input first. These are never cut. Scene is capped: at most 6 present characters, at most 5 active quests shown, and compaction inside Scene uses the card order of §4.2 (Appearance, Skills, Age, Traits, Goal; Description is never taken out of Scene) and happens only after every cuttable part is gone and before sending is refused. If the never-cut parts alone exceed the budget, the builder does not cut silently: the preview shows the problem and sending is refused with a clear message. Cutting inside a turn never happens; whole turns only. Until V2-S9 writes summaries, the recent story is every turn after the last chapter, so in a long story with no summary it can use the whole budget and Memory, Summary and Mentions are cut first, in that order. The preview shows each section, what was included and why, word and estimated token counts, and what was cut. It shows a plain-text warning when the estimated tokens exceed `num_ctx`, and says so when it includes a reply that is still being written. The system message is left out when it would be empty.

## 5. Change log, proposals and undo (V2-S6 to V2-S8)

- **Writes.** Every write to plot points, game state or quests, from an editor or from an accepted AI change, goes through `POST /api/changes` `{ turnId?, changes[] }`. The route is generic over a whitelist of files with a validator per file: plot points, game state and quests at first (V2-S9 adds `summary`). Each change carries `baseRev` (the item's `rev`, or the game state `revision`) and may carry a `groupId`; a `groupId` belongs to one request, so a request that reuses an id still in the log gets 400 (once the group has been trimmed out of the log its id is free again). A mismatch on an ungrouped change gives 409 for that change only. Changes with the same `groupId` are all or nothing: one stale member gives 409 for the whole group and none of its changes is written. Accept sends a linked group as one batch with its `groupId`. A direct caller of `/api/changes` (an editor) mints a new `groupId` on any retry after the server may have written (a lost response, or a 409 after part of the request was written), because the old id is refused and an undone group's id counts too. Accept is not such a caller: the server builds the request from the stored proposal and removes the proposal in the same batch, so a repeat Accept after a lost answer gets 404 (never a reused id) and the client refetches. When Accept gets a 409, the proposal (or every proposal of the group) is marked "out of date" and offered for Decline (it is never applied).
- **Guarantee.** The server validates every change first, then writes all temp files, then renames them with the log last. A leftover journal is rolled forward at startup (the temp files are renamed into place; a crash before the journal was complete leaves only temp files, which are deleted). A batch is rolled back only when a rename fails while the server is running (the files already replaced are restored from backups). Temp files and the journal are not fsynced, so a power loss (not a process crash) is not covered. One in-process mutex per file set serialises writes, so two Accept clicks or an accept plus an undo cannot interleave.
- **Log** (`changelog.json`, newest last, capped at 1000 entries or 2 MB, whichever comes first; the oldest go first and a group goes out whole; undo and Save trim an over-cap log the same way): `{ id, turnId, groupId, at, source: user|ai, file, target, op: create|update|archive|set|delete, before, after, status: applied|undone }` (`delete` only for quests, which have no `archived` field; an undone entry also has `undoneAt`, and an undone create has `cleared`, the links it cleared). `before` is null for a create and `after` is null for a delete.
- **Undo** goes newest first: only the newest applied entry of a target can be undone, or the UI offers to undo the newer ones with it. The same holds for a group: undoing a group offers to undo newer entries on any member's target. Undoing a create archives the item and, in the same batch, clears links that point at it (location, present characters, Story Byte links); the UI shows this first. If a target changed since (`after` no longer matches), the UI asks before overwriting. Undo of one member of a group alone is not allowed: undo reverts the whole group, and entries of a group share its `groupId` (empty or absent for ungrouped entries), and a group undo is one batch. There is no redo. Undoing a quest delete appends the quest at the end of the list (its old position is not kept). A log entry whose turn was erased shows "turn removed".
- **Proposals** (`proposals.json`, not capped, in the seed list and in full save): `{ id, turnId, createdAt, groupId, change, baseRev, status: pending|declined|stale }`. Accept calls `POST /api/proposals/accept { id }`: the server builds one `/api/changes` request from the proposal (or its whole linked group) against the files as they are now, writes it, and removes the proposal. Game state and quest proposals carry a `delta` (what to change and the value they saw, `from`) and no `baseRev`, so accepting one never makes another stale; one is out of date (409 `stale`, marked `stale`) only when the owner changed the same thing since (the current value is neither `from` nor already the new value). Creates and plot point updates keep their `baseRev`. Declined proposals are kept for 5 turns, so the same change is not proposed again. A `stale` proposal (shown as "out of date") is kept on Decline like any decline (status `declined`, 5 turns), so it is not re-proposed. It is not counted in "N pending changes" and not included in Accept all. Retry or erase of the turn discards its proposals (V2-S8) and offers undo of its applied changes; the log shows "turn removed" for its entries (V2-S6).
- **Extraction ops** (V2-S7): `set_game_state` (time, day, year), `set_location`, `character_enters`, `character_leaves` (one at a time), `create` and `update` for Character, Location and Story Byte, `create_quest`, `set_quest_state`, `add_objective`, `set_objective_state`. List fields on `update` are appended with the cap, never replaced. No delete, no edit of `locked` items. The owner accepts or declines each change on its own, so a turn gives separate proposals: one `time` proposal (time of day, day and year together), one for the location, one for each character entering or leaving, one for each quest state change, each new objective and each objective state change, and one per plot point item (several ops on one item merge, since `/api/changes` refuses two changes to one target). Proposals are linked (same `groupId`) only where one depends on a create of the same answer, for example a created Location and the move there. A create of an existing name (compared after Unicode NFKC, without zero-width characters, with one space between words and no trailing dot, ignoring case) becomes an update; archived items are ignored by this rule, so a create with an archived item's name makes a new item. Proposals are built against the files as they are when the model's answer arrives, so an owner edit made during the call can be part of a proposal's `value` (Accept still checks it). Batch-local ids (`new1`, `new2`) let one batch refer to an item it creates; the group is accepted or declined together, and the server checks again on accept.
- **Validator limits** (each has a test in V2-S7): 8 ops and 3 creates per turn; list fields are appended, not replaced; enums, lengths and counts; no backwards quest state; ids must exist; no-op changes dropped. Dropped ops are listed, never lost silently. `isPlayer` is never accepted from the AI (V2-S14): the field is dropped and listed. From V2-S14 the extraction prompt names the Player Character when one is set, and from V2-S15 it says that "I" or "you" is the player's character when the perspective is first or second person.
- **Blocking.** The extra call must not block play: a running update is cancelled when the owner sends the next message (§1.3), the same `num_ctx` is used as for the story call so the model is not reloaded, and a `worldModel` different from the story model shows a warning in Settings (V2-S8). A count chip "N pending changes" shows beside the input. Pending proposals never enter the prompt.
- **Failure.** One retry on invalid JSON, then a "world update failed, Retry" chip. The story is never blocked.

## 6. Auto summary (V2-S9)

Chapter: `{ id, fromTurnId, toTurnId, text, updatedAt, source: "ai" | "user" | "merge", edited, rev }` (`rev` is the revision `/api/changes` needs for `baseRev`; `updatedAt` moves only when the text changes). Chapters are contiguous and in order, and never cover the last `minRecentTurns` turns. Retry or erase that reaches into a chapter's range asks first, then moves `toTurnId` back (undoable; this does not change the chapter's `updatedAt`); it never deletes chapter text. If the write of that move fails, the turn is not erased. Changes disables Undo of that move once the turn it would restore is gone. `/api/changes` refuses two chapters that start or end on the same turn (it cannot see turn order, so it checks nothing else).

| Item | Value |
|---|---|
| Trigger | Recent story is above `recentShare` (default 0.6) of the budget, or the owner presses "Summarize now" |
| Draft size | The oldest turns above the floor, up to about 1500 words per draft; a larger gap is done in several drafts, one after another |
| Stop point | A draft aims to bring recent story down to about half of `recentShare`, so one draft is not retriggered by the next turn |
| Decline | Writes nothing; no new automatic draft for 5 turns (the button still works) |
| Pending draft | The turns stay in the prompt until accepted; a banner and the preview show that turns X to Y are pending a summary. Cutting never waits for the owner |
| Edit | The draft is editable before accept. Accepted chapters stay editable through the change log |
| Merge | When Summary is above `summaryShare` (default 0.2), a merge proposal covers the oldest contiguous run of chapters and leaves the newest 2 apart, with input up to about 2000 words. Range is first `fromTurnId` to last `toTurnId`, `source: "merge"`. The prompt says to keep the facts of edited chapters. It is also an editable proposal; undo restores the originals |
| Model | `summaryModel`; runs only when no world update is running |
| Priority | Neither call blocks play. A draft, a merge and a world update never run together (one wins), and Summarize now and Merge older chapters are off while a reply streams or a retry runs. Two world updates with different run ids can still run together on the server (the client never starts two). Sending a new story message cancels a running draft or merge (as it does a world update); the auto trigger starts it again after the reply. A world update that starts while a draft runs cancels the draft first (the world update wins; the draft is asked for again later). A draft is refused while a world update runs |
| Answer check | A draft or merge answer that is empty, or over `textMax`, is retried once; a merge answer longer than the chapters it replaces is also retried once, then refused (502 `invalid_output`) |

## 7. Load Game, saves and data rewrite

- Load is all or nothing: files are copied into a temp folder, checked, then renamed into `live/`.
- A file missing from a save (older save) resets the live file to its seed; it never keeps the previous game's file.
- Proposals travel with the save. A running story, world or summary call is cancelled on load; a late result is dropped (each run has a run id, like `generationRef` today), and accept checks that the turn id exists.
- Existing `live/` and `saved_games/` files are rewritten once to the new format by the worker of the story that changes it, as part of that story. The worker first copies the originals to `/tmp` as a backup (never into `node/data/`). No server migration code, no stray files in `node/data/`.

## 8. Stories

| Order | Story | Size | Depends on |
|---|---|---|---|
| 1 | V2-S1 Foundations | M | none |
| 2 | V2-S3 Typed plot points | L | V2-S1 |
| 3 | V2-S4 Game state, location, quests | M | V2-S3 |
| 4 | V2-S2a Turn ids and roles | M | V2-S1 |
| 5 | V2-S2b Chat API | M | V2-S2a |
| 6 | V2-S5 Context builder and prompt preview | L | V2-S2b, V2-S3, V2-S4 |
| 7 | V2-S6 Change log and undo | L | V2-S2a, V2-S3, V2-S4 |
| 8 | V2-S7 Proposal engine and scoring kit | L | V2-S5, V2-S6 |
| 9 | V2-S8 Review screen | L | V2-S7 |
| 10 | V2-S9 Auto summary | L | V2-S2a, V2-S5, V2-S6, V2-S7, V2-S8 |
| 11 | V2-S10 Optional semantic memory search | M | V2-S5 |
| 12 | V2-S11 UI/UX design and screenshot tooling | L | all earlier stories (V2-S1 to V2-S10) |
| 13 | V2-S12 UI/UX refresh and shared design system | L | V2-S11 |
| 14 | V2-S14 Player Character | M | V2-S3, V2-S5, V2-S6, V2-S7, V2-S12 |
| 15 | V2-S15 System prompt builder | M | V2-S5, V2-S7, V2-S12, V2-S14 |
| 16 | V2-S13 Visual themes (four styles, Storybook by default) | L | V2-S12, V2-S14, V2-S15 |
| 17 | V2-S16 AI engine personas and fixed instructions | M | V2-S9, V2-S13, V2-S14, V2-S15 |
| 18 | V2-S17 Tavern Parchment is the one UI | L | V2-S16 |

V2-S11 comes after all features, and V2-S12 (owner request, 2026-12-18) refreshes the look and the shared components on top of it. Functionality is built first and the UI is designed and polished from the built features. V2-S3 and V2-S4 come right after V2-S1 so the owner gets hand-edit value early. V2-S14 and V2-S15 (owner requests, 2026-12-18) follow V2-S12 because they change the Character form and the Settings form, so the themes are built on the final screens. V2-S16 (owner request, 2026-12-18) follows V2-S13 and replaces the free-text rule boxes with fixed texts and a persona; its screenshot run happens once at the end of the story. V2-S13 was last until then (owner ruling: UI polish last): its stage 1 made four style mockups (`feature/v2-s13-style-mockups`), and stage 2 (owner request and correction, 2026-12-18) turns all four into themes with a picker in Settings. The default is Storybook, which replaces the V2-S12 look. Sizes: M about a day, L several days.

## 9. Not in 2.0

Auto mode for AI changes, AI delete of items, redo after undo, tool calling, retrieval over summary chapters, a database, hosted-model features.

## 10. Open questions and defaults

The owner can change each default below later; each is one constant or one small rule in the code.

- Player Character: absent `isPlayer` means no Player Character; its card goes after the location card in Scene; it is compacted after the present Characters; Memory selection does not use it.
- Prompt builder: reply lengths `very_short`, `short`, `normal`, `long`, `very_long`; hint thresholds for `num_predict` 700 (long) and 1200 (very long); for an owner on `short` the short rule moves from the end of Rules to the start of the last user message (one cache miss).
- Look: one look, Tavern Parchment (V2-S17). There is no theme setting; a later change of look is a change of tokens in `:root`.

- Undone AI-created characters and locations are hidden (archived), not removed.
- Memory holds Story Bytes only, not summary chapters.
- V2-S7 scores the owner's story model plus one other, by hand, and notes the results in its ticket; the kit has no model list.
- An empty new world starts with no location; the first AI batch can create one and move there as a linked group. There is no "new game" action in 2.0; the owner deletes `live/<name>.json` files and restarts, as today.
