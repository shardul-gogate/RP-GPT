import { buildSummary, buildSummaryPrompt } from "./prompt";

// Turns from plain texts, and chapters by position, so the expected prompts stay the ones the old string builder made.
const T = (texts) => texts.map((text, i) => ({ id: `t_${String(i).padStart(8, "0")}`, role: i % 2 ? "assistant" : "user", text, createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z" }));
const ch = (text, from, to) => ({ id: "c_00000001", fromTurnId: `t_${String(from).padStart(8, "0")}`, toTurnId: `t_${String(to).padStart(8, "0")}`, text, updatedAt: "2026-12-16T10:00:00.000Z" });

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

