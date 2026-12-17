// V2-S1: safe writes, body checks, per-request Stop, all-or-nothing Load Game.
import { startApp, DataDir, LiveDir, SeedDir, cleanup } from "./helpers.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { writeFile, withWriteLock } from "../utils/fileHelpers.js";
import { storyByte, quest, gameState, turn, progress, chapter } from "./plotPointFixtures.mjs";

const streams = {};
const mkStream = () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const s = {
    aborted: false,
    abort() { s.aborted = true; release(); },
    finish: () => release(),
    async *[Symbol.asyncIterator]() { yield { response: "hi" }; await gate; yield { response: "!", done: true }; },
  };
  return s;
};
let lastGenerate = null;
let nextHold = null; // when set, generate() waits for it before returning its stream
const app = await startApp({ ollama: { client: {
  list: async () => ({ models: [] }),
  generate: async (req) => { const { prompt } = req; if (prompt === 'E') lastGenerate = req; streams.called?.(); if (nextHold) await nextHold; return streams[prompt]; },
} } });
after(() => { app.close(); cleanup(); });

const live = (f) => path.join(LiveDir, f);
const readLive = (f) => fs.readFileSync(live(f), "utf8");
const quiet = async (fn) => { const o = console.error; console.error = () => {}; try { return await fn(); } finally { console.error = o; } };
const strayFiles = () => [...fs.readdirSync(DataDir), ...fs.readdirSync(LiveDir)].filter((n) => /\.tmp$|^live\.(new|old)-/.test(n));

test("writeFile: a failed rename leaves the old file intact and no temp file", async () => {
  const f = live("quests.json");
  fs.writeFileSync(f, '[{"id":"keep"}]');
  const real = fs.promises.rename;
  fs.promises.rename = async () => { throw new Error("injected"); };
  try { await quiet(() => assert.rejects(writeFile(f, [{ id: "new" }]))); } finally { fs.promises.rename = real; }
  assert.equal(fs.readFileSync(f, "utf8"), '[{"id":"keep"}]');
  assert.deepEqual(strayFiles(), []);
});

test("writeFile: a write that dies half way leaves the old file intact and no temp file", async () => {
  const f = live("quests.json");
  fs.writeFileSync(f, '[{"id":"keep"}]');
  const real = fs.promises.writeFile;
  fs.promises.writeFile = async (p, data, enc) => { await real(p, String(data).slice(0, 5), enc); throw new Error("disk full"); };
  try { await quiet(() => assert.rejects(writeFile(f, [{ id: "new" }]))); } finally { fs.promises.writeFile = real; }
  assert.equal(fs.readFileSync(f, "utf8"), '[{"id":"keep"}]');
  assert.deepEqual(strayFiles(), []);
});

test("writeFile: a good write replaces the file and leaves no temp file", async () => {
  await writeFile(live("quests.json"), [{ id: "a" }]);
  assert.deepEqual(JSON.parse(readLive("quests.json")), [{ id: "a" }]);
  assert.deepEqual(strayFiles(), []);
});

