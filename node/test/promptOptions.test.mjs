// V2-S15: the prompt option settings (replyLength, genre, perspective), the shared limits and the extraction prompt line.
import { startApp, cleanup } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PromptLimits } from "../utils/constants.js";
import { buildExtractionMessages } from "../utils/worldExtract.js";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const post = (extra) => app.call("POST", "/api/settings", { ollamaModel: "m", ...extra });

test("frontend and backend PromptLimits match", () => {
  const src = fs.readFileSync(path.join(repoRoot, "src/utils/constants.js"), "utf8");
  const m = src.match(/export const PromptLimits = (\{[^}]*\});/);
  assert.ok(m, "PromptLimits not found in src/utils/constants.js");
  assert.deepEqual(new Function(`return ${m[1]}`)(), PromptLimits);
});

test("the five reply lengths pass; other values, types and cases get a 400", async () => {
  for (const replyLength of PromptLimits.replyLengths) assert.equal((await post({ replyLength })).status, 200, replyLength);
  for (const replyLength of ["Long", "VERY_LONG", "very long", "", 5, null, ["long"], {}]) {
    const r = await post({ replyLength });
    assert.equal(r.status, 400, JSON.stringify(replyLength));
    assert.match(r.body.message, /replyLength/);
  }
});

test("genre: 100 characters pass, 101 fail, an untrimmed value passes, and it may be blank or absent", async () => {
  assert.equal((await post({ genre: "g".repeat(100) })).status, 200);
  assert.equal((await post({ genre: "g".repeat(101) })).status, 400);
  assert.equal((await post({ genre: "  " + "g".repeat(100) + "  " })).status, 200);
  assert.equal((await post({ genre: "" })).status, 200);
  assert.equal((await post({})).status, 200);
  assert.equal((await post({ genre: "  Noir  " })).status, 200);
  assert.equal((await app.call("GET", "/api/settings")).body.data.genre, "  Noir  ", "saved as sent; the builder trims");
});

test("genre: hostile input is rejected", async () => {
  const bad = ["a\nb", "a\r\nb", "a\tb", "a\u0000b", "\u001b[31mred", "a\u200bb", "a\u200eb", "a\u202eb", "a\u2028b", "a\u2029b", "a\u007fb", "\ufeffa", "\n", 7, null, ["a"], { a: 1 }];
  for (const genre of bad) {
    const r = await post({ genre });
    assert.equal(r.status, 400, JSON.stringify(genre));
    assert.match(r.body.message, /genre/);
  }
});

test("perspective accepts blank, first, second and third only", async () => {
  for (const perspective of ["", "first", "second", "third"]) assert.equal((await post({ perspective })).status, 200, perspective);
  for (const perspective of ["fourth", "First", "1", null, 1, ["first"], "constructor", "__proto__"]) {
    const r = await post({ perspective });
    assert.equal(r.status, 400, JSON.stringify(perspective));
    assert.match(r.body.message, /perspective/);
  }
});

test("systemInstructions is saved and read back unchanged", async () => {
  const text = "Line one\n\n  keep   spaces \nAlways write in third person present tense.\n";
  assert.equal((await post({ systemInstructions: text })).status, 200);
  assert.equal((await app.call("GET", "/api/settings")).body.data.systemInstructions, text);
});

test("the extraction prompt has the perspective line for first and second person only", () => {
  const state = {
    plotpoints: [
      { id: "c1", type: "character", name: "Mira", isPlayer: true },
      { id: "c2", type: "character", name: "Tomas" },
    ],
    gamestate: { presentCharacterIds: [], currentLocationId: null },
    quests: [],
  };
  const user = (settings) => buildExtractionMessages({ ...state, settings }, { playerText: "go", replyText: "ok" })[1].content;
  const plain = user({});
  assert.doesNotMatch(plain, /NOTE:/);
  assert.equal(user({ perspective: "third" }), plain);
  assert.equal(user({ perspective: "" }), plain);
  assert.equal(user({ perspective: "constructor" }), plain);
  assert.match(user({ perspective: "first" }), /NOTE: The story is told in the first person\. "I" in the story is the player's character, Mira \(id c1\)\./);
  assert.match(user({ perspective: "second" }), /"you" in the story is the player's character, Mira/);
  // No Player Character (V2-S14 field absent) or an archived one: the line is there without a name.
  const noName = buildExtractionMessages({ ...state, plotpoints: [{ id: "c2", type: "character", name: "Tomas" }], settings: { perspective: "first" } }, { replyText: "ok" })[1].content;
  assert.match(noName, /player's character\.\n/);
  const archived = buildExtractionMessages({ ...state, plotpoints: [{ id: "c1", type: "character", name: "Mira", isPlayer: true, archived: true }], settings: { perspective: "first" } }, { replyText: "ok" })[1].content;
  assert.doesNotMatch(archived, /Mira \(id/);
});

test("the live settings file shape (seed) still validates unchanged", async () => {
  const seed = JSON.parse(fs.readFileSync(path.join(repoRoot, "node/data/seed/ollamasettings.json"), "utf8"));
  assert.equal((await app.call("POST", "/api/settings", seed)).status, 200);
});
