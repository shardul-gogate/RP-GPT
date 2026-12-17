// V2-S7: the scoring kit (node/scripts/score-model.mjs) against stub clients and a fake Ollama server; exit codes; nothing written.
import { tmpDataDir, DataDir, cleanup } from "./helpers.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runScore, formatReport, scoreSample, Kinds, proposedUnits } from "../scripts/score-model.mjs";
import { samples } from "../scripts/score-samples.mjs";
import { buildProposals } from "../utils/worldProposals.js";
import { ExtractionError } from "../utils/worldExtract.js";

after(cleanup);
const initialData = fs.readdirSync(DataDir); // taken before any command runs
const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, "../scripts/score-model.mjs");

// A stub Ollama client: answer(req) returns the text of the model's answer for that request.
const stubClient = (answer) => ({
  chat: async (req) => {
    const text = await answer(req);
    return { abort() {}, async *[Symbol.asyncIterator]() { yield { message: { content: text }, done: true }; } };
  },
});
const sampleOf = (req) => samples.find((s) => req.messages[1].content.includes(s.replyText));
const reference = (req) => JSON.stringify(sampleOf(req).reference);

test("there are about ten samples, each with a state, turn text and expected changes; the kit stores no model name", () => {
  assert.equal(samples.length, 10);
  for (const s of samples) {
    assert.ok(s.name && s.playerText && s.replyText && Array.isArray(s.expected) && Array.isArray(s.reference.ops), s.name);
    assert.ok(s.state.plotpoints.length && s.state.gamestate && s.state.quests, s.name);
  }
  assert.ok(samples.some((s) => s.expected.length === 0), "a sample where nothing changes");
  for (const k of Kinds) assert.ok(samples.some((s) => s.expected.some((e) => e.kind === k)), `a sample for ${k}`);
  const source = fs.readFileSync(script, "utf8") + fs.readFileSync(path.join(here, "../scripts/score-samples.mjs"), "utf8");
  assert.doesNotMatch(source, /(?<![A-Za-z])(llama|mistral|qwen|gemma|deepseek)/i);
});

test("the reference answers pass the real validator with nothing dropped, and score 100% in every kind", async () => {
  let n = 0;
  for (const s of samples) {
    const built = buildProposals(s.state, s.reference, { turnId: "t_check001", now: new Date(0).toISOString(), newId: (p) => p + String(++n).padStart(8, "0") });
    assert.equal(built.droppedTotal, 0, s.name);
  }
  const r = await runScore({ client: stubClient(reference), model: "m1" });
  assert.equal(r.samples, 10);
  assert.equal(r.validFirstTry, 10);
  assert.equal(r.failedAfterRetry, 0);
  assert.equal(r.droppedTotal, 0);
  for (const k of Kinds) { assert.equal(r.kinds[k].f1, 1, k); assert.ok(r.kinds[k].expected > 0, k); }
  assert.equal(r.total.f1, 1);
  assert.equal(r.total.precision, 1);
  assert.equal(r.total.recall, 1);
  assert.equal(r.model, "m1");
});

test("a model that answers {ops: []} always has recall 0 and no false changes; n/a where nothing was proposed", async () => {
  const r = await runScore({ client: stubClient(() => '{"ops":[]}'), model: "m" });
  assert.equal(r.validFirstTry, 10);
  assert.equal(r.total.recall, 0);
  assert.equal(r.total.precision, null);
  assert.equal(r.total.f1, 0);
  assert.equal(r.droppedTotal, 0);
});

test("a model that answers junk fails the valid-JSON rate, after one retry each", async () => {
  let calls = 0;
  const r = await runScore({ client: stubClient(() => { calls++; return "I cannot help with that."; }), model: "m" });
  assert.equal(calls, 20);
  assert.equal(r.validFirstTry, 0);
  assert.equal(r.failedAfterRetry, 10);
  assert.equal(r.total.f1, 0);
  assert.equal(r.total.recall, 0);
});

test("a retry that succeeds is valid but not 'first try'", async () => {
  let n = 0;
  const r = await runScore({ client: stubClient((req) => (n++ % 2 === 0 ? "oops" : reference(req))), model: "m" });
  assert.equal(r.validFirstTry, 0);
  assert.equal(r.failedAfterRetry, 0);
  assert.equal(r.total.f1, 1);
});

