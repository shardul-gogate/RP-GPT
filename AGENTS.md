# AGENTS.md

Guidance for AI coding agents (Claude Code, Cursor, Kiro, etc.) working in this repository. `CLAUDE.md` imports this file.

## Where to read first

Detail lives in `docs/`. Read the file that matches your situation.

| Situation | Read first |
|---|---|
| Starting or resuming work, or asked "where are we?" | [docs/TICKETS.md](docs/TICKETS.md): status table and the current story's ticket |
| Implementing a story | The story's section in [docs/STORIES.md](docs/STORIES.md) and §1 (merge gates, branching) |
| Changing a ticket's status or checklist, or adding an "Other tickets" row | [docs/ai/ticketing.md](docs/ai/ticketing.md) |
| Adding, splitting, re-ordering or re-sizing a story | [docs/ai/storying.md](docs/ai/storying.md) |
| Working on a `V2-Sn` story, or needing a V2 decision, data model or prompt layout | [docs/V2_PLAN.md](docs/V2_PLAN.md), then the story in [docs/STORIES.md](docs/STORIES.md) §3 |
| Building a V2 screen (plain and working; polish is last), or, in V2-S11 only, designing the UI and adding Storybook stories and screenshots | [docs/V2_UI.md](docs/V2_UI.md) (a draft until V2-S11), then the story in [docs/STORIES.md](docs/STORIES.md) §3 |
| Understanding the code | The Architecture sections below |

## Working rules

1. One story in flight at a time, in the order set in `docs/TICKETS.md`. Version 2 stories (`V2-Sn`) branch from `rpgpt-v2` as `feature/v2-sNN-short-name` and merge back into it; `main` is untouched until release.
2. Gates before a story merges are listed in `docs/STORIES.md` §1. Both test suites exist now (root and `node/`).
3. Keep `docs/TICKETS.md` current and tell the user the current and next story at session start (rules in `docs/ai/ticketing.md`).

## What this is

RP-GPT is a browser-based AI text-adventure game master. A React frontend talks to a small Express backend, which proxies prompts to a locally-running (or remote) [Ollama](https://ollama.com/) instance and persists all game data as flat JSON files on disk. There is no database.

## Commands

Two separate npm projects must run together — a React dev server (root) and an Express API server (`node/`).

```bash
# Install dependencies (run once, in both locations)
npm install
cd node && npm install && cd ..

# Run both servers at once
./exec/run.sh      # macOS/Linux
exec\run.bat       # Windows

# Or run them separately:
npm start          # root: React dev server on :3000 (proxies /api to :3001)
cd node && npm start   # node/: Express server on :3001
```

- Frontend tests: `CI=true npm test -- --watchAll=false` (Create React App / Jest + React Testing Library). Tests sit next to the code as `*.test.js(x)`.
- Backend tests: `cd node && npm test` runs `node --test --test-force-exit test/*.test.mjs` (built-in runner, no extra dependencies; force-exit so a stuck stream fails a test instead of hanging the run). Tests start the route modules on an ephemeral port and call them with `fetch`. [test/helpers.mjs](node/test/helpers.mjs) sets `RPGPT_DATA_DIR` to a temp directory before `constants.js` loads, so tests never touch `node/data`. Import it first in every backend test file.
- Frontend build: `npm run build`.
- No lint command is wired up beyond the CRA-embedded `eslintConfig` (`react-app`, `react-app/jest`) in the root [package.json](package.json).
- `RPGPT_DATA_DIR` overrides the backend data root (default `node/data`), which holds `live/` (the playing files) and `saved_games/`. Seeds always come from `node/data/seed`. A relative path resolves against the current working directory.
- Ollama must be running separately (`ollama pull mistral-nemo` or similar) for anything that calls the AI to work. `OLLAMA_URL` env var overrides the default `http://localhost:11434` used by the backend (see [node/utils/constants.js](node/utils/constants.js)).

## Architecture

The sections below describe the code on `main` today. Version 2 changes several of them; each `V2-Sn` story updates the affected section in its own PR. Until then, read [docs/V2_PLAN.md](docs/V2_PLAN.md) for what is coming:

- **Persistence:** new live files (`proposals.json`, `changelog.json`), typed plot points, a richer game state, and an all-or-nothing Load Game that resets a file missing from a save to its seed. Every new live file needs a seed in `node/data/seed/` and an entry in the full-save file list. Old plot points become Story Bytes with their triggers kept as `legacyKeywords` (aliases exist on Characters and Locations only).
- **Frontend state:** turns get ids and roles, and the frontend writes through one change route instead of per-resource POSTs.
- **Prompt construction:** trigger matching in `src/utils/prompt.js` is replaced by the layered context builder (`src/utils/context.js`) in V2-S5. Story turns already use Ollama `/api/chat` (V2-S2b, see below).
- **Streaming:** story turns use `chat-stream` (V2-S2b); `generate-stream` stays for the summary modal until V2-S9 removes it. World updates and summaries are separate calls whose results are proposals the owner accepts or declines.

### Two servers, one proxy

- **Root** (`src/`): React 19 app (Create React App). `package.json` sets `"proxy": "http://localhost:3001"` so relative `/api/...` calls from the frontend reach the Express backend during `npm start`.
- **`node/`** (`node/server.js` starts the app built by `createApp()` in `node/app.js`, which tests also use): Express app registering one router module per resource from `node/routes/*.js`. Each route file is self-contained (reads/writes one JSON file, or proxies to Ollama) and registered in `server.js` via a `registerX(app)` function.
- Frontend API paths live in [src/utils/constants.js](src/utils/constants.js); backend paths/file locations live in [node/utils/constants.js](node/utils/constants.js). These two files must be kept in sync manually — there's no shared source of truth. Note `Api_Ollama_Generate_Stream` on the frontend is a full absolute URL (bypasses the CRA proxy, since it's a streamed response), while every other frontend API path is relative.

