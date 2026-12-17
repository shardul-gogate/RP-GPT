// V2-S2a: turn and chapter validators, the progress and summary routes, Load Game with turns, and the one-off conversion script.
import { startApp, putLive, DataDir, LiveDir, SeedDir, cleanup } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateProgress, validateSummary } from "../utils/turnValidator.js";
import { validateResourceBody } from "../utils/validator.js";
import { TurnRoles } from "../utils/constants.js";
import { gameState, quest, turn, progress, chapter } from "./plotPointFixtures.mjs";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const readLive = (f) => JSON.parse(fs.readFileSync(path.join(LiveDir, f), "utf8"));
const { convertFolder } = await import(path.join(repoRoot, "exec/convert-turns-chapters.mjs"));

test("a valid transcript and valid chapters pass; the seeds pass", () => {
  assert.equal(validateProgress(progress()), null);
  assert.equal(validateProgress(progress(turn("t_turn0001"), turn("t_turn0002", { role: "assistant", updatedAt: "2026-12-16T10:00:01.000Z" }))), null);
  assert.equal(validateSummary([]), null);
  assert.equal(validateSummary([chapter(), chapter("c_chap0002", { fromTurnId: "t_turn0003", toTurnId: "t_turn0004" })]), null);
  for (const [file, name] of [["progress.json", "progress"], ["summary.json", "summary"]]) {
    assert.equal(validateResourceBody(name, JSON.parse(fs.readFileSync(path.join(SeedDir, file), "utf8"))), null);
  }
});

test("turn rules: id format and uniqueness, role, text, times, unknown and missing fields", () => {
  const bad = (body, re) => assert.match(validateProgress(body) ?? "VALID", re, JSON.stringify(body).slice(0, 120));
  bad(["old", "format"], /convert-turns-chapters/);
  bad([], /convert-turns-chapters/);
  bad({ schemaVersion: 1, turns: [] }, /schemaVersion/);
  bad({ schemaVersion: 2, turns: {} }, /array/);
  bad({ schemaVersion: 2, turns: [], extra: 1 }, /unknown field/);
  bad(progress(turn("uuid-style-id")), /invalid 'id'/);
  bad(progress(turn("t_short")), /invalid 'id'/);
  bad(progress(turn("t_turn0001"), turn("t_turn0001")), /duplicate turn id/);
  bad(progress(turn("t_turn0001", { role: "system" })), /invalid 'role'/);
  bad(progress(turn("t_turn0001", { text: 5 })), /invalid 'text'/);
  bad(progress(turn("t_turn0001", { createdAt: "yesterday" })), /invalid 'createdAt'/);
  bad(progress(turn("t_turn0001", { updatedAt: "2026-02-31T00:00:00.000Z" })), /invalid 'updatedAt'/);
  bad(progress(turn("t_turn0001", { updatedAt: "2026-12-16T09:59:59.999Z" })), /before it was created/);
  bad(progress(turn("t_turn0001", { extra: 1 })), /unknown field/);
  bad(progress("not a turn"), /must be an object/);
  const { role, ...noRole } = turn();
  bad(progress(noRole), /missing 'role'/);
  assert.deepEqual(TurnRoles, ["user", "assistant"]);
});

