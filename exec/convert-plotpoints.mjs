// One-off for V2-S3 (and for older copies of the repo): rewrites plotpoints.json in <dataDir>/live and <dataDir>/saved_games/* from the
// old shape { id, description, triggers, sample? } to typed plot points. Every old plot point becomes a Story Byte; its trigger words
// are kept as `legacyKeywords`. Nothing is dropped: a description over 600 characters is split into several Story Bytes (same keywords).
// Triggers are trimmed and de-duplicated (the old matcher used the raw string, so a padded trigger such as " the " was narrower than the trimmed one).
// A trigger that is not a string stops the file. A trigger that does not fit (over 40 characters, or more than 50 of them) stops that file, which is left untouched.
// Typed items are kept as they are, so a typed item with padded or duplicate list items (from an early build) is not repaired and fails the validator on Load Game; fix such a file by hand.
// Usage: node exec/convert-plotpoints.mjs <dataDir>      (idempotent; typed items are kept as they are; back the folder up first)
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const { validatePlotPoints } = await import(new URL("../node/utils/plotPointValidator.js", import.meta.url));
const { PlotPointLimits: L } = await import(new URL("../node/utils/constants.js", import.meta.url));

const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
const newId = (used) => {
  for (;;) {
    const id = "pp_" + Array.from(crypto.randomBytes(8), (b) => chars[b % chars.length]).join("");
    if (!used.has(id)) { used.add(id); return id; }
  }
};

// Splits at whitespace so each part is at most `max` characters; joining the parts with a space gives the original text.
export const splitText = (text, max) => {
  const parts = [];
  let rest = text;
  while (rest.length > max) {
    let cut = rest.lastIndexOf(" ", max);
    if (cut <= 0) cut = max;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\s/, "");
  }
  parts.push(rest);
  return parts;
};

export const convertPlotPoints = (items, now = new Date().toISOString()) => {
  const used = new Set(items.filter((i) => typeof i?.id === "string").map((i) => i.id));
  const out = [];
  for (const old of items) {
    if (old && typeof old === "object" && "type" in old) { out.push(old); continue; }
    if (!old || typeof old.description !== "string" || !Array.isArray(old.triggers)) throw new Error("an entry is not an old plot point");
    const bad = old.triggers.find((t) => typeof t !== "string");
    if (bad !== undefined) throw new Error(`'${old.id}' has a trigger that is not a string: ${JSON.stringify(bad)}`);
    const keywords = [...new Set(old.triggers.map((t) => t.trim()).filter(Boolean))];
    if (keywords.length > L.legacyKeywordsMax) throw new Error(`'${old.id}' has ${keywords.length} trigger words (limit ${L.legacyKeywordsMax})`);
    const long = keywords.find((k) => k.length > L.listItemMax);
    if (long) throw new Error(`'${old.id}' has a trigger word over ${L.listItemMax} characters: ${long}`);
    splitText(old.description, L.textMax).forEach((plot) => {
      out.push({
        id: newId(used), type: "story_byte", rev: 1, locked: false, archived: false,
        ...(old.sample ? { sample: true } : {}),
        source: "user", createdAt: now, updatedAt: now,
        plot, timestamp: { year: "", day: "", timeOfDay: "" }, locationId: "", characterIds: [], turnId: "", legacyKeywords: keywords,
      });
    });
  }
  const invalid = validatePlotPoints(out);
  if (invalid) throw new Error(invalid);
  return out;
};

const isMain = process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const dataDir = path.resolve(process.argv[2] ?? "");
  if (!process.argv[2] || !fs.existsSync(dataDir)) { console.error("Usage: node exec/convert-plotpoints.mjs <dataDir>"); process.exit(1); }
  const folders = [path.join(dataDir, "live")];
  const saves = path.join(dataDir, "saved_games");
  if (fs.existsSync(saves)) for (const e of fs.readdirSync(saves, { withFileTypes: true })) if (e.isDirectory()) folders.push(path.join(saves, e.name));
  let failed = 0, converted = 0;
  for (const dir of folders) {
    const p = path.join(dir, "plotpoints.json");
    if (!fs.existsSync(p)) continue;
    try {
      const items = JSON.parse(fs.readFileSync(p, "utf8"));
      if (!Array.isArray(items)) throw new Error("not an array");
      if (items.every((i) => i && typeof i === "object" && "type" in i)) { console.log(`${p}: already typed`); continue; }
      const out = convertPlotPoints(items);
      const tmp = `${p}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(out, null, 2), "utf8");
      fs.renameSync(tmp, p);
      console.log(`${p}: ${items.length} old plot point(s) -> ${out.length} item(s)`);
      converted++;
    } catch (err) {
      console.error(`${p}: NOT converted: ${err.message}`);
      failed++;
    }
  }
  console.log(`done, ${converted} file(s) converted, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}
