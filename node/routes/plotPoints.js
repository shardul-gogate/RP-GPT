import { readFile, readFileNow, writeFileNow, withWriteLock } from "../utils/fileHelpers.js";
import { FilePaths, ApiPaths } from "../utils/constants.js";
import { validateResourceBody } from '../utils/validator.js';
import { checkGameStatePointers, validateGameState } from "../utils/worldValidator.js";
import { applyGameState } from "./gameState.js";

export default function register(app) {
  app.get(ApiPaths.Api_PlotPoints, async (req, res) => {
    try {
      const data = await readFile(FilePaths.FilePath_PlotPoints);
      res.json({
        ok: true,
        message: "Plot points retrieved successfully",
        data: data,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: "Failed to retrieve plot points",
        error: err.message,
      });
    }
  });

  // A write that archives the current location or a present character is refused (409): use the archive route, which clears the pointer in the same request.
  app.post(ApiPaths.Api_PlotPoints, async (req, res) => {
    const invalid = validateResourceBody('plotpoints', req.body);
    if (invalid) return res.status(400).json({ ok: false, message: invalid });
    try {
      const bad = await withWriteLock(async () => {
        const state = await readFileNow(FilePaths.FilePath_GameState);
        if (validateGameState(state)) return { stored: true };
        const problem = checkGameStatePointers(state, req.body);
        if (problem) return problem;
        await writeFileNow(FilePaths.FilePath_PlotPoints, req.body);
        return null;
      });
      if (bad?.stored) return res.status(500).json({ ok: false, message: "The stored game state is invalid, so plot points cannot be checked against it. Reset gamestate.json (delete node/data/live/gamestate.json and restart the server)." });
      if (bad) return res.status(409).json({ ok: false, message: `${bad} Clear it in the game state first.` });
      res.json({ ok: true, message: "Plot points saved successfully" });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: "Failed to save plot points",
        error: err.message,
      });
    }
  });

  // Archives (or changes) plot points together with the game state write that clears the pointer.
  // Body: { plotPoints, gameState } (the whole of each; gameState carries the revision the client read).
  // The game state is written first: if the second write fails the pointer is cleared but nothing is archived, which is consistent.
  // shortcut: two files, not one atomic write. V2-S6's /api/changes replaces this with one journaled batch.
  app.post(ApiPaths.Api_PlotPoints_Archive, async (req, res) => {
    const { plotPoints, gameState } = req.body ?? {};
    const invalid = validateResourceBody('plotpoints', plotPoints) ?? validateResourceBody('gamestate', gameState);
    if (invalid) return res.status(400).json({ ok: false, message: invalid });
    try {
      const result = await withWriteLock(async () => {
        const state = await applyGameState(gameState, plotPoints);
        if (state.saved) await writeFileNow(FilePaths.FilePath_PlotPoints, plotPoints);
        return state;
      });
      if (!result.saved) return res.status(result.status).json({ ok: false, message: result.message });
      res.json({ ok: true, message: "Plot points saved successfully", data: { gameState: result.saved } });
    } catch (err) {
      res.status(500).json({ ok: false, message: "Failed to save plot points", error: err.message });
    }
  });
}
