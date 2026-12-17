// V2-S6: POST /api/changes, the change log, undo, journaled batch writes, save/load of the log.
import { startApp, putLive, DataDir, LiveDir, SeedDir, cleanup } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { io, commitFiles, recoverJournal, JournalName } from "../utils/commitFiles.js";
import { planChanges, planUndo } from "../utils/changeEngine.js";
import { validateChangeLog } from "../utils/changeLogValidator.js";
import { validateResourceBody } from "../utils/validator.js";
import { ChangeLimits } from "../utils/constants.js";
import { character, location, storyByte, gameState, quest, turn, progress } from "./plotPointFixtures.mjs";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const readLive = (f) => JSON.parse(fs.readFileSync(path.join(LiveDir, f), "utf8"));
const rawLive = (f) => fs.readFileSync(path.join(LiveDir, f), "utf8");
const files = ["plotpoints.json", "gamestate.json", "quests.json", "changelog.json"];
const snapshot = () => Object.fromEntries(files.map((f) => [f, rawLive(f)]));
const strays = () => fs.readdirSync(LiveDir).filter((f) => /\.(tmp|bak|journal)$/.test(f));

const loc = location("pp_loca0001");
const mira = character("pp_char0001");
const tom = character("pp_char0002", { name: "Tom" });

const reset = (plotPoints = [loc, mira, tom], state = {}, quests = []) => {
  putLive("plotpoints.json", plotPoints);
  putLive("gamestate.json", gameState(state));
  putLive("quests.json", quests);
  putLive("changelog.json", []);
};
const post = (body) => app.call("POST", "/api/changes", body);
const undo = (body) => app.call("POST", "/api/changes/undo", body);
const pp = (change) => ({ file: "plotpoints", ...change });
const gs = (baseRev, value) => ({ file: "gamestate", op: "set", baseRev, value });
const qs = (change) => ({ file: "quests", ...change });
const log = () => readLive("changelog.json");
const item = (id) => readLive("plotpoints.json").find((p) => p.id === id);
const quiet = async (fn) => { const o = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = o; } };

test("every kind of change writes a log entry with before and after", async () => {
  reset([loc, mira], {}, [quest("q_quest001")]);
  const r = await post({ changes: [
    pp({ op: "create", value: character("pp_char0003", { name: "New" }) }),
    pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "Mira2" } }),
    pp({ op: "archive", target: "pp_loca0001", baseRev: 1 }),
    gs(1, { day: "Mon" }),
    qs({ op: "update", target: "q_quest001", baseRev: 1, value: quest("q_quest001", { name: "Renamed" }) }),
    qs({ op: "create", value: quest("q_quest002") }),
    qs({ op: "delete", target: "q_quest001", baseRev: 1 }),
  ].filter((c) => c.target !== "q_quest001" || c.op !== "delete") });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const entries = log();
  assert.deepEqual(entries.map((e) => [e.file, e.op, e.target]), [
    ["plotpoints", "create", "pp_char0003"], ["plotpoints", "update", "pp_char0001"], ["plotpoints", "archive", "pp_loca0001"],
    ["gamestate", "set", "gamestate"], ["quests", "update", "q_quest001"], ["quests", "create", "q_quest002"],
  ]);
  assert.equal(entries[0].before, null);
  assert.equal(entries[0].after.name, "New");
  assert.equal(entries[1].before.name, "Mira");
  assert.equal(entries[1].after.name, "Mira2");
  assert.equal(entries[1].after.rev, 2);
  assert.equal(entries[2].before.archived, false);
  assert.equal(entries[2].after.archived, true);
  assert.equal(entries[3].before.day, "Third day");
  assert.equal(entries[3].after.revision, 2);
  assert.ok(entries.every((e) => e.status === "applied" && e.source === "user" && e.groupId === "" && e.turnId === "" && /^c_/.test(e.id)));
  assert.deepEqual(r.body.data.entries.map((e) => e.id), entries.map((e) => e.id));
  assert.equal(validateChangeLog(entries), null);
  // a quest delete keeps the quest in `before`
  assert.equal((await post({ changes: [qs({ op: "delete", target: "q_quest001", baseRev: 2 })] })).status, 200);
  const del = log().at(-1);
  assert.equal(del.after, null);
  assert.equal(del.before.name, "Renamed");
});

test("the turn id and the source are stored; a bad turn id or source gets 400", async () => {
  reset();
  assert.equal((await post({ turnId: "t_turn0001", source: "ai", changes: [gs(1, { day: "x" })] })).status, 200);
  assert.deepEqual([log()[0].turnId, log()[0].source], ["t_turn0001", "ai"]);
  const before = snapshot();
  for (const extra of [{ turnId: "bad" }, { turnId: 5 }, { source: "bot" }, { groupId: "has space" }, { groupId: "" }, { unknown: 1 }]) {
    assert.equal((await post({ ...extra, changes: [gs(2, { day: "y" })] })).status, 400, JSON.stringify(extra));
  }
  assert.deepEqual(snapshot(), before);
});

test("the server sets rev and updatedAt; the client's values are ignored", async () => {
  reset();
  const r = await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, rev: 99, updatedAt: "2000-01-01T00:00:00.000Z", createdAt: "2001-01-01T00:00:00.000Z", name: "M" } })] });
  assert.equal(r.status, 200);
  const saved = item("pp_char0001");
  assert.equal(saved.rev, 2);
  assert.notEqual(saved.updatedAt, "2000-01-01T00:00:00.000Z");
  assert.equal(saved.createdAt, mira.createdAt);
  const made = await post({ changes: [pp({ op: "create", value: character("pp_char0009", { rev: 7 }) })] });
  assert.equal(made.status, 200);
  assert.equal(item("pp_char0009").rev, 1);
});

