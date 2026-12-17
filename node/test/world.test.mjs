// V2-S7: POST /api/world/extract (one extraction call, retry, cancel, Load Game), proposals.json routes, full save of proposals, and hostile model output.
import { startApp, putLive, LiveDir, cleanup, SeedDir, DataDir } from "./helpers.mjs";
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mergeProposals } from "../routes/world.js";
import { withWriteLock } from "../utils/fileHelpers.js";
import { WorldLimits, ApiPaths } from "../utils/constants.js";
import { validateResourceBody } from "../utils/validator.js";
import { character, location, gameState, quest, objective, turn, progress } from "./plotPointFixtures.mjs";

const NOW = "2026-12-17T10:00:00.000Z";
const mira = character("pp_mira0001", { name: "Mira" });
const mill = location("pp_mill0001", { name: "Old Mill" });
const settings = (extra = {}) => ({ ollamaModel: "story-model", options: { num_ctx: 8192, temperature: 0.9, num_predict: 300 }, ...extra });
const turns = ["t_turn0001", "t_turn0002", "t_turn0003", "t_turn0004", "t_turn0005", "t_turn0006", "t_turn0007", "t_turn0008"];

// ---- the fake Ollama ----
// Each chat call takes the next script entry: a string (the whole answer), { hold: string } (waits until released or aborted), { fail: error } or { slowStart }.
let script = [];
let calls = [];
let streams = [];
const mkStream = (entry) => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const s = {
    aborted: false, release: () => release(),
    abort() { if (!entry.ignoreAbort) { s.aborted = true; release(); } },
    async *[Symbol.asyncIterator]() {
      const text = typeof entry === "string" ? entry : entry.hold ?? entry.text;
      if (typeof entry === "object" && entry.hold !== undefined) { await gate; if (s.aborted) return; }
      for (let i = 0; i < text.length; i += 500) yield { message: { role: "assistant", content: text.slice(i, i + 500) }, done: false };
      yield { message: { role: "assistant", content: "" }, done: true };
    },
  };
  return s;
};
const fakeClient = {
  list: async () => ({ models: [] }),
  chat: async (req) => {
    calls.push(req);
    const entry = script.shift() ?? '{"ops":[]}';
    if (entry.fail) throw entry.fail;
    if (entry.startGate) await entry.startGate;
    const s = mkStream(entry);
    streams.push(s);
    return s;
  },
};

let app;
before(async () => { app = await startApp({ ollama: { client: fakeClient } }); });
after(() => { app.close(); cleanup(); });

const hash = (f) => crypto.createHash("md5").update(fs.readFileSync(path.join(LiveDir, f))).digest("hex");
const mtime = (f) => fs.statSync(path.join(LiveDir, f)).mtimeMs;
const readLive = (f) => JSON.parse(fs.readFileSync(path.join(LiveDir, f), "utf8"));
const WorldFiles = ["plotpoints.json", "gamestate.json", "quests.json", "changelog.json", "progress.json", "ollamasettings.json", "summary.json"];
const extract = (body, init = {}) => fetch(`${app.base}/api/world/extract`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...init }).then(async (r) => ({ status: r.status, body: await r.json() }));
const baseBody = (extra = {}) => ({ runId: "run-" + crypto.randomBytes(3).toString("hex"), turnId: "t_turn0008", playerText: "I walk to the mill.", replyText: "Mira follows you into the Old Mill.", ...extra });
const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, label) => { for (let i = 0; i < 200; i++) { if (fn()) return; await tick(10); } assert.fail(`timed out: ${label}`); };
const ops = (...list) => JSON.stringify({ ops: list });

beforeEach(() => {
  script = []; calls = []; streams = [];
  putLive("plotpoints.json", [mira, mill]);
  putLive("gamestate.json", gameState({ currentLocationId: "pp_mill0001", presentCharacterIds: [], revision: 3 }));
  putLive("quests.json", [quest("q_quest001", { objectives: [objective("o_obj00001")] })]);
  putLive("progress.json", progress(...turns.map((id, i) => turn(id, { role: i % 2 ? "assistant" : "user" }))));
  putLive("ollamasettings.json", settings());
  putLive("proposals.json", []);
});

