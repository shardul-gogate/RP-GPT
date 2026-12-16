import { readFile, writeFile } from "../utils/fileHelpers.js";
import { FilePaths, ApiPaths } from "../utils/constants.js";
import { validateResourceBody } from '../utils/validator.js';

export default function register(app) {
  app.get(ApiPaths.Api_GameState, async (req, res) => {
    try {
      const data = await readFile(FilePaths.FilePath_GameState);
      res.json({
        ok: true,
        message: "Game state retrieved successfully",
        data: data,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: "Failed to retrieve game state",
        error: err.message,
      });
    }
  });

  app.post(ApiPaths.Api_GameState, async (req, res) => {
    const invalid = validateResourceBody('gamestate', req.body);
    if (invalid) return res.status(400).json({ ok: false, message: invalid });
    try {
      await writeFile(FilePaths.FilePath_GameState, req.body);
      res.json({ ok: true, message: "Game state saved successfully" });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: "Failed to save game state",
        error: err.message,
      });
    }
  });
}
