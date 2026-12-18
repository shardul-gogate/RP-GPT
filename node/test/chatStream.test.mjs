// V2-S2b: POST /api/ollama/chat-stream (roles in, newline-delimited chunks out, think:false, Stop, redaction) and replyLength.
import { startApp, cleanup, SeedDir } from "./helpers.mjs";
import test, { after } from "node:test";
import fs from "node:fs";
import assert from "node:assert/strict";

let lastCall = null;
let behaviour = "ok";
const mkStream = (chunks) => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const s = {
    aborted: false,
    abort() { s.aborted = true; release(); },
    finish: () => release(),
    async *[Symbol.asyncIterator]() {
      for (const c of chunks) yield c;
      if (behaviour === "hold") { await gate; if (s.aborted) return; }
      if (behaviour === "cut") throw new Error("socket hang up http://u:p%40ss@h:1/api/chat");
      if (behaviour === "hold") yield { message: { role: "assistant", content: "!" }, done: true };
    },
  };
  return s;
};
const streams = {};
let startGate = null; // when set, chat() waits for it, like Ollama still connecting
const app = await startApp({ ollama: { client: {
  list: async () => ({ models: [] }),
  chat: async (req) => {
    lastCall = req;
    if (startGate) await startGate;
    if (behaviour === "fail") throw new Error("connect failed http://u:p%40ss@h:1/api/chat");
    return streams.current;
  },
} } });
after(() => { app.close(); cleanup(); });

const messages = [{ role: "system", content: "rules" }, { role: "user", content: "hello" }];
const chat = (body) => fetch(`${app.base}/api/ollama/chat-stream`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const lines = (text) => text.split("\n").filter(Boolean).map((l) => JSON.parse(l));

test("chat-stream passes roles through and sets stream and think:false", async () => {
  behaviour = "ok";
  streams.current = mkStream([{ message: { role: "assistant", content: "Hi" }, done: false }, { message: { role: "assistant", content: "" }, done: true }]);
  const r = await chat({ streamId: "c1", model: "m", messages, options: { num_ctx: 100 } });
  assert.equal(r.status, 200);
  const out = lines(await r.text());
  assert.equal(out[0].message.content, "Hi");
  assert.equal(out.at(-1).done, true);
  assert.deepEqual(lastCall, { model: "m", messages, options: { num_ctx: 100 }, stream: true, think: false });
});

test("thinking text is dropped from every chunk", async () => {
  behaviour = "ok";
  streams.current = mkStream([{ message: { role: "assistant", content: "", thinking: "secret plan" }, done: false }, { message: { role: "assistant", content: "A" }, done: true }]);
  const text = await (await chat({ streamId: "c2", model: "m", messages })).text();
  assert.ok(!text.includes("secret plan") && !text.includes("thinking"));
  assert.equal(lines(text)[1].message.content, "A");
});

test("hostile or malformed bodies give a JSON 400 and never reach Ollama", async () => {
  lastCall = null;
  const bad = [
    {},
    { streamId: "x", model: "m" },
    { streamId: "x", model: "m", messages: [] },
    { streamId: "x", model: "m", messages: "hi" },
    { streamId: "x", model: "", messages },
    { streamId: "x", model: 5, messages },
    { streamId: "x", model: "m", messages: [{ role: "admin", content: "x" }, { role: "user", content: "x" }] },
    { streamId: "x", model: "m", messages: [{ role: "user", content: 5 }] },
    { streamId: "x", model: "m", messages: [{ role: "user" }] },
    { streamId: "x", model: "m", messages: [null] },
    { streamId: "x", model: "m", messages: [{ role: "user", content: "a" }, { role: "assistant", content: "b" }] },
    { streamId: "x", model: "m", messages, options: [1] },
    { streamId: "", model: "m", messages },
    { model: "m", messages },
  ];
  for (const body of bad) {
    const r = await chat(body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal((await r.json()).ok, false);
  }
  const raw = await app.raw("POST", "/api/ollama/chat-stream", "{not json", { "Content-Type": "application/json" });
  assert.equal(raw.status, 400);
  assert.equal(lastCall, null);
});

test("Stop ends only its own chat stream; a running streamId cannot be reused", { timeout: 5000 }, async () => {
  behaviour = "hold";
  streams.current = mkStream([{ message: { role: "assistant", content: "a" }, done: false }]);
  const a = streams.current;
  const first = await chat({ streamId: "hold-a", model: "m", messages });
  const dup = await chat({ streamId: "hold-a", model: "m", messages });
  assert.equal(dup.status, 409);
  assert.equal((await app.call("POST", "/api/ollama/stop", { streamId: "other" })).status, 200);
  assert.equal(a.aborted, false);
  assert.equal((await app.call("POST", "/api/ollama/stop", { streamId: "hold-a" })).status, 200);
  assert.equal(a.aborted, true);
  const out = lines(await first.text());
  assert.ok(!out.some((c) => c.done), "an aborted stream has no done chunk");
  behaviour = "ok";
});

test("a failure before the stream gives a redacted 500; one after the first chunk ends the stream with no done", async () => {
  behaviour = "fail";
  const r = await chat({ streamId: "f1", model: "m", messages });
  assert.equal(r.status, 500);
  const body = JSON.stringify(await r.json());
  assert.ok(!/p%40ss|p@ss/.test(body), body);
  behaviour = "cut";
  streams.current = mkStream([{ message: { role: "assistant", content: "part" }, done: false }]);
  const o = console.error; console.error = () => {};
  try {
    const cut = await chat({ streamId: "f2", model: "m", messages });
    const out = lines(await cut.text());
    assert.equal(out.length, 1);
    assert.ok(!out[0].done);
  } finally { console.error = o; }
  behaviour = "ok";
});

test("settings: replyLength accepts the five lengths, and may be absent; anything else is a 400", async () => {
  for (const replyLength of ["very_short", "short", "normal", "long", "very_long"]) {
    assert.equal((await app.call("POST", "/api/settings", { ollamaModel: "m", replyLength })).status, 200);
    assert.equal((await app.call("GET", "/api/settings")).body.data.replyLength, replyLength);
  }
  assert.equal((await app.call("POST", "/api/settings", { ollamaModel: "m" })).status, 200);
  for (const replyLength of ["huge", "", 1, null, "SHORT", ["short"]]) {
    const r = await app.call("POST", "/api/settings", { ollamaModel: "m", replyLength });
    assert.equal(r.status, 400, String(replyLength));
    assert.match(r.body.message, /replyLength/);
  }
});

test("a history with an assistant turn is accepted and forwarded in order (S1)", async () => {
  behaviour = "ok";
  const history = [{ role: "system", content: "rules" }, { role: "user", content: "hi" }, { role: "assistant", content: "Hello" }, { role: "user", content: "go on" }];
  streams.current = mkStream([{ message: { role: "assistant", content: "x" }, done: true }]);
  const r = await chat({ streamId: "h1", model: "m", messages: history });
  assert.equal(r.status, 200);
  await r.text();
  assert.deepEqual(lastCall.messages, history);
});

test("only role and content are forwarded per message (N2)", async () => {
  behaviour = "ok";
  streams.current = mkStream([{ message: { role: "assistant", content: "x" }, done: true }]);
  const r = await chat({ streamId: "n2a", model: "m", messages: [{ role: "user", content: "hi", images: ["AAAA"], tool_calls: [{}], extra: 1 }] });
  assert.equal(r.status, 200);
  await r.text();
  assert.deepEqual(lastCall.messages, [{ role: "user", content: "hi" }]);
});

test("only known options with the right type are forwarded; the rest are dropped, not rejected (N2)", async () => {
  behaviour = "ok";
  streams.current = mkStream([{ message: { role: "assistant", content: "x" }, done: true }]);
  const options = { num_ctx: 4096, num_predict: "abc", temperature: 0.5, top_p: "x", top_k: 1.5, repeat_penalty: 1.1, repeat_last_n: 64, seed: 7, stop: ["END"], format: "json", keep_alive: 5, stop2: 1 };
  const r = await chat({ streamId: "n2b", model: "m", messages, options });
  assert.equal(r.status, 200);
  await r.text();
  assert.deepEqual(lastCall.options, { num_ctx: 4096, repeat_last_n: 64, seed: 7, temperature: 0.5, repeat_penalty: 1.1, stop: ["END"] });
  streams.current = mkStream([{ message: { role: "assistant", content: "x" }, done: true }]);
  await (await chat({ streamId: "n2c", model: "m", messages, options: { stop: [1] } })).text();
  assert.deepEqual(lastCall.options, {});
});

const waitFor = async (fn) => { for (let i = 0; i < 100 && !fn(); i++) await new Promise((r) => setTimeout(r, 20)); };

test("a client that disconnects mid-stream aborts upstream and frees the streamId (N1)", { timeout: 5000 }, async () => {
  behaviour = "hold";
  streams.current = mkStream([{ message: { role: "assistant", content: "a" }, done: false }]);
  const s = streams.current;
  const ac = new AbortController();
  const r = await fetch(`${app.base}/api/ollama/chat-stream`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ streamId: "dc1", model: "m", messages }), signal: ac.signal });
  await r.body.getReader().read();
  ac.abort();
  await waitFor(() => s.aborted);
  assert.equal(s.aborted, true);
  const o = console.error; console.error = () => {};
  try {
    behaviour = "ok";
    streams.current = mkStream([{ message: { role: "assistant", content: "b" }, done: true }]);
    const again = await chat({ streamId: "dc1", model: "m", messages });
    assert.equal(again.status, 200, "streamId is free again");
    await again.text();
  } finally { console.error = o; behaviour = "ok"; }
});