### Persistence model: flat JSON files, no DB

All live game data lives in `node/data/live/*.json` (plot points, quests, game state, message progress, Ollama settings, summary — see `FilePaths` in [node/utils/constants.js](node/utils/constants.js)). Every resource route (`plotPoints.js`, `quests.js`, `gameState.js`, `progress.js`, `settings.js`, `summary.js`) follows the same shape: `GET` reads the whole file via [readFile](node/utils/fileHelpers.js), `POST` validates the body ([validateResourceBody](node/utils/validator.js): array or object as the resource needs, at most 5 MB, quests are checked by [worldValidator.js](node/utils/worldValidator.js) (below), plot points are checked field by field by [plotPointValidator.js](node/utils/plotPointValidator.js) (see below), settings need `ollamaModel` and, when present, `replyLength` of `normal` or `short` (absent means `normal`, so no data rewrite was needed; the owner sets `short` in `live/ollamasettings.json` until V2-S8 adds the form, and the Settings modal keeps fields it does not show); otherwise a JSON 400 and the file is untouched) and overwrites the file wholesale via `writeFile`, which writes a temp file and renames it, so a failed write keeps the old file. `writeFile`, Save and the Load Game swap share one in-process lock (`withWriteLock`), so a late write cannot land in a `live/` that a load is replacing (`readFile` takes it too, so a GET never sees a half-swapped `live/`). Load Game rejects a save whose `ollamasettings.json` has no `ollamaModel`; v1 always wrote it, and an older save without it must get one added by hand. Old quests (before V2-S4) are converted by `node exec/convert-gamestate-quests.mjs node/data` (see below); `exec/add-ids.mjs` only adds uuid ids and no longer makes a quest valid. Old-format plot points (no `type`, uuid ids) are not fixed by that script: its ids fail the plot point validator, so use `node exec/convert-plotpoints.mjs node/data` instead, which turns each one into a Story Byte. Both are run by hand; the server has no migration. Its staging folders `node/data/live.*` are git-ignored. There is no partial-update/patch semantics anywhere — the frontend always sends the full array/object it wants persisted.