test("a stale baseRev on an ungrouped change gets 409 for that change only", async () => {
  reset();
  const r = await post({ changes: [
    pp({ op: "update", target: "pp_char0001", baseRev: 5, value: { ...mira, name: "Stale" } }),
    pp({ op: "update", target: "pp_char0002", baseRev: 1, value: { ...tom, name: "Fresh" } }),
  ] });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.results.map((x) => x.status), ["stale", "applied"]);
  assert.equal(item("pp_char0001").name, "Mira");
  assert.equal(item("pp_char0002").name, "Fresh");
  assert.equal(log().length, 1);
});

test("a stale quest rev gets 409 and writes nothing (the V2-S4 nit)", async () => {
  reset([loc], {}, [quest("q_quest001")]);
  assert.equal((await post({ changes: [qs({ op: "update", target: "q_quest001", baseRev: 1, value: quest("q_quest001", { name: "A" }) })] })).status, 200);
  const before = snapshot();
  const stale = await post({ changes: [qs({ op: "update", target: "q_quest001", baseRev: 1, value: quest("q_quest001", { name: "B" }) })] });
  assert.equal(stale.status, 409);
  assert.equal((await post({ changes: [qs({ op: "delete", target: "q_quest001", baseRev: 1 })] })).status, 409);
  assert.deepEqual(snapshot(), before);
  assert.equal((await post({ changes: [qs({ op: "update", target: "q_gone0001", baseRev: 1, value: quest("q_gone0001") })] })).status, 409);
});

test("a batch with a groupId is all or nothing: one stale member gives 409 for the whole group", async () => {
  reset();
  const before = snapshot();
  const r = await post({ groupId: "g_group001", changes: [
    pp({ op: "update", target: "pp_char0002", baseRev: 1, value: { ...tom, name: "Fresh" } }),
    pp({ op: "update", target: "pp_char0001", baseRev: 9, value: { ...mira, name: "Stale" } }),
    gs(1, { day: "Tue" }),
  ] });
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.results.map((x) => x.status), ["skipped", "stale", "skipped"]);
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(strays(), []);
});

test("a group and an ungrouped change in one request: a stale group does not stop the ungrouped one", async () => {
  reset();
  const r = await post({ changes: [
    { ...pp({ op: "update", target: "pp_char0001", baseRev: 9, value: { ...mira, name: "S" } }), groupId: "g_group002" },
    { ...pp({ op: "update", target: "pp_char0002", baseRev: 1, value: { ...tom, name: "Fine" } }), groupId: "g_group002" },
    gs(1, { day: "Solo" }),
  ] });
  assert.equal(r.status, 409);
  assert.equal(readLive("gamestate.json").day, "Solo");
  assert.equal(item("pp_char0002").name, "Tom");
});

test("a groupId already in the log is refused with 400; once its entries are trimmed out of the log it can be used again", async () => {
  reset();
  assert.equal((await post({ groupId: "g_reuse001", changes: [pp({ op: "create", value: character("pp_char0003") })] })).status, 200);
  const before = snapshot();
  for (const body of [
    { groupId: "g_reuse001", changes: [pp({ op: "create", value: character("pp_char0004") })] },
    { changes: [pp({ op: "create", value: character("pp_char0004"), groupId: "g_reuse001" })] },
  ]) {
    const r = await post(body);
    assert.equal(r.status, 400);
    assert.match(r.body.message, /already used/);
  }
  assert.deepEqual(snapshot(), before);
  // the same id twice inside one request is one group, as before
  assert.equal((await post({ groupId: "g_reuse002", changes: [pp({ op: "create", value: character("pp_char0005") }), pp({ op: "create", value: character("pp_char0006") })] })).status, 200);
  // trimmed out of the log: nothing left to merge with, so the id is free again
  putLive("changelog.json", []);
  assert.equal((await post({ groupId: "g_reuse001", changes: [pp({ op: "create", value: character("pp_char0007") })] })).status, 200);
});

test("group entries share the groupId; undo of any member reverts the whole group in one batch", async () => {
  reset();
  assert.equal((await post({ groupId: "g_group003", changes: [
    pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "A" } }),
    pp({ op: "update", target: "pp_char0002", baseRev: 1, value: { ...tom, name: "B" } }),
    gs(1, { day: "G" }),
  ] })).status, 200);
  assert.deepEqual(log().map((e) => e.groupId), ["g_group003", "g_group003", "g_group003"]);
  const r = await undo({ entryId: log()[1].id }); // a middle member
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.undone.length, 3);
  assert.equal(item("pp_char0001").name, "Mira");
  assert.equal(item("pp_char0002").name, "Tom");
  assert.equal(readLive("gamestate.json").day, "Third day");
  assert.ok(log().every((e) => e.status === "undone" && typeof e.undoneAt === "string"));
  assert.equal((await undo({ entryId: log()[0].id })).status, 409);
});

test("undo restores the exact values (rev and updatedAt keep going up)", async () => {
  reset();
  const { updatedAt, rev, ...original } = item("pp_char0001");
  await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "Changed", aliases: ["x"], pinned: true } })] });
  const r = await undo({ entryId: log()[0].id });
  assert.equal(r.status, 200);
  const back = item("pp_char0001");
  const { updatedAt: u2, rev: r2, ...rest } = back;
  assert.deepEqual(rest, original);
  assert.equal(r2, 3);
  // game state: the revision goes up too
  await post({ changes: [gs(1, { day: "D", presentCharacterIds: ["pp_char0001"] })] });
  await undo({ entryId: log().at(-1).id });
  assert.deepEqual(readLive("gamestate.json"), gameState({ revision: 3 }));
});

