import { startApp, DataDir, cleanup } from "./helpers.mjs";
import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { quest } from "./plotPointFixtures.mjs";
import path from "node:path";

const Saves = path.join(DataDir, "saved_games");
let app;
before(async () => { app = await startApp(); });
after(() => { app.close(); cleanup(); });
beforeEach(() => {
  fs.rmSync(Saves, { recursive: true, force: true });
  fs.mkdirSync(Saves, { recursive: true });
});

const mkSave = (name, mtime) => {
  const dir = path.join(Saves, name);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "quests.json"), JSON.stringify([quest("q_item0001", { name: name })]));
  if (mtime) for (const p of [path.join(dir, "quests.json"), dir]) fs.utimesSync(p, mtime, mtime);
};
// A directory outside saved_games, for symlink tests.
const mkOutside = () => fs.mkdtempSync(path.join(path.dirname(DataDir), "rpgpt-target-"));

test("list: empty when there are no saves, even if saved_games is missing", async () => {
  fs.rmSync(Saves, { recursive: true });
  const { status, body } = await app.call("GET", "/api/savedgames");
  assert.equal(status, 200);
  assert.deepEqual(body.data, []);
});

test("list: newest first, with name and ISO modified time", async () => {
  mkSave("old", new Date("2020-01-01T00:00:00Z"));
  mkSave("new", new Date("2024-01-01T00:00:00Z"));
  mkSave("mid", new Date("2022-01-01T00:00:00Z"));
  const { body } = await app.call("GET", "/api/savedgames");
  assert.deepEqual(body.data.map((s) => s.name), ["new", "mid", "old"]);
  assert.equal(body.data[0].modified, "2024-01-01T00:00:00.000Z");
});

test("list: an overwrite save moves the save to the top", async () => {
  mkSave("a", new Date("2020-01-01T00:00:00Z"));
  mkSave("b", new Date("2021-01-01T00:00:00Z"));
  await app.call("POST", "/api/fullsave", { gameName: "a" });
  const { body } = await app.call("GET", "/api/savedgames");
  assert.equal(body.data[0].name, "a");
});

test("list: skips stray files, symlinks and names that fail validation", async () => {
  mkSave("real");
  fs.writeFileSync(path.join(Saves, "notes.txt"), "x");
  fs.writeFileSync(path.join(Saves, ".DS_Store"), "x");
  fs.mkdirSync(path.join(Saves, "bad..name"));
  const target = mkOutside();
  fs.symlinkSync(target, path.join(Saves, "link"));
  const { body } = await app.call("GET", "/api/savedgames");
  assert.deepEqual(body.data.map((s) => s.name), ["real"]);
  fs.rmSync(target, { recursive: true });
});

test("rename: moves the save and keeps its files", async () => {
  mkSave("a");
  const { status, body } = await app.call("POST", "/api/savedgames/rename", { gameName: "a", newName: "b" });
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(fs.existsSync(path.join(Saves, "a")), false);
  assert.ok(fs.existsSync(path.join(Saves, "b", "quests.json")));
});

test("rename onto an existing save is refused and both saves stay intact", async () => {
  mkSave("a");
  mkSave("b");
  const { status, body } = await app.call("POST", "/api/savedgames/rename", { gameName: "a", newName: "b" });
  assert.equal(status, 409);
  assert.equal(body.ok, false);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(Saves, "a", "quests.json"))), [quest("q_item0001", { name: "a" })]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(Saves, "b", "quests.json"))), [quest("q_item0001", { name: "b" })]);
});

test("rename onto itself is refused", async () => {
  mkSave("a");
  assert.equal((await app.call("POST", "/api/savedgames/rename", { gameName: "a", newName: "a" })).status, 409);
  assert.ok(fs.existsSync(path.join(Saves, "a")));
});

test("rename of a missing save gives 404", async () => {
  assert.equal((await app.call("POST", "/api/savedgames/rename", { gameName: "nope", newName: "x" })).status, 404);
});

test("rename and delete reject bad names with 400 and touch nothing", async () => {
  mkSave("a");
  const outside = path.join(path.dirname(DataDir), "x");
  fs.mkdirSync(outside, { recursive: true });
  for (const name of ["..", ".", "../x", "a/b", "a\\b", "", undefined, 7]) {
    assert.equal((await app.call("POST", "/api/savedgames/delete", { gameName: name })).status, 400, `delete ${String(name)}`);
    assert.equal((await app.call("POST", "/api/savedgames/rename", { gameName: name, newName: "ok" })).status, 400, `rename from ${String(name)}`);
    assert.equal((await app.call("POST", "/api/savedgames/rename", { gameName: "a", newName: name })).status, 400, `rename to ${String(name)}`);
  }
  assert.ok(fs.existsSync(path.join(Saves, "a")));
  assert.ok(fs.existsSync(outside));
  fs.rmSync(outside, { recursive: true });
});

test("delete: removes the save directory only", async () => {
  mkSave("a");
  mkSave("b");
  const { status, body } = await app.call("POST", "/api/savedgames/delete", { gameName: "a" });
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(fs.existsSync(path.join(Saves, "a")), false);
  assert.ok(fs.existsSync(path.join(Saves, "b")));
});

test("delete of a missing save gives 404", async () => {
  assert.equal((await app.call("POST", "/api/savedgames/delete", { gameName: "nope" })).status, 404);
});

test("delete of a stray file gives 404 and keeps the file", async () => {
  fs.writeFileSync(path.join(Saves, "notes.txt"), "x");
  assert.equal((await app.call("POST", "/api/savedgames/delete", { gameName: "notes.txt" })).status, 404);
  assert.ok(fs.existsSync(path.join(Saves, "notes.txt")));
});

