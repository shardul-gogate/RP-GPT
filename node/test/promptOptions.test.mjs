// V2-S15: the prompt option settings (replyLength, genre, perspective), the shared limits and the extraction prompt line.
import { startApp, cleanup } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PromptLimits } from "../utils/constants.js";
import { LiveDir, DataDir, SeedDir } from "./helpers.mjs";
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

test("genre: the length counts characters, not UTF-16 units (V2-S15 review N4)", async () => {
  assert.equal((await post({ genre: "😀".repeat(100) })).status, 200);
  assert.equal((await post({ genre: "😀".repeat(101) })).status, 400);
});

test("genre: hostile input is rejected", async () => {
  const bad = ["a\ud800b", "\udc00", "a\u00a0b", "a\u3000b", "a\u2003b", "a\nb", "a\r\nb", "a\tb", "a\u0000b", "\u001b[31mred", "a\u200bb", "a\u200eb", "a\u202eb", "a\u2028b", "a\u2029b", "a\u007fb", "\ufeffa", "\n", 7, null, ["a"], { a: 1 }];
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

test("persona accepts game_master and storyteller only; absent is fine, blank and other values get a 400", async () => {
  for (const persona of PromptLimits.personas) assert.equal((await post({ persona })).status, 200, persona);
  assert.equal((await post({})).status, 200);
  for (const persona of ["", "Storyteller", "wizard", null, 1, ["storyteller"], {}, "constructor", "__proto__"]) {
    const r = await post({ persona });
    assert.equal(r.status, 400, JSON.stringify(persona));
    assert.match(r.body.message, /persona/);
  }
});

test("houseRules: 1000 characters pass, 1001 fail, new lines pass, an untrimmed value is saved as sent", async () => {
  assert.equal((await post({ houseRules: "h".repeat(1000) })).status, 200);
  assert.equal((await post({ houseRules: "h".repeat(1001) })).status, 400);
  assert.equal((await post({ houseRules: "😀".repeat(1000) })).status, 200);
  assert.equal((await post({ houseRules: "😀".repeat(1001) })).status, 400);
  assert.equal((await post({ houseRules: "  one\ntwo\n\nthree  " })).status, 200);
  assert.equal((await app.call("GET", "/api/settings")).body.data.houseRules, "  one\ntwo\n\nthree  ");
  assert.equal((await post({ houseRules: "" })).status, 200);
  assert.equal((await post({ houseRules: "  " + "h".repeat(1000) + "  " })).status, 200);
});

test("houseRules: hostile input is rejected", async () => {
  const bad = ["a\tb", "a\rb", "a\r\nb", "a\u0000b", "a\u001b[31mb", "a\u200bb", "a\u2028b", "a\u2029b", "a\u202eb", "a\u00a0b", "a\u3000b", "a\ud800b", "a\u007fb", 5, null, ["x"], {}];
  for (const houseRules of bad) {
    const r = await post({ houseRules });
    assert.equal(r.status, 400, JSON.stringify(houseRules));
    assert.match(r.body.message, /houseRules/);
  }
});

test("a POST that still has systemInstructions or summaryInstructions gets a 400 naming the field", async () => {
  for (const field of ["systemInstructions", "summaryInstructions"]) {
    for (const value of ["text", "", null, 5]) {
      const r = await post({ [field]: value });
      assert.equal(r.status, 400, `${field} ${JSON.stringify(value)}`);
      assert.match(r.body.message, new RegExp(`'${field}' was removed in V2-S16`));
    }
  }
  assert.equal((await post({ persona: "storyteller", systemInstructions: "x" })).status, 400);
  assert.equal((await post({ persona: "storyteller" })).status, 200);
  assert.ok(!("systemInstructions" in (await app.call("GET", "/api/settings")).body.data));
});

test("an old save that still holds the two fields loads without an error and is copied as it is", async () => {
  const live = path.join(LiveDir, "ollamasettings.json");
  const old = { ...JSON.parse(fs.readFileSync(live, "utf8")), systemInstructions: "OLD", summaryInstructions: "OLD2" };
  fs.mkdirSync(path.join(DataDir, "saved_games", "oldsave"), { recursive: true });
  for (const file of fs.readdirSync(LiveDir)) fs.copyFileSync(path.join(LiveDir, file), path.join(DataDir, "saved_games", "oldsave", file));
  fs.writeFileSync(path.join(DataDir, "saved_games", "oldsave", "ollamasettings.json"), JSON.stringify(old));
  const r = await app.call("POST", "/api/loadgame", { gameName: "oldsave" });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const data = (await app.call("GET", "/api/settings")).body.data;
  assert.equal(data.systemInstructions, "OLD");
  // The form drops the two fields from what it posts, so the next save works.
  const { systemInstructions: _a, summaryInstructions: _b, ...clean } = data;
  assert.equal((await app.call("POST", "/api/settings", clean)).status, 200);
});

test("the seed has persona game_master and neither removed field", () => {
  const seed = JSON.parse(fs.readFileSync(path.join(SeedDir, "ollamasettings.json"), "utf8"));
  assert.equal(seed.persona, "game_master");
  assert.ok(!("systemInstructions" in seed) && !("summaryInstructions" in seed));
});

test("no server code outside exec/ removes or rewrites the two removed fields", () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === "test" || e.name === "data" ? [] : e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const file of walk(path.join(repoRoot, "node")).filter((p) => p.endsWith(".js") || p.endsWith(".mjs"))) {
    const text = fs.readFileSync(file, "utf8");
    // Only the settings POST check and the validator may name them, and only to refuse a body.
    if (/systemInstructions|summaryInstructions/.test(text)) assert.ok(file.endsWith("utils/validator.js"), file);
    assert.doesNotMatch(text, /delete\s+\w+\.(systemInstructions|summaryInstructions)/, file);
  }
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
  assert.match(user({ perspective: "first" }), /NOTE: The story is told in the first person\. "I" in the story is the player's character\.\n/);
  assert.match(user({ perspective: "second" }), /"you" in the story is the player's character\./);
  // V2-S15 review N6: the SCENE block names the Player Character once; the NOTE does not repeat the name.
  const first = user({ perspective: "first" });
  assert.equal(first.match(/Mira/g).length, 1);
  assert.match(first, /Player character \(the one the player controls\): Mira \(id c1\)/);
  // Only a Character with isPlayer === true counts (V2-S15 review S3): a Location with the flag, "yes" and 1 name nobody.
  const named = (p) => buildExtractionMessages({ ...state, plotpoints: [p], settings: { perspective: "first" } }, { replyText: "ok" })[1].content;
  for (const p of [{ id: "l1", type: "location", name: "Mill", isPlayer: true }, { id: "c3", type: "character", name: "Zed", isPlayer: "yes" }, { id: "c4", type: "character", name: "Yan", isPlayer: 1 }]) {
    assert.doesNotMatch(named(p), /Player character \(the one/, JSON.stringify(p));
    assert.doesNotMatch(named(p), new RegExp(`${p.name} \\(id`), JSON.stringify(p));
  }
  assert.match(named({ id: "c1", type: "character", name: "Mira", isPlayer: true, archived: true }), /player's character\.\n/);
});

test("the live settings file shape (seed) still validates unchanged", async () => {
  const seed = JSON.parse(fs.readFileSync(path.join(repoRoot, "node/data/seed/ollamasettings.json"), "utf8"));
  assert.equal((await app.call("POST", "/api/settings", seed)).status, 200);
});
