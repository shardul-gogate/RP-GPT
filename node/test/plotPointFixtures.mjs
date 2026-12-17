// Builders for valid typed plot points, so tests change only the field they are about.
const meta = { rev: 1, locked: false, archived: false, source: "user", createdAt: "2026-12-16T00:00:00.000Z", updatedAt: "2026-12-16T00:00:00.000Z" };
export const character = (id = "pp_char0001", extra = {}) => ({
  id, type: "character", ...meta, name: "Mira", aliases: [], age: "", skills: [], traits: [], appearance: "", goal: "", description: "", pinned: false, ...extra,
});
export const location = (id = "pp_loca0001", extra = {}) => ({ id, type: "location", ...meta, name: "Old Mill", aliases: [], ambience: "", ...extra });
export const storyByte = (id = "pp_byte0001", extra = {}) => ({
  id, type: "story_byte", ...meta, plot: "Something happened.", timestamp: { year: "", day: "", timeOfDay: "" },
  locationId: "", characterIds: [], turnId: "", legacyKeywords: [], ...extra,
});

// Game state and quest builders (V2-S4).
export const gameState = (extra = {}) => ({ schemaVersion: 2, timeOfDay: "Evening", day: "Third day", year: "412", currentLocationId: "", presentCharacterIds: [], revision: 1, ...extra });
export const quest = (id = "q_quest001", extra = {}) => ({
  id, rev: 1, name: "Find the key", description: "", state: "Active", objectives: [], locked: false, source: "user", ...extra,
});
export const objective = (id = "o_obje0001", extra = {}) => ({ id, text: "Look in the mill", state: "pending", ...extra });

// Turn and chapter builders (V2-S2a).
const T0 = "2026-12-16T10:00:00.000Z";
export const turn = (id = "t_turn0001", extra = {}) => ({ id, role: "user", text: "I open the door.", createdAt: T0, updatedAt: T0, ...extra });
export const progress = (...turns) => ({ schemaVersion: 2, turns });
export const chapter = (id = "c_chap0001", extra = {}) => ({ id, fromTurnId: "t_turn0001", toTurnId: "t_turn0002", text: "They met.", updatedAt: T0, source: "user", edited: false, rev: 1, ...extra });
