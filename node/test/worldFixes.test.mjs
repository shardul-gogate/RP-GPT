// V2-S7 review round 1 fixes: cancel before Ollama's first byte (S1), the turnIds in the extract body (S3), 409 proposals_full (N5), error codes (N8),
// and Accept for proposals that the owner decides one by one (N1, routes/world.js + utils/proposalAccept.js).
import { startApp, putLive, LiveDir, cleanup } from "./helpers.mjs";
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { WorldLimits } from "../utils/constants.js";
import { createWorldClient } from "../utils/ollamaClient.js";
import defaultClient from "../utils/ollamaClient.js";
import { character, location, gameState, quest, objective, turn, progress } from "./plotPointFixtures.mjs";

const mira = character("pp_mira0001", { name: "Mira" });
const bram = character("pp_bram0001", { name: "Bram" });
const mill = location("pp_mill0001", { name: "Old Mill" });
const harbor = location("pp_harb0001", { name: "Harbor" });
const ops = (...list) => JSON.stringify({ ops: list });
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, label) => { for (let i = 0; i < 300; i++) { if (fn()) return; await tick(10); } assert.fail(`timed out: ${label}`); };
const readLive = (f) => JSON.parse(fs.readFileSync(path.join(LiveDir, f), "utf8"));

// ---- a fake Ollama client whose first byte can be held back (a real Ollama sends its headers only after reading the prompt) ----
let script = [];
let calls = [];
let aborts = 0;
const fake = {
  list: async () => ({ models: [] }),
  abort: () => { aborts++; },
  chat: async (req) => {
    calls.push(req);
    const entry = script.shift() ?? '{"ops":[]}';
    if (entry.fail) throw entry.fail;
    if (entry.never) await new Promise(() => {}); // headers never arrive
    const text = typeof entry === "string" ? entry : entry.text;
    return { abort() {}, async *[Symbol.asyncIterator]() { yield { message: { content: text }, done: false }; yield { message: { content: "" }, done: true }; } };
  },
};

let app;
let quick; // a second app of the same data dir whose runs time out after 150 ms
before(async () => {
  app = await startApp({ ollama: { client: fake } });
  quick = await startApp({ ollama: { client: fake, timeoutMs: 150 } });
});
after(() => { app.close(); quick.close(); cleanup(); });