test("chapter rules: ids, turn ids, text, time, old shape, duplicates", () => {
  const bad = (body, re) => assert.match(validateSummary(body) ?? "VALID", re, JSON.stringify(body).slice(0, 120));
  bad({}, /array/);
  bad([{ text: "old", lastIndex: 1 }], /convert-turns-chapters/);
  bad([chapter("x")], /invalid 'id'/);
  bad([chapter("c_chap0001", { fromTurnId: "turn-1" })], /invalid 'fromTurnId'/);
  bad([chapter("c_chap0001", { toTurnId: "" })], /invalid 'toTurnId'/);
  bad([chapter("c_chap0001", { text: null })], /invalid 'text'/);
  bad([chapter("c_chap0001", { updatedAt: "2026-12-16" })], /invalid 'updatedAt'/);
  bad([chapter("c_chap0001", { nope: true })], /unknown field/);
  bad([chapter("c_chap0001", { source: "bot" })], /invalid 'source'/);
  bad([chapter("c_chap0001", { edited: "yes" })], /invalid 'edited'/);
  bad([chapter("c_chap0001", { rev: 0 })], /invalid 'rev'/);
  bad([chapter("c_chap0001", { text: "x".repeat(8001) })], /invalid 'text'/);
  bad([chapter("c_chap0001", { text: "   " })], /no text/);
  const { rev: _r, ...noRev } = chapter();
  bad([noRev], /convert-summary-chapters/);
  for (const source of ["ai", "user", "merge"]) assert.equal(validateSummary([chapter("c_chap0001", { source, edited: true })]), null);
  bad([chapter(), chapter()], /duplicate chapter id/);
  bad([null], /must be an object/);
});

test("validators never throw on hostile input and ignore inherited properties", () => {
  const hostile = [null, undefined, 5, "x", [[]], { turns: [] }, JSON.parse('{"__proto__":{"x":1},"schemaVersion":2,"turns":[]}'), JSON.parse('{"schemaVersion":2,"turns":[{"__proto__":{"id":"t_turn0001"}}]}')];
  for (const v of hostile) {
    assert.doesNotThrow(() => { validateProgress(v); validateSummary(v); });
    assert.equal(typeof validateProgress(v) === "string" || validateProgress(v) === null, true);
  }
  // A turn that only inherits its fields is missing them.
  const inheriting = Object.create(turn());
  assert.match(validateProgress({ schemaVersion: 2, turns: [inheriting] }), /missing/);
  const inheritingChapter = Object.create(chapter());
  assert.match(validateSummary([inheritingChapter]), /missing/);
});

test("progress route saves and returns turns; roles, ids and times survive a round trip", async () => {
  const body = progress(turn("t_turn0001"), turn("t_turn0002", { role: "assistant", text: "The door creaks.", updatedAt: "2026-12-16T10:05:00.000Z" }));
  assert.equal((await app.call("POST", "/api/progress", body)).status, 200);
  assert.deepEqual((await app.call("GET", "/api/progress")).body.data, body);
  assert.deepEqual(readLive("progress.json"), body);
});

test("progress and summary routes refuse old and hostile bodies with 400 and keep the file", async () => {
  const good = progress(turn("t_keep0001"));
  await app.call("POST", "/api/progress", good);
  putLive("summary.json", [chapter("c_keep0001", { fromTurnId: "t_keep0001", toTurnId: "t_keep0001" })]);
  const before = [readLive("progress.json"), readLive("summary.json")];
  for (const body of [["old"], { schemaVersion: 2 }, { schemaVersion: 2, turns: [{ id: "t_turn0001" }] }, [], "x", 5, { schemaVersion: 2, turns: [turn("t_dup00001"), turn("t_dup00001")] }]) {
    assert.equal((await app.call("POST", "/api/progress", body)).status, 400, JSON.stringify(body));
  }
  // The summary has no POST route any more: chapters are written through /api/changes.
  assert.equal((await app.raw("POST", "/api/summary", JSON.stringify([chapter()]), { "Content-Type": "application/json" })).status, 404);
  const raw = await app.raw("POST", "/api/progress", '{"schemaVersion":2,"turns":[{"__proto__":{"id":"t_turn0001"}}]}', { "Content-Type": "application/json" });
  assert.equal(raw.status, 400);
  assert.deepEqual([readLive("progress.json"), readLive("summary.json")], before);
});