test("extract stores proposals in proposals.json and writes no other file", async () => {
  script = [ops({ op: "character_enters", characterId: "pp_mira0001" }, { op: "update", id: "pp_mira0001", age: "30" })];
  const before = Object.fromEntries(WorldFiles.map((f) => [f, hash(f)]));
  const times = Object.fromEntries(WorldFiles.map((f) => [f, mtime(f)]));
  await tick(20);
  const r = await extract(baseBody());
  assert.equal(r.status, 200);
  assert.equal(r.body.data.status, "ok");
  assert.equal(r.body.data.proposals.length, 2);
  assert.deepEqual(readLive("proposals.json"), r.body.data.proposals);
  for (const f of WorldFiles) { assert.equal(hash(f), before[f], f); assert.equal(mtime(f), times[f], `${f} was rewritten`); }
  assert.equal(validateResourceBody("proposals", readLive("proposals.json")), null);
  assert.deepEqual(fs.readdirSync(LiveDir).filter((f) => /tmp|bak|journal/.test(f)), []);
});

test("the call uses structured output, the story's num_ctx, think:false, the model setting and a compact prompt", async () => {
  putLive("ollamasettings.json", settings({ worldModel: "  world-model " }));
  const r = await extract(baseBody());
  assert.equal(r.status, 200);
  const c = calls[0];
  assert.equal(c.model, "world-model");
  assert.equal(c.stream, true);
  assert.equal(c.think, false);
  assert.equal(c.options.num_ctx, 8192);
  assert.equal(c.format.type, "object");
  assert.deepEqual(c.format.properties.ops.items.properties.op.enum, WorldLimits.ops);
  assert.deepEqual(c.messages.map((m) => m.role), ["system", "user"]);
  assert.match(c.messages[1].content, /Location: Old Mill \(id pp_mill0001\)/);
  assert.match(c.messages[1].content, /Mira \(character, id pp_mira0001\)/); // mentioned, not in the scene
  assert.match(c.messages[1].content, /Story: Mira follows you/);
  putLive("ollamasettings.json", settings({ worldModel: "" }));
  await extract(baseBody());
  assert.equal(calls[1].model, "story-model");
  putLive("ollamasettings.json", { ollamaModel: "story-model" });
  await extract(baseBody());
  assert.equal(calls[2].options.num_ctx, undefined);
});