test("only the newest applied entry of a target can be undone alone; withNewer undoes the newer ones too", async () => {
  reset();
  await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "One" } })] });
  await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 2, value: { ...item("pp_char0001"), name: "Two" } })] });
  await post({ changes: [gs(1, { day: "Other target" })] });
  const [first, second] = log();
  const before = snapshot();
  const refused = await undo({ entryId: first.id });
  assert.equal(refused.status, 409);
  assert.equal(refused.body.code, "newer");
  assert.deepEqual(refused.body.entries.map((e) => e.id), [second.id]);
  assert.deepEqual(snapshot(), before);
  const ok = await undo({ entryId: first.id, withNewer: true });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body.data.undone, [second.id, first.id]);
  assert.equal(item("pp_char0001").name, "Mira");
  assert.equal(readLive("gamestate.json").day, "Other target"); // an unrelated target is untouched
  assert.deepEqual(log().map((e) => e.status), ["undone", "undone", "applied"]);
});

test("the newer-entry rule follows groups: a newer group member on another target is pulled in", async () => {
  reset();
  await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "One" } })] });
  await post({ groupId: "g_group004", changes: [
    pp({ op: "update", target: "pp_char0001", baseRev: 2, value: { ...item("pp_char0001"), name: "Two" } }),
    pp({ op: "update", target: "pp_char0002", baseRev: 1, value: { ...tom, name: "Tom2" } }),
  ] });
  const r = await undo({ entryId: log()[0].id });
  assert.equal(r.status, 409);
  assert.equal(r.body.entries.length, 2);
  assert.equal((await undo({ entryId: log()[0].id, withNewer: true })).status, 200);
  assert.equal(item("pp_char0002").name, "Tom");
});

test("undoing a create archives the item and clears links to it in the same write", async () => {
  reset([loc, mira, tom], {});
  const place = location("pp_loca0002", { name: "Tavern" });
  const guest = character("pp_char0003", { name: "Guest", pinned: true });
  assert.equal((await post({ groupId: "g_group005", changes: [
    pp({ op: "create", value: place }),
    pp({ op: "create", value: guest }),
    pp({ op: "create", value: storyByte("pp_byte0001", { locationId: "pp_loca0002", characterIds: ["pp_char0001", "pp_char0003"] }) }),
    gs(1, { currentLocationId: "pp_loca0002", presentCharacterIds: ["pp_char0003", "pp_char0001"] }),
  ] })).status, 200);
  // undo only the group's entries: the group is one unit
  const r = await undo({ entryId: log()[1].id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(item("pp_loca0002").archived, true);
  assert.equal(item("pp_char0003").archived, true);
  assert.equal(item("pp_char0003").pinned, false);
  assert.equal(item("pp_byte0001").archived, true);
  assert.deepEqual(readLive("gamestate.json").presentCharacterIds, []);
  assert.equal(readLive("gamestate.json").currentLocationId, "");
});

test("undoing a character create removes its id from a Story Byte's characterIds and records it in cleared", async () => {
  reset([loc, mira, tom], {});
  await post({ changes: [pp({ op: "create", value: character("pp_char0003", { name: "Guest" }) })] });
  await post({ changes: [pp({ op: "create", value: storyByte("pp_byte0001", { characterIds: ["pp_char0003", "pp_char0001"] }) })] });
  assert.equal((await undo({ entryId: log()[0].id })).status, 200);
  assert.deepEqual(item("pp_byte0001").characterIds, ["pp_char0001"]);
  assert.equal(item("pp_byte0001").rev, 2);
  assert.deepEqual(log()[0].cleared, [{ file: "plotpoints", target: "pp_byte0001", field: "characterIds" }]);
});

test("undoing a lone create clears the game state pointer and Story Byte links, and records what it cleared", async () => {
  reset([loc, mira, tom, storyByte("pp_byte0001", { locationId: "pp_loca0001", characterIds: ["pp_char0001"] })], {});
  const place = location("pp_loca0002", { name: "Tavern" });
  await post({ changes: [pp({ op: "create", value: place })] });
  await post({ changes: [gs(1, { currentLocationId: "pp_loca0002", presentCharacterIds: ["pp_char0001"] })] });
  await post({ changes: [pp({ op: "create", value: storyByte("pp_byte0002", { locationId: "pp_loca0002" }) })] });
  // undo the create: the newer game state change and byte on the same target are not touched by the closure (different targets)
  const r = await undo({ entryId: log()[0].id });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(item("pp_loca0002").archived, true);
  assert.equal(readLive("gamestate.json").currentLocationId, "");
  assert.deepEqual(readLive("gamestate.json").presentCharacterIds, ["pp_char0001"]);
  const byte = item("pp_byte0002");
  assert.equal(byte.locationId, "");
  assert.equal(byte.rev, 2);
  assert.deepEqual(log()[0].cleared.map((c) => [c.file, c.target, c.field]).sort(), [["gamestate", "gamestate", "currentLocationId"], ["plotpoints", "pp_byte0002", "locationId"]]);
  assert.equal(validateResourceBody("changelog", log()), null);
});

test("undo of a quest create removes it; undo of a quest delete brings it back", async () => {
  reset([loc], {}, []);
  await post({ changes: [qs({ op: "create", value: quest("q_quest001") })] });
  await undo({ entryId: log()[0].id });
  assert.deepEqual(readLive("quests.json"), []);
  await post({ changes: [qs({ op: "create", value: quest("q_quest002", { name: "Keep" }) })] });
  await post({ changes: [qs({ op: "delete", target: "q_quest002", baseRev: 1 })] });
  assert.deepEqual(readLive("quests.json"), []);
  assert.equal((await undo({ entryId: log().at(-1).id })).status, 200);
  assert.equal(readLive("quests.json")[0].name, "Keep");
});

test("the validator rejects a 4th pinned Character on /api/changes (create, update, and undo of an archive)", async () => {
  const pinned = (n) => character(`pp_pinn000${n}`, { name: `P${n}`, pinned: true });
  reset([pinned(1), pinned(2), pinned(3), mira]);
  const before = snapshot();
  const create = await post({ changes: [pp({ op: "create", value: character("pp_pinn0009", { pinned: true }) })] });
  assert.equal(create.status, 400);
  assert.match(create.body.message, /at most 3 characters may be pinned/);
  assert.equal((await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, pinned: true } })] })).status, 400);
  assert.deepEqual(snapshot(), before);
  // archive a pinned one, pin another, then the undo of the archive would be a 4th pin: refused, nothing written
  assert.equal((await post({ changes: [pp({ op: "archive", target: "pp_pinn0001", baseRev: 1 })] })).status, 200);
  assert.equal((await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, pinned: true } })] })).status, 200);
  const snap = snapshot();
  const r = await undo({ entryId: log()[0].id });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "invalid");
  assert.deepEqual(snapshot(), snap);
});

