// One-off for V2-S4 (and for older copies of the repo): rewrites gamestate.json and quests.json in <dataDir>/live and <dataDir>/saved_games/*
// to the V2 shape (V2_PLAN §3.2, §3.3).
//   gamestate: { dayAndDate, timeOfDay } -> { schemaVersion: 2, timeOfDay, day: <dayAndDate>, year: "", currentLocationId: "", presentCharacterIds: [], revision: 1 }
//   quests:    { id, name, description, status, objectives: [{ name, completed }], sample? } ->
//              { id: "q_...", rev: 1, name, description, state, objectives: [{ id: "o_...", text, state }], locked: false, sample?, source: "user" }
//              status Active -> Active, Inactive -> Inactive, Finished -> Completed; completed true -> done, false -> pending.
// Only the known fields are copied; any other field on an old quest or old game state is dropped. A file that does not fit (unknown status, text over its limit) is left untouched and reported; the exit code is 1.
// Quests that already have a `state` are kept as they are. The new files are checked with the server's validators before they are written.
// Usage: node exec/convert-gamestate-quests.mjs <dataDir>      (idempotent; back the folder up first)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const { validateGameState, validateQuests } = await import(new URL("../node/utils/worldValidator.js", import.meta.url));

const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
const newId = (prefix, used) => {
  for (;;) {
    const id = prefix + Array.from(crypto.randomBytes(8), (b) => chars[b % chars.length]).join("");
    if (!used.has(id)) { used.add(id); return id; }
  }
};

const questStates = { Active: "Active", Inactive: "Inactive", Finished: "Completed" };

export const convertGameState = (old) => {
  if (old && typeof old === "object" && "schemaVersion" in old) return old;
  if (!old || typeof old !== "object" || typeof old.dayAndDate !== "string" || typeof old.timeOfDay !== "string") throw new Error("not an old game state");
  const out = { schemaVersion: 2, timeOfDay: old.timeOfDay, day: old.dayAndDate, year: "", currentLocationId: "", presentCharacterIds: [], revision: 1 };
  const invalid = validateGameState(out);
  if (invalid) throw new Error(invalid);
  return out;
};

export const convertQuests = (items) => {
  const used = new Set();
  const out = items.map((old) => {
    if (old && typeof old === "object" && "state" in old) { used.add(old.id); return old; }
    if (!old || typeof old !== "object" || typeof old.name !== "string" || !Array.isArray(old.objectives)) throw new Error("an entry is not an old quest");
    const state = questStates[old.status];
    if (!state) throw new Error(`'${old.name}' has an unknown status ${JSON.stringify(old.status)}`);
    return {
      id: newId("q_", used), rev: 1, name: old.name, description: old.description ?? "", state,
      objectives: old.objectives.map((o) => ({ id: newId("o_", used), text: o.name, state: o.completed ? "done" : "pending" })),
      locked: false, ...(old.sample ? { sample: true } : {}), source: "user",
    };
  });
  const invalid = validateQuests(out);
  if (invalid) throw new Error(invalid);
  return out;
};

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dataDir = path.resolve(process.argv[2] ?? "");
  if (!process.argv[2] || !fs.existsSync(dataDir)) { console.error("Usage: node exec/convert-gamestate-quests.mjs <dataDir>"); process.exit(1); }
  const folders = [path.join(dataDir, "live")];
  const saves = path.join(dataDir, "saved_games");
  if (fs.existsSync(saves)) for (const e of fs.readdirSync(saves, { withFileTypes: true })) if (e.isDirectory()) folders.push(path.join(saves, e.name));
  let failed = 0, converted = 0;
  const jobs = [["gamestate.json", convertGameState], ["quests.json", convertQuests]];
  for (const dir of folders) {
    for (const [file, convert] of jobs) {
      const p = path.join(dir, file);
      if (!fs.existsSync(p)) continue;
      try {
        const before = fs.readFileSync(p, "utf8");
        const out = convert(JSON.parse(before));
        const text = JSON.stringify(out, null, 2);
        if (JSON.stringify(JSON.parse(before), null, 2) === text) { console.log(`${p}: already converted`); continue; }
        const tmp = `${p}.${process.pid}.tmp`;
        fs.writeFileSync(tmp, text, "utf8");
        fs.renameSync(tmp, p);
        console.log(`${p}: converted`);
        converted++;
      } catch (err) {
        console.error(`${p}: NOT converted: ${err.message}`);
        failed++;
      }
    }
  }
  console.log(`done, ${converted} file(s) converted, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
