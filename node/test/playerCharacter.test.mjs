// V2-S14: the Player Character flag (isPlayer): validator, /api/changes group, archive, undo, extraction, Load Game.
import { startApp, putLive, LiveDir, DataDir, SeedDir, cleanup } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { validatePlotPoints } from "../utils/plotPointValidator.js";
import { buildProposals } from "../utils/worldProposals.js";
import { buildExtractionMessages } from "../utils/worldExtract.js";
import { character, location, storyByte, gameState } from "./plotPointFixtures.mjs";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const readLive = (f) => JSON.parse(fs.readFileSync(path.join(LiveDir, f), "utf8"));
const item = (id) => readLive("plotpoints.json").find((p) => p.id === id);
const ok = (items) => assert.equal(validatePlotPoints(items), null);
const rejects = (items, pattern) => assert.match(validatePlotPoints(items) ?? "", pattern);
const player = (id, extra = {}) => character(id, { isPlayer: true, ...extra });

const mira = player("pp_mira0001", { name: "Mira" });
const tom = character("pp_tomm0001", { name: "Tom" });
const post = (body) => app.call("POST", "/api/changes", body);
const undo = (body) => app.call("POST", "/api/changes/undo", body);
const reset = (items) => {
  putLive("plotpoints.json", items);
  putLive("gamestate.json", gameState());
  putLive("quests.json", []);
  putLive("changelog.json", []);
};
const pp = (change) => ({ file: "plotpoints", ...change });
const { isPlayer: _drop, ...miraCleared } = mira;

test("validator: one Player Character is fine; none, and an explicit false, are fine", () => {
  ok([mira, tom]);
  ok([character("pp_mira0001"), tom]);
  ok([character("pp_mira0001", { isPlayer: false }), player("pp_tomm0001")]);
});

test("validator: two non-archived Player Characters are rejected, an archived holder is rejected too", () => {
  rejects([mira, player("pp_tomm0001")], /only one character can be the Player Character/);
  rejects([player("pp_mira0001", { archived: true })], /archived/);
});

test("validator: isPlayer on a Location or Story Byte, a sample, a pinned Player Character and a non-boolean are rejected", () => {
  rejects([location("pp_loca0001", { isPlayer: true })], /unknown field 'isPlayer'/);
  rejects([location("pp_loca0001", { isPlayer: false })], /unknown field 'isPlayer'/);
  rejects([storyByte("pp_byte0001", { isPlayer: true })], /unknown field 'isPlayer'/);
  rejects([player("pp_mira0001", { sample: true })], /sample/);
  rejects([player("pp_mira0001", { pinned: true })], /Player Character/);
  for (const bad of ["true", 1, null, [], {}]) rejects([character("pp_mira0001", { isPlayer: bad })], /invalid 'isPlayer'/);
});

test("validator: the pinned limit counts three pinned Characters whatever the Player Character is", () => {
  const pins = [1, 2, 3].map((n) => character(`pp_pinn000${n}`, { pinned: true }));
  ok([mira, ...pins]);
  rejects([...pins, character("pp_pinn0004", { pinned: true }), mira], /at most 3 characters may be pinned/);
});

