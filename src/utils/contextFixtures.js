// Shared builders for the context builder tests. Not a test file.
import { buildContext, countWords } from "./context";
import { buildRules } from "./rules";

export const T0 = "2026-12-16T10:00:00.000Z";
export const words = (n, w = "w") => Array(n).fill(w).join(" ");
let seq = 0;
const pid = () => `pp_${String(++seq).padStart(8, "0")}`;
const base = (o) => ({ id: pid(), rev: 1, locked: false, archived: false, sample: false, source: "user", createdAt: T0, updatedAt: T0, ...o });
export const char = (name, o = {}) => base({ type: "character", name, aliases: [], age: "", skills: [], traits: [], appearance: "", goal: "", description: "", pinned: false, ...o });
export const loc = (name, o = {}) => base({ type: "location", name, aliases: [], ambience: "", ...o });
export const byte = (plot, o = {}) => base({ type: "story_byte", plot, timestamp: { year: "", day: "", timeOfDay: "" }, locationId: "", characterIds: [], turnId: "", legacyKeywords: [], ...o });
export const quest = (name, o = {}) => ({ id: `q_${name}`, name, state: "Active", description: "", objectives: [], sample: false, ...o });
// Turns by text: even index is the player, odd the narrator. Ids are t_00000000, t_00000001, ...
export const tid = (i) => `t_${String(i).padStart(8, "0")}`;
export const T = (texts) => texts.map((text, i) => ({ id: tid(i), role: i % 2 ? "assistant" : "user", text, createdAt: T0, updatedAt: T0 }));
export const chapter = (text, from, to) => ({ id: "c_00000001", fromTurnId: tid(from), toTurnId: tid(to), text, updatedAt: T0 });
export const gs = (o = {}) => ({ timeOfDay: "", day: "", year: "", currentLocationId: "", presentCharacterIds: [], ...o });
// The fixed Rules text (Persona and Common) is about 190 words and cannot be shortened by a test. To make the Rules text longer by n words,
// spread extra(n) into the settings (it uses house rules, at most 1000 characters, so n is at most 500).
export const BASE_RULES = countWords(buildRules({}).text);
export const extra = (n) => ({ houseRules: words(n, "r") });
export const build = (o) => buildContext({ settings: {}, ...o });
export const sec = (r, key) => r.sections.find((s) => s.key === key);
export const sys = (r) => r.messages[0].content;
export const labels = (r, key) => sec(r, key).included.map((i) => i.label);