**Seeds:** the live files are git-ignored. Sample content is tracked in `node/data/seed/`. On startup, [ensureDataFiles](node/utils/fileHelpers.js) creates any missing `live/` file from the seed and never overwrites an existing one. The server reads and writes only `live/`; there is no migration. A `live/` that is a symlink, a regular file, or a symlink at `live/<name>.json` stops startup with a clear error. To reset a file (including a corrupt one, which makes GET return 500), delete `live/<name>.json` and restart the server. **One-time step for existing users** (files from before S7 sit directly in `node/data/`; move them by hand once, otherwise the server starts from the seeds): `cd node/data && mkdir -p live && mv gamestate.json ollamasettings.json plotpoints.json progress.json quests.json summary.json live/`. The old `node/data/*.json` paths stay git-ignored, so an unmoved file does not show in `git status`. The server can be started from any directory: all data paths come from [node/utils/constants.js](node/utils/constants.js). The server port can be set with `PORT` (default 3001), but the frontend streaming URLs in `src/utils/constants.js` hard-code port 3001, so generation only works on 3001.

Plot points and quests carry an `id` (made in the browser; plot points use `newPlotPointId`, `pp_` plus 8 letters or digits); the hooks edit by id.

**Typed plot points (V2-S3).** `plotpoints.json` is an array of `character`, `location` and `story_byte` items (fields and limits: V2_PLAN §3.1). [plotPointValidator.js](node/utils/plotPointValidator.js) checks every field, rejects unknown fields (so no `triggers`, and `aliases` only on Characters and Locations), checks Story Byte links, and allows at most 3 pinned (non-archived) Characters. It runs for the resource route and Load Game, and V2-S6/S7 reuse it on the array a change produces. The limits are `PlotPointLimits` in both `constants.js` files (a backend test compares them). Items are archived, never deleted (`usePlotPoints.setPlotPointArchived`). Old plot points (`{ id, description, triggers }`) are converted once with `node exec/convert-plotpoints.mjs node/data` (live and every save; back up first; idempotent; each old plot point becomes a Story Byte with its trigger words in `legacyKeywords`, and a description over 600 characters is split, so nothing is lost). Until V2-S5 the old matcher (`getTriggeredPlotPoints`) matches Story Bytes by `legacyKeywords`; Characters and Locations do not reach the prompt before V2-S5. A save in the old format is refused by Load Game with a 400 until it is converted.