const bad = [
  ["/api/plotpoints", "plotpoints.json", { id: "x" }],
  ["/api/plotpoints", "plotpoints.json", [{ description: "no id" }]],
  ["/api/plotpoints", "plotpoints.json", [{ id: "" }]],
  ["/api/plotpoints", "plotpoints.json", [{ id: 5 }]],
  ["/api/plotpoints", "plotpoints.json", [storyByte("pp_dddddddd"), storyByte("pp_dddddddd")]],
  ["/api/plotpoints", "plotpoints.json", ["text"]],
  ["/api/quests", "quests.json", [{ id: "d" }, { id: "d" }]],
  ["/api/quests", "quests.json", [{ name: "no id" }]],
  ["/api/quests", "quests.json", {}],
  ["/api/gamestate", "gamestate.json", []],
  ["/api/gamestate", "gamestate.json", {}],
  ["/api/settings", "ollamasettings.json", {}],
  ["/api/settings", "ollamasettings.json", []],
  ["/api/settings", "ollamasettings.json", { x: 1 }],
  ["/api/settings", "ollamasettings.json", { ollamaModel: "" }],
  ["/api/progress", "progress.json", {}],
  ["/api/progress", "progress.json", ["ok", 3]],
  ["/api/progress", "progress.json", ["old", "format"]],
  ["/api/summary", "summary.json", {}],
  ["/api/summary", "summary.json", ["not an object"]],
  ["/api/summary", "summary.json", [{ text: "old", lastIndex: 1 }]],
  ["/api/progress", "progress.json", progress(turn("t_turn0001", { text: "x".repeat(6 * 1024 * 1024) }))],
];
test("invalid bodies get a JSON 400 and the file is unchanged", async () => {
  for (const [url, file, body] of bad) {
    const before = readLive(file);
    const r = await app.call("POST", url, body);
    assert.equal(r.status, 400, `${url} ${JSON.stringify(body).slice(0, 60)}`);
    assert.equal(r.body.ok, false);
    assert.equal(typeof r.body.message, "string");
    assert.equal(readLive(file), before);
  }
});

test("malformed JSON, a bare string, a bare number, null and no body give a JSON 400 and leave files unchanged", async () => {
  for (const url of ["/api/plotpoints", "/api/quests", "/api/gamestate", "/api/progress", "/api/settings", "/api/summary"]) {
    const file = { "/api/gamestate": "gamestate.json", "/api/settings": "ollamasettings.json" }[url] ?? url.slice(5) + ".json";
    const before = readLive(file);
    for (const body of ["{bad", '"text"', "5", "null", undefined]) {
      const r = await app.raw("POST", url, body, { "Content-Type": "application/json" });
      assert.equal(r.status, 400, `${url} ${body}`);
      assert.match(r.type, /json/);
      assert.equal(JSON.parse(r.text).ok, false);
    }
    assert.equal(readLive(file), before);
  }
});

test("valid bodies are still saved", async () => {
  assert.equal((await app.call("POST", "/api/plotpoints", [storyByte("pp_aaaaaaaa")])).status, 200);
  assert.equal((await app.call("POST", "/api/gamestate", gameState({ day: "x" }))).status, 200);
  assert.equal((await app.call("POST", "/api/progress", progress())).status, 200);
});

const gen = (streamId, prompt) => fetch(`${app.base}/api/ollama/generate-stream`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt, model: "m", streamId }),
});

test("with two streams running, Stop ends only its own", { timeout: 5000 }, async () => {
  streams.A = mkStream(); streams.B = mkStream();
  const [ra, rb] = await Promise.all([gen("id-a", "A"), gen("id-b", "B")]);
  const stop = await app.call("POST", "/api/ollama/stop", { streamId: "id-a" });
  assert.equal(stop.status, 200);
  assert.equal(streams.A.aborted, true);
  assert.equal(streams.B.aborted, false);
  streams.B.finish();
  assert.match(await rb.text(), /"done":true/);
  await ra.text();
});

test("Stop that arrives before the stream exists still ends that stream", { timeout: 5000 }, async () => {
  streams.C = mkStream();
  let release; nextHold = new Promise((r) => { release = r; });
  const called = new Promise((r) => { streams.called = r; });
  const pending = gen("id-c", "C");
  await called;
  assert.equal((await app.call("POST", "/api/ollama/stop", { streamId: "id-c" })).status, 200);
  release(); nextHold = null; streams.called = null;
  await (await pending).text();
  assert.equal(streams.C.aborted, true);
});

