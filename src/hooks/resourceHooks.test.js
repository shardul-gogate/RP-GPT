import { renderHook, act, waitFor } from "@testing-library/react";
import { useQuests } from "./useQuests";
import { usePlotPoints } from "./usePlotPoints";
import { useGameState } from "./useGameState";
import { useSummary } from "./useSummary";
import { useGameProgress } from "./useGameProgress";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset().mockResolvedValue(undefined);
});

describe("useQuests", () => {
  const q = (id, extra = {}) => ({ id, rev: 1, name: id, description: "", state: "Active", objectives: [], locked: false, source: "user", ...extra });
  const two = [q("q_aaaaaaaa"), q("q_bbbbbbbb")];
  const load = async (items = two) => {
    api.get.mockResolvedValue(items);
    const hook = renderHook(() => useQuests());
    await waitFor(() => expect(hook.result.current.quests).toHaveLength(items.length));
    return hook;
  };
  test("fetches on mount", async () => {
    await load();
    expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Quests);
  });
  test("a failed fetch leaves the list empty and does not throw", async () => {
    api.get.mockRejectedValue("boom");
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(result.current.quests).toEqual([]);
  });
  const entry = (file, op, target, after, extra = {}) => ({ id: `c_${target}`, file, op, target, after, groupId: "", status: "applied", ...extra });
  test("a changed quest is sent as an update with its baseRev; the server's answer replaces it in the list", async () => {
    const { result } = await load();
    api.post.mockResolvedValue({ entries: [entry("quests", "update", "q_bbbbbbbb", { ...two[1], name: "B2", state: "Failed", rev: 2 })] });
    let ok;
    await act(async () => { ok = await result.current.saveQuest({ ...two[1], name: "B2", state: "Failed" }); });
    expect(ok).toBe(true);
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Changes, { changes: [{ file: "quests", op: "update", target: "q_bbbbbbbb", baseRev: 1, value: { ...two[1], name: "B2", state: "Failed" } }] });
    expect(result.current.quests[1]).toMatchObject({ name: "B2", state: "Failed", rev: 2 });
    expect(result.current.quests[0]).toEqual(two[0]);
  });
  test("a new quest is sent as a create and appended", async () => {
    const { result } = await load();
    api.post.mockResolvedValue({ entries: [entry("quests", "create", "q_cccccccc", q("q_cccccccc"))] });
    await act(async () => { await result.current.saveQuest(q("q_cccccccc")); });
    expect(api.post.mock.calls.at(-1)[1].changes).toEqual([{ file: "quests", op: "create", value: q("q_cccccccc") }]);
    expect(result.current.quests.map((x) => x.id)).toEqual(["q_aaaaaaaa", "q_bbbbbbbb", "q_cccccccc"]);
  });
  test("two quick saves: both answers end up in the list, even when the second answer comes first", async () => {
    const { result } = await load();
    let releaseFirst;
    api.post
      .mockImplementationOnce(() => new Promise((r) => { releaseFirst = () => r({ entries: [entry("quests", "update", "q_aaaaaaaa", { ...two[0], name: "First", rev: 2 })] }); }))
      .mockImplementationOnce(() => Promise.resolve({ entries: [entry("quests", "update", "q_bbbbbbbb", { ...two[1], name: "Second", rev: 2 })] }));
    let first, second;
    await act(async () => {
      first = result.current.saveQuest({ ...two[0], name: "First" });
      second = result.current.saveQuest({ ...two[1], name: "Second" });
      await second;
    });
    await act(async () => { releaseFirst(); await first; });
    expect(result.current.quests.map((x) => x.name)).toEqual(["First", "Second"]);
  });
  test("the baseRev is the quest's own rev, not a fixed 1", async () => {
    const { result } = await load([q("q_aaaaaaaa", { rev: 4 })]);
    api.post.mockResolvedValue({ entries: [entry("quests", "update", "q_aaaaaaaa", q("q_aaaaaaaa", { rev: 5 }))] });
    await act(async () => { await result.current.saveQuest(q("q_aaaaaaaa", { rev: 4, name: "N" })); });
    expect(api.post.mock.calls.at(-1)[1].changes[0].baseRev).toBe(4);
    api.post.mockResolvedValue({ entries: [entry("quests", "delete", "q_aaaaaaaa", null)] });
    await act(async () => { await result.current.deleteQuest("q_aaaaaaaa"); });
    expect(api.post.mock.calls.at(-1)[1].changes[0].baseRev).toBe(5);
  });
  test("deleteQuest sends a delete with the baseRev and removes the quest", async () => {
    const { result } = await load();
    api.post.mockResolvedValue({ entries: [entry("quests", "delete", "q_aaaaaaaa", null)] });
    await act(async () => { await result.current.deleteQuest("q_aaaaaaaa"); });
    expect(api.post.mock.calls.at(-1)[1].changes).toEqual([{ file: "quests", op: "delete", target: "q_aaaaaaaa", baseRev: 1 }]);
    expect(result.current.quests).toEqual([two[1]]);
  });
  test("a stale rev (the server answers 409) refetches and resolves false", async () => {
    const { result } = await load();
    api.post.mockRejectedValue("changed");
    api.get.mockResolvedValue([{ ...two[0], rev: 3 }, two[1]]);
    let ok;
    await act(async () => { ok = await result.current.saveQuest({ ...two[0], name: "late" }); });
    expect(ok).toBe(false);
    expect(result.current.quests[0].rev).toBe(3);
  });
  test("a failed save refetches and resolves false", async () => {
    const { result } = await load();
    api.post.mockRejectedValue("nope");
    const calls = api.get.mock.calls.length;
    let ok;
    await act(async () => { ok = await result.current.saveQuest({ ...two[0], name: "z" }); });
    expect(ok).toBe(false);
    expect(api.get.mock.calls.length).toBe(calls + 1);
    expect(result.current.quests[0].name).toBe("q_aaaaaaaa");
  });
});

