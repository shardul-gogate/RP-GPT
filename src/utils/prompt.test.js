import { buildChatMessages, CONTINUE_LINE, SHORT_REPLY_RULE, buildSummary, buildSummaryPrompt, getContextMessages, getTriggeredPlotPoints } from "./prompt";
import { QuestStateEnum } from "./enums";

afterEach(() => jest.restoreAllMocks());

const words = (n, w = "w") => Array(n).fill(w).join(" ");
// Turns from plain texts, and chapters by position, so the expected prompts stay the ones the old string builder made.
const T = (texts) => texts.map((text, i) => ({ id: `t_${String(i).padStart(8, "0")}`, role: i % 2 ? "assistant" : "user", text, createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z" }));
const ch = (text, from, to) => ({ id: "c_00000001", fromTurnId: `t_${String(from).padStart(8, "0")}`, toTurnId: `t_${String(to).padStart(8, "0")}`, text, updatedAt: "2026-12-16T10:00:00.000Z" });

describe("getContextMessages", () => {
  test("keeps messages in order and trims them", () => {
    expect(getContextMessages([" a b ", "c"], 100)).toEqual(["a b", "c"]);
  });
  test("skips blank messages", () => {
    expect(getContextMessages(["a", "   ", "b"], 100)).toEqual(["a", "b"]);
  });
  test("walks back from the newest and stops once the word budget is reached", () => {
    const msgs = [words(5, "old"), words(5, "mid"), words(5, "new")];
    // budget 5: newest alone fills it
    expect(getContextMessages(msgs, 5)).toEqual([words(5, "new")]);
    // budget 6: newest (5) < 6, so the next is also taken; then 10 >= 6 stops
    expect(getContextMessages(msgs, 6)).toEqual([words(5, "mid"), words(5, "new")]);
  });
  test("a message that crosses the budget is kept whole, not cut", () => {
    expect(getContextMessages([words(2, "a"), words(50, "b")], 3)).toEqual([words(50, "b")]);
  });
  test("returns empty for no messages", () => {
    expect(getContextMessages([], 10)).toEqual([]);
  });
});

describe("getTriggeredPlotPoints", () => {
  const pp = (legacyKeywords, extra = {}) => ({ type: "story_byte", plot: "d", legacyKeywords, ...extra });
  test("one trigger appearing twice matches", () => {
    expect(getTriggeredPlotPoints([pp(["dragon"])], "a dragon and another dragon")).toHaveLength(1);
  });
  test("one trigger appearing once does not match", () => {
    expect(getTriggeredPlotPoints([pp(["dragon"])], "a dragon")).toHaveLength(0);
  });
  test("two distinct triggers once each match", () => {
    expect(getTriggeredPlotPoints([pp(["dragon", "castle"])], "dragon at the castle")).toHaveLength(1);
  });
  test("matching is case-insensitive", () => {
    expect(getTriggeredPlotPoints([pp(["Dragon", "CASTLE"])], "dragon at the castle")).toHaveLength(1);
  });
  test("regex characters in triggers are escaped", () => {
    expect(getTriggeredPlotPoints([pp(["a.c"])], "abc abc")).toHaveLength(0);
    expect(getTriggeredPlotPoints([pp(["a.c"])], "a.c a.c")).toHaveLength(1);
    expect(getTriggeredPlotPoints([pp(["(x"])], "(x (x")).toHaveLength(1);
  });
  test("a Story Byte with no legacyKeywords never matches", () => {
    expect(getTriggeredPlotPoints([{ type: "story_byte", plot: "d" }], "dragon dragon")).toHaveLength(0);
  });
  test("Characters and Locations are not matched (their aliases are used from V2-S5)", () => {
    const text = "dragon dragon Mira Mira";
    expect(getTriggeredPlotPoints([{ type: "character", name: "Mira", aliases: ["dragon"], legacyKeywords: ["dragon"] }], text)).toHaveLength(0);
    expect(getTriggeredPlotPoints([{ type: "location", name: "Mira", aliases: ["dragon"] }], text)).toHaveLength(0);
  });
  test("archived Story Bytes are ignored", () => {
    expect(getTriggeredPlotPoints([pp(["dragon"], { archived: true })], "dragon dragon")).toHaveLength(0);
    expect(getTriggeredPlotPoints([pp(["dragon"], { archived: false })], "dragon dragon")).toHaveLength(1);
  });
  test("sample plot points are ignored", () => {
    expect(getTriggeredPlotPoints([pp(["dragon"], { sample: true })], "dragon dragon")).toHaveLength(0);
    expect(getTriggeredPlotPoints([pp(["dragon"], { sample: false })], "dragon dragon")).toHaveLength(1);
  });
});

describe("buildSummary / buildSummaryPrompt", () => {
  test("buildSummary numbers chapters", () => {
    expect(buildSummary([{ text: "one" }, { text: "two" }])).toBe("Chapter 1 - one\n\nChapter 2 - two");
  });
  test("with no summary, all messages are joined", () => {
    expect(buildSummaryPrompt([], T(["a", "b", "c"]))).toBe("a b c");
  });
  test("with a summary, only turns after the last chapter's last turn are used", () => {
    const summary = [ch("x", 0, 0), ch("y", 1, 2)];
    expect(buildSummaryPrompt(summary, T(["a", "b", "c", "d", "e"]))).toBe("d e");
  });
  test("the range follows the turn id, not the position: erasing an earlier turn does not shift it", () => {
    const turns = T(["a", "b", "c", "d", "e"]);
    const summary = [ch("y", 0, 2)];
    const without = turns.filter((t) => t.id !== "t_00000000");
    expect(buildSummaryPrompt(summary, without)).toBe("d e");
  });
});

describe("buildChatMessages", () => {
  const gameState = { day: "Monday", year: "", timeOfDay: "Dawn" };
  const quest = (o = {}) => ({ name: "Find", state: QuestStateEnum.ACTIVE, description: "Desc", objectives: [{ id: "o_1", text: "o1", state: "done" }, { id: "o_2", text: "o2", state: "pending" }, { id: "o_3", text: "o3", state: "failed" }], ...o });
  const build = (summary, turns, quests = [], pps = [], gs = gameState, settings = { systemInstructions: "RULES" }) => buildChatMessages(summary, turns, quests, pps, gs, settings);
  const system = (m) => m[0].content;

  test("order: one system message, then the turns with their roles, then the player's input", () => {
    const m = build([], T(["first", "second", "go north"]));
    expect(m).toEqual([
      { role: "system", content: "RULES\n\nDay and Time: Monday - Dawn" },
      { role: "user", content: "first" },
      { role: "assistant", content: "second" },
      { role: "user", content: "go north" },
    ]);
  });
  test("the rules come first in the system message, then summary, quests, plot points, day and time", () => {
    const quests = [quest()];
    const pps = [{ type: "story_byte", plot: "Secret A", legacyKeywords: ["dragon"] }];
    const sys = system(build([ch("Hero begins", 0, 0)], T(["dragon dragon", "r", "go"]), quests, pps, gameState, { systemInstructions: "RULES", replyLength: "short" }));
    const at = (x) => sys.indexOf(x);
    expect([at("RULES"), at(SHORT_REPLY_RULE), at("Previous story summary:"), at("Active Quests:"), at("Relevant Context:"), at("Day and Time:")].every((v, i, a) => v >= 0 && (i === 0 || v > a[i - 1]))).toBe(true);
  });
  test("year is part of the day and time line when set", () => {
    expect(system(build([], T(["go"]), [], [], { day: "Third day", year: "412", timeOfDay: "Dusk" }))).toContain("Day and Time: Third day - Year 412 - Dusk");
  });
  test("a single turn is only the player's input; no history", () => {
    const m = build([], T(["only"]));
    expect(m.map((x) => x.role)).toEqual(["system", "user"]);
    expect(m[1].content).toBe("only");
  });
  test("replyLength short puts the rule in the system message; normal and absent do not", () => {
    expect(system(build([], T(["go"]), [], [], gameState, { systemInstructions: "R", replyLength: "short" }))).toContain(SHORT_REPLY_RULE);
    expect(system(build([], T(["go"]), [], [], gameState, { systemInstructions: "R", replyLength: "normal" }))).not.toContain(SHORT_REPLY_RULE);
    expect(system(build([], T(["go"]), [], [], gameState, { systemInstructions: "R" }))).not.toContain(SHORT_REPLY_RULE);
  });
  test("a stray rule text never lands in a user or assistant message", () => {
    const m = build([], T(["go"]), [], [], gameState, { systemInstructions: "R", replyLength: "short" });
    expect(m.slice(1).some((x) => x.content.includes(SHORT_REPLY_RULE))).toBe(false);
  });
  test("Continue: the last turn is the assistant's, so all turns are history and a hidden user line ends the list", () => {
    const turns = T(["go", "The gate opens."]);
    const m = build([], turns);
    expect(m.map((x) => x.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(m[2].content).toBe("The gate opens.");
    expect(m[3].content).toBe(CONTINUE_LINE);
    expect(turns).toHaveLength(2); // nothing stored
  });
  test("the last message is a user message in every case", () => {
    for (const n of [1, 2, 3, 4]) expect(build([], T(Array(n).fill("x"))).at(-1).role).toBe("user");
  });
  test("only active, non-sample quests are included, with objective status", () => {
    const quests = [quest(), quest({ name: "Done", state: QuestStateEnum.COMPLETED }), quest({ name: "Bad", state: QuestStateEnum.FAILED }), quest({ name: "Idle", state: QuestStateEnum.INACTIVE }), quest({ name: "Samp", sample: true })];
    const sys = system(build([], T(["a", "b"]), quests));
    expect(sys).toContain("Active Quests:\nQuest: Find (State: Active)");
    expect(sys).toContain("o1 - [done], o2 - [pending], o3 - [failed]");
    for (const name of ["Done", "Bad", "Idle"]) expect(sys).not.toContain(`Quest: ${name}`);
    expect(sys).not.toContain("Samp");
  });
  test("plot points appear only when triggered", () => {
    const pps = [{ type: "story_byte", plot: "Secret A", legacyKeywords: ["dragon"] }, { type: "story_byte", plot: "Secret B", legacyKeywords: ["zzz"] }];
    const sys = system(build([], T(["dragon dragon", "r", "go"]), [], pps));
    expect(sys).toContain("Relevant Context:\n- Secret A");
    expect(sys).not.toContain("Secret B");
  });
  test("a plot point is triggered by the latest input too", () => {
    const pps = [{ type: "story_byte", plot: "Secret A", legacyKeywords: ["dragon", "castle"] }];
    expect(system(build([], T(["hello", "r", "dragon castle"]), [], pps))).toContain("- Secret A");
  });
  test("with a summary, chapters are included and context starts 4 before the chapter end", () => {
    const messages = ["m0", "m1", "m2", "m3", "m4", "m5", "m6", "m7", "latest"];
    const m = build([ch("Hero begins", 0, 6)], T(messages));
    expect(system(m)).toContain("Previous story summary:\nChapter 1 - Hero begins");
    expect(m.slice(1).map((x) => x.content)).toEqual(["m2", "m3", "m4", "m5", "m6", "m7", "latest"]);
  });
  test("with a summary the context is capped by words (1500)", () => {
    const m = build([ch("s", 0, 0)], T([words(1000, "old"), words(1000, "mid"), words(600, "new"), "latest"]));
    const text = m.map((x) => x.content).join(" ");
    expect(text).toContain("mid");
    expect(text).not.toContain("old");
  });
  test("without a summary the context is capped by words (2500)", () => {
    const kept = build([], T([words(1000, "old"), words(1000, "mid"), words(600, "new"), "latest"]));
    expect(kept.map((x) => x.content).join(" ")).toContain("old");
    const p2 = build([], T([words(3000, "old"), words(2600, "mid"), "latest"])).map((x) => x.content).join(" ");
    expect(p2).toContain("mid");
    expect(p2).not.toContain("old");
  });
  test("blank turns are left out of the history", () => {
    const m = build([], T(["a", "  ", "go"]));
    expect(m.map((x) => x.content)).toEqual([expect.any(String), "a", "go"]);
  });
});

test("building messages writes nothing to the console", () => {
  const log = jest.spyOn(console, "log").mockImplementation(() => {});
  buildChatMessages([], T(["hello"]), [], [], { day: "d", year: "", timeOfDay: "t" }, {});
  expect(log).not.toHaveBeenCalled();
  log.mockRestore();
});
