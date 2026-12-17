import crypto from "crypto";
import { readFile, readFileNow, withWriteLock } from "../utils/fileHelpers.js";
import { commitFiles } from "../utils/commitFiles.js";
import { FilePaths, ApiPaths, LiveDir } from "../utils/constants.js";
import { planChanges, planUndo } from "../utils/changeEngine.js";

// Every write to plot points, game state and quests goes through here (V2_PLAN §5), as one batch under the write lock:
// read the files, plan the change in memory (changeEngine.js), then commit all files with the log last (commitFiles.js).
const readState = async () => ({
  plotpoints: await readFileNow(FilePaths.FilePath_PlotPoints),
  gamestate: await readFileNow(FilePaths.FilePath_GameState),
  quests: await readFileNow(FilePaths.FilePath_Quests),
  summary: await readFileNow(FilePaths.FilePath_Summary),
  changelog: await readFileNow(FilePaths.FilePath_ChangeLog),
});

const Chars = "abcdefghijklmnopqrstuvwxyz0123456789";
const makeId = () => "c_" + Array.from(crypto.randomBytes(8), (b) => Chars[b % Chars.length]).join("");

// The new content of the changed game files, keyed by resource name (the log itself is read with GET).
const changedResources = (files) => Object.fromEntries(Object.entries(files).filter(([n]) => n !== "changelog.json").map(([n, v]) => [n.replace(".json", ""), v]));

const run = async (res, plan, okMessage, failMessage) => {
  try {
    const out = await withWriteLock(async () => {
      const state = await readState();
      const planned = plan(state);
      // A 409 with files means some changes were stale and the others are written.
      if (planned.files) await commitFiles(LiveDir, planned.files);
      return planned;
    });
    if (out.status !== 200) return res.status(out.status).json({ ok: false, message: out.message, code: out.code, entries: out.entries && out.code ? out.entries : undefined, results: out.results });
    res.json({ ok: true, message: okMessage, data: { entries: out.entries, undone: out.undone, cleared: out.cleared, files: changedResources(out.files) } });
  } catch (err) {
    console.error(failMessage, err);
    res.status(500).json({ ok: false, message: failMessage, error: err.message });
  }
};

export default function register(app) {
  app.get(ApiPaths.Api_Changes, async (req, res) => {
    try {
      res.json({ ok: true, message: "Changes retrieved successfully", data: await readFile(FilePaths.FilePath_ChangeLog) });
    } catch (err) {
      res.status(500).json({ ok: false, message: "Failed to retrieve changes", error: err.message });
    }
  });

  app.post(ApiPaths.Api_Changes, (req, res) => run(res, (state) => planChanges(state, req.body, { now: new Date().toISOString(), newId: makeId }), "Saved", "Failed to save changes"));

  app.post(ApiPaths.Api_Changes_Undo, (req, res) => run(res, (state) => planUndo(state, req.body, { now: new Date().toISOString() }), "Undone", "Failed to undo"));
}
