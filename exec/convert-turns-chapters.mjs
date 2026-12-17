// One-off for V2-S2a (and for older copies of the repo): rewrites progress.json and summary.json in <dataDir>/live and <dataDir>/saved_games/*
// to the turn format (V2_PLAN §2).
//   progress: ["text", ...] -> { schemaVersion: 2, turns: [{ id: "t_...", role, text, createdAt, updatedAt }] }
//   summary:  [{ text, lastIndex }] -> [{ id: "c_...", fromTurnId, toTurnId, text, updatedAt, source: "user", edited: false, rev: 1 }]  (the last three are V2-S9's)
//             a chapter covers the turns after the previous chapter's lastIndex up to its own lastIndex (the same turns the old prompt skipped).
// One conversion time is used for the whole run: the createdAt and updatedAt of every turn and the updatedAt of every chapter,
// so no converted chapter is shown as "edited after summary".
// Old transcripts have no roles. Roles alternate user, assistant, user, ... from the first message; a transcript that used Continue
// (two assistant replies in a row) gets the wrong role from that point on. Nothing else reads the role before V2-S2b.
// A chapter whose lastIndex is past the end is clamped to the last turn. A summary that cannot be expressed as ranges (no turns,
// a lastIndex that does not rise, a non-integer) leaves BOTH files of that folder untouched and is reported; the exit code is 1.
// The new files are checked with the server's validators before they are written. Only text and lastIndex of old chapters are kept.
// Usage: node exec/convert-turns-chapters.mjs <dataDir>      (idempotent; back the folder up first)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const { validateProgress, validateSummary } = await import(new URL("../node/utils/turnValidator.js", import.meta.url));

const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
const newId = (prefix, used) => {
  for (;;) {
    const id = prefix + Array.from(crypto.randomBytes(8), (b) => chars[b % chars.length]).join("");
    if (!used.has(id)) { used.add(id); return id; }
  }
};

const isOldProgress = (v) => Array.isArray(v);
const isOldSummary = (v) => Array.isArray(v) && v.some((c) => c && typeof c === "object" && !Array.isArray(c) && !("id" in c));

// progress and summary go together: chapters need the turn ids. `now` is the one conversion time.
export const convertFolder = (progress, summary, now) => {
  let out = progress;
  if (isOldProgress(progress)) {
    if (!progress.every((m) => typeof m === "string")) throw new Error("progress has an entry that is not text");
    const used = new Set();
    out = { schemaVersion: 2, turns: progress.map((text, i) => ({ id: newId("t_", used), role: i % 2 === 0 ? "user" : "assistant", text, createdAt: now, updatedAt: now })) };
  }
  let chapters = summary;
  if (isOldSummary(summary)) {
    if (summary.some((c) => c && typeof c === "object" && "id" in c)) throw new Error("summary mixes converted chapters (with id) and old ones (with lastIndex); fix the file by hand");
    if (!summary.every((c) => c && typeof c === "object" && !Array.isArray(c) && typeof c.text === "string")) throw new Error("summary has an entry that is not a chapter with text");
    const turns = out.turns;
    if (turns?.length === 0) throw new Error("summary has chapters but the transcript has no turns");
    const used = new Set();
    let prevEnd = -1;
    chapters = summary.map((old, n) => {
      if (!Number.isInteger(old.lastIndex) || old.lastIndex < 0) throw new Error(`chapter ${n + 1} has no usable lastIndex`);
      const end = Math.min(old.lastIndex, turns.length - 1);
      if (end <= prevEnd) throw new Error(`chapter ${n + 1} (lastIndex ${old.lastIndex}) covers no turns after chapter ${n}`);
      const chapter = { id: newId("c_", used), fromTurnId: turns[prevEnd + 1].id, toTurnId: turns[end].id, text: old.text, updatedAt: now, source: "user", edited: false, rev: 1 };
      prevEnd = end;
      return chapter;
    });
  }
  const bad = validateProgress(out) || validateSummary(chapters);
  if (bad) throw new Error(bad);
  return { progress: out, summary: chapters };
};

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dataDir = path.resolve(process.argv[2] ?? "");
  if (!process.argv[2] || !fs.existsSync(dataDir)) { console.error("Usage: node exec/convert-turns-chapters.mjs <dataDir>"); process.exit(1); }
  const folders = [path.join(dataDir, "live")];
  const saves = path.join(dataDir, "saved_games");
  if (fs.existsSync(saves)) for (const e of fs.readdirSync(saves, { withFileTypes: true })) if (e.isDirectory()) folders.push(path.join(saves, e.name));
  const now = new Date().toISOString();
  let failed = 0, converted = 0;
  for (const dir of folders) {
    const pPath = path.join(dir, "progress.json");
    const sPath = path.join(dir, "summary.json");
    try {
      const pText = fs.existsSync(pPath) ? fs.readFileSync(pPath, "utf8") : null;
      const sText = fs.existsSync(sPath) ? fs.readFileSync(sPath, "utf8") : null;
      if (pText === null && sText === null) continue;
      const progress = pText === null ? { schemaVersion: 2, turns: [] } : JSON.parse(pText);
      const summary = sText === null ? [] : JSON.parse(sText);
      const out = convertFolder(progress, summary, now);
      const writes = [];
      if (pText !== null && JSON.stringify(out.progress) !== JSON.stringify(progress)) writes.push([pPath, out.progress]);
      if (sText !== null && JSON.stringify(out.summary) !== JSON.stringify(summary)) writes.push([sPath, out.summary]);
      if (!writes.length) { console.log(`${dir}: already converted`); continue; }
      const tmps = writes.map(([p, data]) => { const tmp = `${p}.${process.pid}.tmp`; fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8"); return [tmp, p]; });
      for (const [tmp, p] of tmps) fs.renameSync(tmp, p);
      console.log(`${dir}: converted ${writes.map(([p]) => path.basename(p)).join(" and ")}`);
      converted++;
    } catch (err) {
      console.error(`${dir}: NOT converted: ${err.message}`);
      failed++;
    }
  }
  console.log(`done, ${converted} folder(s) converted, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