test("if the target changed outside the log, undo asks first (409 changed) and force overwrites", async () => {
  reset();
  await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "Logged" } })] });
  const edited = readLive("plotpoints.json").map((p) => (p.id === "pp_char0001" ? { ...p, name: "Hand edit" } : p));
  putLive("plotpoints.json", edited);
  const asked = await undo({ entryId: log()[0].id });
  assert.equal(asked.status, 409);
  assert.equal(asked.body.code, "changed");
  assert.equal(item("pp_char0001").name, "Hand edit");
  assert.equal(log()[0].status, "applied");
  assert.equal((await undo({ entryId: log()[0].id, force: true })).status, 200);
  assert.equal(item("pp_char0001").name, "Mira");
});

test("undo errors: unknown entry 404, already undone 409, bad body 400", async () => {
  reset();
  await post({ changes: [gs(1, { day: "x" })] });
  assert.equal((await undo({ entryId: "c_nothere1" })).status, 404);
  assert.equal((await undo({ entryId: log()[0].id })).status, 200);
  assert.equal((await undo({ entryId: log()[0].id })).status, 409);
  const before = snapshot();
  for (const body of [undefined, {}, { entryId: 5 }, { entryId: "c_x", withNewer: "yes" }, { entryId: "c_x", extra: 1 }, [], "x"]) {
    assert.equal((await undo(body)).status, 400, JSON.stringify(body));
  }
  assert.deepEqual(snapshot(), before);
});

test("undo of a quest delete when the quest exists again gives its own code 'exists', and force does not help", async () => {
  reset([loc], {}, [quest("q_quest001")]);
  await post({ changes: [qs({ op: "delete", target: "q_quest001", baseRev: 1 })] });
  putLive("quests.json", [quest("q_quest001", { name: "Back" })]);
  const before = snapshot();
  const r = await undo({ entryId: log()[0].id, force: true });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "exists");
  assert.deepEqual(snapshot(), before);
});

test("undo of a create whose item was deleted or never there is refused, nothing written", async () => {
  reset([loc], {}, [quest("q_quest001")]);
  await post({ changes: [qs({ op: "update", target: "q_quest001", baseRev: 1, value: quest("q_quest001", { name: "N" }) })] });
  putLive("quests.json", []);
  const before = snapshot();
  const r = await undo({ entryId: log()[0].id });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "missing");
  assert.deepEqual(snapshot(), before);
});

test("a write that fails part way leaves all files unchanged (injected failures at every step)", async () => {
  const body = { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "Never" } }), gs(1, { day: "Never" }), qs({ op: "create", value: quest("q_quest009") })] };
  for (const [op, nth] of [["writeFile", 1], ["writeFile", 3], ["copyFile", 2], ["writeFile", 5], ["rename", 1], ["rename", 2], ["rename", 4]]) {
    reset();
    const before = snapshot();
    const real = io[op];
    let n = 0;
    io[op] = async (...a) => { if (++n === nth) throw new Error("injected"); return real(...a); };
    try {
      const r = await quiet(() => post(body));
      assert.equal(r.status, 500, `${op} #${nth}`);
    } finally { io[op] = real; }
    assert.deepEqual(snapshot(), before, `${op} #${nth}`);
    assert.deepEqual(strays(), [], `${op} #${nth}`);
  }
  reset();
  assert.equal((await post(body)).status, 200, "the route works again after a failure");
});

test("a failed batch removes the journal before it restores the replaced files", async () => {
  reset();
  const seen = [];
  const realRename = io.rename;
  const realRestore = io.restore;
  let n = 0;
  io.rename = async (...a) => { if (++n === 2) throw new Error("injected"); return realRename(...a); };
  io.restore = async (...a) => { seen.push(fs.existsSync(path.join(LiveDir, JournalName))); return realRestore(...a); };
  try {
    const body = { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "Never" } }), gs(1, { day: "Never" })] };
    assert.equal((await quiet(() => post(body))).status, 500);
  } finally { io.rename = realRename; io.restore = realRestore; }
  assert.deepEqual(seen, [false]);
  assert.deepEqual(strays(), []);
});