test("changes: switching the flag is one group that clears the first and sets the second; one undo restores both", async () => {
  reset([mira, tom]);
  const r = await post({ groupId: "g_switch0001", changes: [
    pp({ op: "update", target: "pp_mira0001", baseRev: 1, value: miraCleared }),
    pp({ op: "update", target: "pp_tomm0001", baseRev: 1, value: { ...tom, isPlayer: true } }),
  ] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(item("pp_mira0001").isPlayer, undefined);
  assert.equal(item("pp_tomm0001").isPlayer, true);
  const log = readLive("changelog.json");
  assert.equal(new Set(log.map((e) => e.groupId)).size, 1);
  const u = await undo({ entryId: log[0].id });
  assert.equal(u.status, 200, JSON.stringify(u.body));
  assert.equal(item("pp_mira0001").isPlayer, true);
  assert.equal(item("pp_tomm0001").isPlayer, undefined);
});

test("changes: setting a second flag alone is refused, and a stale baseRev in the group writes neither", async () => {
  reset([mira, tom]);
  const alone = await post({ changes: [pp({ op: "update", target: "pp_tomm0001", baseRev: 1, value: { ...tom, isPlayer: true } })] });
  assert.equal(alone.status, 400);
  assert.match(alone.body.message, /only one character can be the Player Character/);
  const before = fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8");
  const stale = await post({ groupId: "g_stale00001", changes: [
    pp({ op: "update", target: "pp_mira0001", baseRev: 1, value: miraCleared }),
    pp({ op: "update", target: "pp_tomm0001", baseRev: 7, value: { ...tom, isPlayer: true } }),
  ] });
  assert.equal(stale.status, 409);
  assert.equal(fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8"), before);
  assert.deepEqual(readLive("changelog.json"), []);
});

test("changes: archiving the Player Character clears the flag in the same change; undo restores it", async () => {
  reset([mira, tom]);
  const r = await post({ changes: [pp({ op: "archive", target: "pp_mira0001", baseRev: 1 })] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(item("pp_mira0001").archived, true);
  assert.equal(Object.hasOwn(item("pp_mira0001"), "isPlayer"), false);
  const u = await undo({ entryId: readLive("changelog.json")[0].id });
  assert.equal(u.status, 200, JSON.stringify(u.body));
  assert.equal(item("pp_mira0001").isPlayer, true);
});

test("undo that would leave two Player Characters is refused as a whole and writes nothing", async () => {
  reset([mira, tom]);
  assert.equal((await post({ changes: [pp({ op: "archive", target: "pp_mira0001", baseRev: 1 })] })).status, 200);
  assert.equal((await post({ changes: [pp({ op: "update", target: "pp_tomm0001", baseRev: 1, value: { ...tom, isPlayer: true } })] })).status, 200);
  const archiveEntry = readLive("changelog.json")[0];
  const files = ["plotpoints.json", "gamestate.json", "changelog.json"].map((f) => fs.readFileSync(path.join(LiveDir, f), "utf8"));
  // Undoing the archive alone: the newer change on Tom does not touch Mira, so the undo plans only Mira and fails validation.
  const u = await undo({ entryId: archiveEntry.id });
  assert.equal(u.status, 409, JSON.stringify(u.body));
  assert.match(u.body.message, /only one character can be the Player Character/);
  assert.deepEqual(["plotpoints.json", "gamestate.json", "changelog.json"].map((f) => fs.readFileSync(path.join(LiveDir, f), "utf8")), files);
});

const GameFiles = ["gamestate.json", "plotpoints.json", "progress.json", "quests.json", "ollamasettings.json", "summary.json", "changelog.json", "proposals.json"];
const makeSave = (name, plotpoints) => {
  const dir = path.join(DataDir, "saved_games", name);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of GameFiles) fs.writeFileSync(path.join(dir, f), f === "plotpoints.json" ? JSON.stringify(plotpoints) : fs.readFileSync(path.join(SeedDir, f), "utf8"));
};

test("Load Game: a save with the flag loads it, an old save has none, and a save with two flags is refused and changes nothing", async () => {
  makeSave("withflag", [mira, tom]);
  makeSave("oldsave", [tom, { ...mira, isPlayer: undefined }]);
  makeSave("twoflags", [mira, player("pp_tomm0001")]);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "withflag" })).status, 200);
  assert.equal(item("pp_mira0001").isPlayer, true);
  const bad = await app.call("POST", "/api/loadgame", { gameName: "twoflags" });
  assert.equal(bad.status, 400);
  assert.match(bad.body.message, /Player Character/);
  assert.equal(item("pp_tomm0001").isPlayer, undefined);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "oldsave" })).status, 200);
  assert.ok(readLive("plotpoints.json").every((p) => p.isPlayer === undefined));
});

