import { buildContext, resolveContextSettings, defaultBudgetWords, estimateTokens, countWords, CONTINUE_LINE, SHORT_REPLY_RULE, BACKGROUND_LABEL } from "./context";
import { ReplyLengthRules } from "./rules";
import { char, loc, byte, quest, T, chapter, gs, build, sec, sys, labels } from "./contextFixtures";

describe("settings", () => {
  test.each([
    [12288, 4730],
    [4096, 1576],
    [2048, 788],
  ])("the default budget for num_ctx %i is about 55%% of it at 0.7 words per token: %i words", (numCtx, expected) => {
    expect(defaultBudgetWords(numCtx)).toBe(expected);
    expect(resolveContextSettings({ options: { num_ctx: numCtx } })).toMatchObject({ numCtx, budgetWords: expected, budgetIsDefault: true });
  });
  test("an explicit valid budget wins; no num_ctx means 4096", () => {
    expect(resolveContextSettings({ contextBudgetWords: 900 })).toMatchObject({ budgetWords: 900, budgetIsDefault: false, numCtx: 4096 });
  });
  test.each([[199], [200.5], ["900"], [null], [200001]])("an invalid budget %p falls back to the default", (v) => {
    expect(resolveContextSettings({ contextBudgetWords: v, options: { num_ctx: 4096 } })).toMatchObject({ budgetWords: 1576, budgetIsDefault: true });
  });
  test("defaults: minRecentTurns 3, mentionTurns 3, cut order memory, summary, mentions", () => {
    expect(resolveContextSettings({})).toMatchObject({ minRecentTurns: 3, mentionTurns: 3, cutOrder: ["memory", "summary", "mentions"] });
  });
  test.each([
    [{ minRecentTurns: 0 }, { minRecentTurns: 3 }],
    [{ minRecentTurns: 21 }, { minRecentTurns: 3 }],
    [{ minRecentTurns: 5 }, { minRecentTurns: 5 }],
    [{ mentionTurns: 0 }, { mentionTurns: 0 }],
    [{ mentionTurns: -1 }, { mentionTurns: 3 }],
    [{ cutOrder: ["mentions", "summary", "memory"] }, { cutOrder: ["mentions", "summary", "memory"] }],
    [{ cutOrder: ["mentions", "mentions", "memory"] }, { cutOrder: ["memory", "summary", "mentions"] }],
    [{ cutOrder: ["memory"] }, { cutOrder: ["memory", "summary", "mentions"] }],
  ])("settings %j resolve to %j", (given, expected) => {
    expect(resolveContextSettings(given)).toMatchObject(expected);
  });
  test("tokens are estimated from words at 0.7 words per token", () => {
    expect(estimateTokens(70)).toBe(100);
    expect(estimateTokens(71)).toBe(102);
    expect(countWords("  a  b\nc ")).toBe(3);
    expect(countWords("")).toBe(0);
  });
});