test("Stop of an unknown id is a harmless 200; a missing or bad id is a 400; a running id cannot be reused", { timeout: 5000 }, async () => {
  assert.equal((await app.call("POST", "/api/ollama/stop", { streamId: "nobody" })).status, 200);
  for (const body of [{}, { streamId: 5 }, { streamId: "" }, { streamId: "x".repeat(101) }]) {
    assert.equal((await app.call("POST", "/api/ollama/stop", body)).status, 400);
    assert.equal((await app.call("POST", "/api/ollama/generate-stream", { prompt: "D", model: "m", ...body })).status, 400);
  }
  streams.D = mkStream();
  const first = await gen("id-d", "D");
  assert.equal((await app.call("POST", "/api/ollama/generate-stream", { prompt: "D", model: "m", streamId: "id-d" })).status, 409);
  streams.D.finish();
  await first.text();
});

// --- Load Game: all or nothing ---
const GameFiles = ["gamestate.json", "plotpoints.json", "progress.json", "quests.json", "ollamasettings.json", "summary.json"];
const snapshot = () => Object.fromEntries(GameFiles.map((f) => [f, readLive(f)]));
const goodFile = { "gamestate.json": JSON.stringify(gameState()), "ollamasettings.json": '{"ollamaModel":"m"}', "progress.json": JSON.stringify(progress()), "quests.json": JSON.stringify([quest("q_saved001", { name: "saved" })]) };
const makeSave = (name, overrides = {}, omit = []) => {
  const dir = path.join(DataDir, "saved_games", name);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of GameFiles) if (!omit.includes(f)) fs.writeFileSync(path.join(dir, f), overrides[f] ?? goodFile[f] ?? "[]");
  return dir;
};

test("a load that fails part way leaves all live files unchanged", async () => {
  await app.call("POST", "/api/quests", [quest("q_live0001", { name: "live" })]);
  makeSave("good");
  const before = snapshot();
  const real = fs.promises.rename;
  let n = 0;
  fs.promises.rename = async (...a) => { if (++n === 2) throw new Error("injected"); return real(...a); }; // the second rename: staging into live/
  try {
    const r = await quiet(() => app.call("POST", "/api/loadgame", { gameName: "good" }));
    assert.equal(r.status, 500);
  } finally { fs.promises.rename = real; }
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(strayFiles(), []);
});

test("a load with an unreadable file in the save fails before touching live files", async () => {
  const dir = makeSave("dirfile", {}, ["summary.json"]);
  fs.mkdirSync(path.join(dir, "summary.json"));
  const before = snapshot();
  const r = await quiet(() => app.call("POST", "/api/loadgame", { gameName: "dirfile" }));
  assert.equal(r.status, 500);
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(strayFiles(), []);
});

test("a save with a corrupt or invalid file gives 400 and changes nothing", async () => {
  const before = snapshot();
  for (const [name, overrides] of [
    ["corrupt", { "plotpoints.json": "{bad" }],
    ["noids", { "quests.json": '[{"name":"no id"}]' }],
    ["wrongtype", { "gamestate.json": "[]" }],
  ]) {
    makeSave(name, overrides);
    const r = await app.call("POST", "/api/loadgame", { gameName: name });
    assert.equal(r.status, 400, name);
    assert.match(r.body.message, /invalid/);
    assert.deepEqual(snapshot(), before);
  }
  assert.deepEqual(strayFiles(), []);
});

test("a save that lacks a file loads, and that live file comes from the seed", async () => {
  await app.call("POST", "/api/summary", [chapter()]);
  await app.call("POST", "/api/settings", { ollamaModel: "old game" });
  makeSave("old-save", {}, ["summary.json", "ollamasettings.json"]);
  const r = await app.call("POST", "/api/loadgame", { gameName: "old-save" });
  assert.equal(r.status, 200);
  assert.equal(readLive("summary.json"), fs.readFileSync(path.join(SeedDir, "summary.json"), "utf8"));
  assert.equal(readLive("ollamasettings.json"), fs.readFileSync(path.join(SeedDir, "ollamasettings.json"), "utf8"));
  assert.deepEqual(JSON.parse(readLive("quests.json")), [quest("q_saved001", { name: "saved" })]);
  assert.deepEqual(strayFiles(), []);
});