// ---- extraction ----
const NOW = "2026-12-18T10:00:00.000Z";
let n = 0;
const newId = (prefix) => prefix + String(++n).padStart(8, "0");
const state = (extra = []) => ({ plotpoints: [mira, tom, location("pp_mill0001", { name: "Mill" }), ...extra], gamestate: gameState({ currentLocationId: "pp_mill0001" }), quests: [] });
const build = (ops, st = state()) => buildProposals(st, { ops }, { turnId: "t_turn0009", now: NOW, newId });

test("extraction: isPlayer on an update is dropped and listed, and the rest of the op stands", () => {
  const r = build([{ op: "update", id: "pp_tomm0001", goal: "Find the key", isPlayer: true }]);
  assert.equal(r.proposals.length, 1);
  assert.equal(r.proposals[0].change.value.goal, "Find the key");
  assert.equal(r.proposals[0].change.value.isPlayer, undefined);
  assert.deepEqual(r.dropped.map((d) => d.reason), ["player_flag_ignored"]);
});

test("extraction: isPlayer on a create is dropped and listed; the new Character has no flag", () => {
  const r = build([{ op: "create", type: "character", ref: "n1", name: "Zed", isPlayer: true }]);
  assert.equal(r.proposals.length, 1);
  assert.equal(Object.hasOwn(r.proposals[0].change.value, "isPlayer"), false);
  assert.deepEqual(r.dropped.map((d) => d.reason), ["player_flag_ignored"]);
});

test("extraction: isPlayer false cannot clear the flag on the Player Character, and an op that changes nothing else is dropped", () => {
  const r = build([{ op: "update", id: "pp_mira0001", isPlayer: false }]);
  assert.equal(r.proposals.length, 0);
  assert.equal(r.dropped[0].reason, "no_change");
  assert.match(r.dropped[0].detail, /Player Character/);
  const r2 = build([{ op: "update", id: "pp_mira0001", goal: "Win", isPlayer: false }]);
  assert.equal(r2.proposals[0].change.value.isPlayer, true);
});

test("extraction: an AI pin on the Player Character is skipped; an op that changes nothing else is dropped as no_change", () => {
  const r = build([{ op: "update", id: "pp_mira0001", pinned: true }]);
  assert.equal(r.proposals.length, 0);
  assert.equal(r.dropped[0].reason, "no_change");
});

test("extraction: an AI pin on the Player Character skips only the pin; the other new facts stand", () => {
  const r = build([{ op: "update", id: "pp_mira0001", goal: "Find the key", pinned: true }]);
  assert.equal(r.dropped.length, 0);
  assert.equal(r.proposals.length, 1);
  assert.equal(r.proposals[0].change.value.goal, "Find the key");
  assert.notEqual(r.proposals[0].change.value.pinned, true);
  assert.equal(r.proposals[0].change.value.isPlayer, true);
});

test("extraction prompt: the Player Character is not repeated under 'Other known people' when the turn names it", () => {
  const c = buildExtractionMessages(state(), { playerText: "I greet Mira", replyText: "Mira smiles." })[1].content;
  assert.match(c, /Player character \(the one the player controls\): Mira \(id pp_mira0001\)/);
  assert.doesNotMatch(c, /Mira \(character, id pp_mira0001\)/);
});

test("extraction prompt: names the Player Character when set and is unchanged when not", () => {
  const input = { playerText: "I look around", replyText: "Tom waves." };
  const withPlayer = buildExtractionMessages(state(), input)[1].content;
  assert.match(withPlayer, /Player character \(the one the player controls\): Mira \(id pp_mira0001\)/);
  const plain = state();
  plain.plotpoints = plain.plotpoints.map(({ isPlayer, ...rest }) => rest);
  const without = buildExtractionMessages(plain, input)[1].content;
  assert.doesNotMatch(without, /Player character/);
  assert.equal(withPlayer.replace(/^Player character .*\n/m, ""), without);
});
