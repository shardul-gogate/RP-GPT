// V2-S9: summary drafts and merges (POST /api/summary/draft, /cancel), Accept of a summary proposal, chapters through /api/changes, summary settings.
import { startApp, putLive, LiveDir, DataDir, cleanup } from "./helpers.mjs";
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { io, recoverJournal, JournalName } from "../utils/commitFiles.js";
import { mergeProposals } from "../routes/world.js";
import { validateResourceBody } from "../utils/validator.js";
import { SummaryLimits } from "../utils/constants.js";
import { SUMMARY_RULES, MERGE_RULES } from "../../src/utils/instructions.mjs";
import { buildDraftMessages, buildMergeMessages } from "../utils/summaryDraft.js";
import { pickMergeRun, checkRange } from "../utils/summaryDraft.js";
import { gameState, quest, turn, progress, chapter } from "./plotPointFixtures.mjs";

const ids = Array.from({ length: 14 }, (_, i) => `t_turn${String(i + 1).padStart(4, "0")}`);
const word = (n, w = "word") => Array.from({ length: n }, () => w).join(" ");
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, label) => { for (let i = 0; i < 300; i++) { if (fn()) return; await tick(10); } assert.fail(`timed out: ${label}`); };
const readLive = (f) => JSON.parse(fs.readFileSync(path.join(LiveDir, f), "utf8"));
const hash = (f) => crypto.createHash("md5").update(fs.readFileSync(path.join(LiveDir, f))).digest("hex");
const settings = (extra = {}) => ({ ollamaModel: "story-model", summaryModel: "sum-model", options: { num_ctx: 8192, temperature: 0.9, num_predict: 300 }, ...extra });

// ---- a fake Ollama client: each call takes the next script entry (a string, { hold }, { fail }, { never }) ----
let script = [];
let calls = [];
let streams = [];
// Calls to the fake that have not finished or been aborted, and the most there ever were at once (V2-S9 R1 S1: never two from us at once).
let active = 0;
let maxActive = 0;
const fake = {
  list: async () => ({ models: [] }),
  abort() {},
  chat: async (req) => {
    calls.push(req);
    const entry = script.shift() ?? "A short summary.";
    if (entry.fail) throw entry.fail;
    if (entry.never) await new Promise(() => {});
    let release;
    const gate = new Promise((r) => { release = r; });
    active++;
    maxActive = Math.max(maxActive, active);
    let over = false;
    const finish = () => { if (!over) { over = true; active--; } };
    const s = {
      aborted: false, release: () => release(),
      abort() { s.aborted = true; finish(); release(); },
      async *[Symbol.asyncIterator]() {
        try {
        const text = typeof entry === "string" ? entry : entry.text ?? entry.hold;
        if (typeof entry === "object" && entry.hold !== undefined) { await gate; if (s.aborted) return; }
        yield { message: { role: "assistant", content: text }, done: false };
        yield { message: { role: "assistant", content: "" }, done: true };
        } finally { finish(); }
      },
    };
    streams.push(s);
    return s;
  },
};

let deaf; let deafUrl; let requests = 0; let closedSockets = 0;
let app; let quick; let real;
before(async () => {
  deaf = http.createServer((req) => { requests++; req.resume(); });
  deaf.on("connection", (s) => { s.on("close", () => { closedSockets++; }); });
  await new Promise((r) => deaf.listen(0, "127.0.0.1", r));
  deafUrl = `http://127.0.0.1:${deaf.address().port}`;
  app = await startApp({ ollama: { client: fake } });
  quick = await startApp({ ollama: { client: fake, timeoutMs: 150 } });
  real = await startApp({ ollama: { ollamaUrl: deafUrl, timeoutMs: 30000 } });
});
after(() => { app.close(); quick.close(); real.close(); deaf.closeAllConnections(); deaf.close(); cleanup(); });