test("Load Game: a save with turns and chapters loads; a save with the old format is refused and live stays", async () => {
  const dir = (n) => path.join(DataDir, "saved_games", n);
  const make = (n, files) => {
    fs.mkdirSync(dir(n), { recursive: true });
    const base = { "gamestate.json": gameState(), "plotpoints.json": [], "quests.json": [quest()], "ollamasettings.json": { ollamaModel: "m" }, "progress.json": progress(), "summary.json": [], ...files };
    for (const [f, v] of Object.entries(base)) fs.writeFileSync(path.join(dir(n), f), JSON.stringify(v));
  };
  const t = progress(turn("t_save0001", { text: "saved" }), turn("t_save0002", { role: "assistant" }));
  const c = [chapter("c_save0001", { fromTurnId: "t_save0001", toTurnId: "t_save0002" })];
  make("v2", { "progress.json": t, "summary.json": c });
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "v2" })).status, 200);
  assert.deepEqual([readLive("progress.json"), readLive("summary.json")], [t, c]);

  make("old", { "progress.json": ["a", "b"], "summary.json": [{ text: "s", lastIndex: 0 }] });
  const r = await app.call("POST", "/api/loadgame", { gameName: "old" });
  assert.equal(r.status, 400);
  assert.match(r.body.message, /progress/);
  assert.deepEqual([readLive("progress.json"), readLive("summary.json")], [t, c]);
});

test("frontend and backend TurnRoles match", () => {
  const src = fs.readFileSync(path.join(repoRoot, "src/utils/constants.js"), "utf8");
  const m = src.match(/export const TurnRoles = (\[[^\]]*\]);/);
  assert.ok(m, "TurnRoles not found in src/utils/constants.js");
  assert.deepEqual(JSON.parse(m[1]), TurnRoles);
});

// --- the one-off conversion ---
const NOW = "2026-12-17T09:00:00.000Z";
const texts = ["I knock.", "The door opens.", "I enter.", "A hall.", "I look up.", "Dust falls."];

test("convert: every old message becomes a turn with one time, alternating roles, same text and order", () => {
  const out = convertFolder(texts, [], NOW);
  assert.equal(validateProgress(out.progress), null);
  assert.deepEqual(out.progress.turns.map((t) => t.text), texts);
  assert.deepEqual(out.progress.turns.map((t) => t.role), ["user", "assistant", "user", "assistant", "user", "assistant"]);
  assert.ok(out.progress.turns.every((t) => t.createdAt === NOW && t.updatedAt === NOW));
  assert.equal(new Set(out.progress.turns.map((t) => t.id)).size, 6);
});

test("convert: chapters cover exactly the turns the old lastIndex covered, and carry the same single time", () => {
  const out = convertFolder(texts, [{ text: "one", lastIndex: 1 }, { text: "two", lastIndex: 3 }], NOW);
  const ids = out.progress.turns.map((t) => t.id);
  assert.equal(validateSummary(out.summary), null);
  assert.deepEqual(out.summary.map((c) => [c.fromTurnId, c.toTurnId, c.text, c.updatedAt]), [[ids[0], ids[1], "one", NOW], [ids[2], ids[3], "two", NOW]]);
  // "edited after summary" needs a strictly newer turn: none is.
  for (const c of out.summary) for (const t of out.progress.turns) assert.ok(!(Date.parse(t.updatedAt) > Date.parse(c.updatedAt)));
});

test("convert: a lastIndex past the end is clamped; one that covers nothing, or has no turns, is refused", () => {
  const ids = (o) => o.progress.turns.map((t) => t.id);
  const clamped = convertFolder(texts, [{ text: "x", lastIndex: 99 }], NOW);
  assert.equal(clamped.summary[0].toTurnId, ids(clamped)[5]);
  assert.throws(() => convertFolder(texts, [{ text: "a", lastIndex: 3 }, { text: "b", lastIndex: 3 }], NOW), /covers no turns/);
  assert.throws(() => convertFolder(texts, [{ text: "a", lastIndex: -1 }], NOW), /lastIndex/);
  assert.throws(() => convertFolder(texts, [{ text: "a", lastIndex: 1.5 }], NOW), /lastIndex/);
  assert.throws(() => convertFolder([], [{ text: "a", lastIndex: 0 }], NOW), /no turns/);
  assert.throws(() => convertFolder(["ok", 5], [], NOW), /not text/);
});

