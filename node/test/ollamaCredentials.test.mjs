// OLLAMA_URL with credentials: sent as Basic auth, never echoed. Env must be set before the backend loads.
import http from "node:http";
import test, { after } from "node:test";
import assert from "node:assert/strict";

const seen = [];
const fake = http.createServer((req, res) => {
  seen.push({ url: req.url, auth: req.headers.authorization });
  if (req.url === "/api/tags") return res.end(JSON.stringify({ models: [{ name: "m" }] }));
  res.statusCode = 500;
  res.end(JSON.stringify({ error: "boom" }));
});
await new Promise((r) => fake.listen(0, "127.0.0.1", r));
const port = fake.address().port;
process.env.OLLAMA_URL = `http://us%40er:p%40ss@127.0.0.1:${port}`;

const { startApp, cleanup } = await import("./helpers.mjs");
const { clientConfig, redact } = await import("../utils/ollamaClient.js");
const app = await startApp();
after(() => { app.close(); fake.close(); cleanup(); });

const leak = (v) => /p@ss|p%40ss|us@er|us%40er/.test(JSON.stringify(v));

test("clientConfig splits userinfo into a Basic header", () => {
  const c = clientConfig("http://us%40er:p%40ss@example.invalid:1/");
  assert.equal(c.host, "http://example.invalid:1");
  assert.equal(c.headers.Authorization, "Basic " + Buffer.from("us@er:p@ss").toString("base64"));
  assert.deepEqual(clientConfig("http://example.invalid:1"), { host: "http://example.invalid:1" });
});

test("redact removes userinfo from any URL in a message", () => {
  assert.equal(redact("fail http://a:b@h:1/api/x"), "fail http://h:1/api/x");
});

test("a credentialed OLLAMA_URL works: health reachable, models listed, Basic auth sent", async () => {
  const h = await app.call("GET", "/api/ollama/health");
  assert.equal(h.body.data.reachable, true);
  assert.ok(!leak(h.body));
  const m = await app.call("GET", "/api/ollama/models");
  assert.equal(m.status, 200);
  const expected = "Basic " + Buffer.from("us@er:p@ss").toString("base64");
  assert.ok(seen.length >= 2 && seen.every((s) => s.auth === expected));
});

test("error bodies of /models and chat-stream never echo credentials", async () => {
  const bad = await startApp({ ollama: { client: {
    list: async () => { throw new Error(`Request cannot be constructed from a URL that includes credentials: ${process.env.OLLAMA_URL}/api/tags`); },
    chat: async () => { throw new Error(`bad ${process.env.OLLAMA_URL}/api/generate p@ss`); },
  } } });
  try {
    const m = await bad.call("GET", "/api/ollama/models");
    assert.equal(m.status, 500);
    assert.ok(!leak(m.body), JSON.stringify(m.body));
    const g = await bad.call("POST", "/api/ollama/chat-stream", { messages: [{ role: "user", content: "x" }], model: "m", streamId: "s1" });
    assert.equal(g.status, 500);
    assert.ok(!leak(g.body), JSON.stringify(g.body));
  } finally { bad.close(); }
});

test("the real client's chat failure body is redacted too", async () => {
  const g = await app.call("POST", "/api/ollama/chat-stream", { messages: [{ role: "user", content: "x" }], model: "m", streamId: "s1" });
  assert.equal(g.status, 500);
  assert.ok(!leak(g.body));
});
