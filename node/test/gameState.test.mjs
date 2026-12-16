// V2-S4: game state (revision, pointers), quests (states), archive-with-clear, Load Game checks and the one-off conversion script.
import { startApp, DataDir, LiveDir, SeedDir, cleanup } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { validateGameState, checkGameStatePointers, validateQuests } from "../utils/worldValidator.js";
import { validateResourceBody } from "../utils/validator.js";
import { GameStateLimits, QuestLimits } from "../utils/constants.js";
import { character, location, gameState, quest, objective, turn, progress } from "./plotPointFixtures.mjs";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const readLive = (f) => JSON.parse(fs.readFileSync(path.join(LiveDir, f), "utf8"));
const loc = location("pp_loca0001");
const mira = character("pp_char0001");
const tom = character("pp_char0002", { name: "Tom" });

// Puts the live files in a known state: plot points, then a game state at revision 1.
const reset = async (plotPoints = [loc, mira, tom], state = {}) => {
  fs.writeFileSync(path.join(LiveDir, "plotpoints.json"), JSON.stringify(plotPoints));
  fs.writeFileSync(path.join(LiveDir, "gamestate.json"), JSON.stringify(gameState(state)));
};

test("the seeds pass their validators", () => {
  assert.equal(validateResourceBody("gamestate", JSON.parse(fs.readFileSync(path.join(SeedDir, "gamestate.json"), "utf8"))), null);
  assert.equal(validateResourceBody("quests", JSON.parse(fs.readFileSync(path.join(SeedDir, "quests.json"), "utf8"))), null);
});

test("game state shape: every field is required and limited", () => {
  assert.equal(validateGameState(gameState()), null);
  assert.equal(validateGameState(gameState({ day: "d".repeat(80) })), null);
  for (const [extra, field] of [
    [{ day: "d".repeat(81) }, /day/], [{ year: 412 }, /year/], [{ timeOfDay: null }, /timeOfDay/], [{ schemaVersion: 1 }, /schemaVersion/],
    [{ revision: 0 }, /revision/], [{ revision: 1.5 }, /revision/], [{ revision: "1" }, /revision/],
    [{ currentLocationId: "nope" }, /currentLocationId/], [{ presentCharacterIds: "pp_char0001" }, /presentCharacterIds/],
    [{ presentCharacterIds: ["pp_char0001", "pp_char0001"] }, /presentCharacterIds/],
    [{ presentCharacterIds: Array.from({ length: 7 }, (_, i) => `pp_char000${i}`) }, /presentCharacterIds/],
    [{ extra: 1 }, /unknown field/],
  ]) assert.match(validateGameState(gameState(extra)) ?? "", field, JSON.stringify(extra));
  const { revision, ...noRevision } = gameState();
  assert.match(validateGameState(noRevision), /missing 'revision'/);
  assert.match(validateGameState({ dayAndDate: "x", timeOfDay: "y" }), /convert-gamestate-quests/);
  assert.equal(GameStateLimits.presentMax, 6);
});

test("the validators never throw on hostile input and ignore prototype keys", () => {
  for (const v of [null, undefined, 5, "x", [], { __proto__: { revision: 1 } }]) assert.equal(typeof validateGameState(v), "string");
  for (const v of [null, 5, "x", {}, [null], [[]], [{ id: "q_quest001", objectives: null }], JSON.parse('[{"__proto__":{"id":"q_quest001"}}]')]) assert.equal(typeof validateQuests(v), "string");
  assert.equal(typeof checkGameStatePointers(gameState({ currentLocationId: "pp_loca0001" }), [{ id: "pp_loca0001", type: "constructor" }]), "string");
  assert.equal(typeof checkGameStatePointers(gameState({ presentCharacterIds: ["pp_char0001"] }), [null]), "string");
  assert.equal(validateQuests([{ ...quest(), constructor: 1 }]) !== null, true);
});