const post = (a, url, body, init = {}) => fetch(`${a.base}${url}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...init }).then(async (r) => ({ status: r.status, body: await r.json() }));
let n = 0;
const storyTurns = (count = 12) => ids.slice(0, count).map((id, i) => turn(id, { role: i % 2 ? "assistant" : "user", text: `turn ${i + 1} text` }));
// A draft request for turns from..to (1-based, inclusive) of a story of `count` turns.
const draftBody = (from, to, count = 12, extra = {}) => {
  const all = storyTurns(count);
  return { runId: `s-${++n}-${crypto.randomBytes(2).toString("hex")}`, kind: "draft", turnIds: all.map((t) => t.id), fromTurnId: ids[from - 1], toTurnId: ids[to - 1], turns: all.slice(from - 1, to).map(({ id, role, text }) => ({ id, role, text })), ...extra };
};
const draft = (body, a = app, init = {}) => post(a, "/api/summary/draft", body, init);
const merge = (extra = {}, a = app) => post(a, "/api/summary/draft", { runId: `m-${++n}-${crypto.randomBytes(2).toString("hex")}`, kind: "merge", ...extra });
const chap = (i, extra = {}) => chapter(`c_chap${String(i).padStart(4, "0")}`, { fromTurnId: ids[(i - 1) * 2], toTurnId: ids[(i - 1) * 2 + 1], text: `Chapter ${i} text.`, ...extra });
const accept = (id, body = {}) => post(app, "/api/proposals/accept", { id, turnIds: ids.slice(0, 12), ...body });
const changes = (body) => post(app, "/api/changes", body);
const files = ["summary.json", "changelog.json", "plotpoints.json", "gamestate.json", "quests.json", "progress.json", "ollamasettings.json"];
const snapshot = () => Object.fromEntries(files.map((f) => [f, hash(f)]));
const leftovers = () => fs.readdirSync(LiveDir).filter((f) => /\.(tmp|bak)$|journal/.test(f));

beforeEach(() => {
  script = []; calls = []; streams = []; active = 0; maxActive = 0; requests = 0; closedSockets = 0;
  putLive("plotpoints.json", []);
  putLive("gamestate.json", gameState());
  putLive("quests.json", [quest("q_quest001")]);
  putLive("progress.json", progress(...storyTurns()));
  putLive("ollamasettings.json", settings());
  putLive("summary.json", []);
  putLive("proposals.json", []);
  putLive("changelog.json", []);
});

// ---------------- the draft call ----------------

test("a draft becomes one pending proposal and nothing else is written; it runs on summaryModel with the turns in the prompt", async () => {
  const before = snapshot();
  const r = await draft(draftBody(1, 4));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.data.status, "ok");
  const [p] = r.body.data.proposals;
  assert.equal(p.status, "pending");
  assert.equal(p.turnId, ids[3]);
  assert.deepEqual(p.kinds, ["summary"]);
  assert.deepEqual(p.change.value, { id: p.change.target, fromTurnId: ids[0], toTurnId: ids[3], text: "A short summary.", source: "ai", edited: false });
  assert.deepEqual(readLive("proposals.json"), [p]);
  assert.equal(validateResourceBody("proposals", readLive("proposals.json")), null);
  assert.deepEqual(snapshot(), before, "no other file changed");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, "sum-model");
  assert.equal(calls[0].format, undefined, "plain text, no JSON schema");
  assert.equal(calls[0].think, false);
  assert.equal(calls[0].options.num_ctx, 8192);
  assert.equal(calls[0].messages[0].content, SUMMARY_RULES);
  assert.match(calls[0].messages[1].content, /Player: turn 1 text\nStory: turn 2 text\nPlayer: turn 3 text\nStory: turn 4 text/);
  assert.doesNotMatch(calls[0].messages[1].content, /turn 5 text/);
  assert.deepEqual(leftovers(), []);
});

test("a blank summaryModel uses the story model; the last chapter is given as background", async () => {
  putLive("ollamasettings.json", settings({ summaryModel: "  " }));
  putLive("summary.json", [chap(1)]);
  const r = await draft(draftBody(3, 5));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(calls[0].model, "story-model");
  assert.match(calls[0].messages[1].content, /Chapter 1 text\./);
});

test("hostile draft bodies get 400 and make no model call", async () => {
  const good = draftBody(1, 3);
  const bads = [
    null, [], "x", {}, { ...good, runId: "" }, { ...good, runId: "x".repeat(101) }, { ...good, kind: "other" }, { ...good, kind: undefined },
    { ...good, turnIds: "t" }, { ...good, turnIds: [5] }, { ...good, turnIds: Array(20001).fill(ids[0]) },
    { ...good, fromTurnId: "x" }, { ...good, toTurnId: 5 }, { ...good, turns: [] }, { ...good, turns: "x" }, { ...good, turns: [null] },
    { ...good, turns: [{ id: ids[0], role: "system", text: "x" }] }, { ...good, turns: [{ id: ids[0], role: "user", text: 5 }] },
    { ...good, turns: good.turns.slice(1) }, { ...good, turns: [...good.turns].reverse() }, { ...good, toTurnId: ids[3] },
    { ...good, turns: Array.from({ length: 201 }, () => good.turns[0]) },
    { ...draftBody(1, 2), turns: draftBody(1, 2).turns.map((t) => ({ ...t, text: word(800) })) },
  ];
  for (const body of bads) {
    const r = body === null || typeof body !== "object" || Array.isArray(body) ? await fetch(`${app.base}/api/summary/draft`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then(async (x) => ({ status: x.status })) : await draft(body);
    assert.equal(r.status, 400, JSON.stringify(body)?.slice(0, 80));
  }
  assert.equal(calls.length, 0);
  assert.deepEqual(readLive("proposals.json"), []);
});

test("a draft never covers the last minRecentTurns turns, and must follow the last chapter", async () => {
  // 12 turns, minRecentTurns 3: turns 10 to 12 are the floor.
  assert.equal((await draft(draftBody(7, 10))).status, 409);
  assert.equal((await draft(draftBody(7, 10))).body.code, "stale");
  putLive("ollamasettings.json", settings({ minRecentTurns: 5 }));
  assert.equal((await draft(draftBody(5, 7))).status, 409, "turn 7 is inside the last 5");
  assert.equal((await draft(draftBody(5, 7))).body.code, "stale");
  putLive("ollamasettings.json", settings());
  assert.equal((await draft(draftBody(3, 5))).status, 409, "a gap before it: no chapter covers turns 1 and 2");
  putLive("summary.json", [chap(1)]);
  assert.equal((await draft(draftBody(2, 5))).status, 409, "overlaps chapter 1");
  assert.equal((await draft(draftBody(3, 5))).status, 200);
  assert.equal(calls.length, 1, "only the valid one reached the model");
});

test("a draft reads at most about 1500 words: a range over the cap is refused, one long turn alone is allowed", async () => {
  const twoLong = draftBody(1, 2);
  twoLong.turns = twoLong.turns.map((t) => ({ ...t, text: word(SummaryLimits.draftWordsMax / 2 + 1) }));
  assert.equal((await draft(twoLong)).status, 400);
  const justFits = draftBody(1, 2);
  justFits.turns = justFits.turns.map((t) => ({ ...t, text: word(SummaryLimits.draftWordsMax / 2) }));
  assert.equal((await draft(justFits)).status, 200);
  putLive("proposals.json", []);
  const oneLong = draftBody(1, 1);
  oneLong.turns = [{ ...oneLong.turns[0], text: word(3000) }];
  assert.equal((await draft(oneLong)).status, 200);
});

test("the draft waits while a world update runs (409 world_running) and then works", async () => {
  putLive("plotpoints.json", []);
  script = [{ hold: '{"ops":[]}' }];
  const world = post(app, "/api/world/extract", { runId: "w-run-1", turnId: ids[11], playerText: "x", replyReplace: 1, replyText: "The reply." });
  await until(() => streams.length === 1, "world call");
  const r = await draft(draftBody(1, 3));
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "world_running");
  assert.equal(calls.length, 1, "the summary model was not called");
  streams[0].release();
  assert.equal((await world).body.data.status, "ok");
  assert.equal((await draft(draftBody(1, 3))).status, 200);
});

test("a world update that starts while a draft runs cancels the draft first: the world wins and Ollama never has two calls from us", async () => {
  script = [{ hold: "Draft that is never stored." }, { hold: '{"ops":[]}' }];
  const pending = draft(draftBody(1, 3));
  await until(() => streams.length === 1, "draft call");
  const world = post(app, "/api/world/extract", { runId: `w-${++n}`, turnId: ids[11], playerText: "x", replyText: "The reply." });
  await until(() => streams.length === 2, "world call");
  assert.equal(streams[0].aborted, true, "the draft call was aborted");
  assert.equal(maxActive, 1);
  assert.deepEqual((await pending).body.data, { status: "cancelled" });
  streams[1].release();
  assert.equal((await world).body.data.status, "ok");
  assert.deepEqual(readLive("proposals.json").filter((p) => p.change?.file === "summary"), [], "the cancelled draft stored nothing");
  assert.equal((await draft(draftBody(1, 3))).status, 200, "the draft can be asked for again");
});

test("a draft and a world update that arrive together: the world update runs, the draft is cancelled or refused, never two calls at once", async () => {
  script = [{ hold: '{"ops":[]}' }, { hold: '{"ops":[]}' }];
  const d = draft(draftBody(1, 3));
  const w = post(app, "/api/world/extract", { runId: `w-${++n}`, turnId: ids[11], playerText: "x", replyText: "The reply." });
  await until(() => streams.length >= 1, "a call");
  await tick(150);
  assert.equal(maxActive, 1);
  streams.forEach((x) => x.release());
  const [dr, wr] = await Promise.all([d, w]);
  assert.equal(wr.body.data.status, "ok");
  assert.ok((dr.status === 200 && dr.body.data.status === "cancelled") || (dr.status === 409 && dr.body.code === "world_running"), JSON.stringify(dr.body));
  assert.equal(maxActive, 1);
  assert.deepEqual(readLive("proposals.json").filter((p) => p.change?.file === "summary"), []);
});

test("two drafts at once: the second is refused, the first completes; a pending draft blocks the next one", async () => {
  script = [{ hold: "First summary." }];
  const first = draft(draftBody(1, 3));
  await until(() => streams.length === 1, "first call");
  const second = await draft(draftBody(1, 3));
  assert.equal(second.status, 409);
  assert.equal(second.body.code, "running");
  streams[0].release();
  assert.equal((await first).status, 200);
  const third = await draft(draftBody(4, 6));
  assert.equal(third.status, 409);
  assert.equal(third.body.code, "pending");
  assert.equal(readLive("proposals.json").length, 1);
  assert.equal(calls.length, 1);
});

test("an empty or too-long answer is retried once; two bad answers give 502 and store nothing", async () => {
  script = ["   ", "Second try."];
  const ok = await draft(draftBody(1, 3));
  assert.equal(ok.status, 200);
  assert.equal(ok.body.data.attempts, 2);
  assert.equal(calls.length, 2);
  assert.equal(ok.body.data.proposals[0].change.value.text, "Second try.");
  putLive("proposals.json", []);
  calls = [];
  script = ["x".repeat(SummaryLimits.textMax + 1), ""];
  const bad = await draft(draftBody(1, 3));
  assert.equal(bad.status, 502);
  assert.equal(bad.body.code, "invalid_output");
  assert.equal(calls.length, 2);
  assert.deepEqual(readLive("proposals.json"), []);
  assert.equal((await draft(draftBody(1, 3))).status, 200, "the failed run freed the slot");
});

test("a model error is a 502 with no credentials in the message; the story is not blocked", async () => {
  script = [{ fail: Object.assign(new Error("connect failed http://user:p@ss@host:1/api/chat"), { status_code: 500 }) }];
  const r = await draft(draftBody(1, 3));
  assert.equal(r.status, 502);
  assert.doesNotMatch(JSON.stringify(r.body), /p@ss/);
  assert.deepEqual(readLive("proposals.json"), []);
  script = [{ fail: Object.assign(new Error("model not found"), { status_code: 404 }) }];
  const missing = await draft(draftBody(1, 3));
  assert.equal(missing.body.code, "model_missing");
});

test("the draft call times out (injected timeout), says so, and stores nothing", async () => {
  script = [{ never: true }];
  const r = await draft(draftBody(1, 3), quick);
  assert.equal(r.status, 502);
  assert.equal(r.body.code, "timeout");
  assert.match(r.body.message, /0\.2 seconds|0\.1 seconds|0\.15 seconds/);
  assert.deepEqual(readLive("proposals.json"), []);
});

test("cancel stops the call, stores nothing, and touches only that run", async () => {
  script = [{ hold: "Late." }];
  const body = draftBody(1, 3);
  const pending = draft(body);
  await until(() => streams.length === 1, "call");
  assert.equal((await post(app, "/api/summary/cancel", { runId: "other-run" })).body.data.cancelled, 0);
  assert.equal(streams[0].aborted, false);
  assert.equal((await post(app, "/api/summary/cancel", { runId: body.runId })).body.data.cancelled, 1);
  const r = await pending;
  assert.equal(r.body.data.status, "cancelled");
  assert.equal(streams[0].aborted, true);
  assert.deepEqual(readLive("proposals.json"), []);
  for (const bad of [{}, { runId: 5 }, { runId: "" }]) assert.equal((await post(app, "/api/summary/cancel", bad)).status, 400);
});

test("cancel before Ollama's first byte closes the socket to Ollama; a client that leaves does too", async () => {
  const body = draftBody(1, 3);
  const pending = draft(body, real);
  await until(() => requests === 1, "request reached Ollama");
  await post(real, "/api/summary/cancel", { runId: body.runId });
  assert.equal((await pending).body.data.status, "cancelled");
  await until(() => closedSockets === 1, "socket closed after cancel");
  const ac = new AbortController();
  const gone = draft(draftBody(1, 3), real, { signal: ac.signal }).catch(() => "aborted");
  await until(() => requests === 2, "second request");
  ac.abort();
  assert.equal(await gone, "aborted");
  await until(() => closedSockets === 2, "socket closed after the client left");
});

test("Load Game cancels a running draft, and an answer that still arrives is dropped", async () => {
  assert.equal((await post(app, "/api/fullsave", { gameName: "s9-clean" })).status, 200);
  script = [{ hold: "Too late.", text: "Too late." }];
  const pending = draft(draftBody(1, 3));
  await until(() => streams.length === 1, "call");
  assert.equal((await post(app, "/api/loadgame", { gameName: "s9-clean" })).status, 200);
  streams[0].release();
  assert.equal((await pending).body.data.status, "cancelled");
  assert.deepEqual(readLive("proposals.json"), []);
});

test("chapters that change during the call make the draft stale: nothing is stored", async () => {
  script = [{ hold: "Slow summary." }];
  const pending = draft(draftBody(1, 3));
  await until(() => streams.length === 1, "call");
  putLive("summary.json", [chap(1, { fromTurnId: ids[0], toTurnId: ids[1] })]); // an owner action covered turns 1 and 2 meanwhile
  streams[0].release();
  const r = await pending;
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "stale");
  assert.deepEqual(readLive("proposals.json"), []);
});

test("a new draft replaces an old declined or out-of-date summary proposal and keeps the other proposals", async () => {
  const other = { id: "pr_other001", turnId: ids[11], createdAt: "2026-12-17T10:00:00.000Z", groupId: "", change: { file: "gamestate", op: "set", target: "gamestate", value: { day: "Monday" } }, baseRev: null, status: "pending", kinds: ["time"], delta: { kind: "time", to: { day: "Monday" }, from: { day: "" } } };
  const old = (await draft(draftBody(1, 3))).body.data.proposals[0];
  putLive("proposals.json", [other, { ...old, status: "declined", decidedAt: "2026-12-17T10:00:00.000Z" }]);
  const r = await draft(draftBody(1, 3));
  assert.equal(r.status, 200);
  const list = readLive("proposals.json");
  assert.deepEqual(list.map((p) => p.id), [other.id, r.body.data.proposals[0].id]);
});

test("a world extraction neither replaces nor forgets summary proposals", () => {
  const sum = (status, turnId) => ({ id: `pr_${status}${turnId.slice(-3)}`.slice(0, 11), turnId, createdAt: "2026-12-17T10:00:00.000Z", groupId: "", change: { file: "summary", op: "create", target: "c_a", value: {} }, baseRev: null, status, kinds: ["summary"] });
  const existing = [sum("declined", ids[0]), sum("pending", ids[11])];
  const { next } = mergeProposals(existing, [], ids[11], ids, true);
  assert.deepEqual(next.map((p) => p.id), existing.map((p) => p.id));
});

// ---------------- merge ----------------

const sixChapters = (words) => [1, 2, 3, 4, 5, 6].map((i) => chap(i, { text: word(words, `w${i}`) }));

test("a merge covers the oldest run, leaves the newest 2 apart and reads at most about 2000 words", async () => {
  putLive("ollamasettings.json", settings());
  putLive("summary.json", sixChapters(900).map((c, i) => (i === 1 ? { ...c, edited: true } : c)));
  const r = await merge();
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const list = r.body.data.proposals;
  assert.equal(list.length, 2, "900 + 900 words fit, a third would not");
  assert.equal(new Set(list.map((p) => p.groupId)).size, 1);
  assert.ok(list[0].groupId);
  assert.deepEqual(list.map((p) => p.change.op), ["update", "delete"]);
  assert.equal(list[0].change.target, "c_chap0001");
  assert.equal(list[1].change.target, "c_chap0002");
  assert.deepEqual([list[0].change.value.fromTurnId, list[0].change.value.toTurnId], [ids[0], ids[3]]);
  assert.equal(list[0].change.value.source, "merge");
  assert.equal(list[0].change.baseRev, 1);
  assert.deepEqual(list.map((p) => p.turnId), [ids[3], ids[3]]);
  const prompt = calls[0].messages[1].content;
  assert.match(prompt, /Chapter 2 \(edited by the owner\)/);
  assert.equal(calls[0].messages[0].content, MERGE_RULES);
  assert.doesNotMatch(prompt, /w3/);
  assert.equal(calls[0].model, "sum-model");
  assert.equal(validateResourceBody("proposals", readLive("proposals.json")), null);
  assert.deepEqual(readLive("summary.json"), sixChapters(900).map((c, i) => (i === 1 ? { ...c, edited: true } : c)), "the chapters are untouched");
});

test("pickMergeRun: newest 2 stay apart, the run is contiguous from the oldest, 2000 words is the cap, at least 2 chapters", () => {
  const c = (i, w) => chap(i, { text: word(w) });
  assert.equal(pickMergeRun([c(1, 5), c(2, 5), c(3, 5)]), null, "3 chapters: only 1 is old enough");
  assert.deepEqual(pickMergeRun([c(1, 5), c(2, 5), c(3, 5), c(4, 5)]).map((x) => x.id), ["c_chap0001", "c_chap0002"]);
  assert.deepEqual(pickMergeRun([1, 2, 3, 4, 5, 6, 7].map((i) => c(i, 10))).map((x) => x.id), ["c_chap0001", "c_chap0002", "c_chap0003", "c_chap0004", "c_chap0005"]);
  assert.equal(pickMergeRun([c(1, 1500), c(2, 600), c(3, 5), c(4, 5)]), null, "the first two together are over 2000 words");
  assert.equal(pickMergeRun([c(1, 1000), c(2, 1000), c(3, 5), c(4, 5)]).length, 2, "exactly 2000 words fit");
  assert.equal(pickMergeRun([c(1, 1000), c(2, 1001), c(3, 5), c(4, 5)]), null);
});

test("a merge's delete changes carry each chapter's own rev, and two merges get different group ids", async () => {
  putLive("summary.json", sixChapters(10).map((c, i) => ({ ...c, rev: i + 3 })));
  const first = await merge();
  assert.equal(first.status, 200, JSON.stringify(first.body));
  const list = first.body.data.proposals;
  assert.deepEqual(list.map((p) => p.change.baseRev), [3, 4, 5, 6]);
  assert.deepEqual(list.map((p) => p.baseRev), [3, 4, 5, 6]);
  putLive("proposals.json", []);
  const second = await merge();
  assert.equal(second.status, 200);
  assert.notEqual(second.body.data.proposals[0].groupId, list[0].groupId);
  assert.match(list[0].groupId, /^g_[a-z0-9]{8,}$/);
});

test("a merge answer longer than the chapters it replaces is retried once, then refused; a shorter one is kept", async () => {
  putLive("summary.json", sixChapters(10));
  const input = sixChapters(10).slice(0, 4).reduce((n, c) => n + c.text.trim().length, 0);
  script = ["x".repeat(input + 1), "x".repeat(input + 5)];
  const bad = await merge();
  assert.equal(bad.status, 502);
  assert.equal(bad.body.code, "invalid_output");
  assert.match(bad.body.message, /merged text was longer than the chapters/);
  assert.equal(calls.length, 2);
  assert.deepEqual(readLive("proposals.json"), []);
  calls = [];
  script = ["x".repeat(input + 1), "x".repeat(input)];
  const ok = await merge();
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.data.attempts, 2);
  assert.equal(ok.body.data.proposals[0].change.value.text.length, input);
});

test("a draft is not longer-checked against its input (only a merge must shrink)", async () => {
  script = ["a much longer draft than its one short turn ".repeat(3)];
  assert.equal((await draft(draftBody(1, 1))).status, 200);
});

test("a summary proposal that appears during the call blocks the result (the check after the call)", async () => {
  assert.equal((await draft(draftBody(1, 3))).status, 200);
  const saved = readLive("proposals.json");
  putLive("proposals.json", []);
  script = [{ hold: "Second summary." }];
  const pending = draft(draftBody(1, 3));
  await until(() => streams.length === 2, "the second call (the first draft made stream 1)");
  putLive("proposals.json", saved);
  streams[1].release();
  const r = await pending;
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "pending");
  assert.deepEqual(readLive("proposals.json"), saved);
});

test("a merge with nothing to merge is 409, and a pending summary blocks it", async () => {
  putLive("summary.json", [chap(1), chap(2), chap(3)]);
  const r = await merge();
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "nothing_to_merge");
  assert.equal(calls.length, 0);
  putLive("summary.json", sixChapters(10));
  assert.equal((await merge()).status, 200);
  assert.equal((await merge()).body.code, "pending");
});

test("a merge whose chapters change during the call is stale", async () => {
  putLive("summary.json", sixChapters(10));
  script = [{ hold: "Merged text." }];
  const pending = merge();
  await until(() => streams.length === 1, "call");
  putLive("summary.json", sixChapters(10).map((c) => (c.id === "c_chap0002" ? { ...c, rev: 2, text: "owner edit" } : c)));
  streams[0].release();
  const r = await pending;
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "stale");
  assert.deepEqual(readLive("proposals.json"), []);
});

// ---------------- Accept ----------------

test("Accept writes the chapter and a log entry in one batch and removes the proposal", async () => {
  const p = (await draft(draftBody(1, 4))).body.data.proposals[0];
  const r = await accept(p.id);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const [c] = readLive("summary.json");
  assert.deepEqual([c.fromTurnId, c.toTurnId, c.text, c.source, c.edited, c.rev], [ids[0], ids[3], "A short summary.", "ai", false, 1]);
  assert.match(c.updatedAt, /^\d{4}-\d\d-\d\dT/);
  const log = readLive("changelog.json");
  assert.equal(log.length, 1);
  assert.deepEqual([log[0].file, log[0].op, log[0].source, log[0].turnId, log[0].target, log[0].status], ["summary", "create", "ai", ids[3], c.id, "applied"]);
  assert.deepEqual(readLive("proposals.json"), []);
  assert.deepEqual(leftovers(), []);
  assert.equal((await accept(p.id)).status, 404, "a repeat Accept finds nothing");
  assert.equal(readLive("summary.json").length, 1);
});

test("Accept takes the owner's edit of the draft: the text is saved and the chapter is marked edited", async () => {
  const p = (await draft(draftBody(1, 4))).body.data.proposals[0];
  assert.equal((await accept(p.id, { text: "   The owner's own words.  " })).status, 200);
  const [c] = readLive("summary.json");
  assert.equal(c.text, "The owner's own words.");
  assert.equal(c.edited, true);
  assert.equal(c.source, "ai");
  // the same text as proposed is not an edit
  const q = (await draft(draftBody(5, 7))).body.data.proposals[0];
  assert.equal((await accept(q.id, { text: "A short summary." })).status, 200);
  assert.equal(readLive("summary.json")[1].edited, false);
});

test("Accept refuses bad text and bad turn ids with 400 and keeps the proposal", async () => {
  const p = (await draft(draftBody(1, 4))).body.data.proposals[0];
  for (const bad of [{ text: "" }, { text: "  " }, { text: 5 }, { text: "x".repeat(SummaryLimits.textMax + 1) }, { turnIds: "x" }, { turnIds: [5] }, { turnIds: Array(20001).fill(ids[0]) }]) {
    assert.equal((await accept(p.id, bad)).status, 400, JSON.stringify(bad).slice(0, 60));
  }
  const noTurns = await post(app, "/api/proposals/accept", { id: p.id });
  assert.equal(noTurns.status, 400);
  assert.equal(noTurns.body.code, "turn_ids");
  assert.equal(readLive("proposals.json").length, 1);
  assert.deepEqual(readLive("summary.json"), []);
});

test("Accept is stale when the draft no longer fits the story: it would cover the last turns, or turns are gone", async () => {
  const p = (await draft(draftBody(1, 4))).body.data.proposals[0];
  const r = await accept(p.id, { turnIds: ids.slice(0, 6) }); // the story shrank: turn 4 is now inside the last 3
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "stale");
  assert.deepEqual(readLive("proposals.json").map((x) => x.status), ["stale"]);
  assert.deepEqual(readLive("summary.json"), []);
  assert.deepEqual(readLive("changelog.json"), []);
  const q = (await draft(draftBody(1, 4))).body.data.proposals[0];
  assert.equal((await accept(q.id, { turnIds: ids.slice(2, 12) })).status, 409, "turn 1 is gone");
});

test("a declined draft writes nothing and stays as the pause marker; the owner can still ask for a new one", async () => {
  const p = (await draft(draftBody(1, 4))).body.data.proposals[0];
  const before = snapshot();
  const d = await post(app, "/api/proposals/status", { ids: [p.id], status: "declined" });
  assert.equal(d.status, 200);
  const [kept] = readLive("proposals.json");
  assert.equal(kept.status, "declined");
  assert.ok(kept.decidedAt);
  const after = snapshot();
  for (const f of files.filter((f) => f !== "proposals.json")) assert.equal(after[f], before[f]);
  assert.equal((await draft(draftBody(1, 4))).status, 200, "Summarize now still works after a decline");
});

test("a merge Accept applies as one group; undo restores the original chapters in their places", async () => {
  const original = sixChapters(20);
  putLive("summary.json", original);
  const list = (await merge()).body.data.proposals;
  assert.equal(list.length, 4, "6 chapters, newest 2 stay: the first 4 merge");
  const r = await accept(list[0].id, { text: "One merged chapter." });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const merged = readLive("summary.json");
  assert.deepEqual(merged.map((c) => c.id), ["c_chap0001", "c_chap0005", "c_chap0006"]);
  assert.deepEqual([merged[0].text, merged[0].source, merged[0].edited, merged[0].rev, merged[0].fromTurnId, merged[0].toTurnId], ["One merged chapter.", "merge", true, 2, ids[0], ids[7]]);
  assert.deepEqual(merged.slice(1), original.slice(4), "the newest 2 are untouched");
  const log = readLive("changelog.json");
  assert.equal(log.length, 4);
  assert.equal(new Set(log.map((e) => e.groupId)).size, 1);
  assert.deepEqual(log.map((e) => e.op), ["update", "delete", "delete", "delete"]);
  assert.deepEqual(readLive("proposals.json"), []);
  // undo of one member undoes the whole group
  const u = await post(app, "/api/changes/undo", { entryId: log[3].id });
  assert.equal(u.status, 200, JSON.stringify(u.body));
  const back = readLive("summary.json");
  assert.deepEqual(back.map((c) => c.id), original.map((c) => c.id), "same order");
  assert.deepEqual(back.map((c) => c.text), original.map((c) => c.text));
  assert.deepEqual(back.map((c) => [c.fromTurnId, c.toTurnId, c.source]), original.map((c) => [c.fromTurnId, c.toTurnId, c.source]));
});

test("a merge Accept is stale when the owner edited one of its chapters since; nothing is written", async () => {
  putLive("summary.json", sixChapters(20));
  const list = (await merge()).body.data.proposals;
  const edit = readLive("summary.json")[2];
  assert.equal((await changes({ changes: [{ file: "summary", op: "update", target: edit.id, baseRev: edit.rev, value: { ...edit, text: "Owner edit.", edited: true } }] })).status, 200);
  const before = snapshot();
  const r = await accept(list[0].id);
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "stale");
  assert.equal(readLive("proposals.json").every((p) => p.status === "stale"), true);
  const after = snapshot();
  assert.equal(after["summary.json"], before["summary.json"]);
  assert.equal(after["changelog.json"], before["changelog.json"]);
});

// ---------------- crash safety ----------------

test("a rename that fails mid-Accept puts every file back; the same Accept works afterwards", async () => {
  const p = (await draft(draftBody(1, 4))).body.data.proposals[0];
  const before = snapshot();
  const proposalsBefore = hash("proposals.json");
  const real = io.rename;
  io.rename = (from, to) => (path.basename(to) === "proposals.json" ? Promise.reject(new Error("disk full")) : real(from, to));
  const quiet = console.error; console.error = () => {};
  try { assert.equal((await accept(p.id)).status, 500); } finally { io.rename = real; console.error = quiet; }
  assert.deepEqual(snapshot(), before);
  assert.equal(hash("proposals.json"), proposalsBefore);
  assert.deepEqual(leftovers(), []);
  assert.equal((await accept(p.id)).status, 200);
  assert.equal(readLive("summary.json").length, 1);
  assert.deepEqual(readLive("proposals.json"), []);
});

test("a crash after the journal was written is finished at startup: the chapter, the log and the proposals agree", async () => {
  const p = (await draft(draftBody(1, 4))).body.data.proposals[0];
  const id = "0123456789ab";
  const chapterNow = { ...p.change.value, rev: 1, updatedAt: "2026-12-17T10:00:00.000Z" };
  const entry = { id: "c_crash001", turnId: p.turnId, groupId: "", at: "2026-12-17T10:00:00.000Z", source: "ai", file: "summary", target: chapterNow.id, op: "create", before: null, after: chapterNow, status: "applied" };
  fs.writeFileSync(path.join(LiveDir, `summary.json.${id}.tmp`), JSON.stringify([chapterNow]));
  fs.writeFileSync(path.join(LiveDir, `changelog.json.${id}.tmp`), JSON.stringify([entry]));
  fs.writeFileSync(path.join(LiveDir, `proposals.json.${id}.tmp`), "[]");
  fs.writeFileSync(path.join(LiveDir, JournalName), JSON.stringify({ id, files: ["summary.json", "changelog.json", "proposals.json"] }));
  assert.deepEqual(await recoverJournal(LiveDir), { finished: true });
  assert.deepEqual(readLive("summary.json"), [chapterNow]);
  assert.equal(readLive("changelog.json")[0].target, chapterNow.id);
  assert.deepEqual(readLive("proposals.json"), []);
  assert.deepEqual(leftovers(), []);
  // a crash before the journal was complete changes nothing
  const q = (await draft(draftBody(5, 7))).body.data.proposals[0];
  fs.writeFileSync(path.join(LiveDir, `summary.json.${id}.tmp`), "[]");
  await recoverJournal(LiveDir);
  assert.equal(readLive("summary.json").length, 1);
  assert.equal(readLive("proposals.json")[0].id, q.id);
});

// ---------------- chapters through /api/changes ----------------

const addChapter = async (extra = {}) => {
  const value = { id: "c_edit0001", fromTurnId: ids[0], toTurnId: ids[3], text: "Original text.", source: "user", edited: false, ...extra };
  const r = await changes({ changes: [{ file: "summary", op: "create", value }] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return readLive("summary.json").find((c) => c.id === value.id);
};

test("a chapter is created, edited and the edit undone through the change log", async () => {
  const c = await addChapter();
  assert.equal(c.rev, 1);
  assert.match(c.updatedAt, /^\d{4}/);
  await tick(5);
  const e = await changes({ turnId: undefined, changes: [{ file: "summary", op: "update", target: c.id, baseRev: 1, value: { ...c, text: "Edited text.", edited: true } }] });
  assert.equal(e.status, 200, JSON.stringify(e.body));
  const edited = readLive("summary.json")[0];
  assert.deepEqual([edited.text, edited.edited, edited.rev], ["Edited text.", true, 2]);
  assert.ok(Date.parse(edited.updatedAt) > Date.parse(c.updatedAt), "a text edit moves updatedAt");
  const entry = readLive("changelog.json").at(-1);
  assert.deepEqual([entry.file, entry.op, entry.before.text, entry.after.text], ["summary", "update", "Original text.", "Edited text."]);
  assert.equal((await post(app, "/api/changes/undo", { entryId: entry.id })).status, 200);
  const undone = readLive("summary.json")[0];
  assert.deepEqual([undone.text, undone.edited, undone.updatedAt], ["Original text.", false, c.updatedAt]);
  assert.equal(undone.rev, 3);
});

test("moving a chapter's end back keeps its updatedAt (the 'edited after summary' mark stays true to the text); undo restores the end", async () => {
  const c = await addChapter();
  const r = await changes({ turnId: ids[3], changes: [{ file: "summary", op: "update", target: c.id, baseRev: 1, value: { ...c, toTurnId: ids[2] } }] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const moved = readLive("summary.json")[0];
  assert.equal(moved.toTurnId, ids[2]);
  assert.equal(moved.updatedAt, c.updatedAt);
  assert.equal(moved.text, c.text);
  const entry = readLive("changelog.json").at(-1);
  assert.equal((await post(app, "/api/changes/undo", { entryId: entry.id })).status, 200);
  assert.equal(readLive("summary.json")[0].toTurnId, ids[3]);
});

test("a chapter change is checked: stale revision 409, source locked (except to merge), bad shapes 400, undo of a create removes it", async () => {
  const c = await addChapter();
  const stale = await changes({ changes: [{ file: "summary", op: "update", target: c.id, baseRev: 5, value: { ...c, text: "x" } }] });
  assert.equal(stale.status, 409);
  assert.equal((await changes({ changes: [{ file: "summary", op: "update", target: c.id, baseRev: 1, value: { ...c, source: "ai" } }] })).status, 400);
  assert.equal((await changes({ changes: [{ file: "summary", op: "update", target: c.id, baseRev: 1, value: { ...c, source: "merge" } }] })).status, 200);
  for (const value of [{ ...c, text: "" }, { ...c, text: "x".repeat(8001) }, { ...c, edited: "yes" }, { ...c, fromTurnId: "x" }]) {
    assert.equal((await changes({ changes: [{ file: "summary", op: "update", target: c.id, baseRev: 2, value }] })).status, 400);
  }
  assert.equal((await changes({ changes: [{ file: "summary", op: "create", value: { id: c.id, fromTurnId: ids[4], toTurnId: ids[5], text: "dup", source: "user", edited: false } }] })).status, 400, "duplicate id");
  const first = readLive("changelog.json")[0];
  assert.equal(first.op, "create");
  const rest = readLive("changelog.json").slice(1).map((e) => e.id).reverse();
  for (const id of rest) await post(app, "/api/changes/undo", { entryId: id });
  assert.equal((await post(app, "/api/changes/undo", { entryId: first.id })).status, 200);
  assert.deepEqual(readLive("summary.json"), []);
});

test("a second chapter that starts or ends on the same turn as another is refused (400); other chapters are fine", async () => {
  const c = await addChapter();
  const make = (id, from, to) => ({ file: "summary", op: "create", value: { id, fromTurnId: ids[from], toTurnId: ids[to], text: "x", source: "user", edited: false } });
  const sameFrom = await changes({ changes: [make("c_edit0002", 0, 5)] });
  assert.equal(sameFrom.status, 400);
  assert.match(sameFrom.body.message, /same fromTurnId/);
  assert.match(sameFrom.body.message, /Deleting one of the two chapters repairs it/);
  const sameTo = await changes({ changes: [make("c_edit0002", 2, 3)] });
  assert.equal(sameTo.status, 400);
  assert.match(sameTo.body.message, /same toTurnId/);
  assert.equal((await changes({ changes: [make("c_edit0002", 4, 5)] })).status, 200);
  // an update that moves a chapter's end onto another chapter's end
  const second = readLive("summary.json").find((x) => x.id === "c_edit0002");
  const clash = await changes({ changes: [{ file: "summary", op: "update", target: second.id, baseRev: second.rev, value: { ...second, toTurnId: c.toTurnId } }] });
  assert.equal(clash.status, 400);
  assert.deepEqual(readLive("summary.json").map((x) => x.id), ["c_edit0001", "c_edit0002"]);
});

test("a deleted chapter returns to its place on undo; a delete records its place in the log", async () => {
  putLive("summary.json", [chap(1), chap(2), chap(3)]);
  const r = await changes({ changes: [{ file: "summary", op: "delete", target: "c_chap0002", baseRev: 1 }] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(readLive("summary.json").map((c) => c.id), ["c_chap0001", "c_chap0003"]);
  const entry = readLive("changelog.json")[0];
  assert.equal(entry.index, 1);
  assert.equal(validateResourceBody("changelog", readLive("changelog.json")), null);
  assert.equal((await post(app, "/api/changes/undo", { entryId: entry.id })).status, 200);
  assert.deepEqual(readLive("summary.json").map((c) => c.id), ["c_chap0001", "c_chap0002", "c_chap0003"]);
  assert.equal(readLive("summary.json")[1].rev, 2);
});

// ---------------- settings and ranges ----------------

test("recentShare and summaryShare are validated; absent is fine", () => {
  const ok = (extra) => validateResourceBody("settings", { ollamaModel: "m", ...extra });
  assert.equal(ok({}), null);
  assert.equal(ok({ recentShare: 0.6, summaryShare: 0.2 }), null);
  assert.equal(ok({ recentShare: SummaryLimits.recentShareMin, summaryShare: SummaryLimits.summaryShareMax }), null);
  for (const bad of [{ recentShare: 0.1 }, { recentShare: 0.95 }, { recentShare: "0.6" }, { recentShare: null }, { recentShare: NaN }, { summaryShare: 0.01 }, { summaryShare: 0.6 }, { summaryShare: [] }]) {
    assert.match(ok(bad) ?? "VALID", /Share/, JSON.stringify(bad));
  }
});

test("the seed settings carry the shares, and the seed summary is an empty list", () => {
  const seed = JSON.parse(fs.readFileSync(new URL("../data/seed/ollamasettings.json", import.meta.url), "utf8"));
  assert.deepEqual([seed.recentShare, seed.summaryShare], [SummaryLimits.defaultRecentShare, SummaryLimits.defaultSummaryShare]);
  assert.equal(validateResourceBody("settings", seed), null);
  assert.deepEqual(JSON.parse(fs.readFileSync(new URL("../data/seed/summary.json", import.meta.url), "utf8")), []);
});

test("frontend and backend SummaryLimits match", () => {
  const src = fs.readFileSync(new URL("../../src/utils/constants.js", import.meta.url), "utf8");
  const m = src.match(/export const SummaryLimits = (\{[\s\S]*?\});/);
  assert.ok(m, "SummaryLimits not found in src/utils/constants.js");
  assert.deepEqual(JSON.parse(m[1]), SummaryLimits);
});

test("checkRange: unknown turn, wrong order, last turns, gap", () => {
  const base = { turnIds: ids.slice(0, 12), chapters: [], minRecent: 3 };
  assert.equal(checkRange({ ...base, fromTurnId: ids[0], toTurnId: ids[8] }), null);
  assert.equal(checkRange({ ...base, fromTurnId: ids[0], toTurnId: ids[9] }).code, "recent");
  assert.equal(checkRange({ ...base, fromTurnId: ids[3], toTurnId: ids[1] }).code, "order");
  assert.equal(checkRange({ ...base, fromTurnId: ids[0], toTurnId: "t_nothere1" }).code, "unknown_turn");
  assert.equal(checkRange({ ...base, fromTurnId: ids[1], toTurnId: ids[2] }).code, "gap");
  assert.equal(checkRange({ ...base, chapters: [chap(1)], fromTurnId: ids[2], toTurnId: ids[3] }), null);
  assert.equal(checkRange({ ...base, chapters: [{ ...chap(1), toTurnId: "t_gone0001" }], fromTurnId: ids[0], toTurnId: ids[1] }), null, "a chapter whose end is gone is skipped");
});

// ---------------- the one-off conversion ----------------

test("convert-summary-chapters: adds source, edited and rev, keeps the rest, is idempotent, refuses old chapters and links", async () => {
  const { spawnSync } = await import("node:child_process");
  const os = await import("node:os");
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-s9-"));
  const put = (dir, name, v) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), typeof v === "string" ? v : JSON.stringify(v, null, 2)); };
  const oldChapter = { id: "c_old00001", fromTurnId: ids[0], toTurnId: ids[1], text: "Old.", updatedAt: "2026-12-16T10:00:00.000Z" };
  put(path.join(d, "live"), "summary.json", [oldChapter]);
  put(path.join(d, "live"), "quests.json", [{ keep: "me" }]);
  put(path.join(d, "saved_games", "a"), "summary.json", [oldChapter, { ...oldChapter, id: "c_old00002", source: "ai" }]);
  put(path.join(d, "saved_games", "none"), "quests.json", []);
  put(path.join(d, "saved_games", "bad"), "summary.json", [{ text: "x", lastIndex: 1 }]);
  const run = () => spawnSync(process.execPath, [path.join(root, "exec/convert-summary-chapters.mjs"), d], { encoding: "utf8" });
  const first = run();
  assert.equal(first.status, 1, "the old-format save fails the run");
  assert.match(first.stderr, /convert-turns-chapters/);
  const live = JSON.parse(fs.readFileSync(path.join(d, "live", "summary.json"), "utf8"));
  assert.deepEqual(live, [{ ...oldChapter, source: "user", edited: false, rev: 1 }]);
  assert.equal(validateResourceBody("summary", live), null);
  const a = JSON.parse(fs.readFileSync(path.join(d, "saved_games", "a", "summary.json"), "utf8"));
  assert.deepEqual(a.map((c) => [c.source, c.edited, c.rev]), [["user", false, 1], ["ai", false, 1]]);
  assert.equal(fs.existsSync(path.join(d, "saved_games", "none", "summary.json")), false);
  assert.equal(fs.readFileSync(path.join(d, "live", "quests.json"), "utf8"), JSON.stringify([{ keep: "me" }], null, 2));
  fs.rmSync(path.join(d, "saved_games", "bad"), { recursive: true });
  const snap = () => fs.readFileSync(path.join(d, "live", "summary.json"), "utf8");
  const before = snap();
  const again = run();
  assert.equal(again.status, 0, again.stderr);
  assert.match(again.stdout, /already converted/);
  assert.equal(snap(), before);
  // a symlinked summary.json is never written through
  const outside = path.join(d, "outside.json");
  fs.writeFileSync(outside, JSON.stringify([oldChapter]));
  fs.mkdirSync(path.join(d, "saved_games", "linked"));
  fs.symlinkSync(outside, path.join(d, "saved_games", "linked", "summary.json"));
  const linked = run();
  assert.equal(linked.status, 1);
  assert.match(linked.stderr, /symlink/);
  assert.deepEqual(JSON.parse(fs.readFileSync(outside, "utf8")), [oldChapter]);
  // a symlinked save folder is reported (not silently skipped) and never written through
  fs.rmSync(path.join(d, "saved_games", "linked"), { recursive: true });
  const target = path.join(d, "elsewhere");
  put(target, "summary.json", [oldChapter]);
  fs.symlinkSync(target, path.join(d, "saved_games", "folderlink"));
  const folder = run();
  assert.equal(folder.status, 1);
  assert.match(folder.stderr, /folderlink: NOT converted: the folder is missing or a symlink/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(target, "summary.json"), "utf8")), [oldChapter]);
});

test("the draft and merge messages use the fixed rules as the system message, with no settings text", () => {
  const d = buildDraftMessages([], [{ role: "user", text: "hi" }]);
  assert.deepEqual(d[0], { role: "system", content: SUMMARY_RULES });
  const m = buildMergeMessages([{ text: "a" }, { text: "b", edited: true }]);
  assert.deepEqual(m[0], { role: "system", content: MERGE_RULES });
  assert.match(m[1].content, /Chapter 2 \(edited by the owner\)/);
  for (const t of [SUMMARY_RULES, MERGE_RULES]) assert.doesNotMatch(t, /\b(never|don't|do not|avoid|must not)\b/i);
});

// V2-S16 review r1 S3: the summary rule names the labels the draft prompt uses.
test("SUMMARY_RULES names the 'Player:' and 'Story:' labels and the section the draft message uses", async () => {
  const { buildDraftMessages } = await import("../utils/summaryDraft.js");
  const { SUMMARY_RULES } = await import("../../src/utils/instructions.mjs");
  const [, user] = buildDraftMessages([{ text: "Before." }], [{ role: "user", text: "go" }, { role: "assistant", text: "ok" }]);
  for (const label of ["Player:", "Story:", "The story so far"]) {
    assert.ok(user.content.includes(label), label);
    assert.ok(SUMMARY_RULES.includes(`'${label}'`) || SUMMARY_RULES.includes(label), label);
  }
});