test("delete and rename of a symlink do not follow or remove it", async () => {
  const target = mkOutside();
  fs.writeFileSync(path.join(target, "keep.txt"), "x");
  fs.symlinkSync(target, path.join(Saves, "link"));
  assert.equal((await app.call("POST", "/api/savedgames/delete", { gameName: "link" })).status, 404);
  assert.equal((await app.call("POST", "/api/savedgames/rename", { gameName: "link", newName: "x" })).status, 404);
  assert.ok(fs.existsSync(path.join(target, "keep.txt")));
  assert.ok(fs.lstatSync(path.join(Saves, "link")).isSymbolicLink());
  fs.rmSync(target, { recursive: true });
});

test("a renamed save can still be loaded", async () => {
  await app.call("POST", "/api/quests", [quest("q_item0001", { name: "kept" })]);
  await app.call("POST", "/api/fullsave", { gameName: "a" });
  await app.call("POST", "/api/savedgames/rename", { gameName: "a", newName: "b" });
  await app.call("POST", "/api/quests", [quest("q_item0001", { name: "changed" })]);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "b" })).body.ok, true);
  assert.deepEqual((await app.call("GET", "/api/quests")).body.data, [quest("q_item0001", { name: "kept" })]);
});

test("fullsave and loadgame refuse a symlink and write nothing outside saved_games", async () => {
  const target = mkOutside();
  fs.symlinkSync(target, path.join(Saves, "lnk"));
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: "lnk" })).status, 409);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "lnk" })).status, 404);
  assert.deepEqual(fs.readdirSync(target), []);
  fs.rmSync(target, { recursive: true });
});

test("fullsave refuses a symlinked file inside a real save and writes nothing outside", async () => {
  mkSave("real");
  const target = mkOutside();
  const outFile = path.join(target, "out.json");
  fs.writeFileSync(outFile, "untouched");
  fs.rmSync(path.join(Saves, "real", "quests.json"));
  fs.symlinkSync(outFile, path.join(Saves, "real", "quests.json"));
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: "real" })).status, 409);
  assert.equal(fs.readFileSync(outFile, "utf8"), "untouched");
  fs.rmSync(target, { recursive: true });
});

test("loadgame refuses a symlinked file inside a save and leaves live data alone", async () => {
  mkSave("real");
  const target = mkOutside();
  const secret = path.join(target, "secret.json");
  fs.writeFileSync(secret, '["secret"]');
  fs.rmSync(path.join(Saves, "real", "quests.json"));
  fs.symlinkSync(secret, path.join(Saves, "real", "quests.json"));
  const before = (await app.call("GET", "/api/quests")).body.data;
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "real" })).status, 409);
  assert.deepEqual((await app.call("GET", "/api/quests")).body.data, before);
  fs.rmSync(target, { recursive: true });
});

test("an oversized body gives 413 with its own message", async () => {
  const r = await app.raw("POST", "/api/fullsave", JSON.stringify({ gameName: "x".repeat(11 * 1024 * 1024) }), { "Content-Type": "application/json" });
  assert.equal(r.status, 413);
  assert.equal(JSON.parse(r.text).message, "Request body too large.");
});

test("fullsave over a stray file is refused; loadgame of a missing save is 404", async () => {
  fs.writeFileSync(path.join(Saves, "file"), "x");
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: "file" })).status, 409);
  assert.equal((await app.call("POST", "/api/loadgame", { gameName: "nope" })).status, 404);
});

test("long names and NUL bytes give 400, not 500", async () => {
  mkSave("a");
  const long = "x".repeat(300);
  assert.equal((await app.call("POST", "/api/savedgames/rename", { gameName: "a", newName: long })).status, 400);
  assert.equal((await app.call("POST", "/api/savedgames/delete", { gameName: "a\u0000b" })).status, 400);
  assert.equal((await app.call("POST", "/api/fullsave", { gameName: long })).status, 400);
});

test("a missing or malformed body gives a JSON 400 from every name handler", async () => {
  for (const url of ["/api/fullsave", "/api/loadgame", "/api/savedgames/rename", "/api/savedgames/delete"]) {
    for (const [body, headers] of [["x", {}], [undefined, {}], ["{bad", { "Content-Type": "application/json" }]]) {
      const r = await app.raw("POST", url, body, headers);
      assert.equal(r.status, 400, `${url} ${body}`);
      assert.match(r.type, /json/);
      assert.equal(JSON.parse(r.text).ok, false);
      assert.ok(!r.text.includes("node_modules"));
    }
  }
});

test("a case-only rename of the same save is allowed", async () => {
  mkSave("alpha");
  const { status } = await app.call("POST", "/api/savedgames/rename", { gameName: "alpha", newName: "Alpha" });
  assert.equal(status, 200);
  assert.deepEqual(fs.readdirSync(Saves), ["Alpha"]);
});

test("a rename onto a different existing save is still refused", async () => {
  mkSave("alpha");
  mkSave("Alpha2");
  assert.equal((await app.call("POST", "/api/savedgames/rename", { gameName: "alpha", newName: "Alpha2" })).status, 409);
});

test("rename: ENOTEMPTY or EEXIST from the filesystem gives 409", async () => {
  mkSave("a");
  const orig = fs.promises.rename;
  for (const code of ["ENOTEMPTY", "EEXIST"]) {
    fs.promises.rename = async () => { throw Object.assign(new Error(code), { code }); };
    try {
      assert.equal((await app.call("POST", "/api/savedgames/rename", { gameName: "a", newName: "b" })).status, 409, code);
    } finally { fs.promises.rename = orig; }
  }
});
