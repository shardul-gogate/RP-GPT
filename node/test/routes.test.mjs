import { startApp, DataDir, SeedDir, cleanup } from "./helpers.mjs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });

const resources = [
  ["/api/plotpoints", "plotpoints.json", [{ description: "d", triggers: ["t"] }]],
  ["/api/quests", "quests.json", [{ name: "q", objectives: [] }]],
  ["/api/gamestate", "gamestate.json", { dayAndDate: "Mon", timeOfDay: "noon" }],
  ["/api/progress", "progress.json", ["m1", "m2"]],
  ["/api/settings", "ollamasettings.json", { ollamaModel: "x" }],
  ["/api/summary", "summary.json", [{ text: "s", lastIndex: 3 }]],
];

for (const [url, file, payload] of resources) {
  test(`${url}: GET returns the seeded file in the envelope`, async () => {
    const { status, body } = await app.call("GET", url);
    assert.equal(status, 200);
    assert.equal(body.ok, true);
    assert.deepEqual(body.data, JSON.parse(fs.readFileSync(path.join(SeedDir, file), "utf8")));
  });

  test(`${url}: POST overwrites the file wholesale, GET returns it`, async () => {
    const post = await app.call("POST", url, payload);
    assert.equal(post.status, 200);
    assert.equal(post.body.ok, true);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(DataDir, file), "utf8")), payload);
    assert.deepEqual((await app.call("GET", url)).body.data, payload);
  });

  test(`${url}: GET gives 500 when the file is corrupt`, async () => {
    const f = path.join(DataDir, file);
    const keep = fs.readFileSync(f);
    fs.writeFileSync(f, "{bad");
    const o = console.error; console.error = () => {};
    try {
      const { status, body } = await app.call("GET", url);
      assert.equal(status, 500);
      assert.equal(body.ok, false);
    } finally { console.error = o; fs.writeFileSync(f, keep); }
  });
}

test("fullsave then loadgame round-trips all game files", async () => {
  await app.call("POST", "/api/quests", [{ name: "saved" }]);
  await app.call("POST", "/api/progress", ["saved msg"]);
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: "g1" })).body.ok, true);
  assert.ok(fs.existsSync(path.join(DataDir, "saved_games", "g1", "quests.json")));

  await app.call("POST", "/api/quests", [{ name: "changed" }]);
  await app.call("POST", "/api/progress", ["changed msg"]);
  const load = await app.call("POST", "/api/loadgame", { gameName: "g1" });
  assert.equal(load.body.ok, true);
  assert.deepEqual((await app.call("GET", "/api/quests")).body.data, [{ name: "saved" }]);
  assert.deepEqual((await app.call("GET", "/api/progress")).body.data, ["saved msg"]);
});

test("fullsave and loadgame reject bad names with 400 and write nothing outside", async () => {
  for (const url of ["/api/fullsave", "/api/loadgame"]) {
    for (const gameName of ["..", "../evil", "a/b", "a\\b", "", undefined, 7]) {
      const { status, body } = await app.call("POST", url, { gameName });
      assert.equal(status, 400, `${url} ${String(gameName)}`);
      assert.equal(body.ok, false);
    }
  }
  assert.equal(fs.existsSync(path.join(DataDir, "evil")), false);
  assert.equal(fs.existsSync(path.join(path.dirname(DataDir), "evil")), false);
});

test("loadgame of an unknown save gives 404 and leaves live data unchanged", async () => {
  await app.call("POST", "/api/quests", [{ name: "keep" }]);
  const o = console.error; console.error = () => {};
  try {
    const { status, body } = await app.call("POST", "/api/loadgame", { gameName: "missing" });
    assert.equal(status, 404);
    assert.equal(body.ok, false);
  } finally { console.error = o; }
  assert.deepEqual((await app.call("GET", "/api/quests")).body.data, [{ name: "keep" }]);
});
