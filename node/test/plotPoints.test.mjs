// V2-S3: typed plot points: shared validator, route, Load Game, seed and the one-off conversion script.
import { startApp, putLive, DataDir, LiveDir, SeedDir, cleanup } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validatePlotPoints } from "../utils/plotPointValidator.js";
import { validateResourceBody } from "../utils/validator.js";
import { PlotPointLimits } from "../utils/constants.js";
import { character, location, storyByte } from "./plotPointFixtures.mjs";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ok = (items) => assert.equal(validatePlotPoints(items), null);
const rejects = (items, pattern) => assert.match(validatePlotPoints(items) ?? "", pattern);

test("valid items of every type pass, and the seed passes", () => {
  ok([character(), location(), storyByte(), character("pp_char0002", { sample: true })]);
  ok(JSON.parse(fs.readFileSync(path.join(SeedDir, "plotpoints.json"), "utf8")));
  ok([]);
});

test("the seed has one sample Character, Location and Story Byte", () => {
  const seed = JSON.parse(fs.readFileSync(path.join(SeedDir, "plotpoints.json"), "utf8"));
  assert.deepEqual(seed.map((i) => i.type).sort(), ["character", "location", "story_byte"]);
  assert.ok(seed.every((i) => i.sample === true));
});

test("limits: name 80, text 600, lists 8 x 40, legacyKeywords 50 x 40", () => {
  ok([character("pp_char0001", { name: "n".repeat(80), appearance: "a".repeat(600), aliases: Array.from({ length: 8 }, (_, i) => `${i}`.repeat(40).slice(0, 40)) })]);
  rejects([character("pp_char0001", { name: "n".repeat(81) })], /name/);
  rejects([character("pp_char0001", { name: "  " })], /name/);
  rejects([character("pp_char0001", { appearance: "a".repeat(601) })], /appearance/);
  rejects([character("pp_char0001", { description: "a".repeat(601) })], /description/);
  rejects([character("pp_char0001", { skills: Array.from({ length: 9 }, (_, i) => `s${i}`) })], /skills/);
  rejects([character("pp_char0001", { traits: ["t".repeat(41)] })], /traits/);
  rejects([location("pp_loca0001", { aliases: Array.from({ length: 9 }, (_, i) => `a${i}`) })], /aliases/);
  rejects([storyByte("pp_byte0001", { plot: "p".repeat(601) })], /plot/);
  ok([storyByte("pp_byte0001", { legacyKeywords: Array.from({ length: 50 }, (_, i) => `k${i}`) })]);
  rejects([storyByte("pp_byte0001", { legacyKeywords: Array.from({ length: 51 }, (_, i) => `k${i}`) })], /legacyKeywords/);
  rejects([storyByte("pp_byte0001", { legacyKeywords: ["k".repeat(41)] })], /legacyKeywords/);
  rejects([storyByte("pp_byte0001", { legacyKeywords: [""] })], /legacyKeywords/);
});

test("aliases exist on Characters and Locations only", () => {
  rejects([storyByte("pp_byte0001", { aliases: ["x"] })], /unknown field 'aliases'/);
});

test("old trigger lists and unknown fields are rejected", () => {
  rejects([{ ...storyByte(), triggers: ["a"] }], /unknown field 'triggers'/);
  rejects([character("pp_char0001", { pinned: "yes" })], /pinned/);
  rejects([{ ...location(), type: "monster" }], /unknown type/);
});

test("ids must be pp_ plus 8 letters or digits and unique", () => {
  for (const id of ["x", "pp_short", "pp_toolong99", "pp_bad!char", "q_char0001", 5]) rejects([character(id)], /id/);
  rejects([character(), character()], /duplicate/);
});

test("required common fields are enforced", () => {
  for (const k of ["rev", "locked", "archived", "source", "createdAt", "updatedAt"]) {
    const c = character(); delete c[k];
    rejects([c], new RegExp(`missing '${k}'`));
  }
  rejects([character("pp_char0001", { rev: 0 })], /rev/);
  rejects([character("pp_char0001", { source: "bot" })], /source/);
});

