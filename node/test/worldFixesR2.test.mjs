// V2-S7 review round 2 fixes: the HTTP request to Ollama is really closed on cancel, on a client that leaves and on the timeout (S-A, tested against a raw
// socket server, because a fake client object cannot show it); Accept writes proposals.json in the same batch as the changes (S-B); an archived target is
// stale, not 400 (N-1); the timeout message names the real timeout (N-3).
import { startApp, putLive, LiveDir, cleanup } from "./helpers.mjs";
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { io, recoverJournal, JournalName } from "../utils/commitFiles.js";
import { character, location, gameState, quest, objective, turn, progress } from "./plotPointFixtures.mjs";

const mira = character("pp_mira0001", { name: "Mira" });
const mill = location("pp_mill0001", { name: "Old Mill" });
const harbor = location("pp_harb0001", { name: "Harbor" });
const ops = (...list) => JSON.stringify({ ops: list });
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
// 30 s, not 3 s: under load (another job on the machine) a socket close or a request can take seconds. The asserts are unchanged.
const until = async (fn, label) => { for (let i = 0; i < 3000; i++) { if (fn()) return; await tick(10); } assert.fail(`timed out: ${label}`); };
const readLive = (f) => JSON.parse(fs.readFileSync(path.join(LiveDir, f), "utf8"));
const turns = ["t_turn0001", "t_turn0002", "t_turn0003", "t_turn0004", "t_turn0005", "t_turn0006", "t_turn0007", "t_turn0008"];

// ---- a raw server that reads the request and never answers; it counts requests and socket closes ----
let requests = 0;
let closedSockets = 0;
let deaf;
let deafUrl;
// ---- a fake client for the Accept tests ----
let script = [];
const fake = {
  abort() {},
  chat: async () => {
    const text = script.shift() ?? '{"ops":[]}';
    return { abort() {}, async *[Symbol.asyncIterator]() { yield { message: { content: text }, done: false }; yield { message: { content: "" }, done: true }; } };
  },
};

let app; // fake client
let real; // no client: the run's own Ollama client against the deaf server, long timeout
let quick; // the same, 400 ms timeout
before(async () => {
  deaf = http.createServer((req) => { requests++; req.resume(); });
  deaf.on("connection", (s) => { s.on("close", () => { closedSockets++; }); });
  await new Promise((r) => deaf.listen(0, "127.0.0.1", r));
  deafUrl = `http://127.0.0.1:${deaf.address().port}`;
  app = await startApp({ ollama: { client: fake } });
  real = await startApp({ ollama: { ollamaUrl: deafUrl, timeoutMs: 30000 } });
  quick = await startApp({ ollama: { ollamaUrl: deafUrl, timeoutMs: 400 } });
});
after(() => { app.close(); real.close(); quick.close(); deaf.closeAllConnections(); deaf.close(); cleanup(); });