const post = (a, url, body, init = {}) => fetch(`${a.base}${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...init }).then(async (r) => ({ status: r.status, body: await r.json() }));
const extract = (body, a = app, init = {}) => post(a, "/api/world/extract", body, init);
let n = 0;
const baseBody = (extra = {}) => ({ runId: `run-${++n}-${crypto.randomBytes(2).toString("hex")}`, turnId: "t_turn0008", playerText: "I walk.", replyText: "Mira follows you to the Harbor.", ...extra });
const turns = ["t_turn0001", "t_turn0002", "t_turn0003", "t_turn0004", "t_turn0005", "t_turn0006", "t_turn0007", "t_turn0008"];

beforeEach(() => {
  script = []; calls = []; aborts = 0;
  putLive("plotpoints.json", [mira, bram, mill, harbor]);
  putLive("gamestate.json", gameState({ currentLocationId: "pp_mill0001", presentCharacterIds: [], revision: 3 }));
  putLive("quests.json", [quest("q_quest001", { objectives: [objective("o_obj00001")] })]);
  putLive("progress.json", progress(...turns.map((id, i) => turn(id, { role: i % 2 ? "assistant" : "user" }))));
  putLive("ollamasettings.json", { ollamaModel: "story-model", options: { num_ctx: 8192, temperature: 0.9, num_predict: 300 } });
  putLive("proposals.json", []);
  putLive("changelog.json", []);
});

// ---- S1: cancel, disconnect and timeout before the first byte ----

test("S1: a cancel while Ollama has not answered yet answers 'cancelled' at once, aborts the call and frees the run id", async () => {
  script = [{ never: true }];
  const body = baseBody({ runId: "run-early" });
  const t0 = Date.now();
  const pending = extract(body);
  await until(() => calls.length === 1, "call");
  assert.deepEqual((await post(app, "/api/world/cancel", { runId: "run-early" })).body.data, { cancelled: 1 });
  const r = await pending;
  assert.ok(Date.now() - t0 < 2000);
  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, "cancelled");
  assert.equal(aborts, 1);
  assert.deepEqual(readLive("proposals.json"), []);
  script = [ops()];
  assert.equal((await extract(body)).status, 200); // the run id is free again
});

test("S1: a client that leaves before Ollama has answered frees the run id and aborts the call", async () => {
  script = [{ never: true }];
  const ac = new AbortController();
  const pending = extract(baseBody({ runId: "run-left" }), app, { signal: ac.signal }).catch(() => "aborted");
  await until(() => calls.length === 1, "call");
  ac.abort();
  assert.equal(await pending, "aborted");
  await until(() => aborts === 1, "abort");
  script = [ops()];
  const again = await extract(baseBody({ runId: "run-left" }));
  assert.equal(again.status, 200); // not 409 'running'
});

test("S1: a call that never answers ends with a 502 timeout and frees the run id", async () => {
  script = [{ never: true }];
  const body = baseBody({ runId: "run-slow" });
  const r = await extract(body, quick);
  assert.equal(r.status, 502);
  assert.equal(r.body.code, "timeout");
  assert.match(r.body.message, /too long/);
  assert.equal(aborts, 1);
  script = [ops()];
  assert.equal((await extract(body, quick)).status, 200);
});

test("S1: without a injected client every run gets an Ollama client of its own, not the one the story uses", () => {
  const a = createWorldClient();
  assert.notEqual(a, createWorldClient());
  assert.notEqual(a, defaultClient);
});

// ---- S3: turnIds in the body ----

const declinedOnTurn1 = (extra = {}) => ({
  id: "pr_old00001", turnId: "t_turn0001", createdAt: "2026-12-17T10:00:00.000Z", groupId: "", baseRev: null, status: "declined", kinds: ["set_game_state"],
  change: { file: "gamestate", op: "set", target: "gamestate", value: { timeOfDay: "Night" } }, delta: { kind: "time", to: { timeOfDay: "Night" }, from: { timeOfDay: "Evening" } }, decidedAt: "2026-12-17T10:01:00.000Z", ...extra,
});

test("S3: with turnIds, a declined change of a turn older than the last 5 is forgotten even though progress.json lacks the turns", async () => {
  putLive("progress.json", progress()); // nothing saved yet
  putLive("proposals.json", [declinedOnTurn1()]);
  script = [ops({ op: "set_game_state", timeOfDay: "Night" })];
  const r = await extract(baseBody({ turnIds: turns }));
  assert.equal(r.status, 200);
  assert.equal(r.body.data.proposals.length, 1); // proposed again
  assert.equal(r.body.data.droppedTotal, 0);
  assert.deepEqual(readLive("proposals.json").map((p) => p.status).sort(), ["pending"]); // the old declined entry is gone
});

test("S3: with turnIds, a declined change of a turn that is no longer in the story (erased) is forgotten", async () => {
  putLive("proposals.json", [declinedOnTurn1({ turnId: "t_gone0001" })]);
  script = [ops({ op: "set_game_state", timeOfDay: "Night" })];
  const r = await extract(baseBody({ turnIds: turns }));
  assert.equal(r.body.data.proposals.length, 1);
  assert.equal(r.body.data.droppedTotal, 0);
});

test("S3: a declined change of a turn inside the last 5 still blocks the same change", async () => {
  putLive("proposals.json", [declinedOnTurn1({ turnId: "t_turn0007" })]);
  script = [ops({ op: "set_game_state", timeOfDay: "Night" })];
  const r = await extract(baseBody({ turnIds: turns }));
  assert.equal(r.body.data.proposals.length, 0);
  assert.deepEqual(r.body.data.dropped.map((d) => d.reason), ["declined_before"]);
});

test("S3: without turnIds the old rule holds (progress.json decides; a turn it does not list is kept)", async () => {
  putLive("proposals.json", [declinedOnTurn1({ turnId: "t_notsaved" })]);
  script = [ops({ op: "set_game_state", timeOfDay: "Night" })];
  const r = await extract(baseBody());
  assert.equal(r.body.data.proposals.length, 0);
  assert.deepEqual(r.body.data.dropped.map((d) => d.reason), ["declined_before"]);
});

test("S3: bad turnIds give 400 and no call", async () => {
  for (const bad of ["t_turn0001", {}, null, [5], ["x"], ["t_turn0001", "t_toolong99"], Array.from({ length: 1001 }, (_, i) => `t_${String(i).padStart(8, "0")}`)]) {
    const r = await extract(baseBody({ turnIds: bad }));
    assert.equal(r.status, 400, JSON.stringify(bad)?.slice(0, 40));
  }
  assert.equal(calls.length, 0);
  assert.equal((await extract(baseBody({ turnIds: [] }))).status, 200);
});

// ---- N5, N8 ----

const pendingFiller = (i) => ({
  id: `pr_${String(i).padStart(8, "0")}`, turnId: "t_turn0001", createdAt: "2026-12-17T10:00:00.000Z", groupId: "", baseRev: null, status: "pending", kinds: ["character_enters"],
  change: { file: "gamestate", op: "set", target: "gamestate", value: { presentCharacterIds: ["pp_x"] } }, delta: { kind: "enter", id: `pp_${i}` },
});

test("N5: 500 pending proposals give 409 proposals_full with a clear message, and the file is untouched", async () => {
  const full = Array.from({ length: WorldLimits.proposalsMax }, (_, i) => pendingFiller(i));
  putLive("proposals.json", full);
  script = [ops({ op: "set_game_state", timeOfDay: "Night" })];
  const r = await extract(baseBody());
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "proposals_full");
  assert.match(r.body.message, /500 proposals/);
  assert.deepEqual(readLive("proposals.json"), full);
});

test("N8: a model that is not installed is 'model_missing'; other failures say 'The model call failed'", async () => {
  script = [{ fail: Object.assign(new Error("model 'x' not found"), { status_code: 404 }) }];
  const a = await extract(baseBody());
  assert.equal(a.status, 502);
  assert.equal(a.body.code, "model_missing");
  assert.match(a.body.message, /not installed/);
  script = [{ fail: Object.assign(new Error("boom"), { status_code: 500 }) }];
  const b = await extract(baseBody());
  assert.equal(b.body.code, "ollama_error");
  assert.match(b.body.message, /^The model call failed: boom/);
  assert.doesNotMatch(JSON.stringify(b.body), /Could not reach/);
});

// ---- N1: separate proposals, accepted one by one ----

const accept = (id) => post(app, "/api/proposals/accept", { id });
const change = (changes) => post(app, "/api/changes", { changes });
const extractOps = async (...list) => {
  script = [ops(...list)];
  const r = await extract(baseBody({ turnIds: turns }));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.data.proposals;
};
const byKind = (list, kind) => list.find((p) => p.kinds.includes(kind));

test("N1: time, location and each entrance are separate proposals, none merged, and none has a baseRev", async () => {
  const list = await extractOps({ op: "set_game_state", timeOfDay: "Night", day: "Fourth day" }, { op: "set_location", locationId: "pp_harb0001" }, { op: "character_enters", characterId: "pp_mira0001" }, { op: "character_enters", characterId: "pp_bram0001" });
  assert.equal(list.length, 4);
  assert.deepEqual(list.map((p) => p.delta.kind), ["time", "location", "enter", "enter"]);
  assert.deepEqual(list[0].delta.to, { timeOfDay: "Night", day: "Fourth day" });
  assert.ok(list.every((p) => p.baseRev === null && p.change.baseRev === undefined && p.groupId === ""));
});

test("N1: accepting B after A does not 409 (the revision moves with every accept), and every accept lands in the game state", async () => {
  const list = await extractOps({ op: "set_game_state", timeOfDay: "Night" }, { op: "set_location", locationId: "pp_harb0001" }, { op: "character_enters", characterId: "pp_mira0001" }, { op: "character_enters", characterId: "pp_bram0001" });
  for (const [i, p] of list.entries()) {
    const r = await accept(p.id);
    assert.equal(r.status, 200, `accept ${i}: ${JSON.stringify(r.body)}`);
    assert.equal(readLive("gamestate.json").revision, 4 + i);
  }
  const gs = readLive("gamestate.json");
  assert.equal(gs.timeOfDay, "Night");
  assert.equal(gs.currentLocationId, "pp_harb0001");
  assert.deepEqual(gs.presentCharacterIds, ["pp_mira0001", "pp_bram0001"]); // the second entrance did not undo the first
  assert.deepEqual(readLive("proposals.json"), []);
  assert.equal(readLive("changelog.json").length, 4);
  assert.ok(readLive("changelog.json").every((e) => e.source === "ai" && e.turnId === "t_turn0008"));
});

test("N1: a real owner edit of the same thing makes the proposal stale (409), writes nothing, and a different field does not", async () => {
  const list = await extractOps({ op: "set_game_state", timeOfDay: "Night" }, { op: "set_location", locationId: "pp_harb0001" });
  const [time, move] = [byKind(list, "set_game_state"), byKind(list, "set_location")];
  assert.equal((await change([{ file: "gamestate", op: "set", baseRev: 3, value: { timeOfDay: "Dawn" } }])).status, 200); // the owner edits the time
  const before = fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8");
  const r = await accept(time.id);
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "stale");
  assert.equal(fs.readFileSync(path.join(LiveDir, "gamestate.json"), "utf8"), before);
  assert.deepEqual(readLive("proposals.json").map((p) => [p.id, p.status]), [[time.id, "stale"], [move.id, "pending"]]);
  assert.equal((await accept(move.id)).status, 200); // the location was not touched by the owner
  assert.equal((await accept(time.id)).status, 409); // a stale proposal stays stale
  assert.equal(readLive("gamestate.json").currentLocationId, "pp_harb0001");
  assert.equal(readLive("gamestate.json").timeOfDay, "Dawn");
});

test("N1: a change the owner already made by hand is accepted without a new log entry, and the proposal goes away", async () => {
  const list = await extractOps({ op: "character_enters", characterId: "pp_mira0001" });
  assert.equal((await change([{ file: "gamestate", op: "set", baseRev: 3, value: { presentCharacterIds: ["pp_mira0001"] } }])).status, 200);
  const r = await accept(list[0].id);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.entries, []);
  assert.equal(readLive("changelog.json").length, 1);
  assert.deepEqual(readLive("proposals.json"), []);
});

test("N1: a created location and the move there are one group: one accept writes both, atomically", async () => {
  const list = await extractOps({ op: "create", type: "location", ref: "new1", name: "Cellar" }, { op: "set_location", locationId: "new1" }, { op: "character_enters", characterId: "pp_mira0001" });
  assert.equal(list.length, 3);
  const [create, move, enter] = [list.find((p) => p.change.op === "create"), byKind(list, "set_location"), byKind(list, "character_enters")];
  assert.equal(create.groupId, move.groupId);
  assert.equal(enter.groupId, ""); // an existing character entering is not part of it
  const r = await accept(move.id); // accepting any member takes the group
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.data.ids.sort(), [create.id, move.id].sort());
  assert.equal(readLive("gamestate.json").currentLocationId, create.change.target);
  assert.ok(readLive("plotpoints.json").some((p) => p.id === create.change.target && p.name === "Cellar"));
  assert.equal(readLive("changelog.json").length, 2);
  assert.ok(new Set(readLive("changelog.json").map((e) => e.groupId)).size === 1);
  assert.deepEqual(readLive("proposals.json").map((p) => p.id), [enter.id]);
});

test("N1: a group is stale as a whole when the owner moved the location: nothing of it is written", async () => {
  const list = await extractOps({ op: "create", type: "location", ref: "new1", name: "Cellar" }, { op: "set_location", locationId: "new1" });
  assert.equal((await change([{ file: "gamestate", op: "set", baseRev: 3, value: { currentLocationId: "pp_harb0001" } }])).status, 200);
  const plot = fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8");
  const r = await accept(list[0].id);
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "stale");
  assert.equal(fs.readFileSync(path.join(LiveDir, "plotpoints.json"), "utf8"), plot);
  assert.deepEqual(readLive("proposals.json").map((p) => p.status), ["stale", "stale"]);
});

test("N1: quest changes are separate proposals; the state change and the new objective are accepted one after the other", async () => {
  const list = await extractOps({ op: "add_objective", questId: "q_quest001", text: "Tell Mira" }, { op: "set_quest_state", questId: "q_quest001", state: "Completed" }, { op: "set_objective_state", questId: "q_quest001", objectiveId: "o_obj00001", state: "done" });
  assert.deepEqual(list.map((p) => p.delta.kind).sort(), ["add_objective", "objective_state", "quest_state"]);
  for (const p of list) assert.equal((await accept(p.id)).status, 200);
  const q = readLive("quests.json")[0];
  assert.equal(q.state, "Completed");
  assert.equal(q.rev, 4);
  assert.deepEqual(q.objectives.map((o) => [o.text, o.state]), [["Look in the mill", "done"], ["Tell Mira", "pending"]]);
});

test("N1: a quest the owner changed meanwhile is stale for the same part, and a locked quest is stale", async () => {
  const list = await extractOps({ op: "add_objective", questId: "q_quest001", text: "Tell Mira" }, { op: "set_quest_state", questId: "q_quest001", state: "Completed" });
  const q0 = readLive("quests.json")[0];
  assert.equal((await change([{ file: "quests", op: "update", target: "q_quest001", baseRev: q0.rev, value: { ...q0, state: "Failed" } }])).status, 200);
  const state = byKind(list, "set_quest_state");
  assert.equal((await accept(state.id)).status, 409);
  assert.equal((await accept(byKind(list, "add_objective").id)).status, 200); // another part: fine
  putLive("quests.json", [quest("q_quest001", { rev: 1, objectives: [objective("o_obj00001")] })]);
  putLive("proposals.json", []);
  const list2 = await extractOps({ op: "add_objective", questId: "q_quest001", text: "Tell Bram" });
  const q1 = readLive("quests.json")[0];
  assert.equal((await change([{ file: "quests", op: "update", target: "q_quest001", baseRev: q1.rev, value: { ...q1, locked: true } }])).status, 200);
  assert.equal((await accept(list2[0].id)).status, 409);
});

test("N1: an item update keeps its baseRev: an owner edit of that item makes it stale", async () => {
  const list = await extractOps({ op: "update", id: "pp_mira0001", age: "30" });
  const m = readLive("plotpoints.json").find((p) => p.id === "pp_mira0001");
  assert.equal((await change([{ file: "plotpoints", op: "update", target: "pp_mira0001", baseRev: m.rev, value: { ...m, goal: "Home" } }])).status, 200);
  const r = await accept(list[0].id);
  assert.equal(r.status, 409);
  assert.equal(readLive("proposals.json")[0].status, "stale");
  const again = await extractOps({ op: "update", id: "pp_mira0001", age: "31" }); // a new run for the turn replaces the stale one
  assert.equal((await accept(again[0].id)).status, 200);
  assert.equal(readLive("plotpoints.json").find((p) => p.id === "pp_mira0001").age, "31");
});

test("N1: only a pending proposal can be accepted; unknown ids and bad bodies are refused", async () => {
  const list = await extractOps({ op: "set_game_state", timeOfDay: "Night" });
  assert.equal((await post(app, "/api/proposals/status", { ids: [list[0].id], status: "declined" })).status, 200);
  const a = await accept(list[0].id);
  assert.equal(a.status, 409);
  assert.equal(a.body.code, "not_pending");
  assert.equal((await accept("pr_nope0001")).status, 404);
  for (const bad of [{}, { id: 5 }, { id: "" }, { id: "x".repeat(101) }, { id: ["a"] }]) assert.equal((await post(app, "/api/proposals/accept", bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post(app, "/api/proposals/accept", null)).status, 400);
  assert.equal(readLive("gamestate.json").revision, 3);
});