test("an undo that fails part way leaves all files unchanged", async () => {
  reset();
  await post({ groupId: "g_group006", changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "A" } }), gs(1, { day: "A" })] });
  const before = snapshot();
  const real = io.rename;
  let n = 0;
  io.rename = async (...a) => { if (++n === 2) throw new Error("injected"); return real(...a); };
  try { assert.equal((await quiet(() => undo({ entryId: log()[0].id }))).status, 500); } finally { io.rename = real; }
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(strays(), []);
});

test("two writes at once do not interleave: 25 parallel creates all land, the log has 25 entries, files are valid", async () => {
  reset([], {});
  const ids = Array.from({ length: 25 }, (_, i) => `pp_para${String(i).padStart(4, "0")}`);
  const results = await Promise.all(ids.map((id) => post({ changes: [pp({ op: "create", value: location(id, { name: id }) })] })));
  assert.ok(results.every((r) => r.status === 200));
  assert.equal(readLive("plotpoints.json").length, 25);
  assert.equal(log().length, 25);
  assert.equal(new Set(log().map((e) => e.id)).size, 25);
  assert.equal(validateResourceBody("plotpoints", readLive("plotpoints.json")), null);
  assert.deepEqual(strays(), []);
});

test("parallel writes to one item: exactly one wins; parallel write and undo never interleave", async () => {
  reset();
  const same = await Promise.all(["a", "b", "c", "d"].map((day) => post({ changes: [gs(1, { day })] })));
  assert.deepEqual(same.map((r) => r.status).sort(), [200, 409, 409, 409]);
  assert.equal(log().length, 1);
  reset();
  await post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "One" } })] });
  const mixed = await Promise.all([
    undo({ entryId: log()[0].id }),
    post({ changes: [pp({ op: "update", target: "pp_char0001", baseRev: 2, value: { ...item("pp_char0001"), name: "Two" } })] }),
    post({ changes: [pp({ op: "update", target: "pp_char0002", baseRev: 1, value: { ...tom, name: "Other" } })] }),
  ]);
  assert.ok(mixed.every((r) => [200, 409].includes(r.status)), JSON.stringify(mixed.map((r) => r.status)));
  // whichever order the lock chose, the files are valid and the log matches them
  assert.equal(validateResourceBody("plotpoints", readLive("plotpoints.json")), null);
  assert.equal(validateResourceBody("changelog", log()), null);
  const applied = log().filter((e) => e.status === "applied" && e.target === "pp_char0001");
  const name = item("pp_char0001").name;
  assert.equal(name, applied.length ? applied.at(-1).after.name : "Mira");
});

test("hostile requests get 400 and nothing is written", async () => {
  reset();
  const before = snapshot();
  const v = { ...mira, name: "x" };
  const bad = [
    undefined, null, [], "x", 5, {}, { changes: [] }, { changes: {} }, { changes: [null] }, { changes: ["x"] },
    { changes: Array.from({ length: 51 }, (_, i) => pp({ op: "create", value: character(`pp_many${String(i).padStart(4, "0")}`) })) }, // 51 distinct creates: only the size cap applies
    { changes: [{ file: "progress", op: "set", baseRev: 1, value: {} }] },
    { changes: [{ file: "constructor", op: "set" }] },
    { changes: [{ file: "__proto__", op: "set" }] },
    { changes: [pp({ op: "delete", target: "pp_char0001", baseRev: 1 })] },
    { changes: [pp({ op: "set", target: "pp_char0001", baseRev: 1, value: v })] },
    { changes: [pp({ op: "update", target: "pp_char0001", value: v })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 0, value: v })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: "1", value: v })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1.5, value: v })] },
    { changes: [pp({ op: "update", baseRev: 1, value: v })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1 })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: [] })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...v, type: "location" } })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...v, triggers: [] } })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...v, name: "n".repeat(81) } })] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...v, aliases: ["a", "a"] } })] },
    { changes: [pp({ op: "archive", target: "pp_char0001", baseRev: 1, value: v })] },
    { changes: [pp({ op: "create", value: { ...mira } })] }, // id already exists
    { changes: [pp({ op: "create", value: { name: "no id" } })] },
    { changes: [pp({ op: "create", value: { id: { a: 1 } } })] },
    { changes: [pp({ op: "create", target: "pp_other001", value: character("pp_char0077") })] },
    { changes: [pp({ op: "create", baseRev: 1, value: character("pp_char0078") })] },
    { changes: [pp({ op: "create", value: storyByte("pp_byte0001", { locationId: "pp_nothere1" }) })] },
    { changes: [{ ...pp({ op: "create", value: character("pp_char0079") }), extra: true }] },
    { changes: [pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "A" } }), pp({ op: "update", target: "pp_char0001", baseRev: 1, value: { ...mira, name: "B" } })] }, // one existing item twice
    { changes: [gs(1, { revision: 9 })] },
    { changes: [gs(1, { day: 5 })] },
    { changes: [gs(1, { currentLocationId: "pp_char0001" })] },
    { changes: [{ file: "gamestate", op: "set", target: "other", baseRev: 1, value: {} }] },
    { changes: [qs({ op: "create", value: { ...quest("q_quest001"), status: "x" } })] },
    { changes: [qs({ op: "create", value: quest("bad id") })] },
    { turnId: "x", changes: [gs(1, { day: "x" })] },
  ];
  for (const body of bad) {
    const r = await app.call("POST", "/api/changes", body);
    assert.ok([400].includes(r.status), `${r.status} ${JSON.stringify(body)?.slice(0, 120)}`);
    assert.equal(r.body.ok, false);
  }
  for (const raw of ['{"changes":', "not json", '{"changes":[{"file":"plotpoints","op":"create","value":{"__proto__":{"x":1},"id":"pp_proto001"}}]}']) {
    const r = await app.raw("POST", "/api/changes", raw, { "Content-Type": "application/json" });
    assert.equal(r.status, 400, raw);
    assert.match(r.type, /json/);
  }
  assert.deepEqual(snapshot(), before);
});