test("only mentioned cards enter the prompt, and not archived or locked ones", async () => {
  putLive("plotpoints.json", [mira, mill, character("pp_tom00001", { name: "Tom" }), character("pp_old00001", { name: "Olga", archived: true }), character("pp_lock0001", { name: "Locke", locked: true })]);
  await extract(baseBody({ replyText: "Olga, Locke and Mira talk. Tom is not here." }));
  const prompt = calls[0].messages[1].content;
  assert.match(prompt, /Mira/);
  assert.match(prompt, /Tom \(character/);
  assert.doesNotMatch(prompt, /- Olga|- Locke/);
  await extract(baseBody({ replyText: "Nobody is named here." }));
  assert.doesNotMatch(calls[1].messages[1].content, /Tom \(|Mira \(/);
});

test("invalid JSON is retried once; a valid second answer is used", async () => {
  script = ["not json at all", ops({ op: "set_game_state", timeOfDay: "Night" })];
  const r = await extract(baseBody());
  assert.equal(r.status, 200);
  assert.equal(r.body.data.attempts, 2);
  assert.equal(calls.length, 2);
  assert.equal(r.body.data.proposals.length, 1);
});

test("invalid JSON twice is reported as a failure (502), after exactly 2 calls, and stores nothing", async () => {
  for (const bad of ["not json", "[]", '{"ops":"x"}', '{"nope":1}', "", "null", '{"ops":[]'] ) {
    script = [bad, bad]; calls = [];
    const r = await extract(baseBody());
    assert.equal(r.status, 502, bad);
    assert.equal(r.body.code, "invalid_output");
    assert.equal(r.body.ok, false);
    assert.equal(calls.length, 2, bad);
  }
  assert.deepEqual(readLive("proposals.json"), []);
});

test("an Ollama error is reported once (no retry), with credentials redacted; a format error says Ollama is too old", async () => {
  script = [{ fail: new Error("connect ECONNREFUSED http://user:secret@host:11434/api/chat") }];
  const r = await extract(baseBody());
  assert.equal(r.status, 502);
  assert.equal(r.body.code, "ollama_error");
  assert.equal(calls.length, 1);
  assert.doesNotMatch(JSON.stringify(r.body), /secret/);
  script = [{ fail: Object.assign(new Error("invalid format: expected \"json\""), { status_code: 400 }) }];
  const t = await extract(baseBody());
  assert.equal(t.status, 502);
  assert.equal(t.body.code, "format_unsupported");
  assert.match(t.body.message, /0\.5/);
});

test("worldUpdates off makes no call; absent or manual or review runs", async () => {
  putLive("ollamasettings.json", settings({ worldUpdates: "off" }));
  const r = await extract(baseBody());
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "off");
  assert.equal(calls.length, 0);
  for (const v of ["manual", "review", undefined]) {
    putLive("ollamasettings.json", settings({ worldUpdates: v }));
    assert.equal((await extract(baseBody())).status, 200, String(v));
  }
});

test("a Stop on the story stream does not abort a running update", async () => {
  script = [{ hold: ops({ op: "set_game_state", timeOfDay: "Night" }) }];
  const body = baseBody({ runId: "same-id" });
  const pending = extract(body);
  await until(() => streams.length === 1, "stream");
  const stop = await app.call("POST", "/api/ollama/stop", { streamId: "same-id" });
  assert.equal(stop.status, 200);
  await tick();
  assert.equal(streams[0].aborted, false);
  streams[0].release();
  const r = await pending;
  assert.equal(r.body.data.status, "ok");
  assert.equal(r.body.data.proposals.length, 1);
});

test("cancel aborts the call, nothing is stored, and an unknown run id is fine", async () => {
  script = [{ hold: ops({ op: "set_game_state", timeOfDay: "Night" }) }];
  const body = baseBody({ runId: "run-cancel" });
  const pending = extract(body);
  await until(() => streams.length === 1, "stream");
  const c = await app.call("POST", "/api/world/cancel", { runId: "run-cancel" });
  assert.deepEqual(c.body.data, { cancelled: 1 });
  const r = await pending;
  assert.equal(streams[0].aborted, true);
  assert.equal(r.body.data.status, "cancelled");
  assert.deepEqual(readLive("proposals.json"), []);
  assert.deepEqual((await app.call("POST", "/api/world/cancel", { runId: "nobody" })).body.data, { cancelled: 0 });
  assert.equal((await app.call("POST", "/api/world/cancel", { runId: 5 })).status, 400);
});

test("a cancel that lands after the model answered, while the result waits for the write lock, still drops the result", async () => {
  script = [{ hold: ops({ op: "set_game_state", timeOfDay: "Night" }) }];
  const pending = extract(baseBody({ runId: "run-late" }));
  await until(() => streams.length === 1, "stream");
  let open;
  const held = withWriteLock(() => new Promise((r) => { open = r; }));
  streams[0].release();
  await tick(60); // the call has returned; its final step now waits for the lock
  assert.deepEqual((await app.call("POST", "/api/world/cancel", { runId: "run-late" })).body.data, { cancelled: 1 });
  open();
  await held;
  const r = await pending;
  assert.equal(r.body.data.status, "cancelled");
  assert.deepEqual(readLive("proposals.json"), []);
});

test("cancel with no run id cancels every running update; a cancel before the stream exists still wins", async () => {
  let open;
  const startGate = new Promise((r) => { open = r; });
  script = [{ startGate, hold: ops({ op: "set_game_state", timeOfDay: "Night" }) }, { hold: ops({ op: "set_game_state", day: "Fourth" }) }];
  const a = extract(baseBody({ runId: "ra" }));
  const b = extract(baseBody({ runId: "rb" }));
  await until(() => calls.length === 2, "two calls");
  await until(() => streams.length === 1, "second stream");
  const c = await app.call("POST", "/api/world/cancel", {});
  assert.equal(c.body.data.cancelled, 2);
  open();
  const [ra, rb] = await Promise.all([a, b]);
  assert.equal(ra.body.data.status, "cancelled");
  assert.equal(rb.body.data.status, "cancelled");
  assert.deepEqual(readLive("proposals.json"), []);
});

test("a client that disconnects ends its run", async () => {
  script = [{ hold: ops({ op: "set_game_state", timeOfDay: "Night" }) }];
  const ac = new AbortController();
  const pending = extract(baseBody({ runId: "run-gone" }), { signal: ac.signal }).catch(() => "aborted");
  await until(() => streams.length === 1, "stream");
  ac.abort();
  await until(() => streams[0].aborted, "abort");
  assert.equal(await pending, "aborted");
  // the run id is free again
  assert.equal((await extract(baseBody({ runId: "run-gone" }))).status, 200);
});

test("the same run id twice at once gives 409", async () => {
  script = [{ hold: ops() }];
  const first = extract(baseBody({ runId: "dup" }));
  await until(() => streams.length === 1, "stream");
  const second = await extract(baseBody({ runId: "dup" }));
  assert.equal(second.status, 409);
  assert.equal(second.body.code, "running");
  streams[0].release();
  assert.equal((await first).status, 200);
});

test("bad bodies give a JSON 400 and never reach Ollama", async () => {
  const good = baseBody();
  const bad = [null, [], "x", {}, { ...good, runId: "" }, { ...good, runId: 5 }, { ...good, runId: "r".repeat(101) }, { ...good, turnId: "t_short" }, { ...good, turnId: undefined },
    { ...good, replyText: "" }, { ...good, replyText: "   " }, { ...good, replyText: 5 }, { ...good, replyText: "x".repeat(WorldLimits.replyMax + 1) }, { ...good, playerText: 5 }, { ...good, playerText: "x".repeat(WorldLimits.playerMax + 1) }];
  for (const b of bad) {
    const r = await app.raw("POST", "/api/world/extract", JSON.stringify(b), { "Content-Type": "application/json" });
    assert.equal(r.status, 400, JSON.stringify(b)?.slice(0, 60));
    assert.match(r.type, /json/);
  }
  assert.equal((await app.raw("POST", "/api/world/extract", "{nope", { "Content-Type": "application/json" })).status, 400);
  assert.equal(calls.length, 0);
});

test("hostile model output: prototype keys, huge arrays, deep nesting, wrong types, ids that do not exist, duplicate ops", async () => {
  const deep = "[".repeat(200000) + "]".repeat(200000);
  const huge = JSON.stringify({ ops: Array.from({ length: 3000 }, () => ({ op: "update", id: "pp_nope0001" })) });
  const hugeList = JSON.stringify({ ops: [{ op: "update", id: "pp_mira0001", skills: Array.from({ length: 15000 }, (_, i) => `s${i}`) }] });
  script = [
    '{"ops":[{"op":"update","id":"pp_mira0001","__proto__":{"locked":true},"constructor":{"prototype":{"x":1}},"age":"31"}]}',
    deep, deep,
    huge,
    hugeList,
    ops({ op: "update", id: 5, age: "1" }, { op: 5 }, { op: "create", type: ["character"], name: { a: 1 } }, { op: "set_location", locationId: "pp_nope0001" }, { op: "character_enters", characterId: ["pp_mira0001"] }),
    ops({ op: "character_enters", characterId: "pp_mira0001" }, { op: "character_enters", characterId: "pp_mira0001" }, { op: "character_enters", characterId: "pp_mira0001" }),
    "x".repeat(WorldLimits.outputMaxBytes + 10), "x".repeat(WorldLimits.outputMaxBytes + 10),
  ];
  const r1 = await extract(baseBody());
  assert.equal(r1.status, 200);
  assert.equal(r1.body.data.proposals.length, 1);
  assert.equal(({}).locked, undefined);
  assert.equal(({}).x, undefined);
  const r2 = await extract(baseBody());
  assert.equal(r2.status, 502); // deep nesting twice: invalid output, not a crash
  const r3 = await extract(baseBody());
  assert.equal(r3.status, 200);
  assert.equal(r3.body.data.proposals.length, 0);
  assert.equal(r3.body.data.droppedTotal, 3000);
  assert.ok(r3.body.data.dropped.length <= WorldLimits.droppedListMax);
  const r4 = await extract(baseBody());
  assert.equal(r4.body.data.proposals[0].change.value.skills.length, 8);
  const r5 = await extract(baseBody());
  assert.equal(r5.status, 200);
  assert.equal(r5.body.data.proposals.length, 0);
  assert.equal(r5.body.data.dropped.length, 5);
  const r6 = await extract(baseBody());
  assert.equal(r6.body.data.proposals.length, 1);
  assert.deepEqual(r6.body.data.dropped.map((d) => d.reason), ["no_change", "no_change"]);
  const r7 = await extract(baseBody());
  assert.equal(r7.status, 502);
  assert.equal((await app.call("GET", "/api/proposals")).status, 200);
});

// ---- proposals routes ----

const seedProposals = async () => {
  script = [ops({ op: "create", type: "location", ref: "new1", name: "Harbor" }, { op: "set_location", locationId: "new1" }, { op: "update", id: "pp_mira0001", age: "30" })];
  const r = await extract(baseBody());
  assert.equal(r.body.data.proposals.length, 3);
  return r.body.data.proposals;
};

test("GET /api/proposals lists what is stored", async () => {
  const stored = await seedProposals();
  const r = await app.call("GET", "/api/proposals");
  assert.deepEqual(r.body.data, stored);
});

test("declining one member of a linked group declines the whole group; a lone proposal is declined alone", async () => {
  const [create, update, set] = await seedProposals().then((l) => [l.find((p) => p.change.op === "create"), l.find((p) => p.change.op === "update"), l.find((p) => p.change.op === "set")]);
  assert.equal(create.groupId, set.groupId);
  assert.notEqual(create.groupId, "");
  assert.equal(update.groupId, "");
  const r = await app.call("POST", "/api/proposals/status", { ids: [set.id], status: "declined" });
  assert.equal(r.status, 200);
  assert.deepEqual(new Set(r.body.data.ids), new Set([create.id, set.id]));
  const now = Object.fromEntries(readLive("proposals.json").map((p) => [p.id, p.status]));
  assert.deepEqual(now, { [create.id]: "declined", [set.id]: "declined", [update.id]: "pending" });
});

test("stale marks a group out of date as a whole; stale can be declined; declined cannot become stale; unknown id is 404", async () => {
  const list = await seedProposals();
  const group = list.filter((p) => p.groupId !== "");
  assert.equal((await app.call("POST", "/api/proposals/status", { ids: [group[0].id], status: "stale" })).status, 200);
  assert.deepEqual(readLive("proposals.json").map((p) => p.status).sort(), ["pending", "stale", "stale"]);
  assert.equal((await app.call("POST", "/api/proposals/status", { ids: [group[1].id], status: "declined" })).status, 200);
  assert.deepEqual(readLive("proposals.json").map((p) => p.status).sort(), ["declined", "declined", "pending"]);
  assert.equal((await app.call("POST", "/api/proposals/status", { ids: [group[0].id], status: "stale" })).status, 409);
  const before = hash("proposals.json");
  assert.equal((await app.call("POST", "/api/proposals/status", { ids: ["pr_nope0001", list[0].id], status: "declined" })).status, 404);
  assert.equal(hash("proposals.json"), before);
  for (const b of [{}, { ids: [], status: "declined" }, { ids: "x", status: "declined" }, { ids: [5], status: "declined" }, { ids: [list[0].id], status: "accepted" }, { ids: [list[0].id], status: "pending" }]) {
    assert.equal((await app.call("POST", "/api/proposals/status", b)).status, 400, JSON.stringify(b));
  }
});

test("remove deletes a proposal and its whole group; unknown ids are ignored", async () => {
  const list = await seedProposals();
  const member = list.find((p) => p.groupId !== "");
  const r = await app.call("POST", "/api/proposals/remove", { ids: [member.id, "pr_nope0001"] });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.ids.length, 2);
  assert.equal(readLive("proposals.json").length, 1);
  assert.deepEqual((await app.call("POST", "/api/proposals/remove", { ids: ["pr_nope0001"] })).body.data.ids, []);
  assert.equal((await app.call("POST", "/api/proposals/remove", { ids: [] })).status, 400);
});

test("a new run for the same turn replaces its pending proposals; declined ones stay and are not proposed again", async () => {
  const op = ops({ op: "update", id: "pp_mira0001", age: "30" });
  script = [op];
  const first = (await extract(baseBody())).body.data.proposals[0];
  script = [op];
  const second = (await extract(baseBody())).body.data.proposals[0];
  assert.notEqual(first.id, second.id);
  assert.deepEqual(readLive("proposals.json").map((p) => p.id), [second.id]);
  await app.call("POST", "/api/proposals/status", { ids: [second.id], status: "declined" });
  script = [op];
  const third = await extract(baseBody({ turnId: "t_turn0007" }));
  assert.equal(third.body.data.proposals.length, 0);
  assert.deepEqual(third.body.data.dropped.map((d) => d.reason), ["declined_before"]);
  assert.deepEqual(readLive("proposals.json").map((p) => p.status), ["declined"]);
});

test("mergeProposals: declined proposals older than 5 turns are forgotten and no longer block", () => {
  const mk = (id, turnId, status, age = "30") => ({ id, turnId, createdAt: NOW, groupId: "", baseRev: 1, status, kinds: ["update"], change: { file: "plotpoints", op: "update", target: "pp_mira0001", baseRev: 1, value: { age } } });
  const fresh = [mk("pr_fresh001", "t_turn0008", "pending")];
  const recent = mergeProposals([mk("pr_old00001", "t_turn0004", "declined")], fresh, "t_turn0008", turns);
  assert.equal(recent.kept.length, 0);
  assert.equal(recent.next.length, 1);
  const old = mergeProposals([mk("pr_old00001", "t_turn0003", "declined")], fresh, "t_turn0008", turns);
  assert.equal(old.kept.length, 1);
  assert.deepEqual(old.next.map((p) => p.id), ["pr_fresh001"]);
  const unknownTurn = mergeProposals([mk("pr_old00001", "t_gone0001", "declined")], fresh, "t_turn0008", turns);
  assert.equal(unknownTurn.kept.length, 0);
  // a different change is not blocked
  assert.equal(mergeProposals([mk("pr_old00001", "t_turn0007", "declined", "99")], fresh, "t_turn0008", turns).kept.length, 1);
  // over the cap the oldest declined go first
  const many = Array.from({ length: WorldLimits.proposalsMax }, (_, i) => mk(`pr_${String(i).padStart(8, "0")}`, "t_turn0008", "declined", `a${i}`));
  const capped = mergeProposals(many, [mk("pr_fresh002", "t_turn0008", "pending", "zz")], "t_turn0008", turns);
  assert.equal(capped.next.length, WorldLimits.proposalsMax);
  assert.equal(capped.next.at(-1).id, "pr_fresh002");
});

test("pending proposals never enter the prompt of a later extraction call", async () => {
  await seedProposals();
  script = [ops()];
  await extract(baseBody({ turnId: "t_turn0007" }));
  assert.doesNotMatch(JSON.stringify(calls.at(-1).messages), /pr_[a-z0-9]{8}|Harbor/);
});

// ---- Save, Load Game and concurrency ----

const save = (name) => app.call("POST", "/api/fullsave", { gameName: name });
const load = (name) => app.call("POST", "/api/loadgame", { gameName: name });

test("full save copies proposals.json and Load Game brings the pending proposals back with the save", async () => {
  await seedProposals();
  assert.equal((await save("with-proposals")).status, 200);
  const saved = readLive("proposals.json");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(DataDir, "saved_games", "with-proposals", "proposals.json"), "utf8")), saved);
  putLive("proposals.json", []);
  assert.equal((await load("with-proposals")).status, 200);
  assert.deepEqual(readLive("proposals.json"), saved);
});

