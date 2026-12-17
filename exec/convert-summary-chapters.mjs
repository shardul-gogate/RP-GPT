// One-off for V2-S9: rewrites summary.json in <dataDir>/live and <dataDir>/saved_games/* so every chapter has the new fields.
//   { id, fromTurnId, toTurnId, text, updatedAt }  ->  { ..., source: "user", edited: false, rev: 1 }
// A chapter that was written before V2-S9 was written or pasted by the owner, so its source is "user". Chapters that already have the three fields are
// left alone, so the script is idempotent. Old lastIndex chapters are refused (run exec/convert-turns-chapters.mjs first).
// The result is checked with the server's validator before it is written, through a temp file and a rename. A folder, or a summary.json, that is a
// symlink (or resolves outside <dataDir>) is skipped and reported: nothing is ever written through a link. The exit code is 1 if any folder failed.
// Usage: node exec/convert-summary-chapters.mjs <dataDir>      (back the folder up first)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const { validateSummary } = await import(new URL("../node/utils/turnValidator.js", import.meta.url));

const isPlain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

// chapters: the parsed summary.json. Returns the chapters in the new shape (the same array contents when nothing is missing).
export const convertChapters = (chapters) => {
  if (!Array.isArray(chapters)) throw new Error("summary.json is not an array");
  const out = chapters.map((c) => {
    if (!isPlain(c)) throw new Error("a chapter is not an object");
    if ("lastIndex" in c) throw new Error("a chapter has lastIndex: run exec/convert-turns-chapters.mjs first");
    return { ...c, ...("source" in c ? {} : { source: "user" }), ...("edited" in c ? {} : { edited: false }), ...("rev" in c ? {} : { rev: 1 }) };
  });
  const bad = validateSummary(out);
  if (bad) throw new Error(bad);
  return out;
};

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (!process.argv[2] || !fs.existsSync(process.argv[2])) { console.error("Usage: node exec/convert-summary-chapters.mjs <dataDir>"); process.exit(1); }
  const dataDir = fs.realpathSync(process.argv[2]);
  const folders = [path.join(dataDir, "live")];
  const saves = path.join(dataDir, "saved_games");
  if (fs.existsSync(saves)) for (const e of fs.readdirSync(saves, { withFileTypes: true })) if (e.isDirectory() || e.isSymbolicLink()) folders.push(path.join(saves, e.name));
  let failed = 0, converted = 0;
  for (const dir of folders) {
    const file = path.join(dir, "summary.json");
    try {
      if (!fs.existsSync(dir) || fs.lstatSync(dir).isSymbolicLink()) throw new Error("the folder is missing or a symlink");
      if (!fs.existsSync(file)) continue;
      if (fs.lstatSync(file).isSymbolicLink()) throw new Error("summary.json is a symlink");
      if (!fs.realpathSync(file).startsWith(dataDir + path.sep)) throw new Error("summary.json resolves outside the data folder");
      const text = fs.readFileSync(file, "utf8");
      const before = JSON.parse(text);
      const after = convertChapters(before);
      if (JSON.stringify(after) === JSON.stringify(before)) { console.log(`${dir}: already converted`); continue; }
      const tmp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(after, null, 2), "utf8");
      fs.renameSync(tmp, file);
      console.log(`${dir}: converted ${after.length} chapter(s)`);
      converted++;
    } catch (err) {
      console.error(`${dir}: NOT converted: ${err.message}`);
      failed++;
    }
  }
  console.log(`done, ${converted} folder(s) converted, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
