import { fileURLToPath } from "url";
import path from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// RPGPT_DATA_DIR sets the data root, which holds live/ (the playing files) and saved_games/. Default: node/data.
// seed/ always comes from node/data/seed. Before S7 the live files sat directly in the data root; the server ignores them.
export const DataDir = process.env.RPGPT_DATA_DIR ? path.resolve(process.env.RPGPT_DATA_DIR) : path.join(__dirname, "../data");
export const SeedDir = path.join(__dirname, "../data/seed");
export const LiveDir = path.join(DataDir, "live");
export const SavedGamesDir = path.join(DataDir, "saved_games");

const FilePath_PlotPoints = path.join(LiveDir, "plotpoints.json");
const FilePath_Quests = path.join(LiveDir, "quests.json");
const FilePath_GameState = path.join(LiveDir, "gamestate.json");
const FilePath_Progress = path.join(LiveDir, "progress.json");
const FilePath_OllamaSettings = path.join(LiveDir, "ollamasettings.json");
const FilePath_Summary = path.join(LiveDir, "summary.json");
const FilePath_ChangeLog = path.join(LiveDir, "changelog.json");
const FilePath_Proposals = path.join(LiveDir, "proposals.json");

const Api_Base = "/api/";
const Api_PlotPoints = Api_Base + "plotpoints";
const Api_Quests = Api_Base + "quests";
const Api_Changes = Api_Base + "changes";
const Api_Changes_Undo = Api_Changes + "/undo";
const Api_GameState = Api_Base + "gamestate";
const Api_Progress = Api_Base + "progress";
const Api_FullSave = Api_Base + "fullsave";
const Api_LoadGame = Api_Base + "loadgame";
const Api_SavedGames = Api_Base + "savedgames";
const Api_SavedGames_Rename = Api_SavedGames + "/rename";
const Api_SavedGames_Delete = Api_SavedGames + "/delete";
const Api_World_Extract = Api_Base + "world/extract";
const Api_World_Cancel = Api_Base + "world/cancel";
const Api_Proposals = Api_Base + "proposals";
const Api_Proposals_Status = Api_Proposals + "/status";
const Api_Proposals_Remove = Api_Proposals + "/remove";
const Api_Proposals_Accept = Api_Proposals + "/accept";
const Api_Ollama_Models = Api_Base + "ollama/models";
const Api_Ollama_Health = Api_Base + "ollama/health";
const Api_Ollama_Chat_Stream = Api_Base + "ollama/chat-stream";
const Api_Ollama_Stop = Api_Base + "ollama/stop";
const Api_Settings = Api_Base + "settings";
const Api_Summary = Api_Base + "summary";
const Api_Summary_Draft = Api_Summary + "/draft";
const Api_Summary_Cancel = Api_Summary + "/cancel";

// Limits for typed plot points (V2_PLAN §3.1). Keep in sync by hand with PlotPointLimits in src/utils/constants.js (a backend test compares them).
export const PlotPointLimits = { "nameMax": 80, "textMax": 600, "listMax": 8, "listItemMax": 40, "legacyKeywordsMax": 50, "idMax": 100, "pinnedMax": 3 };

// Limits for game state and quests (V2_PLAN §3.2, §3.3). Keep in sync by hand with GameStateLimits and QuestLimits in src/utils/constants.js (a backend test compares them).
export const GameStateLimits = { "fieldMax": 80, "presentMax": 6 };
export const QuestLimits = { "nameMax": 80, "textMax": 600, "objectivesMax": 10, "objectiveTextMax": 200 };

// Context builder settings and constants (V2_PLAN §3.4, §4). Keep in sync by hand with ContextLimits in src/utils/constants.js (a backend test compares them).
// budgetShare and wordsPerToken give the default contextBudgetWords (num_ctx * 0.55 * 0.7); defaultNumCtx is used when num_ctx is not set.
export const ContextLimits = { "budgetWordsMin": 200, "budgetWordsMax": 200000, "minRecentTurnsMin": 1, "minRecentTurnsMax": 20, "mentionTurnsMax": 20, "defaultMinRecentTurns": 3, "defaultMentionTurns": 3, "layers": ["memory", "summary", "mentions"], "budgetShare": 0.55, "wordsPerToken": 0.7, "defaultNumCtx": 4096, "mentionCap": 5, "sceneQuestsMax": 5, "nameMinLetters": 3 };

