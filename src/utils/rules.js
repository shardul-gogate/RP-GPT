import { PromptLimits as P } from "./constants";
import { COMMON_RULES, PersonaRules, GenreRule, PerspectiveRules, ReplyLengthRules, SHORT_REPLY_RULE } from "./instructions.mjs";

// The Rules layer of the system message (V2-S16): Common, Persona, Genre, Point of view, House rules. One pure function, shared by the
// context builder, the prompt preview and the Settings form's live preview. The rule texts are fixed constants in instructions.mjs.
// The reply length is NOT part of Rules: the player changes it often, so it goes right before the player's input (buildReplyLengthLine)
// and changing it leaves Ollama's cache of the earlier layers alone.
export { PerspectiveRules, ReplyLengthRules, SHORT_REPLY_RULE };

// The server refuses a genre with a control or format character (new line, tab, zero-width, direction marks, U+2028, U+2029, lone surrogate, no-break space).
export const BadGenreChars = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]|(?! )\p{Zs}/u;
// House rules may hold line feeds (\n) and nothing else of the above (tab, \r, U+2028 and U+2029 stay refused).
const hasBadHouseRulesChar = (text) => BadGenreChars.test(text.replaceAll("\n", ""));
export const houseRulesError = (text) => {
  if (typeof text !== "string" || hasBadHouseRulesChar(text)) return "Use plain text, with no tabs, invisible characters or odd spaces. New lines are fine.";
  return [...text.trim()].length > P.houseRulesMax ? `At most ${P.houseRulesMax} characters.` : "";
};

// The trimmed genre when it is a usable value, else "" (a stored invalid value counts as unset).
export const cleanGenre = (genre) => {
  if (typeof genre !== "string" || BadGenreChars.test(genre)) return "";
  const t = genre.trim();
  return [...t].length <= P.genreMax ? t : "";
};

// The trimmed house rules when usable, else "".
export const cleanHouseRules = (text) => (typeof text === "string" && houseRulesError(text) === "" ? text.trim() : "");

const own = (map, key) => (typeof key === "string" && Object.hasOwn(map, key) ? map[key] : "");

// "" or an invalid stored persona means the game master.
export const resolvePersona = (persona) => (P.personas.includes(persona) ? persona : "game_master");

// The reply length line ("" for normal, unset or an invalid stored value). Never throws.
export const buildReplyLengthLine = (settings) => own(ReplyLengthRules, settings?.replyLength);

// Returns { text, parts: [{ key, label, text }] }. Never throws; an unset or invalid part adds nothing.
// Common and Persona are always there. The old systemInstructions and summaryInstructions fields are ignored.
export const buildRules = (settings) => {
  const s = settings ?? {};
  const genre = cleanGenre(s.genre);
  const parts = [
    { key: "common", label: "Common", text: COMMON_RULES },
    { key: "persona", label: "Persona", text: PersonaRules[resolvePersona(s.persona)] },
    { key: "genre", label: "Genre", text: genre ? GenreRule(genre) : "" },
    { key: "perspective", label: "Point of view", text: own(PerspectiveRules, s.perspective) },
    { key: "houseRules", label: "House rules", text: cleanHouseRules(s.houseRules) },
  ].filter((p) => p.text);
  return { text: parts.map((p) => p.text).join("\n\n"), parts };
};
