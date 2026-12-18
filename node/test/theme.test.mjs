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