test("the log is capped at 1000 entries or 2 MB; a group is trimmed whole; the new entries stay", () => {
  const now = "2026-12-17T10:00:00.000Z";
  let n = 0;
  const newId = () => `c_${String(++n).padStart(8, "0")}`;
  const entry = (i, extra = {}) => ({ id: `c_old${String(i).padStart(5, "0")}`, turnId: "", groupId: "", at: now, source: "user", file: "gamestate", target: "gamestate", op: "set", before: { a: 1 }, after: { a: 2 }, status: "applied", ...extra });
  const state = (changelog) => ({ plotpoints: [loc], gamestate: gameState(), quests: [], changelog });
  const body = { groupId: "g_newgroup", changes: [gs(1, { day: "n1" })] };
  // count cap
  let r = planChanges(state(Array.from({ length: 1000 }, (_, i) => entry(i))), body, { now, newId });
  assert.equal(r.status, 200);
  assert.equal(r.files["changelog.json"].length, 1000);
  assert.equal(r.files["changelog.json"][0].id, "c_old00001");
  assert.equal(r.files["changelog.json"].at(-1).groupId, "g_newgroup");
  // a group at the cut goes out whole
  const grouped = Array.from({ length: 1000 }, (_, i) => entry(i, i < 2 ? { groupId: "g_oldgroup" } : {}));
  r = planChanges(state(grouped), body, { now, newId });
  assert.equal(r.files["changelog.json"].length, 999);
  assert.equal(r.files["changelog.json"][0].id, "c_old00002");
  // size cap: big entries
  const big = (i) => entry(i, { before: { text: "x".repeat(100_000) }, after: { text: "y".repeat(100_000) } });
  r = planChanges(state(Array.from({ length: 15 }, (_, i) => big(i))), body, { now, newId });
  const kept = r.files["changelog.json"];
  assert.ok(kept.length < 16 && kept.length >= 8, `kept ${kept.length}`);
  assert.ok(Buffer.byteLength(JSON.stringify(kept, null, 2)) <= ChangeLimits.logBytesMax);
  assert.equal(validateChangeLog(kept), null);
  assert.equal(kept.at(-1).groupId, "g_newgroup");
  // the validator enforces both caps on a stored or loaded log
  assert.match(validateChangeLog(Array.from({ length: 1001 }, (_, i) => entry(i))), /more than 1000/);
  assert.match(validateChangeLog(Array.from({ length: 22 }, (_, i) => big(i))), /larger than/);
});

// A log of filler entries followed by `last`, padded so that it is exactly `slack` bytes under the cap.
const nearCap = (last, slack) => {
  const filler = (i, pad) => ({ id: `c_fill${String(i).padStart(4, "0")}`, turnId: "", groupId: "", at: "2026-12-17T10:00:00.000Z", source: "user", file: "gamestate", target: "gamestate", op: "set", before: { t: "x".repeat(pad) }, after: { t: "y" }, status: "applied" });
  const build = (pad) => [...Array.from({ length: 10 }, (_, i) => filler(i, i === 0 ? pad : 1000)), ...last];
  const base = Buffer.byteLength(JSON.stringify(build(0), null, 2));
  return build(ChangeLimits.logBytesMax - slack - base);
};
const bytes = (a) => Buffer.byteLength(JSON.stringify(a, null, 2));

test("an undo on a log that is almost at the byte cap keeps the log within the cap (pure planner)", () => {
  const now = "2026-12-17T10:00:00.000Z";
  const before = gameState();
  const after = { ...before, day: "Next", revision: 2 };
  const last = { id: "c_last0001", turnId: "", groupId: "", at: now, source: "user", file: "gamestate", target: "gamestate", op: "set", before, after, status: "applied" };
  const full = nearCap([last], 10);
  assert.equal(bytes(full), ChangeLimits.logBytesMax - 10);
  const r = planUndo({ plotpoints: [loc], gamestate: after, quests: [], changelog: full }, { entryId: "c_last0001" }, { now });
  assert.equal(r.status, 200, JSON.stringify(r));
  const kept = r.files["changelog.json"];
  assert.ok(bytes(kept) <= ChangeLimits.logBytesMax, `${bytes(kept)} bytes`);
  assert.equal(validateChangeLog(kept), null);
  assert.equal(kept.at(-1).status, "undone");
  assert.ok(kept.length < full.length, "the oldest entries went out");
});

test("near the byte cap: undo, then Save, then Load Game all work and the log stays valid", async () => {
  reset();
  await post({ changes: [gs(1, { day: "Next" })] });
  putLive("changelog.json", nearCap(log(), 10));
  assert.ok(bytes(log()) <= ChangeLimits.logBytesMax);
  assert.equal((await undo({ entryId: log().at(-1).id })).status, 200);
  assert.ok(bytes(log()) <= ChangeLimits.logBytesMax, `${bytes(log())} bytes after undo`);
  assert.equal(validateChangeLog(log()), null);
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: "nearcap" })).status, 200);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "nearcap" })).status, 200);
  assert.equal(validateChangeLog(log()), null);
});

