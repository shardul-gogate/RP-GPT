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

test("ensureDataFiles creates every missing file from the seed", () => {
  const d = path.join(tmpDataDir, "fresh");
  ensureDataFiles(d, SeedDir);
  for (const f of getGameFilesToCopy()) {
    assert.equal(fs.readFileSync(path.join(d, f), "utf8"), fs.readFileSync(path.join(SeedDir, f), "utf8"), f);
  }
});

test("ensureDataFiles never overwrites an existing file", () => {
  const d = path.join(tmpDataDir, "existing");
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, "quests.json"), '["mine"]');
  ensureDataFiles(d, SeedDir);
  assert.equal(fs.readFileSync(path.join(d, "quests.json"), "utf8"), '["mine"]');
  assert.ok(fs.existsSync(path.join(d, "gamestate.json")), "other files still seeded");
});

test("ensureDataFiles names a missing seed file", () => {
  assert.throws(() => ensureDataFiles(path.join(tmpDataDir, "x"), path.join(tmpDataDir, "noseed")), /Missing seed file/);
});