// Change log and /api/changes (V2_PLAN §5). Keep in sync by hand with ChangeLimits in src/utils/constants.js (a backend test compares them).
// logEntriesMax and logBytesMax cap changelog.json; changesMax caps one request. files lists the whitelist and the operations each accepts.
export const ChangeLimits = { "logEntriesMax": 1000, "logBytesMax": 2097152, "changesMax": 50, "idMax": 100, "files": { "plotpoints": ["create", "update", "archive"], "gamestate": ["set"], "quests": ["create", "update", "delete"], "summary": ["create", "update", "delete"] } };

// AI proposal engine (V2_PLAN §5). Keep in sync by hand with WorldLimits in src/utils/constants.js (a backend test compares them).
// opsMax and createsMax are per extraction (one turn); inputListMax bounds what is read from one list of model output; droppedListMax bounds the dropped list;
// declinedKeepTurns is how long a declined proposal blocks the same change; proposalsMax caps proposals.json; replyMax and playerMax cap the texts sent to extract.
export const WorldLimits = { "opsMax": 8, "createsMax": 3, "inputListMax": 50, "droppedListMax": 40, "declinedKeepTurns": 5, "proposalsMax": 500, "replyMax": 20000, "playerMax": 5000, "outputMaxBytes": 200000, "modelMax": 200, "cardsMax": 12,
    "worldUpdates": ["off", "manual", "review"], "statuses": ["pending", "declined", "stale"],
    "ops": ["set_game_state", "set_location", "character_enters", "character_leaves", "create", "update", "create_quest", "set_quest_state", "add_objective", "set_objective_state"] };

// Auto summary (V2_PLAN §6). Keep in sync by hand with SummaryLimits in src/utils/constants.js (a backend test compares them).
// draftWordsMax and mergeWordsMax cap what one draft or merge reads; textMax caps a chapter's text; the shares are settings defaults and bounds;
// pauseTurns is how many new turns pass after a decline before an automatic draft; keepApart is how many newest chapters a merge leaves alone.
export const SummaryLimits = { "textMax": 8000, "draftWordsMax": 1500, "mergeWordsMax": 2000, "keepApart": 2, "pauseTurns": 5, "mergeMinChapters": 2, "turnsMax": 200,
    "defaultRecentShare": 0.6, "defaultSummaryShare": 0.2, "recentShareMin": 0.2, "recentShareMax": 0.9, "summaryShareMin": 0.05, "summaryShareMax": 0.5, "sources": ["ai", "user", "merge"] };

// Roles of a story turn (V2_PLAN §2). Keep in sync by hand with TurnRoles in src/utils/constants.js (a backend test compares them).
export const TurnRoles = ["user", "assistant"];

export const Ollama_Host_URL = process.env.OLLAMA_URL || "http://localhost:11434";
export const FilePaths = {
    FilePath_PlotPoints,
    FilePath_Quests,
    FilePath_GameState,
    FilePath_Progress,
    FilePath_OllamaSettings,
    FilePath_Summary,
    FilePath_ChangeLog,
    FilePath_Proposals
}
export const ApiPaths = {
    Api_PlotPoints,
    Api_Quests,
    Api_Changes,
    Api_Changes_Undo,
    Api_GameState,
    Api_Progress,
    Api_FullSave,
    Api_LoadGame,
    Api_SavedGames,
    Api_SavedGames_Rename,
    Api_SavedGames_Delete,
    Api_World_Extract,
    Api_World_Cancel,
    Api_Proposals,
    Api_Proposals_Status,
    Api_Proposals_Remove,
    Api_Proposals_Accept,
    Api_Ollama_Models,
    Api_Ollama_Health,
    Api_Ollama_Chat_Stream,
    Api_Ollama_Stop,
    Api_Settings,
    Api_Summary,
    Api_Summary_Draft,
    Api_Summary_Cancel
}

// System prompt options (V2-S15). Keep in sync by hand with PromptLimits in src/utils/constants.js (a backend test compares them).
// Genre is one line of text; the form hints when num_predict is smaller than long/very_long need (hintNumPredictLong, hintNumPredictVeryLong).
export const PromptLimits = { "replyLengths": ["very_short", "short", "normal", "long", "very_long"], "perspectives": ["", "first", "second", "third"], "personas": ["game_master", "storyteller"], "genreMax": 100, "houseRulesMax": 1000, "hintNumPredictLong": 700, "hintNumPredictVeryLong": 1200 };
// Visual themes (V2-S13). Keep in sync by hand with ThemeLimits in src/utils/constants.js (a backend test compares them).
export const ThemeLimits = { "themes": ["tavern", "hud", "storybook", "terminal"], "default": "storybook" };