test("a client that leaves while Ollama is still connecting gets the upstream aborted once it exists (N-A)", { timeout: 5000 }, async () => {
  behaviour = "hold";
  streams.current = mkStream([{ message: { role: "assistant", content: "a" }, done: false }]);
  const s = streams.current;
  let open; startGate = new Promise((r) => { open = r; });
  lastCall = null;
  const ac = new AbortController();
  const sent = fetch(`${app.base}/api/ollama/chat-stream`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ streamId: "dc2", model: "m", messages }), signal: ac.signal }).catch(() => {});
  await waitFor(() => lastCall);
  ac.abort();
  await sent;
  await new Promise((r) => setTimeout(r, 150)); // let the server see the close
  startGate = null; open();
  try {
    await waitFor(() => s.aborted);
    assert.equal(s.aborted, true);
  } finally { s.abort(); behaviour = "ok"; }
});

test("a normal completion is not aborted by the disconnect hook (N1)", { timeout: 5000 }, async () => {
  behaviour = "ok";
  streams.current = mkStream([{ message: { role: "assistant", content: "a" }, done: false }, { message: { role: "assistant", content: "" }, done: true }]);
  const s = streams.current;
  const r = await chat({ streamId: "ok1", model: "m", messages });
  const out = lines(await r.text());
  assert.equal(out.at(-1).done, true);
  await new Promise((r2) => setTimeout(r2, 100));
  assert.equal(s.aborted, false);
});

test("the seed rules do not say 'exactly one paragraph', which conflicts with short (N5)", () => {
  const seed = JSON.parse(fs.readFileSync(`${SeedDir}/ollamasettings.json`, "utf8"));
  assert.ok(!/exactly one paragraph/i.test(seed.systemInstructions));
});
