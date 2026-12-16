import { readFile, writeFile } from "../utils/fileHelpers.js";
import { FilePaths, ApiPaths } from "../utils/constants.js";
import { validateResourceBody } from '../utils/validator.js';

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

  app.post(ApiPaths.Api_PlotPoints, async (req, res) => {
    const invalid = validateResourceBody('plotpoints', req.body);
    if (invalid) return res.status(400).json({ ok: false, message: invalid });
    try {
      await writeFile(FilePaths.FilePath_PlotPoints, req.body);
      res.json({ ok: true, message: "Plot points saved successfully" });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: "Failed to save plot points",
        error: err.message,
      });
    }
  });
}