test("a save without proposals.json (an older save) resets the live file to the seed", async () => {
  await seedProposals();
  assert.equal((await save("old-save")).status, 200);
  fs.rmSync(path.join(DataDir, "saved_games", "old-save", "proposals.json"));
  assert.equal(readLive("proposals.json").length, 3);
  assert.equal((await load("old-save")).status, 200);
  assert.deepEqual(readLive("proposals.json"), JSON.parse(fs.readFileSync(path.join(SeedDir, "proposals.json"), "utf8")));
  assert.deepEqual(readLive("proposals.json"), []);
});

test("a save with an invalid proposals.json is refused and live/ is untouched", async () => {
  await seedProposals();
  assert.equal((await save("bad-proposals")).status, 200);
  fs.writeFileSync(path.join(DataDir, "saved_games", "bad-proposals", "proposals.json"), JSON.stringify([{ id: "pr_abcd1234", status: "accepted" }]));
  const before = hash("proposals.json");
  const r = await load("bad-proposals");
  assert.equal(r.status, 400);
  assert.match(r.body.message, /proposals\.json/);
  assert.equal(hash("proposals.json"), before);
});

test("Load Game cancels a running update, and a result that still arrives is dropped", async () => {
  assert.equal((await save("clean")).status, 200);
  script = [{ hold: ops({ op: "set_game_state", timeOfDay: "Night" }), ignoreAbort: true }];
  const pending = extract(baseBody({ runId: "run-load" }));
  await until(() => streams.length === 1, "stream");
  assert.equal((await load("clean")).status, 200);
  streams[0].release(); // the call returns its answer after the load (it did not honour the abort)
  const r = await pending;
  assert.equal(r.body.data.status, "cancelled");
  assert.deepEqual(readLive("proposals.json"), []);
});

