import { buildRules, buildReplyLengthLine, cleanGenre, cleanHouseRules, resolvePersona, SHORT_REPLY_RULE, ReplyLengthRules, PerspectiveRules } from "./rules";
import { COMMON_RULES, PersonaRules, GenreRule, SUMMARY_RULES, MERGE_RULES } from "./instructions.mjs";
import { buildContext } from "./context";
import { initialFields, validateFields, toSettingsFields, numPredictHint, ReplyLengths } from "./settingsForm";
import { PromptLimits } from "./constants";

const GM = PersonaRules.game_master;
const ST = PersonaRules.storyteller;
const join = (...parts) => parts.join("\n\n");

describe("buildRules", () => {
  // Review r1 N8: wording changes are deliberate. Update with `npm test -- -u` after an intended edit.
  test("snapshot of the default rules and of each persona", () => {
    expect(buildRules({}).text).toMatchSnapshot("default");
    expect(buildRules({ persona: "game_master" }).text).toMatchSnapshot("game_master");
    expect(buildRules({ persona: "storyteller" }).text).toMatchSnapshot("storyteller");
  });

  // Review r2 N-1, N-2: pin the point-of-view and the summary and merge wording.
  test("snapshot of the second and third person output and of the summary and merge rules", () => {
    expect(buildRules({ perspective: "second" }).text).toMatchSnapshot("second");
    expect(buildRules({ perspective: "third" }).text).toMatchSnapshot("third");
    expect(SUMMARY_RULES).toMatchSnapshot("summary_rules");
    expect(MERGE_RULES).toMatchSnapshot("merge_rules");
  });

  test("with no genre, no point of view and no house rules the text is exactly Persona, a blank line and Common", () => {
    expect(buildRules({}).text).toBe(join(GM, COMMON_RULES));
    expect(buildRules(undefined).text).toBe(join(GM, COMMON_RULES));
    expect(buildRules(null).text).toBe(join(GM, COMMON_RULES));
    expect(buildRules({ persona: "storyteller" }).text).toBe(join(ST, COMMON_RULES));
    expect(buildRules({ replyLength: "very_long" }).text).toBe(join(GM, COMMON_RULES));
  });

  test("the order is Persona, Common, Genre, Point of view, House rules, one blank line between", () => {
    const r = buildRules({ persona: "storyteller", genre: "Noir", perspective: "second", houseRules: "Be kind.\nBe brief." });
    expect(r.text).toBe(join(ST, COMMON_RULES, GenreRule("Noir"), PerspectiveRules.second, "Be kind.\nBe brief."));
    expect(r.parts.map((p) => p.key)).toEqual(["persona", "common", "genre", "perspective", "houseRules"]);
    expect(r.parts.map((p) => p.label)).toEqual(["Persona", "Common", "Genre", "Point of view", "House rules"]);
    for (const v of ["first", "second", "third"]) expect(buildRules({ perspective: v }).text).toBe(join(GM, COMMON_RULES, PerspectiveRules[v]));
  });

  test("switching the persona changes only the persona part", () => {
    const s = { genre: "Noir", perspective: "first", houseRules: "Mine." };
    const a = buildRules({ ...s, persona: "game_master" });
    const b = buildRules({ ...s, persona: "storyteller" });
    expect(a.parts.map((p) => p.key)).toEqual(b.parts.map((p) => p.key));
    a.parts.forEach((p, i) => {
      if (p.key === "persona") expect(p.text).not.toBe(b.parts[i].text);
      else expect(p).toEqual(b.parts[i]);
    });
  });

  test("an absent, blank or invalid persona means the game master", () => {
    for (const persona of [undefined, "", "wizard", "constructor", "__proto__", 3, null]) expect(buildRules({ persona }).text).toBe(join(GM, COMMON_RULES));
    expect(resolvePersona("storyteller")).toBe("storyteller");
    expect(resolvePersona("")).toBe("game_master");
  });

  test("a blank genre adds nothing; an untrimmed genre and untrimmed house rules are trimmed", () => {
    expect(buildRules({ genre: "   ", houseRules: "  \n " }).text).toBe(join(GM, COMMON_RULES));
    expect(buildRules({ genre: "  Noir  " }).text).toBe(join(GM, COMMON_RULES, "The genre of the story is: Noir."));
    expect(buildRules({ houseRules: "  keep it  \n" }).parts.at(-1).text).toBe("keep it");
  });

  test("the two removed fields are ignored", () => {
    expect(buildRules({ systemInstructions: "OLD TEXT", summaryInstructions: "OLD SUMMARY" }).text).toBe(join(GM, COMMON_RULES));
  });

  test("a stored invalid value counts as unset and nothing throws", () => {
    const bad = [{ genre: "a\nb" }, { genre: "x".repeat(101) }, { genre: 5 }, { genre: null }, { genre: "a\u202eb" }, { perspective: "fourth" }, { perspective: "constructor" }, { perspective: "__proto__" }, { perspective: 3 }, { houseRules: 5 }, { houseRules: null }, { houseRules: "a\tb" }, { houseRules: "a\rb" }, { houseRules: "x".repeat(1001) }];
    for (const s of bad) expect(buildRules(s).text).toBe(join(GM, COMMON_RULES));
    for (const genre of ["a\ud800b", "a\u00a0b", "a\u3000b"]) expect(buildRules({ genre }).text).toBe(join(GM, COMMON_RULES));
    expect(cleanGenre("😀".repeat(100))).toHaveLength(200); // 100 characters, 200 UTF-16 units
    expect(cleanGenre("😀".repeat(101))).toBe("");
    expect(cleanGenre("g".repeat(100))).toHaveLength(100);
  });

  test("house rules: 1000 characters pass, 1001 fail, new lines pass, hostile characters are refused", () => {
    expect(cleanHouseRules("h".repeat(1000))).toHaveLength(1000);
    expect(cleanHouseRules(" " + "h".repeat(1000) + " ")).toHaveLength(1000);
    expect(cleanHouseRules("h".repeat(1001))).toBe("");
    expect(cleanHouseRules("😀".repeat(1000))).toHaveLength(2000);
    expect(cleanHouseRules("😀".repeat(1001))).toBe("");
    expect(cleanHouseRules("a\nb\n\nc")).toBe("a\nb\n\nc");
    for (const c of ["\t", "\r", "\u0000", "\u001b", "\u200b", "\u2028", "\u2029", "\u202e", "\u00a0", "\u3000", "\ud800"]) expect(cleanHouseRules(`a${c}b`)).toBe("");
  });

  test("the reply length is not in Rules, and its lines are unchanged", () => {
    expect(buildReplyLengthLine({ replyLength: "short" })).toBe(SHORT_REPLY_RULE);
    expect(SHORT_REPLY_RULE).toBe("Keep the reply to a few paragraphs, and end it where the player can choose what to do next.");
    for (const v of ["very_short", "short", "long", "very_long"]) {
      expect(buildReplyLengthLine({ replyLength: v })).toBe(ReplyLengthRules[v]);
      expect(buildRules({ replyLength: v }).text).not.toContain(ReplyLengthRules[v]);
    }
    for (const v of ["normal", undefined, "huge", "toString", "__proto__", 4, null]) expect(buildReplyLengthLine({ replyLength: v })).toBe("");
    expect(buildReplyLengthLine(undefined)).toBe("");
  });
});