describe("usePlotPoints", () => {
  const char = (id, extra = {}) => ({ id, type: "character", rev: 1, locked: false, archived: false, source: "user", createdAt: "t", updatedAt: "t", name: id, aliases: [], age: "", skills: [], traits: [], appearance: "", goal: "", description: "", pinned: false, ...extra });
  const two = [char("pp_aaaaaaaa"), char("pp_bbbbbbbb")];
  const load = async (items = two) => {
    api.get.mockResolvedValue(items);
    const hook = renderHook(() => usePlotPoints());
    await waitFor(() => expect(hook.result.current.plotPoints).toHaveLength(items.length));
    return hook;
  };
  test("fetches on mount", async () => {
    await load();
    expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_PlotPoints);
  });
  const entry = (file, op, target, after, extra = {}) => ({ id: `c_${target}`, file, op, target, after, groupId: "", status: "applied", ...extra });
  test("a changed item is sent as an update with its baseRev; the answer replaces it in the list", async () => {
    const { result } = await load();
    api.post.mockResolvedValue({ entries: [entry("plotpoints", "update", "pp_aaaaaaaa", { ...two[0], name: "Mira", rev: 2, updatedAt: "now" })] });
    let ok;
    await act(async () => { ok = await result.current.savePlotPoint({ ...two[0], name: "Mira" }); });
    expect(ok).toBe(true);
    const [url, body] = api.post.mock.calls.at(-1);
    expect(url).toBe(ApiPaths.Api_Changes);
    expect(body.changes).toEqual([{ file: "plotpoints", op: "update", target: "pp_aaaaaaaa", baseRev: 1, value: { ...two[0], name: "Mira" } }]);
    expect(result.current.plotPoints[0]).toMatchObject({ name: "Mira", rev: 2 });
    expect(result.current.plotPoints[1]).toEqual(two[1]);
  });
  test("making a second Character the Player Character is one group: the old flag is cleared, the new one set, one groupId", async () => {
    const hero = char("pp_aaaaaaaa", { isPlayer: true });
    const { result } = await load([hero, two[1]]);
    api.post.mockResolvedValue({ entries: [] });
    await act(async () => { await result.current.savePlotPoint({ ...two[1], isPlayer: true }); });
    const body = api.post.mock.calls.at(-1)[1];
    expect(body.groupId).toMatch(/^g_/);
    expect(body.changes).toEqual([
      { file: "plotpoints", op: "update", target: "pp_aaaaaaaa", baseRev: 1, value: two[0] },
      { file: "plotpoints", op: "update", target: "pp_bbbbbbbb", baseRev: 1, value: { ...two[1], isPlayer: true } },
    ]);
    expect(body.changes[0].value.isPlayer).toBeUndefined();
  });
  test("saving the current Player Character, or turning the flag off, is a single plain update with no group", async () => {
    const hero = char("pp_aaaaaaaa", { isPlayer: true });
    const { result } = await load([hero, two[1]]);
    api.post.mockResolvedValue({ entries: [] });
    await act(async () => { await result.current.savePlotPoint({ ...hero, name: "Mira" }); });
    expect(api.post.mock.calls.at(-1)[1]).not.toHaveProperty("groupId");
    expect(api.post.mock.calls.at(-1)[1].changes).toHaveLength(1);
    await act(async () => { await result.current.savePlotPoint({ ...hero, isPlayer: false }); });
    expect(api.post.mock.calls.at(-1)[1].changes).toHaveLength(1);
  });
  test("two quick actions: both answers end up in the list, even when the second answer comes first", async () => {
    const { result } = await load();
    let releaseFirst;
    api.post
      .mockImplementationOnce(() => new Promise((r) => { releaseFirst = () => r({ entries: [entry("plotpoints", "update", "pp_aaaaaaaa", { ...two[0], name: "First", rev: 2 })] }); }))
      .mockImplementationOnce(() => Promise.resolve({ entries: [entry("plotpoints", "update", "pp_bbbbbbbb", { ...two[1], name: "Second", rev: 2 })] }));
    let first, second;
    await act(async () => {
      first = result.current.savePlotPoint({ ...two[0], name: "First" });
      second = result.current.savePlotPoint({ ...two[1], name: "Second" });
      await second;
    });
    await act(async () => { releaseFirst(); await first; });
    expect(result.current.plotPoints.map((p) => p.name)).toEqual(["First", "Second"]);
  });
  test("a new item is sent as a create and appended", async () => {
    const { result } = await load();
    api.post.mockResolvedValue({ entries: [entry("plotpoints", "create", "pp_cccccccc", char("pp_cccccccc"))] });
    await act(async () => { await result.current.savePlotPoint(char("pp_cccccccc")); });
    expect(api.post.mock.calls.at(-1)[1].changes).toEqual([{ file: "plotpoints", op: "create", value: char("pp_cccccccc") }]);
    expect(result.current.plotPoints.map((p) => p.id)).toEqual(["pp_aaaaaaaa", "pp_bbbbbbbb", "pp_cccccccc"]);
  });
  test("a 4th pinned Character is refused without saving", async () => {
    const pinned = [char("pp_aaaaaaaa", { pinned: true }), char("pp_bbbbbbbb", { pinned: true }), char("pp_cccccccc", { pinned: true }), char("pp_dddddddd")];
    const { result } = await load(pinned);
    let ok;
    await act(async () => { ok = await result.current.savePlotPoint({ ...pinned[3], pinned: true }); });
    expect(ok).toBe(false);
    expect(api.post).not.toHaveBeenCalled();
    api.post.mockResolvedValue({ entries: [entry("plotpoints", "update", "pp_aaaaaaaa", { ...pinned[0], name: "still ok", rev: 2 })] });
    await act(async () => { ok = await result.current.savePlotPoint({ ...pinned[0], name: "still ok" }); });
    expect(ok).toBe(true);
  });
  test("archiving sends an archive op; restoring a pinned item over the limit is refused; restoring sends an update", async () => {
    const items = [char("pp_aaaaaaaa", { pinned: true }), char("pp_bbbbbbbb", { pinned: true }), char("pp_cccccccc", { pinned: true }), char("pp_dddddddd", { archived: true, pinned: true })];
    const { result } = await load(items);
    let ok;
    await act(async () => { ok = await result.current.setPlotPointArchived("pp_dddddddd", false); });
    expect(ok).toBe(false);
    expect(api.post).not.toHaveBeenCalled();
    api.post.mockResolvedValue({ entries: [entry("plotpoints", "archive", "pp_aaaaaaaa", { ...items[0], archived: true, pinned: false, rev: 2 })] });
    await act(async () => { ok = await result.current.setPlotPointArchived("pp_aaaaaaaa", true); });
    expect(ok).toBe(true);
    expect(api.post.mock.calls.at(-1)[1].changes).toEqual([{ file: "plotpoints", op: "archive", target: "pp_aaaaaaaa", baseRev: 1 }]);
    expect(result.current.plotPoints[0]).toMatchObject({ archived: true, pinned: false, rev: 2 });
    api.post.mockResolvedValue({ entries: [entry("plotpoints", "update", "pp_dddddddd", { ...items[3], archived: false, rev: 2 })] });
    await act(async () => { await result.current.setPlotPointArchived("pp_dddddddd", false); });
    expect(api.post.mock.calls.at(-1)[1].changes[0]).toMatchObject({ op: "update", target: "pp_dddddddd", baseRev: 1, value: { archived: false } });
  });
  test("a failed save refetches and resolves false", async () => {
    const { result } = await load();
    api.post.mockRejectedValue("boom");
    api.get.mockClear();
    let ok;
    await act(async () => { ok = await result.current.savePlotPoint({ ...two[0], name: "X" }); });
    expect(ok).toBe(false);
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(result.current.plotPoints[0].name).toBe("pp_aaaaaaaa");
  });
  test("archiveAndClear sends one group: the archive and the cleared game state; then passes the saved state on", async () => {
    const onGameState = jest.fn();
    api.get.mockResolvedValue(two);
    const hook = renderHook(() => usePlotPoints({ onGameState }));
    await waitFor(() => expect(hook.result.current.plotPoints).toHaveLength(2));
    const cleared = { schemaVersion: 2, revision: 3, currentLocationId: "", day: "d" };
    const savedState = { ...cleared, revision: 4 };
    api.post.mockResolvedValue({ entries: [
      entry("plotpoints", "archive", "pp_aaaaaaaa", { ...two[0], archived: true, rev: 2 }, { groupId: "g_x" }),
      entry("gamestate", "set", "gamestate", savedState, { groupId: "g_x" }),
    ] });
    let ok;
    await act(async () => { ok = await hook.result.current.archiveAndClear("pp_aaaaaaaa", cleared); });
    expect(ok).toBe(true);
    const [url, body] = api.post.mock.calls.at(-1);
    expect(url).toBe(ApiPaths.Api_Changes);
    expect(body.groupId).toMatch(/^g_[a-z0-9]{8}$/);
    expect(body.changes).toEqual([
      { file: "plotpoints", op: "archive", target: "pp_aaaaaaaa", baseRev: 1 },
      { file: "gamestate", op: "set", baseRev: 3, value: { currentLocationId: "", day: "d" } },
    ]);
    expect(onGameState).toHaveBeenCalledWith(savedState);
    expect(hook.result.current.plotPoints[0].archived).toBe(true);
  });
  test("a failed archiveAndClear (stale revision) refetches both and resolves false", async () => {
    const refetchGameState = jest.fn();
    api.get.mockResolvedValue(two);
    const hook = renderHook(() => usePlotPoints({ refetchGameState }));
    await waitFor(() => expect(hook.result.current.plotPoints).toHaveLength(2));
    api.post.mockRejectedValue("conflict");
    let ok;
    await act(async () => { ok = await hook.result.current.archiveAndClear("pp_aaaaaaaa", {}); });
    expect(ok).toBe(false);
    expect(refetchGameState).toHaveBeenCalled();
    expect(hook.result.current.plotPoints[0].archived).toBe(false);
  });
});

