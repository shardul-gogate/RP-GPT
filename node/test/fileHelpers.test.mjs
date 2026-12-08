import { tmpDataDir, cleanup } from "./helpers.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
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

test("legacy-only: files are copied into live/, legacy stays byte-identical, one log line", () => {
  const d = mkRoot("legacy");
  for (const f of getGameFilesToCopy()) fs.writeFileSync(path.join(d, f), `{"mine":"${f}"}`);
  const out = run(d);
  for (const f of getGameFilesToCopy()) {
    assert.equal(fs.readFileSync(live(d, f), "utf8"), `{"mine":"${f}"}`);
    assert.equal(fs.readFileSync(path.join(d, f), "utf8"), `{"mine":"${f}"}`);
  }
  const copied = out.filter(([, m]) => /^Copied /.test(m));
  assert.equal(copied.length, 1);
  assert.match(copied[0][1], /deleted by hand/);
});

test("live-only: live files are untouched and no migration is logged", () => {
  const d = mkRoot("liveonly");
  fs.mkdirSync(path.join(d, "live"));
  fs.writeFileSync(live(d, "quests.json"), '["live"]');
  const out = run(d);
  assert.equal(fs.readFileSync(live(d, "quests.json"), "utf8"), '["live"]');
  assert.equal(out.some(([, m]) => /^Copied /.test(m)), false);
});

test("both present: live wins and the legacy file is unchanged", () => {
  const d = mkRoot("both");
  fs.mkdirSync(path.join(d, "live"));
  fs.writeFileSync(path.join(d, "quests.json"), '["legacy"]');
  fs.writeFileSync(live(d, "quests.json"), '["live"]');
  run(d);
  assert.equal(fs.readFileSync(live(d, "quests.json"), "utf8"), '["live"]');
  assert.equal(fs.readFileSync(path.join(d, "quests.json"), "utf8"), '["legacy"]');
});

test("partial: legacy copied where live is missing, seed used where neither exists", () => {
  const d = mkRoot("partial");
  fs.writeFileSync(path.join(d, "quests.json"), '["legacy"]');
  run(d);
  assert.equal(fs.readFileSync(live(d, "quests.json"), "utf8"), '["legacy"]');
  assert.equal(fs.readFileSync(live(d, "summary.json"), "utf8"), fs.readFileSync(path.join(SeedDir, "summary.json"), "utf8"));
});

test("corrupt legacy file: no crash, warning names it, not copied, seed used, legacy untouched", () => {
  const d = mkRoot("corrupt");
  fs.writeFileSync(path.join(d, "quests.json"), "{broken");
  const out = run(d);
  assert.ok(out.some(([k, m]) => k === "warn" && m.includes(path.join(d, "quests.json"))));
  assert.equal(fs.readFileSync(live(d, "quests.json"), "utf8"), fs.readFileSync(path.join(SeedDir, "quests.json"), "utf8"));
  assert.equal(fs.readFileSync(path.join(d, "quests.json"), "utf8"), "{broken");
});

test("symlinked legacy file is not followed: seed is used, target untouched", () => {
  const d = mkRoot("symlink");
  const outside = path.join(tmpDataDir, "outside-secret.json");
  fs.writeFileSync(outside, '["secret"]');
  fs.symlinkSync(outside, path.join(d, "quests.json"));
  const out = run(d);
  assert.notEqual(fs.readFileSync(live(d, "quests.json"), "utf8"), '["secret"]');
  assert.ok(out.some(([k]) => k === "warn"));
  assert.equal(fs.readFileSync(outside, "utf8"), '["secret"]');
});

test("live/ that is a symlink: warning, nothing written through the link", () => {
  const d = mkRoot("livelink");
  const target = path.join(tmpDataDir, "livelink-target");
  fs.mkdirSync(target);
  fs.writeFileSync(path.join(d, "quests.json"), '["legacy"]');
  fs.symlinkSync(target, path.join(d, "live"));
  const out = run(d);
  assert.deepEqual(fs.readdirSync(target), []);
  assert.ok(out.some(([k, m]) => k === "warn" && m.includes("symlink")));
});

test("live that is a regular file gives a clear error", () => {
  const d = mkRoot("livefile");
  fs.writeFileSync(path.join(d, "live"), "x");
  assert.throws(() => run(d), /not a folder/);
});

test("dangling symlink at live/<file> is warned about and left alone", () => {
  const d = mkRoot("dangling");
  fs.mkdirSync(path.join(d, "live"));
  fs.symlinkSync(path.join(d, "nowhere.json"), live(d, "quests.json"));
  const out = run(d);
  assert.ok(out.some(([k, m]) => k === "warn" && m.includes("dangling")));
  assert.ok(fs.lstatSync(live(d, "quests.json")).isSymbolicLink());
  assert.equal(fs.existsSync(path.join(d, "nowhere.json")), false);
});

test("migration does not depend on the current directory", () => {
  const d = mkRoot("cwd");
  fs.writeFileSync(path.join(d, "quests.json"), '["legacy"]');
  const prev = process.cwd();
  process.chdir(os.tmpdir());
  try { run(d); } finally { process.chdir(prev); }
  assert.equal(fs.readFileSync(live(d, "quests.json"), "utf8"), '["legacy"]');
});

test("running twice changes nothing", () => {
  const d = mkRoot("twice");
  fs.writeFileSync(path.join(d, "quests.json"), '["legacy"]');
  run(d);
  fs.writeFileSync(live(d, "quests.json"), '["edited"]');
  const out = run(d);
  assert.equal(fs.readFileSync(live(d, "quests.json"), "utf8"), '["edited"]');
  assert.equal(out.length, 0);
});

test("ensureDataFiles names a missing seed file", () => {
  assert.throws(() => ensureDataFiles(path.join(tmpDataDir, "x"), path.join(tmpDataDir, "noseed")), /Missing seed file/);
});
