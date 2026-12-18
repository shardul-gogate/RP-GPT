import { PromptLimits as P } from "./constants";

// The Rules layer of the system message (V2-S15): genre and perspective first, then the owner's typed text as amendments.
// One pure function, shared by the context builder, the prompt preview and the Settings form's live preview.
// The reply length is NOT part of Rules: the player changes it often, so it goes right before the player's input (buildReplyLengthLine)
// and changing it leaves Ollama's cache of the earlier layers alone. The rule texts are constants so they are easy to edit later.

// Added to the rules when replyLength is "short" (this text was a rule before V2-S15 and is kept word for word).
export const SHORT_REPLY_RULE = "Keep the reply to a few paragraphs, and end it where the player can choose what to do next.";
export const ReplyLengthRules = {
  very_short: "Keep the reply very short: one or two sentences, then stop.",
  short: SHORT_REPLY_RULE,
  long: "Write a long reply of several full paragraphs with detail, and end it where the player can choose what to do next.",
  very_long: "Write a very long reply of many full paragraphs with rich detail, and end it where the player can choose what to do next.",
};
export const PerspectiveRules = {
  first: "Write the story in the first person: the player's character is \"I\".",
  second: "Write the story in the second person: address the player's character as \"you\".",
  third: "Write the story in the third person.",
};
// The server refuses a genre with a control or format character (new line, tab, zero-width, direction marks, U+2028, U+2029, lone surrogate, no-break space).
export const BadGenreChars = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]|(?! )\p{Zs}/u;

// The trimmed genre when it is a usable value, else "" (a stored invalid value counts as unset).
export const cleanGenre = (genre) => {
  if (typeof genre !== "string" || BadGenreChars.test(genre)) return "";
  const t = genre.trim();
  return [...t].length <= P.genreMax ? t : "";
};

const own = (map, key) => (typeof key === "string" && Object.hasOwn(map, key) ? map[key] : "");

// The reply length line ("" for normal, unset or an invalid stored value). Never throws.
export const buildReplyLengthLine = (settings) => own(ReplyLengthRules, settings?.replyLength);

// Returns { text, parts: [{ key, label, text }] }. Never throws. Unset genre, unset perspective and "normal" add nothing,
// so settings from before V2-S15 give the same text as before (except a stored short, whose rule moved to buildReplyLengthLine) (shortcut: a stored non-string systemInstructions is ignored).
export const buildRules = (settings) => {
  const s = settings ?? {};
  const genre = cleanGenre(s.genre);
  const parts = [
    { key: "genre", label: "Genre", text: genre ? `The genre of the story is: ${genre}.` : "" },
    { key: "perspective", label: "Player perspective", text: own(PerspectiveRules, s.perspective) },
  ].filter((p) => p.text);
  const options = parts.map((p) => p.text).join("\n\n");
  const amendments = typeof s.systemInstructions === "string" ? s.systemInstructions : "";
  if (amendments) parts.push({ key: "amendments", label: "Amendments", text: amendments });
  return { text: [options, amendments].filter(Boolean).join("\n\n"), parts };
};