describe("useGameState", () => {
  const stored = { schemaVersion: 2, timeOfDay: "Noon", day: "Mon", year: "1", currentLocationId: "", presentCharacterIds: [], revision: 4 };
  test("has a blank placeholder, then the fetched state", async () => {
    api.get.mockResolvedValue(stored);
    const { result } = renderHook(() => useGameState());
    expect(result.current.gameState.day).toBe("");
    await waitFor(() => expect(result.current.gameState).toEqual(stored));
  });
  test("saveGameState sends one set change with the revision it has (only the game state fields), then shows the saved state", async () => {
    api.get.mockResolvedValue(stored);
    api.post.mockResolvedValue({ entries: [{ id: "c_aaaaaaaa", file: "gamestate", op: "set", target: "gamestate", after: { ...stored, day: "Tue", revision: 5 }, groupId: "", status: "applied" }] });
    const { result } = renderHook(() => useGameState());
    await waitFor(() => expect(result.current.gameState.revision).toBe(4));
    let ok;
    await act(async () => { ok = await result.current.saveGameState({ day: "Tue", revision: 99, schemaVersion: 1, evil: 1 }); });
    expect(ok).toBe(true);
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Changes, { changes: [{ file: "gamestate", op: "set", baseRev: 4, value: { day: "Tue" } }] });
    expect(result.current.gameState).toMatchObject({ day: "Tue", revision: 5 });
  });
  test("two saves in a row use the revision the first one produced", async () => {
    api.get.mockResolvedValue(stored);
    const after = (day, revision) => ({ entries: [{ id: `c_${revision}`, file: "gamestate", op: "set", target: "gamestate", after: { ...stored, day, revision }, groupId: "", status: "applied" }] });
    api.post.mockResolvedValueOnce(after("A", 5)).mockResolvedValueOnce(after("B", 6));
    const { result } = renderHook(() => useGameState());
    await waitFor(() => expect(result.current.gameState.revision).toBe(4));
    await act(async () => { await result.current.saveGameState({ day: "A" }); });
    await act(async () => { await result.current.saveGameState({ day: "B" }); });
    expect(api.post.mock.calls.map((c) => c[1].changes[0].baseRev)).toEqual([4, 5]);
  });
  test("a failed save (a 409 on a stale revision) refetches and resolves false", async () => {
    api.get.mockResolvedValueOnce(stored).mockResolvedValueOnce({ ...stored, day: "Other", revision: 6 });
    api.post.mockRejectedValue("conflict");
    const { result } = renderHook(() => useGameState());
    await waitFor(() => expect(result.current.gameState.revision).toBe(4));
    let ok;
    await act(async () => { ok = await result.current.saveGameState({ day: "Mine" }); });
    expect(ok).toBe(false);
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(result.current.gameState).toMatchObject({ day: "Other", revision: 6 });
  });
  test("a failed fetch keeps the placeholder", async () => {
    api.get.mockRejectedValue("x");
    const { result } = renderHook(() => useGameState());
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(result.current.gameState.timeOfDay).toBe("");
  });
  test("a failed refetch after a load keeps the loaded state, status stays ready and refreshFailed is set", async () => {
    api.get.mockResolvedValueOnce(stored).mockRejectedValueOnce("x").mockResolvedValueOnce(stored);
    const { result } = renderHook(() => useGameState());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    await act(async () => { await result.current.refetch(); });
    expect(result.current.status).toBe("ready");
    expect(result.current.gameState).toEqual(stored);
    expect(result.current.refreshFailed).toBe(true);
    await act(async () => { await result.current.refetch(); });
    expect(result.current.refreshFailed).toBe(false);
  });
  test("status goes loading, ready; a failed fetch is error and a refetch recovers", async () => {
    api.get.mockRejectedValueOnce("x").mockResolvedValueOnce(stored);
    const { result } = renderHook(() => useGameState());
    expect(result.current.status).toBe("loading");
    await waitFor(() => expect(result.current.status).toBe("error"));
    await act(async () => { await result.current.refetch(); });
    expect(result.current.status).toBe("ready");
  });
});