describe("one Rules text everywhere", () => {
  const settings = { persona: "storyteller", genre: " Space opera ", perspective: "first", replyLength: "long", houseRules: " Mine.\nTwo. " };
  const turns = [{ id: "t_1", role: "user", text: "go" }];

  test("the system message, the preview's Rules section and the form's live preview show the same text", () => {
    const built = buildContext({ settings, turns });
    const section = built.sections.find((s) => s.key === "rules");
    const expected = buildRules(settings).text;
    expect(section.text).toBe(expected);
    expect(built.messages[0].content.startsWith(expected)).toBe(true);
    expect(section.included.map((i) => i.label)).toEqual(["Persona", "Common", "Genre", "Point of view", "House rules"]);
    const f = initialFields(settings);
    expect(buildRules({ persona: f.persona, genre: f.genre, perspective: f.perspective, houseRules: f.houseRules }).text).toBe(expected);
  });

  test("the reply length line is still the first line of the last user message, not in the system message", () => {
    const m = buildContext({ settings, turns }).messages;
    expect(m.at(-1).content.split("\n")[0]).toBe(ReplyLengthRules.long);
    expect(m[0].content).not.toContain(ReplyLengthRules.long);
  });
});

describe("the form helpers", () => {
  test("the front lists of lengths, perspectives and personas are the shared constants", () => {
    expect(ReplyLengths).toEqual(["very_short", "short", "normal", "long", "very_long"]);
    expect(PromptLimits.perspectives).toEqual(["", "first", "second", "third"]);
    expect(PromptLimits.personas).toEqual(["game_master", "storyteller"]);
    expect(PromptLimits.houseRulesMax).toBe(1000);
  });

  test("genre: 100 pass, 101 fail, hostile characters fail", () => {
    const f = initialFields({ options: {} });
    expect(validateFields({ ...f, genre: "g".repeat(100) }).genre).toBeUndefined();
    expect(validateFields({ ...f, genre: " " + "g".repeat(100) + " " }).genre).toBeUndefined();
    expect(validateFields({ ...f, genre: "g".repeat(101) }).genre).toBeDefined();
    for (const g of ["a\nb", "a\tb", "a\u0000b", "\u001b[0m", "a\u200bb", "a\u2028b", "a\u2029b", "a\u202eb"]) expect(validateFields({ ...f, genre: g }).genre).toBeDefined();
  });

  test("house rules: 1000 pass, 1001 fail, new lines pass, hostile characters fail", () => {
    const f = initialFields({ options: {} });
    const check = (houseRules) => validateFields({ ...f, houseRules }).houseRules;
    expect(check("h".repeat(1000))).toBeUndefined();
    expect(check(" " + "h".repeat(1000) + " ")).toBeUndefined();
    expect(check("h".repeat(1001))).toBeDefined();
    expect(check("a\nb\nc")).toBeUndefined();
    expect(check("")).toBeUndefined();
    for (const c of ["\t", "\r", "\u0000", "\u001b", "\u200b", "\u2028", "\u2029", "\u202e"]) expect(check(`a${c}b`)).toBeDefined();
  });

  test("the form starts from the stored persona and house rules, and blanks are not saved", () => {
    expect(initialFields({ options: {} })).toMatchObject({ persona: "game_master", houseRules: "" });
    expect(initialFields({ persona: "storyteller", houseRules: "x", options: {} })).toMatchObject({ persona: "storyteller", houseRules: "x" });
    expect(initialFields({ persona: "wizard", options: {} }).persona).toBe("game_master");
    const f = initialFields({ options: {} });
    expect(toSettingsFields(f).persona).toBe("game_master");
    expect(toSettingsFields({ ...f, houseRules: " \n " })).not.toHaveProperty("houseRules");
    expect(toSettingsFields({ ...f, houseRules: " a\nb " })).toMatchObject({ houseRules: "a\nb" });
  });

  test("a stored invalid perspective shows as unset; the form has no reply length field; a blank genre is not saved", () => {
    expect(initialFields({ perspective: "x", replyLength: "long", options: {} })).toMatchObject({ perspective: "", genre: "" });
    expect(initialFields({ replyLength: "long", options: {} })).not.toHaveProperty("replyLength");
    expect(toSettingsFields(initialFields({ replyLength: "long", options: {} }))).not.toHaveProperty("replyLength");
    const f = initialFields({ options: {} });
    expect(toSettingsFields({ ...f, genre: "  " })).not.toHaveProperty("genre");
    expect(toSettingsFields({ ...f, genre: " Noir ", perspective: "third" })).toMatchObject({ genre: "Noir", perspective: "third" });
  });

  test("the num_predict hint: long needs 700, very_long 1200, others never", () => {
    expect(numPredictHint("long", 512)).toMatch(/cut off/);
    expect(numPredictHint("long", 700)).toBe("");
    expect(numPredictHint("long", 1024)).toBe("");
    expect(numPredictHint("very_long", 1024)).toMatch(/1200/);
    expect(numPredictHint("very_long", 1200)).toBe("");
    for (const l of ["very_short", "short", "normal"]) expect(numPredictHint(l, 10)).toBe("");
  });
});