test("convert: a summary that mixes converted and old chapters gets a clear message", () => {
  const once = convertFolder(texts, [{ text: "one", lastIndex: 1 }], NOW);
  assert.throws(() => convertFolder(once.progress, [...once.summary, { text: "two", lastIndex: 3 }], NOW), /mixes converted chapters/);
});

test("convert: already converted data is returned unchanged (idempotent)", () => {
  const once = convertFolder(texts, [{ text: "one", lastIndex: 1 }], NOW);
  const twice = convertFolder(once.progress, once.summary, "2030-01-01T00:00:00.000Z");
  assert.deepEqual(twice, once);
});

const runScript = (dir) => spawnSync(process.execPath, [path.join(repoRoot, "exec/convert-turns-chapters.mjs"), dir], { encoding: "utf8" });
const tmpData = () => fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-s2a-"));

test("conversion script: rewrites live/ and every save with one time, keeps other files byte for byte, is idempotent; the result loads", async () => {
  const d = tmpData();
  const put = (dir, files) => { fs.mkdirSync(dir, { recursive: true }); for (const [f, v] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), typeof v === "string" ? v : JSON.stringify(v, null, 2)); };
  const other = { "gamestate.json": gameState(), "plotpoints.json": [], "quests.json": [quest()], "ollamasettings.json": { ollamaModel: "m" } };
  put(path.join(d, "live"), { ...other, "progress.json": texts, "summary.json": [{ text: "one", lastIndex: 1 }] });
  put(path.join(d, "saved_games", "a"), { ...other, "progress.json": ["x", "y", "z"], "summary.json": [{ text: "c", lastIndex: 2 }] });
  put(path.join(d, "saved_games", "empty"), { ...other, "progress.json": [], "summary.json": [] });
  put(path.join(d, "saved_games", "old-no-summary"), { ...other, "progress.json": ["only"] });
  fs.writeFileSync(path.join(d, "saved_games", "stray.txt"), "not a save");
  const otherBefore = fs.readFileSync(path.join(d, "live", "quests.json"), "utf8");

  const r = runScript(d);
  assert.equal(r.status, 0, r.stderr);
  const live = (f) => JSON.parse(fs.readFileSync(path.join(d, "live", f), "utf8"));
  assert.deepEqual(live("progress.json").turns.map((t) => t.text), texts);
  assert.equal(fs.readFileSync(path.join(d, "live", "quests.json"), "utf8"), otherBefore);
  const times = new Set();
  for (const dir of [path.join(d, "live"), ...["a", "empty", "old-no-summary"].map((n) => path.join(d, "saved_games", n))]) {
    const p = JSON.parse(fs.readFileSync(path.join(dir, "progress.json"), "utf8"));
    assert.equal(validateResourceBody("progress", p), null);
    p.turns.forEach((t) => { times.add(t.createdAt); times.add(t.updatedAt); });
    if (fs.existsSync(path.join(dir, "summary.json"))) {
      const s = JSON.parse(fs.readFileSync(path.join(dir, "summary.json"), "utf8"));
      assert.equal(validateResourceBody("summary", s), null);
      s.forEach((c) => times.add(c.updatedAt));
    }
  }
  assert.equal(times.size, 1, "one conversion time for everything");
  assert.equal(fs.existsSync(path.join(d, "saved_games", "old-no-summary", "summary.json")), false, "a missing file is not invented");
  assert.deepEqual(fs.readdirSync(path.join(d, "live")).sort(), ["gamestate.json", "ollamasettings.json", "plotpoints.json", "progress.json", "quests.json", "summary.json"]);

  const snap = () => fs.readdirSync(path.join(d, "live")).map((f) => fs.readFileSync(path.join(d, "live", f), "utf8"));
  const before = snap();
  const again = runScript(d);
  assert.equal(again.status, 0);
  assert.match(again.stdout, /already converted/);
  assert.deepEqual(snap(), before);

  // A converted save loads through the real route.
  fs.cpSync(path.join(d, "saved_games", "a"), path.join(DataDir, "saved_games", "converted-a"), { recursive: true });
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "converted-a" })).status, 200);
  assert.deepEqual(readLive("progress.json").turns.map((t) => t.text), ["x", "y", "z"]);
  fs.rmSync(d, { recursive: true, force: true });
});