test("wrong or invented changes lower precision, wrong ones lower recall, made-up ids raise the drop rate", async () => {
  const noisy = (req) => {
    const ref = sampleOf(req).reference;
    const ops = ref.ops.map((o) => (o.op === "set_game_state" ? { ...o, timeOfDay: "Dusk" } : o));
    return JSON.stringify({ ops: [...ops, { op: "set_location", locationId: "pp_madeup01" }, { op: "create", type: "character", name: "Ghost" }] });
  };
  const r = await runScore({ client: stubClient(noisy), model: "m" });
  assert.ok(r.droppedTotal >= 10);
  assert.ok(r.dropRate > 0 && r.dropRate < 1);
  assert.ok(r.kinds.characters.precision < 1 && r.kinds.characters.recall === 1);
  assert.ok(r.kinds.time.recall < 1);
  assert.equal(r.kinds.location.recall, 1);
});

test("scoreSample: per-kind counts, one-to-one matching, objective and quest-state matching", () => {
  const s = samples.find((x) => x.name === "an objective is done");
  const doneObjective = buildProposals(s.state, s.reference, { turnId: "t_check001", now: new Date(0).toISOString(), newId: (p) => p + "00000001" }).proposals;
  assert.equal(scoreSample(s.expected, doneObjective, s.state).quests.tp, 1);
  const wrongState = [{ ...doneObjective[0], change: { ...doneObjective[0].change, value: { ...doneObjective[0].change.value, objectives: doneObjective[0].change.value.objectives.map((o) => ({ ...o, state: "pending" })) } } }];
  assert.equal(scoreSample(s.expected, wrongState, s.state).quests.tp, 0);
  // two quest proposals of one quest are one unit; two identical new characters match one expected change once
  const r = scoreSample(s.expected, [doneObjective[0], doneObjective[0]], s.state);
  assert.deepEqual([r.quests.tp, r.quests.proposed, r.quests.expected], [1, 1, 1]);
  const t = samples.find((x) => x.expected.some((e) => e.kind === "characters"));
  const made = buildProposals(t.state, t.reference, { turnId: "t_check001", now: new Date(0).toISOString(), newId: (p) => p + "00000001" }).proposals.filter((p) => p.change.op === "create");
  const c = scoreSample(t.expected, [made[0], made[0]], t.state);
  assert.deepEqual([c.characters.tp, c.characters.proposed], [1, 2]);
  assert.deepEqual(proposedUnits([], s.state), []);
});

test("an Ollama failure is thrown, not scored as a bad answer", async () => {
  const client = { chat: async () => { throw Object.assign(new Error("invalid format"), { status_code: 400 }); } };
  await assert.rejects(runScore({ client, model: "m" }), (e) => e instanceof ExtractionError && e.code === "format_unsupported");
});

test("the report prints a score per kind and a total", async () => {
  const text = formatReport(await runScore({ client: stubClient(reference), model: "m1" }), "http://x");
  for (const w of ["Model: m1", "Valid JSON on the first try: 10/10", "time", "location", "quests", "new characters", "TOTAL", "100%", "Latency"]) assert.ok(text.includes(w), w);
});

// ---- the command line, against a fake Ollama server ----

