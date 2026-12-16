import { readFile, readFileNow, writeFileNow, withWriteLock } from "../utils/fileHelpers.js";
import { FilePaths, ApiPaths } from "../utils/constants.js";
import { validateResourceBody } from '../utils/validator.js';
import { checkGameStatePointers, validateGameState, RevMax } from "../utils/worldValidator.js";

// Checks a game state write against the stored revision and the plot points, then writes it with revision + 1.
// Must run inside withWriteLock. Returns { saved } or { status, message }.
export const applyGameState = async (body, plotPoints) => {
  const current = await readFileNow(FilePaths.FilePath_GameState);
  if (validateGameState(current)) return { status: 500, message: "The stored game state is invalid, so it cannot be checked. Reset gamestate.json (delete node/data/live/gamestate.json and restart the server)." };
  if (body.revision !== current.revision) {
    return { status: 409, message: "The game state changed since you loaded it. It was reloaded; make your change again." };
  }
  if (current.revision >= RevMax) return { status: 500, message: "The game state revision is at its limit and cannot go up. Reset gamestate.json (delete node/data/live/gamestate.json and restart the server)." };
  const bad = checkGameStatePointers(body, plotPoints);
  if (bad) return { status: 400, message: bad };
  const saved = { ...body, revision: current.revision + 1 };
  await writeFileNow(FilePaths.FilePath_GameState, saved);
  return { saved };
};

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

  // The body is the whole game state with the revision the client read. A different revision gets 409 and nothing is written.
  app.post(ApiPaths.Api_GameState, async (req, res) => {
    const invalid = validateResourceBody('gamestate', req.body);
    if (invalid) return res.status(400).json({ ok: false, message: invalid });
    try {
      const result = await withWriteLock(async () => applyGameState(req.body, await readFileNow(FilePaths.FilePath_PlotPoints)));
      if (!result.saved) return res.status(result.status).json({ ok: false, message: result.message });
      res.json({ ok: true, message: "Game state saved successfully", data: result.saved });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: "Failed to save game state",
        error: err.message,
      });
    }
  });
}
