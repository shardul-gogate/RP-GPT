import { buildGamePrompt, buildSummary, buildSummaryPrompt, getContextMessages, getTriggeredPlotPoints } from "./prompt";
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

describe("buildGamePrompt", () => {
  const gameState = { day: "Monday", year: "", timeOfDay: "Dawn" };
  const quest = (o = {}) => ({ name: "Find", state: QuestStateEnum.ACTIVE, description: "Desc", objectives: [{ id: "o_1", text: "o1", state: "done" }, { id: "o_2", text: "o2", state: "pending" }, { id: "o_3", text: "o3", state: "failed" }], ...o });

  test("minimal prompt has day/time, story and the latest input, in order", () => {
    const p = buildGamePrompt([], T(["first", "second", "go north"]), [], [], gameState);
    expect(p).toBe("Day and Time: Monday - Dawn\n\nStory:\nfirst second\n\nPrompt: go north");
  });
  test("year is part of the day and time line when set", () => {
    const p = buildGamePrompt([], T(["go"]), [], [], { day: "Third day", year: "412", timeOfDay: "Dusk" });
    expect(p).toContain("Day and Time: Third day - Year 412 - Dusk");
  });
  test("the latest message is not part of the story context", () => {
    const p = buildGamePrompt([], T(["only"]), [], [], gameState);
    expect(p).not.toContain("Story:");
    expect(p).toContain("Prompt: only");
  });
  test("only active, non-sample quests are included, with objective status", () => {
    const quests = [quest(), quest({ name: "Done", state: QuestStateEnum.COMPLETED }), quest({ name: "Bad", state: QuestStateEnum.FAILED }), quest({ name: "Idle", state: QuestStateEnum.INACTIVE }), quest({ name: "Samp", sample: true })];
    const p = buildGamePrompt([], T(["a", "b"]), quests, [], gameState);
    expect(p).toContain("Active Quests:\nQuest: Find (State: Active)");
    expect(p).toContain("o1 - [done], o2 - [pending], o3 - [failed]");
    for (const name of ["Done", "Bad", "Idle"]) expect(p).not.toContain(`Quest: ${name}`);
    expect(p).not.toContain("Samp");
  });
  test("plot points appear only when triggered", () => {
    const pps = [{ type: "story_byte", plot: "Secret A", legacyKeywords: ["dragon"] }, { type: "story_byte", plot: "Secret B", legacyKeywords: ["zzz"] }];
    const p = buildGamePrompt([], T(["dragon dragon", "go"]), [], pps, gameState);
    expect(p).toContain("Relevant Context:\n- Secret A");
    expect(p).not.toContain("Secret B");
  });
  test("a plot point is triggered by the latest input too", () => {
    const pps = [{ type: "story_byte", plot: "Secret A", legacyKeywords: ["dragon", "castle"] }];
    const p = buildGamePrompt([], T(["hello", "dragon castle"]), [], pps, gameState);
    expect(p).toContain("- Secret A");
  });
  test("with a summary, chapters are included and context starts 4 before lastIndex", () => {
    const messages = ["m0", "m1", "m2", "m3", "m4", "m5", "m6", "m7", "latest"];
    const p = buildGamePrompt([ch("Hero begins", 0, 6)], T(messages), [], [], gameState);
    expect(p.startsWith("Previous story summary:\nChapter 1 - Hero begins")).toBe(true);
    expect(p).toContain("Story:\nm2 m3 m4 m5 m6 m7");
    expect(p).not.toContain("m1");
  });
  test("with a summary the context is capped by words (1500)", () => {
    const messages = [words(1000, "old"), words(1000, "mid"), words(600, "new"), "latest"];
    const p = buildGamePrompt([ch("s", 0, 0)], T(messages), [], [], gameState);
    // newest first: new(600)+mid(1000)=1600 >= 1500, so old is dropped
    expect(p).toContain("mid");
    expect(p).not.toContain("old");
  });
  test("with a summary, messages under 1500 words are all kept", () => {
    const messages = [words(500, "old"), words(500, "mid"), "latest"];
    const p = buildGamePrompt([ch("s", 0, 0)], T(messages), [], [], gameState);
    expect(p).toContain("old");
    expect(p).toContain("mid");
  });
  test("without a summary the context is capped by words (2500)", () => {
    // 600+1000=1600 is over the summary budget (1500) but under 2500, so old is kept
    const kept = buildGamePrompt([], T([words(1000, "old"), words(1000, "mid"), words(600, "new"), "latest"]), [], [], gameState);
    expect(kept).toContain("old");
    const big = [words(3000, "old"), words(2600, "mid"), "latest"];
    const p2 = buildGamePrompt([], T(big), [], [], gameState);
    expect(p2).toContain("mid");
    expect(p2).not.toContain("old");
  });
});

test("building a prompt writes nothing to the console", () => {
  const log = jest.spyOn(console, "log").mockImplementation(() => {});
  buildGamePrompt([], T(["hello"]), [], [], { day: "d", year: "", timeOfDay: "t" });
  expect(log).not.toHaveBeenCalled();
  log.mockRestore();
});