test("pointers: an existing, non-archived Location and Characters only", () => {
  const ok = (state, pp) => assert.equal(checkGameStatePointers(gameState(state), pp), null);
  const bad = (state, pp, re) => assert.match(checkGameStatePointers(gameState(state), pp) ?? "", re);
  ok({ currentLocationId: "pp_loca0001", presentCharacterIds: ["pp_char0001"] }, [loc, mira]);
  ok({}, []);
  bad({ currentLocationId: "pp_loca0009" }, [loc], /does not exist/);
  bad({ currentLocationId: "pp_char0001" }, [mira], /does not exist/); // a Character is not a Location
  bad({ currentLocationId: "pp_loca0001" }, [{ ...loc, archived: true }], /archived/);
  bad({ presentCharacterIds: ["pp_char0009"] }, [mira], /does not exist/);
  bad({ presentCharacterIds: ["pp_loca0001"] }, [loc], /does not exist/); // a Location is not a Character
  bad({ presentCharacterIds: ["pp_char0001"] }, [{ ...mira, archived: true }], /archived/);
});

test("GET and POST game state: save, revision goes up, state persists", async () => {
  await reset();
  const got = await app.call("GET", "/api/gamestate");
  assert.deepEqual(got.body.data, gameState());
  const next = gameState({ timeOfDay: "Dawn", currentLocationId: "pp_loca0001", presentCharacterIds: ["pp_char0001", "pp_char0002"] });
  const r = await app.call("POST", "/api/gamestate", next);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data, { ...next, revision: 2 });
  assert.deepEqual(readLive("gamestate.json"), { ...next, revision: 2 });
});

test("a write with an old revision gets 409 and writes nothing", async () => {
  await reset();
  assert.equal((await app.call("POST", "/api/gamestate", gameState({ day: "mine" }))).status, 200); // now revision 2
  const stale = await app.call("POST", "/api/gamestate", gameState({ day: "stale" })); // still sends revision 1
  assert.equal(stale.status, 409);
  assert.equal(stale.body.ok, false);
  assert.equal(readLive("gamestate.json").day, "mine");
  assert.equal(readLive("gamestate.json").revision, 2);
  assert.equal((await app.call("POST", "/api/gamestate", gameState({ day: "future", revision: 99 }))).status, 409);
  assert.equal((await app.call("POST", "/api/gamestate", gameState({ day: "again", revision: 2 }))).status, 200);
});