test("at most 3 Characters may be pinned (archived ones do not count)", () => {
  const pinned = (n, extra = {}) => character(`pp_char000${n}`, { pinned: true, ...extra });
  ok([pinned(1), pinned(2), pinned(3), character("pp_char0004")]);
  rejects([pinned(1), pinned(2), pinned(3), pinned(4)], /at most 3 characters/);
  ok([pinned(1), pinned(2), pinned(3), pinned(4, { archived: true })]);
  assert.equal(PlotPointLimits.pinnedMax, 3);
});

test("Story Byte links must point at existing Locations and Characters", () => {
  ok([location(), character(), storyByte("pp_byte0001", { locationId: "pp_loca0001", characterIds: ["pp_char0001"] })]);
  rejects([storyByte("pp_byte0001", { locationId: "pp_loca0001" })], /location that does not exist/);
  rejects([character(), storyByte("pp_byte0001", { locationId: "pp_char0001" })], /location that does not exist/);
  rejects([location(), storyByte("pp_byte0001", { characterIds: ["pp_loca0001"] })], /character that does not exist/);
  ok([location("pp_loca0001", { archived: true }), storyByte("pp_byte0001", { locationId: "pp_loca0001" })]);
});

test("the timestamp needs year, day and timeOfDay as text", () => {
  rejects([storyByte("pp_byte0001", { timestamp: { year: "1" } })], /timestamp/);
  rejects([storyByte("pp_byte0001", { timestamp: { year: 1, day: "", timeOfDay: "" } })], /timestamp/);
  ok([storyByte("pp_byte0001", { timestamp: { year: "412", day: "Third", timeOfDay: "Evening" } })]);
});

test("validateResourceBody runs the plot point checks", () => {
  assert.equal(validateResourceBody("plotpoints", [character()]), null);
  assert.match(validateResourceBody("plotpoints", [character("pp_char0001", { name: "" })]), /name/);
});

const create = (item) => app.call("POST", "/api/changes", { changes: [{ file: "plotpoints", op: "create", value: item }] });

test("route: creates typed items, rejects bad ones with a JSON 400 and leaves the file unchanged", async () => {
  const good = [character("pp_char0001", { aliases: ["M"], pinned: true }), location(), storyByte("pp_byte0001", { legacyKeywords: ["old"] })];
  putLive("plotpoints.json", []);
  for (const item of good) assert.equal((await create(item)).status, 200);
  const file = path.join(LiveDir, "plotpoints.json");
  const before = fs.readFileSync(file, "utf8");
  const hostile = [
    { ...character("pp_char0010"), name: "x".repeat(100000) },
    { ...storyByte("pp_byte0010"), triggers: [] },
    character("pp_char0011", { aliases: ["<script>alert(1)</script>".repeat(5)] }),
    { id: "pp_char0012", type: "character" },
    storyByte("pp_byte0011", { locationId: "../../etc/passwd" }),
    1,
  ];
  for (const item of hostile) {
    const r = await create(item);
    assert.ok(r.status === 400, JSON.stringify(item).slice(0, 80));
    assert.equal(r.body.ok, false);
  }
  assert.equal(fs.readFileSync(file, "utf8"), before);
  assert.deepEqual((await app.call("GET", "/api/plotpoints")).body.data.map((p) => p.id), ["pp_char0001", "pp_loca0001", "pp_byte0001"]);
});