test("Save trims a live log that is over the cap, so the save can be loaded", async () => {
  reset();
  await post({ changes: [gs(1, { day: "Next" })] });
  const over = nearCap(log(), -5000); // 5000 bytes over the cap, as an older version could leave it
  putLive("changelog.json", over);
  assert.ok(bytes(over) > ChangeLimits.logBytesMax);
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: "overcap" })).status, 200);
  const saved = JSON.parse(fs.readFileSync(path.join(DataDir, "saved_games", "overcap", "changelog.json"), "utf8"));
  assert.equal(validateChangeLog(saved), null);
  assert.equal(saved.at(-1).id, over.at(-1).id);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "overcap" })).status, 200);
  assert.equal(validateChangeLog(log()), null);
});

test("the change log validator checks every field and never throws", () => {
  const good = { id: "c_aaaaaaaa", turnId: "", groupId: "", at: "2026-12-17T10:00:00.000Z", source: "user", file: "quests", target: "q_quest001", op: "create", before: null, after: { x: 1 }, status: "applied" };
  assert.equal(validateChangeLog([good]), null);
  assert.equal(validateChangeLog([]), null);
  const bad = [
    { ...good, id: "x" }, { ...good, turnId: "nope" }, { ...good, groupId: "a b" }, { ...good, at: "yesterday" }, { ...good, source: "bot" },
    { ...good, file: "progress" }, { ...good, op: "set" }, { ...good, op: "update" }, { ...good, before: {} }, { ...good, after: null }, { ...good, status: "gone" },
    { ...good, extra: 1 }, { ...good, cleared: "x" }, { ...good, file: "constructor" }, { ...good, target: "" }, "x", null, 5,
  ];
  for (const b of bad) assert.match(validateChangeLog([b]) ?? "", /Invalid changelog/, JSON.stringify(b));
  assert.match(validateChangeLog([good, good]), /duplicate/);
  assert.match(validateChangeLog({}), /expected an array/);
  assert.equal(validateChangeLog([{ get id() { throw new Error("boom"); } }]), "Invalid changelog.");
  assert.equal(validateChangeLog([JSON.parse('{"__proto__":{"a":1}}')]) !== null, true);
});

test("the log survives a full save and a load, and a save without a log loads the seed log", async () => {
  reset();
  await post({ changes: [gs(1, { day: "Saved" })] });
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: "withlog" })).status, 200);
  assert.ok(fs.existsSync(path.join(DataDir, "saved_games", "withlog", "changelog.json")));
  await post({ changes: [gs(2, { day: "After" })] });
  assert.equal(log().length, 2);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "withlog" })).status, 200);
  assert.equal(log().length, 1);
  assert.equal(readLive("gamestate.json").day, "Saved");
  assert.equal((await app.call("GET", "/api/changes")).body.data.length, 1);
  // an old save has no changelog.json: the live log resets to the seed, never keeps the previous game's log
  const old = path.join(DataDir, "saved_games", "oldsave");
  fs.cpSync(path.join(DataDir, "saved_games", "withlog"), old, { recursive: true });
  fs.rmSync(path.join(old, "changelog.json"));
  await post({ changes: [gs(2, { day: "More" })] });
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "oldsave" })).status, 200);
  assert.deepEqual(log(), JSON.parse(fs.readFileSync(path.join(SeedDir, "changelog.json"), "utf8")));
  // a save with a corrupt log is refused and live stays as it was
  const badSave = path.join(DataDir, "saved_games", "badlog");
  fs.cpSync(old, badSave, { recursive: true });
  fs.writeFileSync(path.join(badSave, "changelog.json"), '[{"id":"x"}]');
  const before = snapshot();
  const r = await app.call("POST", "/api/loadgame", { gameName: "badlog" });
  assert.equal(r.status, 400);
  assert.match(r.body.message, /changelog\.json/);
  assert.deepEqual(snapshot(), before);
});

test("the log survives a restart: a new app on the same folder reads it", async () => {
  reset();
  await post({ changes: [gs(1, { day: "Persist" })] });
  const second = await startApp();
  try {
    const r = await second.call("GET", "/api/changes");
    assert.equal(r.status, 200);
    assert.equal(r.body.data[0].after.day, "Persist");
  } finally { second.close(); }
});

test("a corrupt changelog.json gives 500 on GET and on a write, nothing is written", async () => {
  reset();
  fs.writeFileSync(path.join(LiveDir, "changelog.json"), "{bad");
  const before = snapshot();
  assert.equal((await quiet(() => app.call("GET", "/api/changes"))).status, 500);
  assert.equal((await quiet(() => post({ changes: [gs(1, { day: "x" })] }))).status, 500);
  assert.deepEqual(snapshot(), before);
  reset();
});