test("conversion script: run through a symlinked path it still converts (no silent success)", () => {
  const d = tmpData();
  fs.mkdirSync(path.join(d, "live"));
  fs.writeFileSync(path.join(d, "live", "progress.json"), JSON.stringify(["a", "b"]));
  fs.writeFileSync(path.join(d, "live", "summary.json"), "[]");
  const link = path.join(tmpData(), "exec-link");
  fs.symlinkSync(path.join(repoRoot, "exec"), link);
  for (const name of ["convert-turns-chapters.mjs"]) {
    const r = spawnSync(process.execPath, [path.join(link, name), d], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /converted progress\.json/);
  }
  assert.equal(JSON.parse(fs.readFileSync(path.join(d, "live", "progress.json"), "utf8")).turns.length, 2);
  // the two other converters share the guard: run through the symlink they must really convert, not exit 0 silently
  fs.writeFileSync(path.join(d, "live", "plotpoints.json"), JSON.stringify([{ id: "1", description: "A tale.", triggers: ["x"] }]));
  fs.writeFileSync(path.join(d, "live", "gamestate.json"), JSON.stringify({ dayAndDate: "Monday", timeOfDay: "Morning" }));
  fs.writeFileSync(path.join(d, "live", "quests.json"), "[]");
  const pp = spawnSync(process.execPath, [path.join(link, "convert-plotpoints.mjs"), d], { encoding: "utf8" });
  assert.equal(pp.status, 0, pp.stderr);
  assert.match(pp.stdout, /1 old plot point\(s\) -> 1 item\(s\)/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(d, "live", "plotpoints.json"), "utf8"))[0].type, "story_byte");
  const gs = spawnSync(process.execPath, [path.join(link, "convert-gamestate-quests.mjs"), d], { encoding: "utf8" });
  assert.equal(gs.status, 0, gs.stderr);
  assert.match(gs.stdout, /gamestate\.json: converted/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(d, "live", "gamestate.json"), "utf8")).day, "Monday");
});

test("conversion script: a folder it cannot express stays untouched, is reported, exit code 1; other folders still convert", () => {
  const d = tmpData();
  const put = (name, progressV, summaryV) => {
    const dir = path.join(d, name === "live" ? "live" : `saved_games/${name}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "progress.json"), JSON.stringify(progressV));
    fs.writeFileSync(path.join(dir, "summary.json"), JSON.stringify(summaryV));
    return dir;
  };
  put("live", ["a", "b"], []);
  const badDir = put("broken", ["a", "b"], [{ text: "x", lastIndex: 1 }, { text: "y", lastIndex: 1 }]);
  const badBefore = [fs.readFileSync(path.join(badDir, "progress.json"), "utf8"), fs.readFileSync(path.join(badDir, "summary.json"), "utf8")];
  const r = runScript(d);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /broken: NOT converted/);
  assert.deepEqual([fs.readFileSync(path.join(badDir, "progress.json"), "utf8"), fs.readFileSync(path.join(badDir, "summary.json"), "utf8")], badBefore);
  assert.equal(JSON.parse(fs.readFileSync(path.join(d, "live", "progress.json"), "utf8")).schemaVersion, 2);
  fs.rmSync(d, { recursive: true, force: true });
});