test("Load Game also stops a running story stream", async () => {
  assert.equal((await save("clean2")).status, 200);
  let aborted = false;
  const gate = new Promise((r) => { setTimeout(r, 3000).unref(); });
  const orig = fakeClient.chat;
  fakeClient.chat = async () => ({ abort() { aborted = true; }, async *[Symbol.asyncIterator]() { await gate; } });
  try {
    const story = fetch(`${app.base}/api/ollama/chat-stream`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ streamId: "s1", model: "m", messages: [{ role: "user", content: "hi" }] }) }).catch(() => {});
    await tick(100);
    assert.equal((await load("clean2")).status, 200);
    assert.equal(aborted, true);
    await app.call("POST", "/api/ollama/stop", { streamId: "s1" });
    story.catch(() => {});
  } finally { fakeClient.chat = orig; }
});

test("concurrency: parallel extractions, proposal status writes and Load Game leave a valid proposals.json and no leftovers", async () => {
  assert.equal((await save("conc")).status, 200);
  const runs = Array.from({ length: 8 }, (_, i) => {
    script.push(ops({ op: "update", id: "pp_mira0001", age: String(20 + i) }, { op: "create", type: "location", name: `Place ${i}` }));
    return () => extract(baseBody({ runId: `conc-${i}`, turnId: turns[i] }));
  });
  const started = runs.map((go) => go());
  const loads = [load("conc"), load("conc")];
  const mid = [app.call("GET", "/api/proposals"), app.call("POST", "/api/proposals/status", { ids: ["pr_nope0001"], status: "declined" })];
  const results = await Promise.all([...started, ...loads, ...mid]);
  for (const r of results) assert.ok(r.status < 500, JSON.stringify(r.body).slice(0, 200));
  const stored = readLive("proposals.json");
  assert.equal(validateResourceBody("proposals", stored), null);
  assert.equal(new Set(stored.map((p) => p.id)).size, stored.length);
  assert.deepEqual(fs.readdirSync(LiveDir).filter((f) => /tmp|bak|journal|\.new-|\.old-/.test(f)), []);
  assert.deepEqual(fs.readdirSync(DataDir).filter((f) => /live\.(new|old)-/.test(f)), []);
  // After the dust settles a new run works normally.
  script = [ops({ op: "update", id: "pp_mira0001", age: "99" })];
  const after = await extract(baseBody({ runId: "after-conc" }));
  assert.equal(after.body.data.status, "ok");
  assert.equal(readLive("proposals.json").at(-1).change.value.age, "99");
});

