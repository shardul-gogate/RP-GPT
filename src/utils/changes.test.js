import { applyEntries, applyGameStateEntries, entrySummary, entryTitle, logRows, rowHasNewer, postChanges, FileLabels } from "./changes";
import { ApiPaths } from "./constants";
import api from "./api";

jest.mock("./api", () => ({ __esModule: true, default: { post: jest.fn() } }));

const e = (id, file, op, target, before, after, extra = {}) => ({ id, file, op, target, before, after, groupId: "", status: "applied", source: "user", turnId: "", at: "2026-12-17T10:00:00.000Z", ...extra });

test("postChanges sends the group, turn and source only when given", async () => {
  api.post.mockResolvedValue({});
  await postChanges([{ a: 1 }]);
  expect(api.post).toHaveBeenLastCalledWith(ApiPaths.Api_Changes, { changes: [{ a: 1 }] });
  await postChanges([{ a: 1 }], { groupId: "g_aaaaaaaa", turnId: "t_aaaaaaaa", source: "ai" });
  expect(api.post).toHaveBeenLastCalledWith(ApiPaths.Api_Changes, { groupId: "g_aaaaaaaa", turnId: "t_aaaaaaaa", source: "ai", changes: [{ a: 1 }] });
});

test("applyEntries replaces by id, appends a create, removes a delete, and ignores other files", () => {
  const list = [{ id: "a", n: 1 }, { id: "b", n: 1 }];
  const out = applyEntries(list, [
    e("c1", "quests", "update", "a", {}, { id: "a", n: 2 }),
    e("c2", "quests", "create", "c", null, { id: "c", n: 1 }),
    e("c3", "quests", "delete", "b", { id: "b" }, null),
    e("c4", "plotpoints", "update", "a", {}, { id: "a", n: 99 }),
  ], "quests");
  expect(out).toEqual([{ id: "a", n: 2 }, { id: "c", n: 1 }]);
  expect(list).toEqual([{ id: "a", n: 1 }, { id: "b", n: 1 }]); // the input is not changed
});

test("applyGameStateEntries keeps the newest revision", () => {
  const cur = { revision: 5, day: "x" };
  expect(applyGameStateEntries(cur, [e("c1", "gamestate", "set", "gamestate", cur, { revision: 6, day: "y" })])).toEqual({ revision: 6, day: "y" });
  expect(applyGameStateEntries(cur, [e("c1", "gamestate", "set", "gamestate", cur, { revision: 4, day: "old" })])).toBe(cur);
});

test("entrySummary names the item and the fields that changed (not rev or updatedAt)", () => {
  expect(entrySummary(e("c1", "plotpoints", "update", "pp_1", { name: "Mira", rev: 1, aliases: [], updatedAt: "a" }, { name: "Mira2", rev: 2, aliases: ["x"], updatedAt: "b" }))).toBe("update Mira2: name, aliases");
  expect(entrySummary(e("c1", "gamestate", "set", "gamestate", { day: "a", revision: 1 }, { day: "b", revision: 2 }))).toBe("set Game state: day");
  expect(entrySummary(e("c1", "quests", "create", "q_1", null, { name: "Find" }))).toBe("create Find");
  expect(entrySummary(e("c1", "quests", "delete", "q_1", { name: "Find" }, null))).toBe("delete Find");
  expect(entrySummary(e("c1", "plotpoints", "update", "pp_1", { name: "A", rev: 1 }, { name: "A", rev: 2 }))).toBe("update A: no field changed");
  expect(entryTitle(e("c1", "plotpoints", "create", "pp_9", null, { plot: "p".repeat(80) }))).toBe("p".repeat(40));
  expect(entryTitle(e("c1", "plotpoints", "create", "pp_9", null, {}))).toBe("pp_9");
});

test("logRows puts the entries of a group in one row and lists newest first", () => {
  const rows = logRows([
    e("c1", "quests", "create", "q_1", null, {}),
    e("c2", "plotpoints", "archive", "pp_1", {}, {}, { groupId: "g_aaaaaaaa" }),
    e("c3", "gamestate", "set", "gamestate", {}, {}, { groupId: "g_aaaaaaaa" }),
    e("c4", "quests", "create", "q_2", null, {}),
  ]);
  expect(rows.map((r) => r.entries.map((x) => x.id))).toEqual([["c4"], ["c2", "c3"], ["c1"]]);
});

test("rowHasNewer: true when a newer applied entry outside the row touches the same target", () => {
  const all = [e("c1", "quests", "update", "q_1", {}, {}), e("c2", "quests", "update", "q_1", {}, {}), e("c3", "quests", "update", "q_2", {}, {})];
  const row = (...ids) => ({ entries: all.filter((x) => ids.includes(x.id)) });
  expect(rowHasNewer(all, row("c1"))).toBe(true);
  expect(rowHasNewer(all, row("c2"))).toBe(false);
  expect(rowHasNewer(all, row("c3"))).toBe(false);
  const undone = all.map((x) => (x.id === "c2" ? { ...x, status: "undone" } : x));
  expect(rowHasNewer(undone, { entries: [undone[0]] })).toBe(false);
});

test("a summary entry is named by its chapter text and the file has a label", () => {
  const e = { file: "summary", op: "update", target: "c_a", before: { text: "Old text", rev: 1 }, after: { text: "New text", rev: 2 } };
  expect(entryTitle(e)).toBe('chapter "New text"');
  expect(entrySummary(e)).toBe('update chapter "New text": text');
  expect(FileLabels.summary).toBe("Summary");
});
