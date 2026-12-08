import { fileURLToPath } from "url";
import path from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// RPGPT_DATA_DIR lets tests (or a second install) use another data directory. Default: node/data.
export const DataDir = process.env.RPGPT_DATA_DIR ? path.resolve(process.env.RPGPT_DATA_DIR) : path.join(__dirname, "../data");
export const SeedDir = path.join(__dirname, "../data/seed");
export const SavedGamesDir = path.join(DataDir, "saved_games");

const FilePath_PlotPoints = path.join(DataDir, "plotpoints.json");
const FilePath_Quests = path.join(DataDir, "quests.json");
const FilePath_GameState = path.join(DataDir, "gamestate.json");
const FilePath_Progress = path.join(DataDir, "progress.json");
const FilePath_OllamaSettings = path.join(DataDir, "ollamasettings.json");
const FilePath_Summary = path.join(DataDir, "summary.json");

const Api_Base = "/api/";
const Api_PlotPoints = Api_Base + "plotpoints";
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
const Api_Ollama_Generate_Stream = Api_Base + "ollama/generate-stream";
const Api_Ollama_Stop = Api_Base + "ollama/stop";
const Api_Settings = Api_Base + "settings";
const Api_Summary = Api_Base + "summary";
const Api_Generate_Summary = Api_Summary + "/generate";

export const Ollama_Host_URL = process.env.OLLAMA_URL || "http://localhost:11434";
export const FilePaths = {
    FilePath_PlotPoints,
    FilePath_Quests,
    FilePath_GameState,
    FilePath_Progress,
    FilePath_OllamaSettings,
    FilePath_Summary
}
export const ApiPaths = {
    Api_PlotPoints,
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
    Api_Ollama_Stop,
    Api_Settings,
    Api_Summary,
    Api_Generate_Summary
}