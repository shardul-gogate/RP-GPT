import { makeTurn, appendToTurn, editTurn, removeTurn, chapterEndIndex, lastCoveredIndex, chapterTurns, chapterEditedAfterSummary, moveChaptersBack, nextChapter } from "./turns";

const T0 = "2026-12-16T10:00:00.000Z";
const turns = ["a", "b", "c", "d"].map((text, i) => ({ id: `t_0000000${i}`, role: i % 2 ? "assistant" : "user", text, createdAt: T0, updatedAt: T0 }));
const chapter = (from, to, extra = {}) => ({ id: "c_00000001", fromTurnId: `t_0000000${from}`, toTurnId: `t_0000000${to}`, text: "s", updatedAt: T0, ...extra });

test("a new turn has an id, a role, and createdAt equal to updatedAt", () => {
  const t = makeTurn("assistant");
  expect(t).toMatchObject({ role: "assistant", text: "" });
  expect(t.id).toMatch(/^t_[a-z0-9]{8}$/);
  expect(t.createdAt).toBe(t.updatedAt);
  expect(makeTurn("user").id).not.toBe(t.id);
});

test("streamed text does not change updatedAt; an edit does, strictly forward, only when the text changed", () => {
  expect(appendToTurn(turns, "t_00000001", "!")[1]).toEqual({ ...turns[1], text: "b!" });
  const edited = editTurn(turns, "t_00000001", "new", "2026-12-16T11:00:00.000Z");
  expect(edited[1]).toMatchObject({ text: "new", createdAt: T0, updatedAt: "2026-12-16T11:00:00.000Z" });
  expect(edited[0]).toBe(turns[0]);
  expect(editTurn(turns, "t_00000001", "b", "2026-12-16T11:00:00.000Z")[1]).toBe(turns[1]);
  // a clock that did not move (or went back) still gives a strictly newer time
  expect(Date.parse(editTurn(turns, "t_00000001", "x", T0)[1].updatedAt)).toBeGreaterThan(Date.parse(T0));
});

test("edit and remove act on the id after earlier turns were removed", () => {
  const rest = removeTurn(turns, "t_00000000");
  expect(rest.map((t) => t.id)).toEqual(["t_00000001", "t_00000002", "t_00000003"]);
  expect(editTurn(rest, "t_00000002", "X", "2026-12-16T11:00:00.000Z").map((t) => t.text)).toEqual(["b", "X", "d"]);
  expect(removeTurn(rest, "t_missing0")).toEqual(rest);
});

test("a chapter's range follows ids", () => {
  const c = chapter(1, 2);
  expect(chapterEndIndex(turns, c)).toBe(2);
  expect(chapterTurns(turns, c).map((t) => t.text)).toEqual(["b", "c"]);
  expect(chapterEndIndex(removeTurn(turns, "t_00000000"), c)).toBe(1);
  expect(lastCoveredIndex(turns, [])).toBe(-1);
  expect(lastCoveredIndex(turns, [chapter(0, 0), c])).toBe(2);
  // the last chapter's end is gone: the last one that resolves decides
  expect(lastCoveredIndex(turns, [chapter(0, 1), { ...c, toTurnId: "t_gone0000" }])).toBe(1);
  expect(lastCoveredIndex(turns, [{ ...c, toTurnId: "t_gone0000" }])).toBe(-1);
  expect(chapterTurns(turns, chapter(2, 1))).toEqual([]);
  expect(chapterTurns(turns, { ...c, toTurnId: "t_gone0000" })).toEqual([]);
});

test("edited after summary: only a covered turn with an updatedAt strictly newer than the chapter's", () => {
  const c = chapter(1, 2);
  expect(chapterEditedAfterSummary(turns, c)).toBe(false);
  const later = "2026-12-16T11:00:00.000Z";
  expect(chapterEditedAfterSummary(editTurn(turns, "t_00000001", "x", later), c)).toBe(true);
  expect(chapterEditedAfterSummary(editTurn(turns, "t_00000002", "x", later), c)).toBe(true);
  expect(chapterEditedAfterSummary(editTurn(turns, "t_00000000", "x", later), c)).toBe(false); // before the range
  expect(chapterEditedAfterSummary(editTurn(turns, "t_00000003", "x", later), c)).toBe(false); // after the range
  expect(chapterEditedAfterSummary(turns.map((t) => ({ ...t, updatedAt: later })), chapter(1, 2, { updatedAt: later }))).toBe(false); // equal is not newer
});

test("moving a chapter's end back keeps its updatedAt; the only turn of a chapter cannot be removed", () => {
  const chapters = [chapter(0, 1), chapter(2, 3, { id: "c_00000002", updatedAt: "2026-12-16T10:30:00.000Z" })];
  const moved = moveChaptersBack(turns, chapters, "t_00000003");
  expect(moved[1]).toEqual({ ...chapters[1], toTurnId: "t_00000002" });
  expect(moved[1].updatedAt).toBe("2026-12-16T10:30:00.000Z");
  expect(moved[0]).toBe(chapters[0]);
  expect(moveChaptersBack(turns, [chapter(3, 3)], "t_00000003")).toBeNull();
  const other = [chapter(0, 1)];
  expect(moveChaptersBack(turns, other, "t_00000003")[0]).toBe(other[0]); // not covered: untouched
});

test("the next chapter starts after the last one and ends on the last turn; none when nothing is new", () => {
  expect(nextChapter(turns, [], "txt", "2026-12-16T12:00:00.000Z")).toMatchObject({ fromTurnId: "t_00000000", toTurnId: "t_00000003", text: "txt", updatedAt: "2026-12-16T12:00:00.000Z" });
  const next = nextChapter(turns, [chapter(0, 1)], "txt");
  expect(next).toMatchObject({ fromTurnId: "t_00000002", toTurnId: "t_00000003" });
  expect(next.id).toMatch(/^c_[a-z0-9]{8}$/);
  expect(nextChapter(turns, [chapter(0, 3)], "txt")).toBeNull();
  expect(nextChapter([], [], "txt")).toBeNull();
});
