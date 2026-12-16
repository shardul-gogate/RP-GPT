// One-off for V2-S1 (and for older copies of the repo): gives every plot point and quest in <dataDir>/live and <dataDir>/saved_games/* an id.
// Usage: node add-ids.mjs <dataDir>      (idempotent; items that already have an id are kept)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const dataDir = path.resolve(process.argv[2] ?? "");
if (!process.argv[2] || !fs.existsSync(dataDir)) { console.error("Usage: node add-ids.mjs <dataDir>"); process.exit(1); }

const folders = [path.join(dataDir, "live")];
const saves = path.join(dataDir, "saved_games");
if (fs.existsSync(saves)) for (const e of fs.readdirSync(saves, { withFileTypes: true })) if (e.isDirectory()) folders.push(path.join(saves, e.name));

let changed = 0;
for (const dir of folders) {
  for (const file of ["plotpoints.json", "quests.json"]) {
    const p = path.join(dir, file);
    if (!fs.existsSync(p)) continue;
    let items;
    try { items = JSON.parse(fs.readFileSync(p, "utf8")); } catch { console.error(`skip ${p}: not valid JSON`); continue; }
    if (!Array.isArray(items)) { console.error(`skip ${p}: not an array`); continue; }
    const seen = new Set();
    let n = 0;
    for (const item of items) {
      if (typeof item.id !== "string" || item.id.trim() === "" || seen.has(item.id)) { item.id = crypto.randomUUID(); n++; }
      seen.add(item.id);
    }
    if (!n) continue;
    // id first in each object, like the seeds
    const out = items.map(({ id, ...rest }) => ({ id, ...rest }));
    const tmp = `${p}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(out, null, 2), "utf8");
    fs.renameSync(tmp, p);
    console.log(`${p}: ${n} id(s) added`);
    changed += n;
  }
}
console.log(`done, ${changed} id(s) added`);
