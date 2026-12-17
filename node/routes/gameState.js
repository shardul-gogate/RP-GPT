import { readFile } from "../utils/fileHelpers.js";
import { FilePaths, ApiPaths } from "../utils/constants.js";

// Reads only: every write goes through POST /api/changes (routes/changes.js).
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
}