"Full save" / "load" ([node/routes/fullSave.js](node/routes/fullSave.js)) copies that entire set of JSON files from `node/data/live/` into, and back out of, `node/data/saved_games/<name>/` (a save's folder holds the files directly, so saves made before S7 still load). Load is all or nothing: each file is read from the save (a file the save lacks comes from the seed), checked with the same validator, written to a staging folder beside `live/`, and the folder is renamed into place; a failure leaves `live/` as it was (400 for a corrupt or invalid save file). Save/load names are validated by [validGameName](node/utils/validator.js) to block path traversal (`..`, `/`, `\\`), control characters, blank names and more than 100 characters, since the name becomes a directory name. The saved-game browser adds `GET /api/savedgames` (name + last-modified, newest first; only real directories), `POST /api/savedgames/rename` (refuses an existing name, 409; a case-only rename of the same save is allowed) and `POST /api/savedgames/delete`; the last two act only on a real directory directly inside `saved_games` (symlinks and stray files give 404). Full save refuses a symlink or file at the target (409) and load gives 404 for a missing save or symlink. A missing or malformed JSON body gives a JSON 400. The Save/Load dialog is [SavedGamesModal.jsx](src/components/SavedGamesModal.jsx), fed by `useFullSave`.

### Frontend state: one hook per backend resource

`src/hooks/` mirrors the backend resources 1:1 (`usePlotPoints`, `useQuests`, `useGameState`, `useGameProgress`, `useSettings`, `useSummary`, `useFullSave`, `useOllama`). Each hook owns fetching its resource on mount and exposing save/update/delete functions that call `src/utils/api.js`. [GameMaster.jsx](src/GameMaster.jsx) is the top-level component that wires all these hooks together and owns the live `turns` array (the story transcript, see below) in local state; it is persisted by the autosave after a generation, by `saveHistory`/quick-save, and by full save.

`src/utils/api.js` is the single fetch wrapper: `handleResponse` expects the backend's `{ ok, message, data }` envelope, shows a toast on `message`/error via `react-hot-toast`, and unwraps to `data`. `postStream` is separate — it reads the raw streamed response body chunk-by-chunk (used only for Ollama generation) instead of parsing one JSON envelope.

### Prompt construction ([src/utils/prompt.js](src/utils/prompt.js))

This is the core "game master" logic, entirely on the frontend:
- `buildGamePrompt` assembles what gets sent to Ollama: an optional running `summary` (chapters), a word-budgeted window of the text of recent turns (`getContextMessages`, capped in words not messages/tokens), active quests text, "triggered" plot points, and current `gameState` (day/time).
- Plot points are surfaced to the model via **trigger matching**, not always-on injection (stop-gap until V2-S5): `getTriggeredPlotPoints` scans the context+latest input+quest text for each non-archived, non-sample Story Byte's `legacyKeywords` and only includes it if it matches strongly enough (either one keyword appearing ≥2 times, or ≥2 distinct keywords matching at least once). This keeps prompts small as plot points grow.
- Summaries are chapter-based: once a summary "chapter" is saved (`useSummary`/`SummaryModal`), `buildGamePrompt` only includes turns *after* that chapter's last turn (`toTurnId`) as live context, relying on the summary text to cover everything earlier. `buildSummaryPrompt` builds the input for *generating* a new summary chapter (everything since the last saved chapter).

### Streaming generation flow

Each generation sends a `streamId` (from `newId`); `/api/ollama/stop` takes `{ streamId }` and ends only that stream (both calls answer 400 without one). After a generation ends normally or is stopped, `GameMaster` autosaves the transcript through `useGameProgress`; a failed or load-cancelled generation does not. The built prompt is not logged.

`useOllama.generateChat` → `api.postStream` → backend `/api/ollama/chat-stream` ([node/routes/ollama.js](node/routes/ollama.js)) which checks the body (model, `messages` with roles `system`/`user`/`assistant`, the last one `user`), calls `ollama.chat({ model, messages, options, stream: true, think: false })` and writes newline-delimited JSON chunks to the HTTP response, dropping any `message.thinking`. [buildChatMessages](src/utils/prompt.js) makes the messages: one `system` message (rules from the settings, the `replyLength` `short` rule, summary, active quests, triggered plot points, day and time) and then the recent turns with their roles, ending with the player's input. Continue (the last turn is the assistant's) ends the list with a hidden user line, `CONTINUE_LINE`, that is never stored as a turn. The frontend buffers by line, JSON-parses each complete line, and appends `chunk.message.content` into the reply turn as it arrives (see `handleStream` in `GameMaster.jsx`). `chunk.done === true` signals end of generation; a stream without it is a failed generation. The old `generate-stream` route (`chunk.response`) is shared code with `chat-stream` (`runStream`) and serves only the summary modal until V2-S9.

**Game state and quests (V2-S4).** `gamestate.json` is `{ schemaVersion: 2, timeOfDay, day, year, currentLocationId, presentCharacterIds, revision }` (V2_PLAN §3.2) and `quests.json` is an array of `{ id (q_ + 8), rev, name, description, state (Inactive | Active | Completed | Failed), objectives [{ id (o_ + 8), text, state (pending | done | failed) }], locked, sample?, source }` (§3.3). Both are checked by [worldValidator.js](node/utils/worldValidator.js) (own properties only, never throws; limits `GameStateLimits` and `QuestLimits` in both `constants.js` files, compared by a backend test). `POST /api/gamestate` takes the whole state with the `revision` the client read: a different revision gets 409 and nothing is written, otherwise the server stores `revision + 1` and answers with the saved state (`useGameState.saveGameState` refetches on any failure). The current location must be a non-archived Location and present characters (at most 6) non-archived Characters: the game state route, the plot point route and Load Game all check this. `POST /api/plotpoints` therefore refuses (409) a write that archives the current location or a present character; `POST /api/plotpoints/archive` `{ plotPoints, gameState }` writes the game state that clears the pointer (revision checked) first and then the plot points (`usePlotPoints.archiveAndClear`; `GameMaster` asks with `window.confirm` first). V2-S6 replaces this route with `/api/changes`. The editor is the `GAME_STATE` large modal (`GameStateModal`); `WorldPanel` and `LocationChip` are read-only views in `GameMaster`. Old game state (`dayAndDate`) and old quests (`status`, `{ name, completed }`) are converted once with `node exec/convert-gamestate-quests.mjs node/data` (live and every save; back up first; idempotent; `Finished` becomes `Completed`; a file that does not fit is left untouched and the exit code is 1). Load Game refuses a save in the old format with a 400 until it is converted. Until V2-S5 the prompt only gets the day, year and time line and the active quests; location and present characters reach it in V2-S5.