const post = (a, url, body, init = {}) => fetch(`${a.base}${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...init }).then(async (r) => ({ status: r.status, body: await r.json() }));
let n = 0;
const baseBody = (extra = {}) => ({ runId: `run-${++n}-${crypto.randomBytes(2).toString("hex")}`, turnId: "t_turn0008", playerText: "I walk.", replyText: "Mira follows you to the Harbor.", turnIds: turns, ...extra });

beforeEach(() => {
  requests = 0; closedSockets = 0; script = [];
  putLive("plotpoints.json", [mira, mill, harbor]);
  putLive("gamestate.json", gameState({ currentLocationId: "pp_mill0001", presentCharacterIds: [], revision: 3 }));
  putLive("quests.json", [quest("q_quest001", { objectives: [objective("o_obj00001")] })]);
  putLive("progress.json", progress(...turns.map((id, i) => turn(id, { role: i % 2 ? "assistant" : "user" }))));
  putLive("ollamasettings.json", { ollamaModel: "story-model", options: { num_ctx: 8192, temperature: 0.9, num_predict: 300 } });
  putLive("proposals.json", []);
  putLive("changelog.json", []);
});

// ---- S-A ----

test("S-A: a cancel before Ollama's first byte closes the socket to Ollama", async () => {
  const body = baseBody({ runId: "run-sock-cancel" });
  const pending = post(real, "/api/world/extract", body);
  await until(() => requests === 1, "request reached Ollama");
  assert.equal(closedSockets, 0);
  await post(real, "/api/world/cancel", { runId: body.runId });
  assert.equal((await pending).body.data.status, "cancelled");
  await until(() => closedSockets === 1, "socket closed after cancel");
});

test("S-A: a client that leaves before Ollama's first byte closes the socket to Ollama", async () => {
  const ac = new AbortController();
  const pending = post(real, "/api/world/extract", baseBody(), { signal: ac.signal }).catch(() => "aborted");
  await until(() => requests === 1, "request reached Ollama");
  ac.abort();
  assert.equal(await pending, "aborted");
  await until(() => closedSockets === 1, "socket closed after the client left");
});

test("S-A and N-3: the timeout closes the socket, answers 502 timeout, and the message names the real timeout", async () => {
  const r = await post(quick, "/api/world/extract", baseBody());
  assert.equal(r.status, 502);
  assert.equal(r.body.code, "timeout");
  assert.match(r.body.message, /over 0\.4 seconds/);
  await until(() => closedSockets === 1, "socket closed after the timeout");
});

test("S-A: cancelling one run leaves another run's socket open", async () => {
  const a = baseBody({ runId: "run-keep" });
  const b = baseBody({ runId: "run-drop" });
  const pa = post(real, "/api/world/extract", a);
  const pb = post(real, "/api/world/extract", b);
  await until(() => requests === 2, "two requests");
  await post(real, "/api/world/cancel", { runId: b.runId });
  await pb;
  await until(() => closedSockets === 1, "one socket closed");
  await tick(150);
  assert.equal(closedSockets, 1);
  await post(real, "/api/world/cancel", { runId: a.runId });
  await pa;
  await until(() => closedSockets === 2, "second socket closed");
});

// ---- S-B ----

const accept = (id) => post(app, "/api/proposals/accept", { id });
const extractOps = async (...list) => {
  script = [ops(...list)];
  const r = await post(app, "/api/world/extract", baseBody());
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.data.proposals;
};
const snapshot = () => Object.fromEntries(["plotpoints.json", "gamestate.json", "quests.json", "changelog.json", "proposals.json"].map((f) => [f, fs.readFileSync(path.join(LiveDir, f), "utf8")]));
const leftovers = () => fs.readdirSync(LiveDir).filter((f) => /\.(tmp|bak)$/.test(f) || f === JournalName);

test("S-B: the proposals file is replaced in the same batch as the changes; if that step fails, nothing changes and Accept can be tried again", async () => {
  const list = await extractOps({ op: "create", type: "location", ref: "new1", name: "Cellar" }, { op: "set_location", locationId: "new1" });
  const before = snapshot();
  const realRename = io.rename;
  io.rename = (from, to) => (path.basename(to) === "proposals.json" ? Promise.reject(new Error("disk full")) : realRename(from, to));
  try {
    assert.equal((await accept(list[0].id)).status, 500);
  } finally { io.rename = realRename; }
  assert.deepEqual(snapshot(), before); // the world files the batch had already replaced were put back
  assert.deepEqual(leftovers(), []);
  const again = await accept(list[0].id);
  assert.equal(again.status, 200);
  assert.deepEqual(readLive("proposals.json"), []);
  assert.equal(readLive("changelog.json").length, 2);
});

test("S-B: a crash after the journal was written is finished at startup, including proposals.json", async () => {
  const list = await extractOps({ op: "create", type: "character", ref: "new1", name: "Tam" });
  const plot = readLive("plotpoints.json");
  const id = "0123456789ab";
  fs.writeFileSync(path.join(LiveDir, `plotpoints.json.${id}.tmp`), JSON.stringify([...plot, list[0].change.value]));
  fs.writeFileSync(path.join(LiveDir, `proposals.json.${id}.tmp`), "[]");
  fs.writeFileSync(path.join(LiveDir, JournalName), JSON.stringify({ id, files: ["plotpoints.json", "proposals.json"] }));
  assert.deepEqual(await recoverJournal(LiveDir), { finished: true });
  assert.equal(readLive("plotpoints.json").length, plot.length + 1);
  assert.deepEqual(readLive("proposals.json"), []);
  assert.deepEqual(leftovers(), []);
});

test("S-B: a group that is already in the change log is accepted: the proposals go, nothing is applied twice", async () => {
  const list = await extractOps({ op: "create", type: "location", ref: "new1", name: "Cellar" }, { op: "set_location", locationId: "new1" });
  assert.equal((await accept(list[0].id)).status, 200);
  const log = readLive("changelog.json");
  putLive("proposals.json", list); // the state an interrupted Accept used to leave
  const r = await accept(list[1].id);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(readLive("proposals.json"), []);
  assert.deepEqual(readLive("changelog.json"), log);
  // the log alone decides, even when the created item is gone from the file
  const created = list.find((p) => p.change.op === "create").change.target;
  putLive("plotpoints.json", readLive("plotpoints.json").filter((p) => p.id !== created));
  putLive("proposals.json", list);
  assert.equal((await accept(list[0].id)).status, 200);
  assert.ok(!readLive("plotpoints.json").some((p) => p.id === created));
  assert.deepEqual(readLive("changelog.json"), log);
});

test("S-B: a create whose item already exists is accepted: the proposal goes, no duplicate is made", async () => {
  const list = await extractOps({ op: "create", type: "character", ref: "new1", name: "Tam" });
  assert.equal((await accept(list[0].id)).status, 200);
  const plot = readLive("plotpoints.json");
  putLive("proposals.json", list);
  const r = await accept(list[0].id);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(readLive("proposals.json"), []);
  assert.deepEqual(readLive("plotpoints.json"), plot);
  assert.equal(readLive("changelog.json").length, 1);
});

// ---- N-1 ----

test("N-1: accepting an entrance of a character the owner archived since is stale (409), not 400, and the proposal is marked stale", async () => {
  const list = await extractOps({ op: "character_enters", characterId: "pp_mira0001" });
  const m = readLive("plotpoints.json").find((p) => p.id === "pp_mira0001");
  assert.equal((await post(app, "/api/changes", { changes: [{ file: "plotpoints", op: "archive", target: "pp_mira0001", baseRev: m.rev }] })).status, 200);
  const r = await accept(list[0].id);
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "stale");
  assert.deepEqual(readLive("proposals.json").map((p) => p.status), ["stale"]);
});

test("S-B: leftover proposals.json temp and backup files of an unfinished batch are removed at startup", async () => {
  const id = "ba9876543210";
  for (const ext of ["tmp", "bak"]) fs.writeFileSync(path.join(LiveDir, `proposals.json.${id}.${ext}`), "[]");
  await recoverJournal(LiveDir);
  assert.deepEqual(leftovers(), []);
});

// ---- N3-4 ----

test("N3-4: a user change that reuses a proposal's groupId is refused, not silently accepted", async () => {
  const list = await extractOps({ op: "create", type: "location", ref: "new1", name: "Salt Quay" }, { op: "set_location", locationId: "new1" });
  const groupId = list[0].groupId;
  assert.ok(groupId);
  // the change engine refuses a reused groupId, so the log is written directly (a hand-edited or imported log)
  putLive("changelog.json", [{ id: "c_user0001", turnId: "", groupId, at: "2026-01-01T00:00:00.000Z", source: "user", file: "gamestate", target: "gamestate", op: "set", before: {}, after: {}, status: "applied" }]);
  // the log entries do not match the proposal's targets, so Accept is not a silent no-op: the engine refuses the reused id and the proposals stay
  const r = await accept(list[0].id);
  assert.equal(r.status, 400, JSON.stringify(r.body));
  assert.equal(readLive("proposals.json").length, list.length);
  assert.ok(!readLive("plotpoints.json").some((p) => p.name === "Salt Quay"));
});