test("concurrency: many parallel extractions without a load all land, one entry per proposal", async () => {
  for (let i = 0; i < 10; i++) script.push(ops({ op: "update", id: "pp_mira0001", age: String(40 + i) }));
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => extract(baseBody({ runId: `par-${i}`, turnId: turns[i % 8] }))));
  assert.ok(rs.every((r) => r.body.data.status === "ok"));
  const stored = readLive("proposals.json");
  // runs of the same turn replace each other (a new run supersedes), so at most 8 turns remain and each stored proposal was returned
  const returned = new Set(rs.flatMap((r) => r.body.data.proposals.map((p) => p.id)));
  assert.ok(stored.length >= 1 && stored.length <= 8);
  assert.ok(stored.every((p) => returned.has(p.id)));
  assert.equal(validateResourceBody("proposals", stored), null);
});

test("the world limits and API paths match between frontend and backend", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const src = fs.readFileSync(path.join(root, "src/utils/constants.js"), "utf8");
  const m = src.match(/export const WorldLimits = (\{[^}]*\});/);
  assert.ok(m, "WorldLimits not found in src/utils/constants.js");
  assert.deepEqual(new Function(`return ${m[1]}`)(), WorldLimits);
  for (const k of ["Api_World_Extract", "Api_World_Cancel", "Api_Proposals", "Api_Proposals_Status", "Api_Proposals_Remove"]) {
    assert.ok(src.includes(`const ${k} = `), k);
    assert.ok(ApiPaths[k]);
  }
  assert.equal(src.match(/Api_World_Extract = (.*);/)[1], "Api_Base + \"world/extract\"");
});
