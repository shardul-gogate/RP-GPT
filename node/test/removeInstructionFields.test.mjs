// V2-S16: the one-off exec/remove-instruction-fields.mjs.
import "./helpers.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../exec/remove-instruction-fields.mjs");
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
const md5 = (f) => crypto.createHash("md5").update(fs.readFileSync(f)).digest("hex");
const withOld = { ollamaModel: "m", systemInstructions: "OLD\nTEXT", summaryInstructions: "S", genre: "Noir", options: { num_ctx: 100 } };

const make = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rpgpt-rif-"));
  const data = path.join(root, "data");
  for (const d of ["live", "saved_games/a", "saved_games/b"]) fs.mkdirSync(path.join(data, d), { recursive: true });
  fs.writeFileSync(path.join(data, "live/ollamasettings.json"), JSON.stringify(withOld, null, 2));
  fs.writeFileSync(path.join(data, "live/summary.json"), "[]");
  fs.writeFileSync(path.join(data, "saved_games/a/ollamasettings.json"), JSON.stringify(withOld));
  fs.writeFileSync(path.join(data, "saved_games/b/ollamasettings.json"), JSON.stringify({ ollamaModel: "m", options: {} }));
  fs.writeFileSync(path.join(data, "saved_games/a/summary.json"), "[]");
  return { root, data, backup: path.join(root, "backup") };
};

test("it removes both fields from live and every save, backs the originals up, and changes nothing else", () => {
  const { root, data, backup } = make();
  const others = ["live/summary.json", "saved_games/a/summary.json", "saved_games/b/ollamasettings.json"].map((f) => [f, md5(path.join(data, f))]);
  const original = fs.readFileSync(path.join(data, "live/ollamasettings.json"), "utf8");
  const r = run(data, backup);
  assert.equal(r.status, 0, r.stderr);
  const { systemInstructions: _a, summaryInstructions: _b, ...rest } = withOld;
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data, "live/ollamasettings.json"), "utf8")), rest);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data, "saved_games/a/ollamasettings.json"), "utf8")), rest);
  assert.equal(fs.readFileSync(path.join(data, "live/ollamasettings.json"), "utf8"), JSON.stringify(rest, null, 2), "the layout is kept");
  assert.equal(fs.readFileSync(path.join(backup, "live/ollamasettings.json"), "utf8"), original);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(backup, "saved_games/a/ollamasettings.json"), "utf8")), withOld);
  assert.ok(!fs.existsSync(path.join(backup, "saved_games/b")), "a file without the fields is not backed up");
  for (const [f, sum] of others) assert.equal(md5(path.join(data, f)), sum, f);
  assert.deepEqual(fs.readdirSync(path.join(data, "live")).sort(), ["ollamasettings.json", "summary.json"], "no stray file");
  assert.ok(!("persona" in rest) && !("houseRules" in rest));
  fs.rmSync(root, { recursive: true, force: true });
});

test("a second run changes nothing and keeps the first backup", () => {
  const { root, data, backup } = make();
  assert.equal(run(data, backup).status, 0);
  const sums = ["live/ollamasettings.json", "saved_games/a/ollamasettings.json"].map((f) => md5(path.join(data, f)));
  const r = run(data, backup);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /0 file\(s\) changed/);
  assert.deepEqual(["live/ollamasettings.json", "saved_games/a/ollamasettings.json"].map((f) => md5(path.join(data, f))), sums);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(backup, "live/ollamasettings.json"), "utf8")), withOld);
  fs.rmSync(root, { recursive: true, force: true });
});

test("a symlinked file or folder is reported and left alone, and the exit code is 1", () => {
  const { root, data, backup } = make();
  const target = path.join(root, "elsewhere.json");
  fs.writeFileSync(target, JSON.stringify(withOld));
  fs.rmSync(path.join(data, "saved_games/b/ollamasettings.json"));
  fs.symlinkSync(target, path.join(data, "saved_games/b/ollamasettings.json"));
  const r = run(data, backup);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /saved_games\/b: NOT changed/);
  assert.deepEqual(JSON.parse(fs.readFileSync(target, "utf8")), withOld, "nothing is written through the link");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data, "live/ollamasettings.json"), "utf8")).ollamaModel, "m");
  assert.ok(!("systemInstructions" in JSON.parse(fs.readFileSync(path.join(data, "live/ollamasettings.json"), "utf8"))), "the others are still done");
  fs.rmSync(root, { recursive: true, force: true });
});

test("a backup folder inside the data folder is refused", () => {
  const { root, data } = make();
  const r = run(data, path.join(data, "bk"));
  assert.equal(r.status, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(data, "live/ollamasettings.json"), "utf8")), withOld);
  fs.rmSync(root, { recursive: true, force: true });
});

// Review r1 N9: an existing backup copy is kept, never overwritten.
test("when the fields come back and the script runs again, the backup still holds the first original", () => {
  const { root, data, backup } = make();
  assert.equal(run(data, backup).status, 0);
  fs.writeFileSync(path.join(data, "live/ollamasettings.json"), JSON.stringify({ ...withOld, systemInstructions: "SECOND" }, null, 2));
  assert.equal(run(data, backup).status, 0);
  assert.ok(!("systemInstructions" in JSON.parse(fs.readFileSync(path.join(data, "live/ollamasettings.json"), "utf8"))));
  assert.equal(JSON.parse(fs.readFileSync(path.join(backup, "live/ollamasettings.json"), "utf8")).systemInstructions, "OLD\nTEXT");
  fs.rmSync(root, { recursive: true, force: true });
});
