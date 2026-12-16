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