describe("useSummary (V2-S9: chapters are read here and written through /api/changes)", () => {
  const c = (extra = {}) => ({ id: "c_aaaaaaa1", fromTurnId: "t_old00001", toTurnId: "t_old00002", text: "one", updatedAt: "2026-12-16T10:00:00.000Z", source: "ai", edited: false, rev: 1, ...extra });
  test("fetches the chapters", async () => {
    api.get.mockResolvedValue([c()]);
    const { result } = renderHook(() => useSummary());
    await waitFor(() => expect(result.current.summary).toHaveLength(1));
    expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Summary);
  });
  test("editChapter sends an update with the chapter's rev, marks it edited, refetches and tells the log", async () => {
    api.get.mockResolvedValue([c()]);
    api.post.mockResolvedValue({ entries: [] });
    const onChanged = jest.fn();
    const { result } = renderHook(() => useSummary({ onChanged }));
    await waitFor(() => expect(result.current.summary).toHaveLength(1));
    api.get.mockResolvedValue([c({ text: "two", edited: true, rev: 2 })]);
    let ok;
    await act(async () => { ok = await result.current.editChapter(c(), "two"); });
    expect(ok).toBe(true);
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Changes, { source: "user", changes: [{ file: "summary", op: "update", target: "c_aaaaaaa1", baseRev: 1, value: { ...c(), text: "two", edited: true } }] });
    expect(result.current.summary[0].text).toBe("two");
    expect(onChanged).toHaveBeenCalled();
  });
  test("a failed edit resolves false and reads the chapters again", async () => {
    api.get.mockResolvedValue([c()]);
    api.post.mockRejectedValue(new Error("conflict"));
    const { result } = renderHook(() => useSummary());
    await waitFor(() => expect(result.current.summary).toHaveLength(1));
    const calls = api.get.mock.calls.length;
    let ok;
    await act(async () => { ok = await result.current.editChapter(c(), "two"); });
    expect(ok).toBe(false);
    expect(api.get.mock.calls.length).toBe(calls + 1);
  });
  test("moveEnds shows the moved chapters at once and writes only the chapters that moved, with no turn id (a retry must not offer to undo it)", async () => {
    const two = [c(), c({ id: "c_aaaaaaa2", fromTurnId: "t_old00003", toTurnId: "t_old00004" })];
    api.get.mockResolvedValue(two);
    api.post.mockResolvedValue({ entries: [] });
    const { result } = renderHook(() => useSummary());
    await waitFor(() => expect(result.current.summary).toHaveLength(2));
    const moved = [two[0], { ...two[1], toTurnId: "t_old00003" }];
    api.get.mockImplementation(() => new Promise(() => {})); // the refetch is slow: the screen already shows the moved list
    act(() => { result.current.moveEnds(moved); });
    expect(result.current.summary).toEqual(moved);
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Changes, { source: "user", changes: [{ file: "summary", op: "update", target: "c_aaaaaaa2", baseRev: 1, value: moved[1] }] });
  });
});

describe("useGameProgress", () => {
  test("saveHistory posts the turns in the schema 2 envelope and swallows errors", () => {
    api.post.mockRejectedValue("x");
    const { result } = renderHook(() => useGameProgress());
    const turns = [{ id: "t_aaaaaaaa", role: "user", text: "a", createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z" }];
    expect(() => result.current.saveHistory(turns)).not.toThrow();
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Progress, { schemaVersion: 2, turns });
  });
});
