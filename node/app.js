import express from "express";
import cors from "cors";
import registerPlotPoints from "./routes/plotPoints.js";
import registerQuests from "./routes/quests.js";
import registerGameState from "./routes/gameState.js";
import registerProgress from "./routes/progress.js";
import registerFullSave from "./routes/fullSave.js";
import registerOllama from "./routes/ollama.js";
import registerSettings from "./routes/settings.js";
import registerSummary from "./routes/summary.js";
import { jsonErrorHandler } from "./utils/errorHandler.js";

// The one place the middleware and routes are wired. server.js and the tests both use it.
export const createApp = () => {
    const app = express();
    app.use(cors());
    app.use(express.json({ limit: "10mb" }));

    registerOllama(app);
    registerPlotPoints(app);
    registerQuests(app);
    registerGameState(app);
    registerProgress(app);
    registerFullSave(app);
    registerSettings(app);
    registerSummary(app);
    app.use(jsonErrorHandler);
    return app;
};
