import { readFile } from "../utils/fileHelpers.js";
import { FilePaths, ApiPaths } from "../utils/constants.js";

// Reads only: every write goes through POST /api/changes (routes/changes.js).
export default function register(app) {
  app.get(ApiPaths.Api_Quests, async (req, res) => {
    try {
      const data = await readFile(FilePaths.FilePath_Quests);
      res.json({
        ok: true,
        message: "Quests retrieved successfully",
        data: data,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: "Failed to retrieve quests",
        error: err.message,
      });
    }
  });
}
