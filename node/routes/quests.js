import { readFile, writeFile } from "../utils/fileHelpers.js";
import { FilePaths, ApiPaths } from "../utils/constants.js";
import { validateResourceBody } from '../utils/validator.js';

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

  app.post(ApiPaths.Api_Quests, async (req, res) => {
    const invalid = validateResourceBody('quests', req.body);
    if (invalid) return res.status(400).json({ ok: false, message: invalid });
    try {
      await writeFile(FilePaths.FilePath_Quests, req.body);
      res.json({ ok: true, message: "Quests saved successfully" });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: "Failed to save quests",
        error: err.message,
      });
    }
  });
}
