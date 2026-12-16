const Api_Base = "/api/";
const Api_PlotPoints = Api_Base + "plotpoints";
const Api_PlotPoints_Archive = Api_PlotPoints + "/archive";
const Api_Quests = Api_Base + "quests";
const Api_GameState = Api_Base + "gamestate";
const Api_Progress = Api_Base + "progress";
const Api_FullSave = Api_Base + "fullsave";
const Api_LoadGame = Api_Base + "loadgame";
const Api_SavedGames = Api_Base + "savedgames";
const Api_SavedGames_Rename = Api_SavedGames + "/rename";
const Api_SavedGames_Delete = Api_SavedGames + "/delete";
const Api_Ollama_Models = Api_Base + "ollama/models";
const Api_Ollama_Health = Api_Base + "ollama/health";
const Api_Ollama_Generate_Stream = "http://localhost:3001/api/ollama/generate-stream";
const Api_Ollama_Chat_Stream = "http://localhost:3001/api/ollama/chat-stream";
const Api_Ollama_Stop = "http://localhost:3001/api/ollama/stop";
const Api_Settings = Api_Base + "settings";
const Api_Summary = Api_Base + "summary";
const Api_Generate_Summary = Api_Summary + "/generate";

// Limits for typed plot points (V2_PLAN §3.1). Keep in sync by hand with PlotPointLimits in node/utils/constants.js (a backend test compares them).
export const PlotPointLimits = { "nameMax": 80, "textMax": 600, "listMax": 8, "listItemMax": 40, "legacyKeywordsMax": 50, "idMax": 100, "pinnedMax": 3 };

// Limits for game state and quests (V2_PLAN §3.2, §3.3). Keep in sync by hand with GameStateLimits and QuestLimits in node/utils/constants.js (a backend test compares them).
export const GameStateLimits = { "fieldMax": 80, "presentMax": 6 };
export const QuestLimits = { "nameMax": 80, "textMax": 600, "objectivesMax": 10, "objectiveTextMax": 200 };

// Roles of a story turn (V2_PLAN §2). Keep in sync by hand with TurnRoles in node/utils/constants.js (a backend test compares them).
export const TurnRoles = ["user", "assistant"];

export const ApiPaths = {
    Api_PlotPoints,
    Api_PlotPoints_Archive,
    Api_Quests,
    Api_GameState,
    Api_Progress,
    Api_FullSave,
    Api_LoadGame,
    Api_SavedGames,
    Api_SavedGames_Rename,
    Api_SavedGames_Delete,
    Api_Ollama_Models,
    Api_Ollama_Health,
    Api_Ollama_Generate_Stream,
    Api_Ollama_Chat_Stream,
    Api_Ollama_Stop,
    Api_Settings,
    Api_Summary,
    Api_Generate_Summary
}