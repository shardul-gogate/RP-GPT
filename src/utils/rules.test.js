import { buildRules, buildReplyLengthLine, cleanGenre, SHORT_REPLY_RULE, ReplyLengthRules, PerspectiveRules } from "./rules";
import { buildContext } from "./context";
import { initialFields, validateFields, toSettingsFields, numPredictHint, ReplyLengths } from "./settingsForm";
import { PromptLimits } from "./constants";

const AM = "You are a GM.\nAlways write in third person present tense.";

describe("buildRules", () => {
  test("normal, no genre and no perspective give exactly the amendments; short alone gives the existing rule", () => {
    expect(buildRules({ systemInstructions: AM, replyLength: "normal" }).text).toBe(AM);
    expect(buildRules({ systemInstructions: AM }).text).toBe(AM);
    expect(buildReplyLengthLine({ replyLength: "short" })).toBe(SHORT_REPLY_RULE);
    expect(buildRules({ replyLength: "short" }).text).toBe("");
    expect(SHORT_REPLY_RULE).toBe("Keep the reply to a few paragraphs, and end it where the player can choose what to do next.");
    expect(buildRules({}).text).toBe("");
    expect(buildRules(undefined).text).toBe("");
  });

  test("each option adds its text in the order genre, perspective, then the amendments; the length is not in Rules", () => {
    const r = buildRules({ genre: "Noir", perspective: "second", replyLength: "very_long", systemInstructions: AM });
    expect(r.text).toBe(["The genre of the story is: Noir.", PerspectiveRules.second, AM].join("\n\n"));
    expect(r.parts.map((p) => p.key)).toEqual(["genre", "perspective", "amendments"]);
    for (const v of ["very_short", "short", "long", "very_long"]) expect(buildReplyLengthLine({ replyLength: v })).toBe(ReplyLengthRules[v]);
    for (const v of ["normal", undefined, "huge", "toString", "__proto__", 4, null]) expect(buildReplyLengthLine({ replyLength: v })).toBe("");
    expect(buildReplyLengthLine(undefined)).toBe("");
    for (const v of ["first", "second", "third"]) expect(buildRules({ perspective: v }).text).toBe(PerspectiveRules[v]);
  });

  test("a blank or whitespace genre adds nothing; an untrimmed genre is trimmed", () => {
    expect(buildRules({ genre: "   ", systemInstructions: AM }).text).toBe(AM);
    expect(buildRules({ genre: "  Noir  " }).text).toBe("The genre of the story is: Noir.");
  });

  test("amendments are kept verbatim, spaces and all", () => {
    const raw = "  two  spaces\n\n\ttab  \n";
    expect(buildRules({ systemInstructions: raw }).text).toBe(raw);
  });

  test("a stored invalid value counts as unset and nothing throws", () => {
    const bad = [{ genre: "a\nb" }, { genre: "x".repeat(101) }, { genre: 5 }, { genre: null }, { genre: "a\u202eb" }, { perspective: "fourth" }, { perspective: "constructor" }, { perspective: "__proto__" }, { perspective: 3 }, { systemInstructions: 5 }, { systemInstructions: null }];
    for (const s of bad) expect(buildRules(s).text).toBe("");
    for (const genre of ["a\ud800b", "a\u00a0b", "a\u3000b"]) expect(buildRules({ genre }).text).toBe(""); // V2-S15 review N5
    expect(cleanGenre("😀".repeat(100))).toHaveLength(200); // N4: 100 characters, 200 UTF-16 units
    expect(cleanGenre("😀".repeat(101))).toBe("");
    expect(buildRules(null).text).toBe("");
    expect(cleanGenre("g".repeat(100))).toHaveLength(100);
  });
});

describe("one Rules text everywhere", () => {
  const settings = { genre: " Space opera ", perspective: "first", replyLength: "long", systemInstructions: AM };
  const turns = [{ id: "t_1", role: "user", text: "go" }];

  test("the system message, the preview's Rules section and the form's live preview show the same text", () => {
    const built = buildContext({ settings, turns });
    const sys = built.messages[0].content;
    const section = built.sections.find((s) => s.key === "rules");
    const expected = buildRules(settings).text;
    expect(section.text).toBe(expected);
    expect(sys.startsWith(expected)).toBe(true);
    // The form builds it from its own fields and the typed amendments.
    const f = initialFields(settings);
    expect(buildRules({ genre: f.genre, perspective: f.perspective, systemInstructions: settings.systemInstructions }).text).toBe(expected);
  });

  test("settings from before V2-S15 give the same system message as before", () => {
    const sys = buildContext({ settings: { systemInstructions: AM, replyLength: "normal" }, turns }).messages[0].content;
    expect(sys.startsWith(AM)).toBe(true);
    expect(sys).not.toContain(PerspectiveRules.third);
  });
});

describe("the form helpers", () => {
  test("the front list of lengths and perspectives is the shared constant", () => {
    expect(ReplyLengths).toEqual(["very_short", "short", "normal", "long", "very_long"]);
    expect(PromptLimits.perspectives).toEqual(["", "first", "second", "third"]);
  });

  test("genre: 100 pass, 101 fail, hostile characters fail", () => {
    const f = initialFields({ options: {} });
    expect(validateFields({ ...f, genre: "g".repeat(100) }).genre).toBeUndefined();
    expect(validateFields({ ...f, genre: " " + "g".repeat(100) + " " }).genre).toBeUndefined();
    expect(validateFields({ ...f, genre: "g".repeat(101) }).genre).toBeDefined();
    for (const g of ["a\nb", "a\tb", "a\u0000b", "\u001b[0m", "a\u200bb", "a\u2028b", "a\u2029b", "a\u202eb"]) expect(validateFields({ ...f, genre: g }).genre).toBeDefined();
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