test("a stored revision at the limit is refused with 500 and a reset message, nothing written", async () => {
  await reset([loc, mira, tom], { revision: 1_000_000_000 });
  const before = fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8");
  const r = await app.call("POST", "/api/gamestate", gameState({ day: "x", revision: 1_000_000_000 }));
  assert.equal(r.status, 500);
  assert.match(r.body.message, /limit.*Reset gamestate\.json/);
  assert.equal(fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8"), before);
});

test("an invalid stored game state makes the plot point route answer 500 with a reset message, nothing written", async () => {
  await reset();
  fs.writeFileSync(path.join(LiveDir, "gamestate.json"), JSON.stringify({ dayAndDate: "old", timeOfDay: "x" }));
  const plotBefore = fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8");
  const r = await app.call("POST", "/api/plotpoints", [loc, mira]);
  assert.equal(r.status, 500);
  assert.match(r.body.message, /Reset gamestate\.json/);
  assert.equal(fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8"), plotBefore);
});

test("an invalid stored game state makes the archive route answer 500 with a reset message, nothing written", async () => {
  await reset();
  fs.writeFileSync(path.join(LiveDir, "gamestate.json"), JSON.stringify({ x: 1 }));
  const plotBefore = fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8");
  const r = await app.call("POST", "/api/plotpoints/archive", { plotPoints: [loc, mira, tom], gameState: gameState() });
  assert.equal(r.status, 500);
  assert.match(r.body.message, /Reset gamestate\.json/);
  assert.equal(fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8"), plotBefore);
});

test("two writes with the same revision: exactly one wins", async () => {
  await reset();
  const both = await Promise.all(["a", "b"].map((day) => app.call("POST", "/api/gamestate", gameState({ day }))));
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
});

test("a pointer to an archived or missing item is rejected (400) and nothing is written", async () => {
  await reset([loc, { ...mira, archived: true }, tom]);
  const before = fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8");
  for (const extra of [{ currentLocationId: "pp_loca0009" }, { currentLocationId: "pp_char0002" }, { presentCharacterIds: ["pp_char0001"] }, { presentCharacterIds: ["pp_char0009"] }]) {
    const r = await app.call("POST", "/api/gamestate", gameState(extra));
    assert.equal(r.status, 400, JSON.stringify(extra));
  }
  assert.equal(fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8"), before);
});

test("hostile game state bodies get 400 on a real route", async () => {
  await reset();
  const before = fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8");
  for (const body of [[], {}, null, "text", { dayAndDate: "x", timeOfDay: "y" }, gameState({ extra: 1 }), gameState({ presentCharacterIds: [{}] }), JSON.parse('{"__proto__":{"revision":1},"schemaVersion":2}')]) {
    assert.equal((await app.call("POST", "/api/gamestate", body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await app.raw("POST", "/api/gamestate", '{"revision":', { "Content-Type": "application/json" })).status, 400);
  assert.equal(fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8"), before);
});

test("the plot point route refuses to archive the current location or a present character (409)", async () => {
  await reset([loc, mira, tom], { currentLocationId: "pp_loca0001", presentCharacterIds: ["pp_char0001"] });
  const plotBefore = fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8");
  for (const items of [[{ ...loc, archived: true }, mira, tom], [loc, { ...mira, archived: true }, tom]]) {
    const r = await app.call("POST", "/api/plotpoints", items);
    assert.equal(r.status, 409);
    assert.match(r.body.message, /archived/);
  }
  assert.equal(fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8"), plotBefore);
  // Archiving an item the game state does not point at is fine.
  assert.equal((await app.call("POST", "/api/plotpoints", [loc, mira, { ...tom, archived: true }])).status, 200);
});

test("archive route: the pointer is cleared in the same request", async () => {
  await reset([loc, mira, tom], { currentLocationId: "pp_loca0001", presentCharacterIds: ["pp_char0001", "pp_char0002"] });
  const r = await app.call("POST", "/api/plotpoints/archive", {
    plotPoints: [{ ...loc, archived: true }, mira, tom],
    gameState: gameState({ currentLocationId: "", presentCharacterIds: ["pp_char0001", "pp_char0002"] }),
  });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.gameState.revision, 2);
  assert.equal(readLive("gamestate.json").currentLocationId, "");
  assert.equal(readLive("plotpoints.json")[0].archived, true);
});

test("archive route: a pointer left in place, or a stale revision, writes neither file", async () => {
  await reset([loc, mira, tom], { currentLocationId: "pp_loca0001" });
  const files = () => ["gamestate.json", "plotpoints.json"].map((f) => fs.readFileSync(path.join(LiveDir, f), "utf8"));
  const before = files();
  const kept = await app.call("POST", "/api/plotpoints/archive", { plotPoints: [{ ...loc, archived: true }, mira, tom], gameState: gameState({ currentLocationId: "pp_loca0001" }) });
  assert.equal(kept.status, 400);
  const stale = await app.call("POST", "/api/plotpoints/archive", { plotPoints: [{ ...loc, archived: true }, mira, tom], gameState: gameState({ currentLocationId: "", revision: 7 }) });
  assert.equal(stale.status, 409);
  for (const body of [undefined, {}, { plotPoints: [] }, { gameState: gameState() }, { plotPoints: "x", gameState: gameState() }]) {
    assert.equal((await app.call("POST", "/api/plotpoints/archive", body)).status, 400);
  }
  assert.deepEqual(files(), before);
});

test("quest validation: states, objectives, ids and limits", () => {
  const ok = (items) => assert.equal(validateQuests(items), null);
  const bad = (items, re) => assert.match(validateQuests(items) ?? "", re);
  ok([]);
  for (const state of ["Inactive", "Active", "Completed", "Failed"]) ok([quest("q_quest001", { state })]);
  for (const state of ["pending", "done", "failed"]) ok([quest("q_quest001", { objectives: [objective("o_obje0001", { state })] })]);
  ok([quest("q_quest001", { sample: true, source: "ai", locked: true })]);
  bad([quest("q_quest001", { state: "Finished" })], /state/);
  bad([quest("q_quest001", { objectives: [objective("o_obje0001", { state: "completed" })] })], /state/);
  bad([quest("q_quest001", { objectives: [objective("o_obje0001"), objective("o_obje0001")] })], /duplicate objective id/);
  bad([quest("q_quest001", { objectives: [objective("bad")] })], /id/);
  bad([quest("q_quest001", { objectives: [objective("o_obje0001", { text: " " })] })], /text/);
  bad([quest("q_quest001", { objectives: [{ ...objective(), name: "x" }] })], /unknown field/);
  bad([quest("q_quest001", { objectives: Array.from({ length: 11 }, (_, i) => objective(`o_obje000${i % 10}${i > 9 ? "x" : ""}`.slice(0, 10))) })], /objectives/);
  bad([quest("uuid-style-id")], /invalid 'id'/);
  bad([quest("q_quest001"), quest("q_quest001")], /duplicate id/);
  bad([quest("q_quest001", { rev: 0 })], /rev/);
  bad([quest("q_quest001", { name: "" })], /name/);
  bad([quest("q_quest001", { name: "n".repeat(81) })], /name/);
  bad([quest("q_quest001", { description: "d".repeat(601) })], /description/);
  bad([quest("q_quest001", { source: "bot" })], /source/);
  bad([{ ...quest(), status: "Active" }], /convert-gamestate-quests/);
  bad([{ ...quest(), completed: true }], /unknown field/);
  const { state, ...noState } = quest();
  bad([noState], /missing 'state'/);
  assert.deepEqual(QuestLimits, { nameMax: 80, textMax: 600, objectivesMax: 10, objectiveTextMax: 200 });
});

test("quests route: saves and returns states; old-shape and hostile bodies get 400", async () => {
  const items = [quest("q_quest001", { state: "Failed", objectives: [objective("o_obje0001", { state: "done" })] })];
  assert.equal((await app.call("POST", "/api/quests", items)).status, 200);
  assert.deepEqual((await app.call("GET", "/api/quests")).body.data, items);
  for (const body of [[{ id: "a", name: "old", status: "Active", objectives: [] }], [{ ...quest(), state: "Done" }], {}, "x", [null]]) {
    assert.equal((await app.call("POST", "/api/quests", body)).status, 400, JSON.stringify(body));
  }
  assert.deepEqual(readLive("quests.json"), items);
});

test("frontend and backend GameStateLimits and QuestLimits match", () => {
  const src = fs.readFileSync(path.join(repoRoot, "src/utils/constants.js"), "utf8");
  for (const [name, backend] of [["GameStateLimits", GameStateLimits], ["QuestLimits", QuestLimits]]) {
    const m = src.match(new RegExp(`export const ${name} = (\\{[^}]*\\});`));
    assert.ok(m, `${name} not found in src/utils/constants.js`);
    assert.deepEqual(new Function(`return ${m[1]}`)(), backend);
  }
});

const saveDir = (name) => path.join(DataDir, "saved_games", name);
const writeSave = (name, files) => {
  fs.mkdirSync(saveDir(name), { recursive: true });
  const defaults = { "gamestate.json": gameState(), "plotpoints.json": [loc, mira], "quests.json": [], "progress.json": progress(turn("t_hello001", { text: "hello" })), "summary.json": [], "ollamasettings.json": { ollamaModel: "m" } };
  for (const [f, v] of Object.entries({ ...defaults, ...files })) fs.writeFileSync(path.join(saveDir(name), f), typeof v === "string" ? v : JSON.stringify(v));
};

test("Load Game: a good save loads; a save with an old-shape file or a dangling pointer is refused and live/ is kept", async () => {
  await reset();
  writeSave("good", { "gamestate.json": gameState({ currentLocationId: "pp_loca0001", revision: 5 }), "quests.json": [quest()] });
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "good" })).status, 200);
  assert.equal(readLive("gamestate.json").revision, 5);
  assert.deepEqual(readLive("quests.json"), [quest()]);
  const live = fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8");
  writeSave("oldstate", { "gamestate.json": { dayAndDate: "x", timeOfDay: "y" } });
  writeSave("oldquests", { "quests.json": [{ id: "a", name: "old", status: "Active", objectives: [] }] });
  writeSave("dangling", { "gamestate.json": gameState({ currentLocationId: "pp_loca0009" }) });
  writeSave("archived", { "plotpoints.json": [{ ...loc, archived: true }], "gamestate.json": gameState({ currentLocationId: "pp_loca0001" }) });
  for (const name of ["oldstate", "oldquests", "dangling", "archived"]) {
    const r = await app.call("POST", "/api/loadgame", { gameName: name });
    assert.equal(r.status, 400, name);
  }
  assert.equal(fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8"), live);
});

// --- the one-off conversion script ---
const run = (dir) => spawnSync(process.execPath, [path.join(repoRoot, "exec/convert-gamestate-quests.mjs"), dir], { encoding: "utf8" });
const oldQuest = { id: "95ce5c51-d1c1-43bd-996d-7de74d3bf0eb", name: "The Game Begins", description: "Quests help.", sample: true, status: "Finished", objectives: [{ name: "one", completed: false }, { name: "two", completed: true }] };

test("conversion: old files are rewritten, nothing is lost, a second run changes nothing", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-conv-"));
  try {
    for (const dir of [path.join(d, "live"), path.join(d, "saved_games", "s1")]) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "gamestate.json"), JSON.stringify({ dayAndDate: "Monday", timeOfDay: "noon" }));
      fs.writeFileSync(path.join(dir, "quests.json"), JSON.stringify([oldQuest, { id: "x", name: "Two", description: "", status: "Active", objectives: [] }, { id: "y", name: "Three", description: "d", status: "Inactive", objectives: [] }]));
      fs.writeFileSync(path.join(dir, "progress.json"), JSON.stringify(progress(turn("t_keep0001"))));
    }
    const r = run(d);
    assert.equal(r.status, 0, r.stderr);
    for (const dir of [path.join(d, "live"), path.join(d, "saved_games", "s1")]) {
      const state = JSON.parse(fs.readFileSync(path.join(dir, "gamestate.json"), "utf8"));
      assert.deepEqual(state, { schemaVersion: 2, timeOfDay: "noon", day: "Monday", year: "", currentLocationId: "", presentCharacterIds: [], revision: 1 });
      const quests = JSON.parse(fs.readFileSync(path.join(dir, "quests.json"), "utf8"));
      assert.equal(validateResourceBody("quests", quests), null);
      assert.deepEqual(quests.map((q) => [q.name, q.state, q.sample]), [["The Game Begins", "Completed", true], ["Two", "Active", undefined], ["Three", "Inactive", undefined]]);
      assert.deepEqual(quests[0].objectives.map((o) => [o.text, o.state]), [["one", "pending"], ["two", "done"]]);
      assert.equal(quests[2].description, "d");
      assert.equal(fs.readFileSync(path.join(dir, "progress.json"), "utf8"), JSON.stringify(progress(turn("t_keep0001"))));
    }
    const snapshot = fs.readFileSync(path.join(d, "live", "quests.json"), "utf8");
    const again = run(d);
    assert.equal(again.status, 0);
    assert.match(again.stdout, /already converted/);
    assert.equal(fs.readFileSync(path.join(d, "live", "quests.json"), "utf8"), snapshot);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

test("conversion: a file that does not fit is left untouched and the exit code is 1", () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-conv-"));
  try {
    fs.mkdirSync(path.join(d, "live"));
    const badQuests = JSON.stringify([{ ...oldQuest, status: "Paused" }]);
    fs.writeFileSync(path.join(d, "live", "quests.json"), badQuests);
    fs.writeFileSync(path.join(d, "live", "gamestate.json"), JSON.stringify({ dayAndDate: "d".repeat(81), timeOfDay: "x" }));
    const r = run(d);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /unknown status/);
    assert.equal(fs.readFileSync(path.join(d, "live", "quests.json"), "utf8"), badQuests);
    assert.equal(JSON.parse(fs.readFileSync(path.join(d, "live", "gamestate.json"), "utf8")).dayAndDate.length, 81);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