test("a crash after the journal is written is finished at startup; a crash before it leaves nothing changed", async () => {
  reset();
  const dir = fs.mkdtempSync(path.join(path.dirname(LiveDir), "journal-"));
  try {
    for (const f of files) fs.writeFileSync(path.join(dir, f), `"old ${f}"`);
    // crash during the rename phase: the journal and the temp files exist, one file is already replaced
    const id = "0123456789ab";
    fs.writeFileSync(path.join(dir, JournalName), JSON.stringify({ id, files }));
    for (const f of files) { fs.writeFileSync(path.join(dir, `${f}.${id}.tmp`), `"new ${f}"`); fs.writeFileSync(path.join(dir, `${f}.${id}.bak`), `"old ${f}"`); }
    fs.renameSync(path.join(dir, `${files[0]}.${id}.tmp`), path.join(dir, files[0]));
    assert.deepEqual(await recoverJournal(dir), { finished: true });
    for (const f of files) assert.equal(fs.readFileSync(path.join(dir, f), "utf8"), `"new ${f}"`);
    assert.deepEqual(fs.readdirSync(dir).sort(), [...files].sort());
    // crash before the journal: only temp and backup files exist, the files are old
    for (const f of files) { fs.writeFileSync(path.join(dir, f), `"old ${f}"`); fs.writeFileSync(path.join(dir, `${f}.aaaaaaaaaaaa.tmp`), "partial"); }
    assert.deepEqual(await recoverJournal(dir), { finished: false });
    for (const f of files) assert.equal(fs.readFileSync(path.join(dir, f), "utf8"), `"old ${f}"`);
    assert.deepEqual(fs.readdirSync(dir).sort(), [...files].sort());
    // a half-written journal counts as no journal
    fs.writeFileSync(path.join(dir, JournalName), '{"id":"0123');
    fs.writeFileSync(path.join(dir, `${files[1]}.0123456789ab.tmp`), "partial");
    assert.deepEqual(await recoverJournal(dir), { finished: false });
    assert.deepEqual(fs.readdirSync(dir).sort(), [...files].sort());
    // a journal naming a file outside the batch is ignored, never followed
    fs.writeFileSync(path.join(dir, JournalName), JSON.stringify({ id, files: ["../../etc/passwd"] }));
    assert.deepEqual(await recoverJournal(dir), { finished: false });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a crash during a rollback (journal already gone) restores the replaced files from their backups at startup", async () => {
  reset();
  const dir = fs.mkdtempSync(path.join(path.dirname(LiveDir), "rollback-"));
  try {
    const id = "0123456789ab";
    const [a, b, c] = files;
    // a was renamed (new content, its backup holds the old one); b was never renamed (old file, its temp file still there, its backup half copied)
    fs.writeFileSync(path.join(dir, a), '"new a"'); fs.writeFileSync(path.join(dir, `${a}.${id}.bak`), '"old a"');
    fs.writeFileSync(path.join(dir, b), '"old b"'); fs.writeFileSync(path.join(dir, `${b}.${id}.tmp`), '"new b"'); fs.writeFileSync(path.join(dir, `${b}.${id}.bak`), '"ol');
    fs.writeFileSync(path.join(dir, c), '"old c"');
    assert.deepEqual(await recoverJournal(dir), { finished: false });
    assert.equal(fs.readFileSync(path.join(dir, a), "utf8"), '"old a"');
    assert.equal(fs.readFileSync(path.join(dir, b), "utf8"), '"old b"');
    assert.equal(fs.readFileSync(path.join(dir, c), "utf8"), '"old c"');
    assert.deepEqual(fs.readdirSync(dir).sort(), [a, b, c].sort());
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the id of an undone group is still refused (any status counts)", async () => {
  reset();
  assert.equal((await post({ groupId: "g_undone01", changes: [pp({ op: "create", value: character("pp_char0003") })] })).status, 200);
  assert.equal((await undo({ entryId: log()[0].id })).status, 200);
  assert.equal(log()[0].status, "undone");
  const r = await post({ groupId: "g_undone01", changes: [pp({ op: "create", value: character("pp_char0004") })] });
  assert.equal(r.status, 400);
  assert.match(r.body.message, /already used/);
});

test("commitFiles refuses a name outside the batch whitelist", async () => {
  await assert.rejects(() => commitFiles(LiveDir, { "ollamasettings.json": {} }), /Not a batch file/);
  await assert.rejects(() => commitFiles(LiveDir, { "../x.json": {} }), /Not a batch file/);
});

test("the old POST routes for the three files are gone, reads stay", async () => {
  for (const url of ["/api/plotpoints", "/api/quests", "/api/gamestate", "/api/plotpoints/archive"]) {
    assert.equal((await app.raw("POST", url, "[]", { "Content-Type": "application/json" })).status, 404, url);
  }
  for (const url of ["/api/plotpoints", "/api/quests", "/api/gamestate", "/api/changes"]) assert.equal((await app.call("GET", url)).status, 200, url);
});

test("the seed log is valid and empty; frontend and backend ChangeLimits match", () => {
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(SeedDir, "changelog.json"), "utf8")), []);
  const src = fs.readFileSync(path.join(repoRoot, "src/utils/constants.js"), "utf8");
  const m = src.match(/export const ChangeLimits = (\{.*\});/);
  assert.ok(m, "ChangeLimits not found in src/utils/constants.js");
  assert.deepEqual(new Function(`return ${m[1]}`)(), ChangeLimits);
});

test("planUndo and planChanges never throw on hostile state or input", () => {
  const now = "2026-12-17T10:00:00.000Z";
  assert.equal(planChanges({}, { changes: [gs(1, {})] }, { now, newId: () => "c_aaaaaaaa" }).status, 500);
  assert.equal(planUndo({}, { entryId: "c_aaaaaaaa" }, { now }).status, 500);
  assert.equal(planUndo({ plotpoints: [], gamestate: gameState(), quests: [], changelog: [] }, { entryId: "c_aaaaaaaa" }, { now }).status, 404);
});

test("turn removed: entries keep their turnId so the panel can tell an erased turn", async () => {
  reset();
  putLive("progress.json", progress(turn("t_turn0001")));
  await post({ turnId: "t_turn0001", source: "ai", changes: [gs(1, { day: "AI" })] });
  assert.equal(log()[0].turnId, "t_turn0001");
});
