// V2-S2b: POST /api/ollama/chat-stream (roles in, newline-delimited chunks out, think:false, Stop, redaction) and replyLength.
import { startApp, cleanup } from "./helpers.mjs";
import test, { after } from "node:test";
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
const app = await startApp({ ollama: { client: {
  list: async () => ({ models: [] }),
  chat: async (req) => {
    lastCall = req;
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

test("Stop ends only its own chat stream; a running streamId cannot be reused", async () => {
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

test("settings: replyLength accepts normal and short, and may be absent; anything else is a 400", async () => {
  for (const replyLength of ["normal", "short"]) {
    assert.equal((await app.call("POST", "/api/settings", { ollamaModel: "m", replyLength })).status, 200);
    assert.equal((await app.call("GET", "/api/settings")).body.data.replyLength, replyLength);
  }
  assert.equal((await app.call("POST", "/api/settings", { ollamaModel: "m" })).status, 200);
  for (const replyLength of ["long", "", 1, null, "SHORT", ["short"]]) {
    const r = await app.call("POST", "/api/settings", { ollamaModel: "m", replyLength });
    assert.equal(r.status, 400, String(replyLength));
    assert.match(r.body.message, /replyLength/);
  }
});