const fakeOllama = async ({ version = "0.6.0", models = ["alpha:latest"], chat = "ok" } = {}) => {
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      requests.push({ url: req.url, body });
      res.setHeader("Content-Type", "application/json");
      if (req.url === "/api/tags") return res.end(JSON.stringify({ models: models.map((name) => ({ name, model: name })) }));
      if (req.url === "/api/version") return res.end(JSON.stringify({ version }));
      if (req.url === "/api/chat") {
        if (chat === "refuse") { res.statusCode = 400; return res.end(JSON.stringify({ error: "invalid format: expected \"json\"" })); }
        const parsed = JSON.parse(body);
        const sample = samples.find((s) => parsed.messages[1].content.includes(s.replyText));
        const content = chat === "ok" ? JSON.stringify(sample.reference) : "nonsense";
        return res.end(JSON.stringify({ model: parsed.model, message: { role: "assistant", content }, done: true }) + "\n");
      }
      res.statusCode = 404; res.end("{}");
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${server.address().port}`, requests, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
};

const cli = (args, env = {}) => new Promise((resolve) => {
  const child = spawn(process.execPath, [script, ...args], { env: { ...process.env, RPGPT_DATA_DIR: tmpDataDir, ...env } });
  let out = "", err = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { err += d; });
  child.on("close", (code) => resolve({ code, out, err }));
});

test("cli: usage errors exit 2", async () => {
  for (const args of [[], ["a", "b"], ["--nope", "m"], [""]]) assert.equal((await cli(args)).code, 2, JSON.stringify(args));
  assert.equal((await cli(["--help"])).code, 0);
});

test("cli: Ollama not reachable exits 3 with a clear message and scores nothing", async () => {
  const r = await cli(["alpha"], { OLLAMA_URL: "http://127.0.0.1:9" });
  assert.equal(r.code, 3);
  assert.match(r.err, /not reachable at http:\/\/127\.0\.0\.1:9/);
  assert.equal(r.out, "");
});

test("cli: a model that is not installed exits 5 and lists what is", async () => {
  const o = await fakeOllama();
  try {
    const r = await cli(["beta"], { OLLAMA_URL: o.url });
    assert.equal(r.code, 5);
    assert.match(r.err, /'beta' is not installed.*alpha:latest/);
    assert.ok(!o.requests.some((q) => q.url === "/api/chat"));
  } finally { await o.close(); }
});

test("cli: an Ollama older than 0.5 exits 4 before any call; a refused format exits 4", async () => {
  const old = await fakeOllama({ version: "0.4.7" });
  try {
    const r = await cli(["alpha"], { OLLAMA_URL: old.url });
    assert.equal(r.code, 4);
    assert.match(r.err, /0\.5/);
    assert.ok(!old.requests.some((q) => q.url === "/api/chat"));
  } finally { await old.close(); }
  const refusing = await fakeOllama({ chat: "refuse" });
  try {
    const r = await cli(["alpha"], { OLLAMA_URL: refusing.url });
    assert.equal(r.code, 4);
    assert.match(r.err, /structured output|0\.5/);
  } finally { await refusing.close(); }
});

test("cli: a full run prints the scores (exit 0), also as JSON, asks for structured output, and writes nothing", async () => {
  const o = await fakeOllama();
  try {
    const r = await cli(["alpha"], { OLLAMA_URL: o.url });
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /Model: alpha/);
    assert.match(r.out, /TOTAL\s+\d+\s+\d+\s+\d+\s+100%\s+100%\s+100%/);
    const chat = o.requests.filter((q) => q.url === "/api/chat").map((q) => JSON.parse(q.body));
    assert.equal(chat.length, 10);
    assert.equal(chat[0].format.type, "object");
    assert.equal(chat[0].think, false);
    const j = await cli(["alpha:latest", "--json"], { OLLAMA_URL: o.url });
    assert.equal(j.code, 0);
    assert.equal(JSON.parse(j.out).total.f1, 1);
    assert.deepEqual(fs.readdirSync(DataDir), initialData); // no live/ or other file was made
  } finally { await o.close(); }
});

test("cli: a model that only returns nonsense still exits 0 and reports the failures", async () => {
  const o = await fakeOllama({ chat: "junk" });
  try {
    const r = await cli(["alpha"], { OLLAMA_URL: o.url });
    assert.equal(r.code, 0);
    assert.match(r.out, /Valid JSON on the first try: 0\/10 {3}failed even after the retry: 10/);
  } finally { await o.close(); }
});

test("cli: after every run above, nothing was written to the data folder", () => {
  assert.deepEqual(fs.readdirSync(DataDir), initialData);
});

test("cli: run through a symlinked path still runs (it used to print nothing and exit 0)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-link-"));
  const link = path.join(dir, "score-model.mjs");
  fs.symlinkSync(script, link);
  try {
    const r = await new Promise((resolve) => {
      const child = spawn(process.execPath, [link, "--help"], { env: { ...process.env, RPGPT_DATA_DIR: tmpDataDir } });
      let out = "";
      child.stdout.on("data", (d) => { out += d; });
      child.on("close", (code) => resolve({ code, out }));
    });
    assert.equal(r.code, 0);
    assert.match(r.out, /Usage: node node\/scripts\/score-model\.mjs/);
    assert.equal((await new Promise((resolve) => spawn(process.execPath, [link]).on("close", resolve))), 2); // no model: usage error, not silence
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("the other scripts that run as a program compare real paths too", () => {
  for (const f of ["../../exec/convert-gamestate-quests.mjs", "../../exec/convert-plotpoints.mjs", "../../exec/convert-turns-chapters.mjs"]) {
    assert.match(fs.readFileSync(path.join(here, f), "utf8"), /fs\.realpathSync\(process\.argv\[1\]\)/, f);
  }
});
