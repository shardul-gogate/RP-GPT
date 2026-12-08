import { startApp, cleanup } from "./helpers.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";

const apps = [];
const start = async (client, timeout) => {
  const app = await startApp({ ollama: { client, healthTimeoutMs: timeout } });
  apps.push(app);
  return app;
};
after(() => { apps.forEach((a) => a.close()); cleanup(); });

test("health: reachable when the client answers", async () => {
  const app = await start({ list: async () => ({ models: [] }) });
  const { status, body } = await app.call("GET", "/api/ollama/health");
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.data.reachable, true);
  assert.equal(typeof body.data.url, "string");
});

test("health: unreachable (not a 500) when the client throws", async () => {
  const app = await start({ list: async () => { throw new Error("ECONNREFUSED"); } });
  const { status, body } = await app.call("GET", "/api/ollama/health");
  assert.equal(status, 200);
  assert.equal(body.data.reachable, false);
  assert.ok(!JSON.stringify(body).includes("ECONNREFUSED"), "error text must not leak");
});

test("health: unreachable when the client hangs past the timeout", async () => {
  const app = await start({ list: () => new Promise(() => {}) }, 50);
  const { body } = await app.call("GET", "/api/ollama/health");
  assert.equal(body.data.reachable, false);
});

test("publicUrl strips credentials and a trailing slash", async () => {
  const { publicUrl } = await import("../routes/ollama.js");
  assert.equal(publicUrl("http://user:secret@example.invalid:1234/"), "http://example.invalid:1234");
  assert.equal(publicUrl("not a url"), "invalid OLLAMA_URL");
});