### Ollama status banner

`useOllamaStatus` calls `GET /api/ollama/health` (answers `{ ok, data: { reachable, url } }`, always 200, 2s timeout, credentials stripped from the URL). Credentials in `OLLAMA_URL` (`http://user:pw@host`) are split out and sent as Basic auth, and every Ollama error body (`/models`, `chat-stream`, `generate-stream`, summary generate) is redacted so they are never echoed. It checks on mount and on tab focus, every 45s while healthy, and at 5s doubling to 30s while unreachable; it stops while the tab is hidden. `OllamaBanner` (role `alert`, not dismissible) shows while `reachable === false`. Only timer-driven failures count toward the backoff, not Retry or focus checks. A failed generation calls `recheck`; a stream that ends without `done:true` counts as failed ("Generation ended early"); a user stop does not. The models fetch is always silent, and no error toast is shown while the banner is up (the error still appears in the story). `api.postStream` rejects on failure and never toasts; `api.get(url, { silent: true })` skips toasts. All backend routes use one client from [node/utils/ollamaClient.js](node/utils/ollamaClient.js), which reads `OLLAMA_URL`.

### Modals

Two categories, driven by enums in [src/utils/enums.js](src/utils/enums.js): `useSmallModal` (the Save/Load saved-game browser) and `useLargeModal` (full-screen editors — Plot Points, Quests, Game state, Settings, Summarize; the Plot Points modal has a type filter and one form per type, and uses `useModalFocus` for focus, Tab and return-focus), switched on `LargeModalTypeEnum`/`SmallModalTypEnum`. Adding a new large modal means adding an enum value, a hook branch in `useLargeModal` usage in `GameMaster.jsx`, and a component under `src/components/`.

**Turns and chapters (V2-S2a).** `progress.json` is `{ schemaVersion: 2, turns: [{ id (t_ + 8, made by the client before the reply starts), role (user | assistant), text, createdAt, updatedAt }] }` (V2_PLAN §2) and `summary.json` is an array of chapters `{ id (c_ + 8), fromTurnId, toTurnId, text, updatedAt }`; both times are `toISOString()` strings. [turnValidator.js](node/utils/turnValidator.js) checks them (own properties only, never throws, no unknown fields; `TurnRoles` in both `constants.js` files, compared by a backend test). It checks shape only: that a chapter's turn ids exist in the transcript is not checked, because the two files are written at different times. `updatedAt` of a turn equals `createdAt` until the owner edits the text (streamed text does not count); a chapter is "edited after summary" when a turn it covers has an `updatedAt` strictly newer than the chapter's (derived in [turns.js](src/utils/turns.js), shown in the Summarize modal, never stored). Edit, erase and retry act by turn id; retry and continue make a new reply turn with a new id. Erasing or retrying the last turn moves a chapter that ended on it back one turn without touching the chapter's `updatedAt`; if that turn is the only turn of a chapter the erase is refused (V2-S9 will ask first). The prompt text is unchanged: only the text of the turns reaches `buildGamePrompt`. Old transcripts (array of strings) and old chapters (`{ text, lastIndex }`) are converted once with `node exec/convert-turns-chapters.mjs node/data` (live and every save; back up first; idempotent; one conversion time for every turn and chapter; roles alternate user, assistant from the first message, so a transcript that used Continue gets the wrong role after it; a summary that cannot be expressed as ranges leaves that folder untouched and exits 1). The server has no migration code and refuses the old formats with a message naming the script.
