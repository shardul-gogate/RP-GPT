import { fileURLToPath } from "url";
import path from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DataDir = path.join(__dirname, "../data");
export const SeedDir = path.join(DataDir, "seed");
export const SavedGamesDir = path.join(DataDir, "saved_games");

const FilePath_PlotPoints = path.join(__dirname, "../data/plotpoints.json");
const FilePath_Quests = path.join(__dirname, "../data/quests.json");
const FilePath_GameState = path.join(__dirname, "../data/gamestate.json");
const FilePath_Progress = path.join(__dirname, "../data/progress.json");
const FilePath_OllamaSettings = path.join(__dirname, "../data/ollamasettings.json");
const FilePath_Summary = path.join(__dirname, "../data/summary.json");

const Api_Base = "/api/";
const Api_PlotPoints = Api_Base + "plotpoints";
const Api_Quests = Api_Base + "quests";
const Api_GameState = Api_Base + "gamestate";
const Api_Progress = Api_Base + "progress";
const Api_FullSave = Api_Base + "fullsave";
const Api_LoadGame = Api_Base + "loadgame";
const Api_Ollama_Models = Api_Base + "ollama/models";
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
    Api_Ollama_Models,
    Api_Ollama_Generate_Stream,
    Api_Ollama_Stop,
    Api_Settings,
    Api_Summary,
    Api_Generate_Summary
}