test("hostile items: inherited names are refused and nothing throws (400, never 500)", async () => {
  const loc = JSON.stringify(location());
  const bodies = [
    loc.replace(/}$/, ',"constructor":1}').replace(/^/, "["),
    loc.replace(/}$/, ',"toString":"x"}').replace(/^/, "["),
    loc.replace(/}$/, ',"__proto__":{"a":1}}').replace(/^/, "["),
    loc.replace('"type":"location"', '"type":"constructor"').replace(/^/, "["),
    loc.replace('"type":"location"', '"type":"__proto__"').replace(/^/, "["),
    loc.replace('"type":"location"', '"type":"toString"').replace(/^/, "["),
  ].map((b) => (b.endsWith("]") ? b : b + "]"));
  for (const body of bodies) {
    const item = JSON.parse(body)[0];
    const r = await app.raw("POST", "/api/changes", JSON.stringify({ changes: [{ file: "plotpoints", op: "create", value: item }] }).replace(/"value":\{/, `"value":{"id":"pp_hostile1",`), { "Content-Type": "application/json" });
    assert.equal(r.status, 400, body);
  }
  for (const body of bodies) {
    assert.match(validatePlotPoints(JSON.parse(body)) ?? "", /Invalid plotpoints/);
  }
  for (const t of ["constructor", "__proto__", "toString"]) {
    assert.match(validatePlotPoints([{ ...location(), type: t }]) ?? "", /unknown type/);
  }
  for (const k of ["constructor", "toString", "valueOf"]) {
    assert.match(validatePlotPoints([{ ...location(), [k]: 1 }]) ?? "", /unknown field/);
  }
  assert.equal(validatePlotPoints([{ get id() { throw new Error("boom"); } }]), "Invalid plotpoints.");
});

test("list items must be trimmed and unique (exact, case-sensitive), like the editor", () => {
  rejects([character("pp_char0001", { aliases: ["a", "a"] })], /aliases/);
  rejects([character("pp_char0001", { aliases: [" a"] })], /aliases/);
  rejects([storyByte("pp_byte0001", { legacyKeywords: ["k", "k"] })], /legacyKeywords/);
  rejects([storyByte("pp_byte0001", { legacyKeywords: ["k "] })], /legacyKeywords/);
  ok([character("pp_char0001", { aliases: ["a", "A"] })]);
});

test("rev has an upper bound", () => {
  ok([character("pp_char0001", { rev: 1_000_000_000 })]);
  rejects([character("pp_char0001", { rev: 1e300 })], /rev/);
  rejects([character("pp_char0001", { rev: 1_000_000_001 })], /rev/);
});

test("the id error tells the owner about the conversion script", () => {
  rejects([{ id: "x1", description: "d", triggers: [] }], /convert-plotpoints\.mjs/);
});

test("a Story Byte may point at an archived Location or Character", () => {
  ok([location("pp_loca0001", { archived: true }), character("pp_char0001", { archived: true }), storyByte("pp_byte0001", { locationId: "pp_loca0001", characterIds: ["pp_char0001"] })]);
});

const GameFiles = ["gamestate.json", "plotpoints.json", "progress.json", "quests.json", "ollamasettings.json", "summary.json", "changelog.json", "proposals.json"];
const makeSave = (name, plotpoints) => {
  const dir = path.join(DataDir, "saved_games", name);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of GameFiles) {
    const text = f === "plotpoints.json" ? JSON.stringify(plotpoints) : fs.readFileSync(path.join(SeedDir, f), "utf8");
    fs.writeFileSync(path.join(dir, f), text);
  }
};

test("Load Game: a save with typed plot points loads; an old-format save is refused with a clear 400 and nothing changes", async () => {
  makeSave("typed", [character("pp_char0009", { name: "Loaded" })]);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "typed" })).status, 200);
  assert.equal((await app.call("GET", "/api/plotpoints")).body.data[0].name, "Loaded");
  makeSave("old", [{ id: "x1", description: "d", triggers: ["t"] }]);
  const r = await app.call("POST", "/api/loadgame", { gameName: "old" });
  assert.equal(r.status, 400);
  assert.match(r.body.message, /plotpoints\.json/);
  assert.equal((await app.call("GET", "/api/plotpoints")).body.data[0].name, "Loaded");
});

