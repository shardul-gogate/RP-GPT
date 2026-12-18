// V2-S13: the optional `theme` setting. Import helpers first (it sets RPGPT_DATA_DIR).
import { startApp, cleanup, LiveDir } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ThemeLimits } from "../utils/constants.js";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const post = (extra) => app.call("POST", "/api/settings", { ollamaModel: "m", ...extra });
const live = () => fs.readFileSync(path.join(LiveDir, "ollamasettings.json"), "utf8");

test("frontend and backend ThemeLimits match (the four ids and the default)", () => {
  const src = fs.readFileSync(path.join(repoRoot, "src/utils/constants.js"), "utf8");
  const m = src.match(/export const ThemeLimits = (\{[^}]*\});/);
  assert.ok(m, "ThemeLimits not found in src/utils/constants.js");
  assert.deepEqual(new Function(`return ${m[1]}`)(), ThemeLimits);
  assert.deepEqual(ThemeLimits.themes, ["tavern", "hud", "storybook", "terminal"]);
  assert.equal(ThemeLimits.default, "storybook");
});

test("the seed has no theme (absent means Storybook), so a fresh install writes nothing new", () => {
  const seed = JSON.parse(fs.readFileSync(path.join(repoRoot, "node/data/seed/ollamasettings.json"), "utf8"));
  assert.equal("theme" in seed, false);
});

test("a settings body with no theme is accepted and stored without one", async () => {
  assert.equal((await post({})).status, 200);
  assert.equal("theme" in JSON.parse(live()), false);
});

test("each of the four themes is accepted and read back", async () => {
  for (const theme of ThemeLimits.themes) {
    assert.equal((await post({ theme })).status, 200, theme);
    assert.equal((await app.call("GET", "/api/settings")).body.data.theme, theme);
  }
});

test("hostile or wrong theme values get 400 and change nothing", async () => {
  await post({ theme: "hud" });
  const before = live();
  const hostile = [
    "classic", "Storybook", "HUD", " hud", "hud ", "", "storybook\n", "../../etc/passwd", "<script>alert(1)</script>",
    "hud\"; } body { display:none", "__proto__", "constructor", "toString", "a".repeat(100000),
    null, 0, 1, true, false, ["hud"], { id: "hud" }, { toString: "hud" },
  ];
  for (const theme of hostile) {
    const res = await post({ theme });
    assert.equal(res.status, 400, JSON.stringify(theme).slice(0, 40));
    assert.match(res.body.message, /theme/);
  }
  assert.equal(live(), before);
});

// Review r1 S1: the theme is a player preference, so Load Game never changes it.
const saveAs = async (name, theme) => {
  await post(theme === undefined ? {} : { theme });
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: name })).status, 200);
};
const loadKeeps = async (name, expected) => {
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: name })).status, 200);
  const got = JSON.parse(live());
  assert.equal(got.theme, expected);
  assert.equal("theme" in got, expected !== undefined);
};

test("Load Game keeps the live theme: saved under hud, live terminal, load gives terminal", async () => {
  await saveAs("th-hud", "hud");
  await post({ theme: "terminal" });
  await loadKeeps("th-hud", "terminal");
});

test("Load Game keeps the live theme when the save has none (an old save)", async () => {
  await saveAs("th-none", undefined);
  await post({ theme: "terminal" });
  await loadKeeps("th-none", "terminal");
});

test("Load Game with no live theme leaves none, even when the save has one", async () => {
  await saveAs("th-tavern", "tavern");
  await post({});
  await loadKeeps("th-tavern", undefined);
});

test("Load Game with the same theme in both leaves the file as the save wrote it", async () => {
  await saveAs("th-same", "hud");
  await loadKeeps("th-same", "hud");
});

// V2-S16 review r1 S1: Load Game drops the two removed instruction fields, so a later settings write is not refused.
test("Load Game drops systemInstructions and summaryInstructions from an old save, and a settings write then succeeds", async () => {
  const dir = path.join(LiveDir, "..", "saved_games", "old-instr");
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: "old-instr" })).status, 200);
  const file = path.join(dir, "ollamasettings.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), systemInstructions: "OLD", summaryInstructions: "S", genre: "Noir" }));
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "old-instr" })).status, 200);
  const got = JSON.parse(live());
  assert.equal("systemInstructions" in got, false);
  assert.equal("summaryInstructions" in got, false);
  assert.equal(got.genre, "Noir");
  const loaded = (await app.call("GET", "/api/settings")).body.data;
  assert.equal((await app.call("POST", "/api/settings", { ...loaded, replyLength: "long" })).status, 200);
});
