// One-off for V2-S16: removes systemInstructions and summaryInstructions from <dataDir>/live/ollamasettings.json and from every
// <dataDir>/saved_games/<name>/ollamasettings.json. Nothing else changes: persona, genre and houseRules are not set (absent persona means the game master).
// First it copies each file it is about to change to <backupDir>/<live|saved_games/name>/ollamasettings.json (default /tmp/rpgpt-live-backup-v2s16, never into
// <dataDir>); an existing backup copy is kept, never overwritten. A folder or file that is a symlink, not a regular file, or resolves outside <dataDir> is
// reported and left alone. The result is written through a temp file and a rename. Idempotent: a file without the two fields is not touched.
// The exit code is 1 if any file failed.
// Usage: node exec/remove-instruction-fields.mjs <dataDir> [backupDir]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const Removed = ["systemInstructions", "summaryInstructions"];
const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// settings: the parsed file. Returns it without the two fields (same content when neither is there).
export const removeFields = (settings) => {
  if (!isPlain(settings)) throw new Error("ollamasettings.json is not an object");
  return Object.fromEntries(Object.entries(settings).filter(([k]) => !Removed.includes(k)));
};

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (!process.argv[2] || !fs.existsSync(process.argv[2])) { console.error("Usage: node exec/remove-instruction-fields.mjs <dataDir> [backupDir]"); process.exit(1); }
  const dataDir = fs.realpathSync(process.argv[2]);
  const backupDir = path.resolve(process.argv[3] ?? "/tmp/rpgpt-live-backup-v2s16");
  if (backupDir === dataDir || backupDir.startsWith(dataDir + path.sep)) { console.error("The backup folder must be outside the data folder."); process.exit(1); }
  const folders = [["live", path.join(dataDir, "live")]];
  const saves = path.join(dataDir, "saved_games");
  if (fs.existsSync(saves)) for (const e of fs.readdirSync(saves, { withFileTypes: true })) if (e.isDirectory() || e.isSymbolicLink()) folders.push([path.join("saved_games", e.name), path.join(saves, e.name)]);
  let failed = 0, changed = 0;
  for (const [rel, dir] of folders) {
    const file = path.join(dir, "ollamasettings.json");
    try {
      if (!fs.existsSync(dir) || fs.lstatSync(dir).isSymbolicLink()) throw new Error("the folder is missing or a symlink");
      if (!fs.existsSync(file)) continue;
      const st = fs.lstatSync(file);
      if (st.isSymbolicLink() || !st.isFile()) throw new Error("ollamasettings.json is a symlink or not a regular file");
      if (!fs.realpathSync(file).startsWith(dataDir + path.sep)) throw new Error("ollamasettings.json resolves outside the data folder");
      const text = fs.readFileSync(file, "utf8");
      const before = JSON.parse(text);
      const after = removeFields(before);
      if (Object.keys(after).length === Object.keys(before).length) { console.log(`${rel}: nothing to remove`); continue; }
      const copy = path.join(backupDir, rel, "ollamasettings.json");
      if (!fs.existsSync(copy)) { fs.mkdirSync(path.dirname(copy), { recursive: true }); fs.copyFileSync(file, copy); }
      // Keep the file's own layout: a file written with 2-space indent stays so, and a final new line is kept.
      const indent = text.startsWith("{\n  \"") ? 2 : text.startsWith("{\"") ? 0 : 2;
      const out = JSON.stringify(after, null, indent) + (text.endsWith("\n") ? "\n" : "");
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, out, "utf8");
      fs.renameSync(tmp, file);
      console.log(`${rel}/ollamasettings.json: removed ${Removed.filter((k) => k in before).join(", ")}`);
      changed++;
    } catch (err) {
      console.error(`${rel}: NOT changed: ${err.message}`);
      failed++;
    }
  }
  console.log(`done, ${changed} file(s) changed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
