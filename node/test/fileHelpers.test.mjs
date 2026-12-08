import { tmpDataDir, cleanup } from "./helpers.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { readFile, writeFile, makeDirectory, copyFile, ensureDataFiles, getGameFilesToCopy } from "../utils/fileHelpers.js";
import { SeedDir } from "../utils/constants.js";

after(cleanup);
const quiet = () => { const o = console.error; console.error = () => {}; return () => { console.error = o; }; };

test("writeFile then readFile round-trips JSON", async () => {
  const f = path.join(tmpDataDir, "rt.json");
  await writeFile(f, { a: [1, 2], b: "x" });
  assert.deepEqual(await readFile(f), { a: [1, 2], b: "x" });
  assert.match(fs.readFileSync(f, "utf8"), /\n {2}"a"/, "pretty-printed with 2 spaces");
});

test("readFile rejects on a missing file and on corrupt JSON", async () => {
  const restore = quiet();
  try {
    await assert.rejects(readFile(path.join(tmpDataDir, "nope.json")), /Failed to read/);
    const bad = path.join(tmpDataDir, "bad.json");
    fs.writeFileSync(bad, "{not json");
    await assert.rejects(readFile(bad), /Failed to read/);
  } finally { restore(); }
});

test("writeFile rejects when the directory is missing", async () => {
  const restore = quiet();
  try { await assert.rejects(writeFile(path.join(tmpDataDir, "no/dir/x.json"), {}), /Failed to write/); }
  finally { restore(); }
});

test("makeDirectory is recursive; copyFile copies and rejects on missing source", async () => {
  const d = path.join(tmpDataDir, "a/b/c");
  await makeDirectory(d);
  assert.ok(fs.statSync(d).isDirectory());
  fs.writeFileSync(path.join(d, "s.txt"), "hi");
  await copyFile(path.join(d, "s.txt"), path.join(d, "t.txt"));
  assert.equal(fs.readFileSync(path.join(d, "t.txt"), "utf8"), "hi");
  const restore = quiet();
  try { await assert.rejects(copyFile(path.join(d, "none"), path.join(d, "u")), /Failed to copy/); }
  finally { restore(); }
});

const mkRoot = (name) => { const d = path.join(tmpDataDir, name); fs.mkdirSync(d, { recursive: true }); return d; };
const live = (root, f) => path.join(root, "live", f);
const run = (root) => {
  const w = console.warn, l = console.log; const out = [];
  console.warn = (m) => out.push(["warn", m]); console.log = (m) => out.push(["log", m]);
  try { ensureDataFiles(root, SeedDir); } finally { console.warn = w; console.log = l; }
  return out;
};

test("fresh install: every file is created in live/ from the seed, nothing in the root", () => {
  const d = mkRoot("fresh");
  run(d);
  for (const f of getGameFilesToCopy()) {
    assert.equal(fs.readFileSync(live(d, f), "utf8"), fs.readFileSync(path.join(SeedDir, f), "utf8"), f);
    assert.equal(fs.existsSync(path.join(d, f)), false, `${f} not created at legacy path`);
  }
});

test("legacy node/data/*.json files are ignored: live/ comes from the seed, legacy untouched", () => {
  const d = mkRoot("legacy");
  for (const f of getGameFilesToCopy()) fs.writeFileSync(path.join(d, f), `{"mine":"${f}"}`);
  run(d);
  for (const f of getGameFilesToCopy()) {
    assert.equal(fs.readFileSync(live(d, f), "utf8"), fs.readFileSync(path.join(SeedDir, f), "utf8"), f);
    assert.equal(fs.readFileSync(path.join(d, f), "utf8"), `{"mine":"${f}"}`);
  }
});

test("existing live files are untouched", () => {
  const d = mkRoot("liveonly");
  fs.mkdirSync(path.join(d, "live"));
  fs.writeFileSync(live(d, "quests.json"), '["live"]');
  run(d);
  assert.equal(fs.readFileSync(live(d, "quests.json"), "utf8"), '["live"]');
  assert.equal(fs.readFileSync(live(d, "summary.json"), "utf8"), fs.readFileSync(path.join(SeedDir, "summary.json"), "utf8"));
});

test("live/ that is a symlink stops startup and writes nothing through the link", () => {
  const d = mkRoot("livelink");
  const target = path.join(tmpDataDir, "livelink-target");
  fs.mkdirSync(target);
  fs.symlinkSync(target, path.join(d, "live"));
  assert.throws(() => run(d), /symlink/);
  assert.deepEqual(fs.readdirSync(target), []);
});

test("live that is a regular file gives a clear error", () => {
  const d = mkRoot("livefile");
  fs.writeFileSync(path.join(d, "live"), "x");
  assert.throws(() => run(d), /not a folder/);
});

test("dangling symlink at live/<file> stops startup and is left alone", () => {
  const d = mkRoot("dangling");
  fs.mkdirSync(path.join(d, "live"));
  fs.symlinkSync(path.join(d, "nowhere.json"), live(d, "quests.json"));
  assert.throws(() => run(d), /dangling symlink.*reads and writes/);
  assert.ok(fs.lstatSync(live(d, "quests.json")).isSymbolicLink());
  assert.equal(fs.existsSync(path.join(d, "nowhere.json")), false);
});

test("running twice changes nothing", () => {
  const d = mkRoot("twice");
  run(d);
  fs.writeFileSync(live(d, "quests.json"), '["edited"]');
  const out = run(d);
  assert.equal(fs.readFileSync(live(d, "quests.json"), "utf8"), '["edited"]');
  assert.equal(out.length, 0);
});

test("ensureDataFiles names a missing seed file", () => {
  assert.throws(() => ensureDataFiles(path.join(tmpDataDir, "x"), path.join(tmpDataDir, "noseed")), /Missing seed file/);
});