test("a good load leaves live/ a real folder with exactly the game files", async () => {
  makeSave("again");
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "again" })).status, 200);
  assert.ok(fs.lstatSync(LiveDir).isDirectory());
  assert.deepEqual(fs.readdirSync(LiveDir).sort(), [...GameFiles].sort());
});

test("a progress write already in flight when Load Game starts cannot undo or break the load", async () => {
  makeSave("racing", { "progress.json": JSON.stringify(progress(turn("t_save0001", { text: "from the save" }))) });
  const realWrite = fs.promises.writeFile;
  let started; const startedP = new Promise((r) => { started = r; });
  let release; const gate = new Promise((r) => { release = r; });
  fs.promises.writeFile = async (p, ...rest) => {
    if (String(p).includes("progress.json") && String(p).endsWith(".tmp")) { started(); await gate; }
    return realWrite(p, ...rest);
  };
  try {
    const post = app.call("POST", "/api/progress", progress(turn("t_old00001", { text: "from the old transcript" })));
    await startedP;
    const load = app.call("POST", "/api/loadgame", { gameName: "racing" });
    await new Promise((r) => setTimeout(r, 50)); // the load must be waiting for the write, not running
    release();
    const [p, l] = await Promise.all([post, load]);
    assert.equal(p.status, 200);
    assert.equal(l.status, 200);
  } finally { fs.promises.writeFile = realWrite; }
  assert.deepEqual(JSON.parse(readLive("progress.json")), progress(turn("t_save0001", { text: "from the save" })));
  assert.deepEqual(strayFiles(), []);
});

test("lock: a failing write releases the lock, the next write goes through", async () => {
  const f = live("quests.json");
  const real = fs.promises.rename;
  fs.promises.rename = async () => { throw new Error("injected"); };
  try { await quiet(() => assert.rejects(writeFile(f, [{ id: "bad" }]))); } finally { fs.promises.rename = real; }
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("lock never released")), 2000).unref());
  await Promise.race([writeFile(f, [{ id: "good" }]), timeout]);
  assert.deepEqual(JSON.parse(readLive("quests.json")), [{ id: "good" }]);
});

test("lock: Save waits for a running lock holder before copying", async () => {
  let release;
  const held = withWriteLock(() => new Promise((r) => { release = r; }));
  fs.writeFileSync(live("quests.json"), '[{"id":"before"}]');
  let done = false;
  const saving = fetch(`${app.base}/api/fullsave`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gameName: "lock-save" }) }).then((r) => { done = true; return r; });
  await new Promise((r) => setTimeout(r, 200));
  release();
  assert.equal(done, false, "Save finished while the lock was held");
  await held;
  assert.equal((await saving).status, 200);
});

test("lock: a GET waits for a running lock holder", async () => {
  let release;
  const held = withWriteLock(() => new Promise((r) => { release = r; }));
  let done = false;
  const getting = fetch(`${app.base}/api/quests`).then((r) => { done = true; return r; });
  await new Promise((r) => setTimeout(r, 200));
  release();
  assert.equal(done, false, "GET finished while the lock was held");
  await held;
  assert.equal((await getting).status, 200);
});

test("generate-stream: a client that disconnects aborts upstream and frees the streamId; options are filtered (N1, N2)", { timeout: 5000 }, async () => {
  streams.E = mkStream();
  const ac = new AbortController();
  const r = await fetch(`${app.base}/api/ollama/generate-stream`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: "E", model: "m", streamId: "id-e", options: { num_ctx: 10, bad: 1 } }), signal: ac.signal });
  await r.body.getReader().read();
  ac.abort();
  for (let i = 0; i < 100 && !streams.E.aborted; i++) await new Promise((x) => setTimeout(x, 20));
  assert.equal(streams.E.aborted, true);
  streams.F = mkStream();
  const again = gen("id-e", "F");
  streams.F.finish();
  assert.equal((await again).status, 200, "streamId is free again");
  assert.deepEqual(lastGenerate.options, { num_ctx: 10 });
});