describe("order and shape", () => {
  test("sections are in the order of the plan table and the system message holds the first five", () => {
    const mira = char("Mira");
    const tom = char("Tom", { aliases: ["Tommy"] });
    const mill = loc("Mill");
    const r = build({
      settings: { systemInstructions: "RULES", replyLength: "short" },
      summary: [chapter("Hero begins", 0, 0)],
      turns: T(["go", "Tommy waits.", "I greet Tommy", "ok", "next"]),
      plotPoints: [mira, tom, mill, byte("Old secret")],
      gameState: gs({ day: "Monday", currentLocationId: mill.id, presentCharacterIds: [mira.id] }),
    });
    expect(r.sections.map((s) => s.key)).toEqual(["rules", "summary", "memory", "mentions", "scene", "recent", "replyLength", "input"]);
    const marks = ["RULES", "Previous story summary:", "Earlier events:", "Mentioned characters and places:", "Scene:"].map((x) => sys(r).indexOf(x));
    expect(marks.every((v, i) => v >= 0 && (i === 0 || v > marks[i - 1]))).toBe(true);
    expect(r.messages[0].role).toBe("system");
    expect(r.messages.at(-1)).toEqual({ role: "user", content: `${SHORT_REPLY_RULE}\n\nnext` });
    expect(r.messages.slice(1, -1).map((m) => m.content)).toEqual(["Tommy waits.", "I greet Tommy", "ok"]);
    expect(r.messages.slice(1).map((m) => m.role)).toEqual(["assistant", "user", "assistant", "user"]);
  });
  test("a single turn: one system message and the input", () => {
    const r = build({ turns: T(["only"]) });
    expect(r.messages).toEqual([{ role: "system", content: "RULES" }, { role: "user", content: "only" }]);
    expect(r.refused).toBeNull();
  });
  test("no turns: empty, nothing to send", () => {
    expect(build({ turns: [] })).toMatchObject({ empty: true, messages: [], refused: null });
  });
  test("Continue: the last turn is the assistant's, every turn is history, and a hidden user line ends the list", () => {
    const turns = T(["go", "The gate opens."]);
    const r = build({ turns });
    expect(r.messages.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(r.messages[3].content).toBe(CONTINUE_LINE);
    expect(turns).toHaveLength(2);
  });
  test("the last message is a user message for any number of turns", () => {
    for (const n of [1, 2, 3, 4, 5]) expect(build({ turns: T(Array(n).fill("x")) }).messages.at(-1).role).toBe("user");
  });
  test("the reply-length line is the start of the last user message, never in the system message, and normal adds nothing", () => {
    for (const [replyLength, rule] of Object.entries(ReplyLengthRules)) {
      const m = build({ settings: { systemInstructions: "R", replyLength }, turns: T(["a", "b", "go"]) }).messages;
      expect(m[0].content).toBe("R");
      expect(m.at(-1)).toEqual({ role: "user", content: `${rule}\n\ngo` });
      expect(m.slice(1, -1).some((x) => x.content.includes(rule))).toBe(false);
    }
    for (const replyLength of ["normal", undefined, "huge"]) expect(build({ settings: { systemInstructions: "R", replyLength }, turns: T(["go"]) }).messages.at(-1).content).toBe("go");
    expect(build({ settings: { replyLength: "short" }, turns: T(["a", "b"]) }).messages.at(-1).content).toBe(`${SHORT_REPLY_RULE}\n\n${CONTINUE_LINE}`);
  });
  test("changing the reply length leaves every message before the last one unchanged (cache)", () => {
    const run = (replyLength) => build({ settings: { systemInstructions: "R", genre: "Noir", replyLength }, turns: T(["a", "b", "go"]) }).messages;
    expect(run("very_long").slice(0, -1)).toEqual(run("very_short").slice(0, -1));
    expect(run("very_long").at(-1)).not.toEqual(run("very_short").at(-1));
  });
  test("the preview has a Reply length section before the input, and the budget counts it", () => {
    const r = build({ settings: { replyLength: "short" }, turns: T(["go"]) });
    const keys = r.sections.map((x) => x.key);
    expect(keys.indexOf("replyLength")).toBe(keys.indexOf("input") - 1);
    expect(r.sections.find((x) => x.key === "replyLength").text).toBe(SHORT_REPLY_RULE);
    expect(build({ settings: {}, turns: T(["go"]) }).sections.find((x) => x.key === "replyLength").text).toBe("");
    expect(r.budget.neverCutWords).toBeGreaterThan(build({ settings: {}, turns: T(["go"]) }).budget.neverCutWords);
  });
  test("the Rules section lists its parts by label (Genre, Player perspective, Amendments)", () => {
    const rules = (settings) => build({ settings, turns: T(["go"]) }).sections.find((x) => x.key === "rules").included.map((i) => i.label);
    expect(rules({ genre: "Noir", perspective: "first", systemInstructions: "A" })).toEqual(["Genre", "Player perspective", "Amendments"]);
    expect(rules({ systemInstructions: "A" })).toEqual(["Amendments"]);
  });
  test("blank turns are left out of the history", () => {
    expect(build({ turns: T(["a", "  ", "go"]) }).messages.slice(1).map((m) => m.content)).toEqual(["a", "go"]);
  });
  test("pure: the same input gives the same output and nothing in the input changes", () => {
    const input = { turns: T(["go", "r", "Mira"]), plotPoints: [char("Mira", { pinned: true }), byte("x")], gameState: gs({ day: "d" }), quests: [quest("Q")], summary: [] };
    const frozen = JSON.stringify(input);
    const a = build(input);
    expect(build(input)).toEqual(a);
    expect(JSON.stringify(input)).toBe(frozen);
  });
});

describe("Scene", () => {
  test("holds time, day, year, the location card, present characters and active quests", () => {
    const mill = loc("Old Mill", { ambience: "Creaking wood." });
    const mira = char("Mira", { age: "30", skills: ["tracking"], traits: ["calm"], appearance: "Tall.", goal: "Find the road.", description: "A ranger." });
    const q = quest("Find", { description: "Desc", objectives: [{ id: "o_1", text: "o1", state: "done" }, { id: "o_2", text: "o2", state: "pending" }] });
    const r = build({ turns: T(["go"]), plotPoints: [mill, mira], quests: [q], gameState: gs({ timeOfDay: "Dusk", day: "Third day", year: "412", currentLocationId: mill.id, presentCharacterIds: [mira.id] }) });
    expect(sec(r, "scene").text).toBe([
      "Scene:", "Time: Dusk", "Day: Third day", "Year: 412", "Location: Old Mill", "Ambience: Creaking wood.",
      "Present characters:", "Mira", "Age: 30", "Skills: tracking", "Personality: calm", "Appearance: Tall.", "Goal: Find the road.", "Description: A ranger.",
      "Active quests:", "Quest: Find", "Description: Desc", "Objectives: o1 - [done], o2 - [pending]",
    ].join("\n"));
  });
  test("an empty scene adds nothing", () => {
    expect(sec(build({ turns: T(["go"]) }), "scene").text).toBe("");
  });
  test("at most 6 present characters and 5 active quests are shown; the rest are listed as cut by the cap", () => {
    const cs = Array.from({ length: 8 }, (_, i) => char(`Char${i}x`));
    const qs = Array.from({ length: 7 }, (_, i) => quest(`Quest${i}`));
    const r = build({ turns: T(["go"]), plotPoints: cs, quests: qs, gameState: gs({ presentCharacterIds: cs.map((c) => c.id) }) });
    const text = sec(r, "scene").text;
    for (let i = 0; i < 6; i++) expect(text).toContain(`Char${i}x`);
    for (let i = 6; i < 8; i++) expect(text).not.toContain(`Char${i}x`);
    for (let i = 0; i < 5; i++) expect(text).toContain(`Quest${i}`);
    for (let i = 5; i < 7; i++) expect(text).not.toContain(`Quest${i}`);
    expect(sec(r, "scene").cut.map((c) => c.label)).toEqual(["Char6x", "Char7x", "Quest5", "Quest6"]);
  });
  test("only Active, non-sample quests appear", () => {
    const qs = [quest("Act"), quest("Done", { state: "Completed" }), quest("Bad", { state: "Failed" }), quest("Idle", { state: "Inactive" }), quest("Samp", { sample: true })];
    const text = sec(build({ turns: T(["go"]), quests: qs }), "scene").text;
    expect(text).toContain("Quest: Act");
    for (const n of ["Done", "Bad", "Idle", "Samp"]) expect(text).not.toContain(`Quest: ${n}`);
  });
  test("an archived present character or location is not shown", () => {
    const mira = char("Mira", { archived: true });
    const mill = loc("Mill", { archived: true });
    const r = build({ turns: T(["go"]), plotPoints: [mira, mill], gameState: gs({ currentLocationId: mill.id, presentCharacterIds: [mira.id] }) });
    expect(sec(r, "scene").text).toBe("");
  });
});

describe("Mentions: whole words", () => {
  const mira = char("Mira");
  const miranda = char("Miranda");
  const run = (text, plotPoints) => labels(build({ turns: T(["x", "y", text]), plotPoints }), "mentions");
  test.each([
    ["Miranda waves", ["Miranda"]],
    ["Mira waves", ["Mira"]],
    ["Mira's cloak", ["Mira"]],
    ["Mira\u2019s cloak", ["Mira"]],
    ["Mira, Miranda", ["Miranda", "Mira"]],
    ["Miranda, Mira", ["Mira", "Miranda"]],
    ["Miras and Miraz", []],
    ["EMira", []],
    ["mira waves", []],
    ["MIRA", []],
    ["(Mira)", ["Mira"]],
  ])("the Mira/Miranda example: %p matches %j", (text, expected) => {
    expect(run(text, [mira, miranda])).toEqual(expected);
  });
  test("Miranda alone never brings Mira", () => {
    expect(run("Miranda waves", [mira, miranda])).not.toContain("Mira");
  });
  test("a name that starts lowercase matches in any case", () => {
    const ranger = char("ranger");
    expect(run("The Ranger came", [ranger])).toEqual(["ranger"]);
    expect(run("the RANGER", [ranger])).toEqual(["ranger"]);
  });
  test("aliases match and the reason names the alias", () => {
    const tom = char("Thomas", { aliases: ["Tom", "the smith"] });
    expect(run("Tom said", [tom])).toEqual(["Thomas"]);
    expect(run("I asked The Smith", [tom])).toEqual(["Thomas"]);
    expect(sec(build({ turns: T(["Tom said"]), plotPoints: [tom] }), "mentions").included[0].reason).toBe('mentioned as "Tom"');
  });
  test("names and aliases under 3 letters are skipped", () => {
    expect(run("Al and Bo", [char("Al"), char("Bo", { aliases: ["B"] })])).toEqual([]);
    expect(run("Bob", [char("Bob")])).toEqual(["Bob"]);
    expect(run("Al", [char("Al", { aliases: ["Alf"] })])).toEqual([]);
    expect(run("Alf", [char("Al", { aliases: ["Alf"] })])).toEqual(["Al"]);
  });
  test("the minimum length counts letters and digits, not punctuation or spaces", () => {
    expect(run("A.B and 1 2 and !!! and a-b", [char("A.B"), char("1 2"), char("!!!"), char("a-b")])).toEqual([]);
    expect(run("Zoë 李雷明 R2D", [char("Zoë"), char("李雷明"), char("R2D")]).sort()).toEqual(["R2D", "Zoë", "李雷明"].sort());
  });
  test("a name of several words cannot match across two turns", () => {
    const lady = loc("Lady Mira");
    expect(sec(build({ turns: T(["we met Lady", "Mira went home", "ok"]), plotPoints: [lady] }), "mentions").included).toEqual([]);
    expect(sec(build({ turns: T(["we met Lady Mira", "ok", "go"]), plotPoints: [lady] }), "mentions").included).toHaveLength(1);
    expect(sec(build({ turns: T(["we met", "Lady", "Mira"]), plotPoints: [lady] }), "mentions").included).toEqual([]);
  });
  test("with no rules, scene or layers there is no system message", () => {
    const r = buildContext({ settings: {}, turns: T(["go"]) });
    expect(r.messages).toEqual([{ role: "user", content: "go" }]);
    expect(build({ turns: T(["go"]) }).messages[0].role).toBe("system");
  });
  test("a name of several words matches as a whole phrase", () => {
    expect(run("near the Old Mill today", [loc("Old Mill")])).toEqual(["Old Mill"]);
    expect(run("the Old Millstone", [loc("Old Mill")])).toEqual([]);
  });
  test("Locations are matched too; archived and sample items are not", () => {
    expect(run("Mill", [loc("Mill")])).toEqual(["Mill"]);
    expect(run("Mill Mira", [loc("Mill", { archived: true }), char("Mira", { sample: true })])).toEqual([]);
  });
  test("regex characters in a name are matched literally", () => {
    expect(run("see (X+YZ) now", [loc("X+YZ")])).toEqual(["X+YZ"]);
    expect(run("XxYZ", [loc("X+YZ")])).toEqual([]);
  });
  test("legacyKeywords are not matched; Story Bytes are not word-matched at all", () => {
    const b = byte("The dragon sleeps", { legacyKeywords: ["dragon", "castle"] });
    const r = build({ turns: T(["dragon dragon castle castle"]), plotPoints: [b] });
    expect(sec(r, "mentions").included).toEqual([]);
    expect(sec(r, "memory").included[0].reason).toBe("newest");
  });
});

describe("Mentions: scan, cap, scene, pinned", () => {
  const four = ["Aaron", "Bella", "Carla", "Dmitri"].map((n) => char(n));
  const turns = T(["Aaron", "Bella", "Carla", "ok", "Dmitri"]); // history of 4 turns, input "Dmitri"
  test.each([
    [0, ["Dmitri"]],
    [1, ["Dmitri"]],
    [2, ["Dmitri", "Carla"]],
    [3, ["Dmitri", "Carla", "Bella"]],
    [4, ["Dmitri", "Carla", "Bella", "Aaron"]],
  ])("mentionTurns %i scans that many turns plus the input: %j", (mentionTurns, expected) => {
    expect(labels(build({ turns, plotPoints: four, settings: { mentionTurns } }), "mentions")).toEqual(expected);
  });
  test("with Continue the hidden line is not scanned and every turn is history", () => {
    expect(labels(build({ turns: T(["Mira walks", "She waits."]), plotPoints: [char("Mira")] }), "mentions")).toEqual(["Mira"]);
  });
  test("most recent first, at most 5 cards, the rest listed as cut by the cap; each card is labelled background", () => {
    const cs = ["Aaron", "Bella", "Carla", "Dmitri", "Eliza", "Farid", "Gwen"].map((n) => char(n));
    const r = build({ turns: T(["Aaron Bella Carla Dmitri Eliza Farid Gwen"]), plotPoints: cs });
    expect(labels(r, "mentions")).toEqual(["Gwen", "Farid", "Eliza", "Dmitri", "Carla"]);
    expect(sec(r, "mentions").cut).toEqual([{ label: "Bella", reason: "mention cap (5)" }, { label: "Aaron", reason: "mention cap (5)" }]);
    expect(sec(r, "mentions").text.split(`(${BACKGROUND_LABEL})`)).toHaveLength(6);
  });
  test("anything already in Scene is skipped", () => {
    const mira = char("Mira");
    const mill = loc("Mill");
    const tom = char("Tom");
    const r = build({ turns: T(["Mira Mill Tom"]), plotPoints: [mira, mill, tom], gameState: gs({ currentLocationId: mill.id, presentCharacterIds: [mira.id] }) });
    expect(labels(r, "mentions")).toEqual(["Tom"]);
    expect(sec(r, "mentions").cut.map((c) => c.label).sort()).toEqual(["Mill", "Mira"]);
  });
  test("a pinned Character comes first, does not count toward the cap, and shows without being mentioned", () => {
    const pin = char("Pippa", { pinned: true });
    const cs = ["Aaron", "Bella", "Carla", "Dmitri", "Eliza", "Farid"].map((n) => char(n));
    const r = build({ turns: T(["Aaron Bella Carla Dmitri Eliza Farid"]), plotPoints: [...cs, pin] });
    expect(labels(r, "mentions")).toEqual(["Pippa", "Farid", "Eliza", "Dmitri", "Carla", "Bella"]);
    expect(sec(r, "mentions").included[0].reason).toBe("pinned");
  });
  test("a pinned Character who is also mentioned shows once, as pinned; one in Scene is not repeated", () => {
    const pin = char("Pippa", { pinned: true });
    const r = build({ turns: T(["Pippa speaks"]), plotPoints: [pin] });
    expect(labels(r, "mentions")).toEqual(["Pippa"]);
    const inScene = build({ turns: T(["Pippa speaks"]), plotPoints: [pin], gameState: gs({ presentCharacterIds: [pin.id] }) });
    expect(labels(inScene, "mentions")).toEqual([]);
    expect(sys(inScene).match(/Pippa/g)).toHaveLength(1);
  });
  test("archived and sample pinned Characters are not shown", () => {
    const r = build({ turns: T(["go"]), plotPoints: [char("Ann", { pinned: true, archived: true }), char("Sam", { pinned: true, sample: true })] });
    expect(labels(r, "mentions")).toEqual([]);
  });
});
