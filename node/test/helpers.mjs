// Test helper: points the backend at a temp data dir BEFORE constants.js loads.
// Import this first in every test file. node --test runs each file in its own process.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-data-"));
process.env.RPGPT_DATA_DIR = tmpDataDir;

const { default: express } = await import("express");
const { ensureDataFiles } = await import("../utils/fileHelpers.js");
const { DataDir, SeedDir } = await import("../utils/constants.js");
if (DataDir !== tmpDataDir) throw new Error("RPGPT_DATA_DIR not honoured; refusing to run against real data");

export { DataDir, SeedDir };

const routeModules = ["plotPoints", "quests", "gameState", "progress", "fullSave", "settings", "summary"];

export const startApp = async () => {
  ensureDataFiles(DataDir, SeedDir);
  const app = express();
  app.use(express.json({ limit: "10mb" }));
  for (const name of routeModules) (await import(`../routes/${name}.js`)).default(app);
  app.use((await import("../utils/errorHandler.js")).jsonErrorHandler);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  const raw = (method, url, body, headers = {}) => fetch(base + url, { method, headers, body }).then(async (r) => ({ status: r.status, type: r.headers.get("content-type"), text: await r.text() }));
  return { call, raw, close: () => server.close() };
};

export const cleanup = () => fs.rmSync(tmpDataDir, { recursive: true, force: true });
