// V2-S17: the `theme` setting is gone. Import helpers first (it sets RPGPT_DATA_DIR).
import { startApp, cleanup, LiveDir, DataDir, SeedDir } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const post = (extra) => app.call("POST", "/api/settings", { ollamaModel: "m", ...extra });
const liveFile = path.join(LiveDir, "ollamasettings.json");

test("a settings POST with theme (any value) gets a 400 naming theme and V2-S17, and writes nothing", async () => {
  assert.equal((await post({})).status, 200);
  const before = fs.readFileSync(liveFile, "utf8");
  const values = ["tavern", "hud", "storybook", "terminal", "classic", "", " hud", "../../etc/passwd", "<script>alert(1)</script>", "__proto__", "a".repeat(100000), null, 0, 1, true, false, ["hud"], { id: "hud" }];
  for (const theme of values) {
    const r = await post({ theme });
    assert.equal(r.status, 400, JSON.stringify(theme).slice(0, 40));
    assert.match(r.body.message, /'theme' was removed in V2-S17/);
  }
  assert.equal(fs.readFileSync(liveFile, "utf8"), before);
});

test("an old save that holds theme loads without an error, the live settings end without it, and the next Save succeeds", async () => {
  const save = path.join(DataDir, "saved_games", "oldtheme");
  fs.mkdirSync(save, { recursive: true });
  for (const file of fs.readdirSync(LiveDir)) fs.copyFileSync(path.join(LiveDir, file), path.join(save, file));
  const old = { ...JSON.parse(fs.readFileSync(liveFile, "utf8")), theme: "hud" };
  fs.writeFileSync(path.join(save, "ollamasettings.json"), JSON.stringify(old));
  const r = await app.call("POST", "/api/loadgame", { gameName: "oldtheme" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(!("theme" in JSON.parse(fs.readFileSync(liveFile, "utf8"))));
  const data = (await app.call("GET", "/api/settings")).body.data;
  assert.ok(!("theme" in data));
  assert.equal((await app.call("POST", "/api/settings", data)).status, 200);
  assert.ok("theme" in JSON.parse(fs.readFileSync(path.join(save, "ollamasettings.json"), "utf8")), "the save itself is not rewritten");
});

test("the seed has no theme", () => {
  assert.ok(!("theme" in JSON.parse(fs.readFileSync(path.join(SeedDir, "ollamasettings.json"), "utf8"))));
});

test("only the validator (the 400) and the Load Game route (the drop) name theme in the server code", () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === "test" || e.name === "data" ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const file of walk(path.join(repoRoot, "node")).filter((p) => p.endsWith(".js") || p.endsWith(".mjs"))) {
    if (/\btheme\b|ThemeLimits/i.test(fs.readFileSync(file, "utf8"))) assert.ok(file.endsWith("utils/validator.js") || file.endsWith("routes/fullSave.js"), file);
  }
});
