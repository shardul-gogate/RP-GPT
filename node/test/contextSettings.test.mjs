// V2-S5: validation of the context settings, the shared constants and the seed.
import { startApp, cleanup, SeedDir } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ContextLimits } from "../utils/constants.js";
import { validateResourceBody } from "../utils/validator.js";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const post = (extra) => app.call("POST", "/api/settings", { ollamaModel: "m", ...extra });

test("frontend and backend ContextLimits match", () => {
  const src = fs.readFileSync(path.join(repoRoot, "src/utils/constants.js"), "utf8");
  const m = src.match(/export const ContextLimits = (\{[^}]*\});/);
  assert.ok(m, "ContextLimits not found in src/utils/constants.js");
  assert.deepEqual(new Function(`return ${m[1]}`)(), ContextLimits);
});

test("the context settings are optional", async () => {
  assert.equal((await post({})).status, 200);
});

test("valid context settings are saved and read back", async () => {
  const extra = { contextBudgetWords: 4000, minRecentTurns: 5, mentionTurns: 0, cutOrder: ["mentions", "memory", "summary"] };
  assert.equal((await post(extra)).status, 200);
  assert.deepEqual((await app.call("GET", "/api/settings")).body.data, { ollamaModel: "m", ...extra });
});

const bad = [
  ["contextBudgetWords", 199], ["contextBudgetWords", 200001], ["contextBudgetWords", 1000.5], ["contextBudgetWords", "1000"], ["contextBudgetWords", null],
  ["minRecentTurns", 0], ["minRecentTurns", 21], ["minRecentTurns", 2.5], ["minRecentTurns", "3"],
  ["mentionTurns", -1], ["mentionTurns", 21], ["mentionTurns", 1.5], ["mentionTurns", "3"],
  ["cutOrder", ["memory"]], ["cutOrder", ["memory", "memory", "summary"]], ["cutOrder", ["memory", "summary", "recent"]], ["cutOrder", "memory,summary,mentions"], ["cutOrder", []],
];
for (const [field, value] of bad) {
  test(`${field} = ${JSON.stringify(value)} is a 400 that names the field`, async () => {
    const before = (await app.call("GET", "/api/settings")).body.data;
    const r = await post({ [field]: value });
    assert.equal(r.status, 400);
    assert.match(r.body.message, new RegExp(field));
    assert.deepEqual((await app.call("GET", "/api/settings")).body.data, before);
  });
}

test("the edges are accepted", () => {
  for (const extra of [{ contextBudgetWords: 200 }, { contextBudgetWords: 200000 }, { minRecentTurns: 1 }, { minRecentTurns: 20 }, { mentionTurns: 0 }, { mentionTurns: 20 }]) {
    assert.equal(validateResourceBody("settings", { ollamaModel: "m", ...extra }), null, JSON.stringify(extra));
  }
});

test("the seed settings are valid, set the defaults, and leave the budget to follow num_ctx", () => {
  const seed = JSON.parse(fs.readFileSync(`${SeedDir}/ollamasettings.json`, "utf8"));
  assert.equal(validateResourceBody("settings", seed), null);
  assert.equal(seed.minRecentTurns, ContextLimits.defaultMinRecentTurns);
  assert.equal(seed.mentionTurns, ContextLimits.defaultMentionTurns);
  assert.deepEqual(seed.cutOrder, ContextLimits.layers);
  assert.equal(seed.contextBudgetWords, undefined);
});