test("frontend and backend PlotPointLimits match", () => {
  const src = fs.readFileSync(path.join(repoRoot, "src/utils/constants.js"), "utf8");
  const m = src.match(/export const PlotPointLimits = (\{[^}]*\});/);
  assert.ok(m, "PlotPointLimits not found in src/utils/constants.js");
  assert.deepEqual(new Function(`return ${m[1]}`)(), PlotPointLimits);
});

// --- exec/convert-plotpoints.mjs ---
const script = path.join(repoRoot, "exec/convert-plotpoints.mjs");
const makeData = (plot, withSave = true) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-conv-"));
  fs.mkdirSync(path.join(dir, "live"));
  fs.writeFileSync(path.join(dir, "live/plotpoints.json"), JSON.stringify(plot));
  if (withSave) {
    fs.mkdirSync(path.join(dir, "saved_games/s1"), { recursive: true });
    fs.writeFileSync(path.join(dir, "saved_games/s1/plotpoints.json"), JSON.stringify(plot));
  }
  return dir;
};
const run = (dir) => spawnSync("node", [script, dir], { encoding: "utf8" });
const old = [
  { id: "uuid-1", description: "The king died.", triggers: ["king", " crown ", "king", ""] },
  { id: "uuid-2", description: "A sample.", triggers: ["a", "b"], sample: true },
];

test("script: every old plot point becomes a Story Byte with its triggers in legacyKeywords, in live and saves", () => {
  const dir = makeData(old);
  try {
    const r = run(dir);
    assert.equal(r.status, 0, r.stderr);
    for (const f of ["live/plotpoints.json", "saved_games/s1/plotpoints.json"]) {
      const out = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      ok(out);
      assert.deepEqual(out.map((i) => i.type), ["story_byte", "story_byte"]);
      assert.deepEqual(out.map((i) => i.plot), ["The king died.", "A sample."]);
      assert.deepEqual(out[0].legacyKeywords, ["king", "crown"]);
      assert.deepEqual(out[1].legacyKeywords, ["a", "b"]);
      assert.equal(out[1].sample, true);
      assert.equal(out[0].sample, undefined);
    }
    assert.deepEqual(fs.readdirSync(path.join(dir, "live")), ["plotpoints.json"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("script: running it twice changes nothing the second time", () => {
  const dir = makeData(old, false);
  try {
    run(dir);
    const first = fs.readFileSync(path.join(dir, "live/plotpoints.json"), "utf8");
    const r = run(dir);
    assert.equal(r.status, 0);
    assert.match(r.stdout, /already typed/);
    assert.equal(fs.readFileSync(path.join(dir, "live/plotpoints.json"), "utf8"), first);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("script: a description over 600 characters is split without losing a word", () => {
  const words = Array.from({ length: 200 }, (_, i) => `word${i}`);
  const dir = makeData([{ id: "u", description: words.join(" "), triggers: ["w"] }], false);
  try {
    assert.equal(run(dir).status, 0);
    const out = JSON.parse(fs.readFileSync(path.join(dir, "live/plotpoints.json"), "utf8"));
    assert.ok(out.length > 1);
    assert.equal(out.map((i) => i.plot).join(" "), words.join(" "));
    assert.ok(out.every((i) => i.plot.length <= 600 && i.legacyKeywords[0] === "w"));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("script: a trigger that does not fit stops that file and leaves it untouched", () => {
  const plot = [{ id: "u", description: "d", triggers: ["t".repeat(41)] }];
  const dir = makeData(plot, false);
  try {
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /NOT converted/);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "live/plotpoints.json"), "utf8")), plot);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("script: a non-string trigger stops that file and leaves it untouched", () => {
  const plot = [{ id: "u", description: "d", triggers: ["ok", 5] }];
  const dir = makeData(plot, false);
  try {
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /not a string/);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "live/plotpoints.json"), "utf8")), plot);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("script: without a folder it prints usage", () => {
  assert.equal(spawnSync("node", [script], { encoding: "utf8" }).status, 1);
});
