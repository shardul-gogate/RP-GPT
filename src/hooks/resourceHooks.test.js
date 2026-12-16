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
  const two = [{ id: "qa", name: "a" }, { id: "qb", name: "b" }];
  test("fetches on mount", async () => {
    api.get.mockResolvedValue([{ id: "q1", name: "q1" }]);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toEqual([{ id: "q1", name: "q1" }]));
    expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Quests);
  });
  test("a failed fetch leaves the list empty and does not throw", async () => {
    api.get.mockRejectedValue("boom");
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(result.current.quests).toEqual([]);
  });
  test("updateQuest edits by id, keeps the id and saves the whole array", async () => {
    api.get.mockResolvedValue(two);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(2));
    act(() => result.current.updateQuest("qb", { name: "B2", id: "other" }));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Quests, [{ id: "qa", name: "a" }, { id: "qb", name: "B2" }]);
    expect(result.current.quests[1].name).toBe("B2");
  });
  test("an edit still hits the same quest after a quest is inserted before it", async () => {
    api.get.mockResolvedValue(two);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(2));
    act(() => result.current.addNewQuest(undefined)); // goes first, so every index moves by one
    act(() => result.current.updateQuest("qb", { name: "B3" }));
    const saved = api.post.mock.calls.at(-1)[1];
    expect(saved.map((q) => q.name)).toEqual(["", "a", "B3"]);
  });
  test("deleteQuest removes by id and saves", async () => {
    api.get.mockResolvedValue(two);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(2));
    act(() => result.current.deleteQuest("qa"));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Quests, [{ id: "qb", name: "b" }]);
  });
  test("a failed save keeps the local change and leaves no unhandled rejection", async () => {
    api.get.mockResolvedValue([{ id: "qa", name: "a" }]);
    api.post.mockRejectedValue("nope");
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(1));
    const unhandled = jest.fn();
    process.on("unhandledRejection", unhandled);
    await act(async () => { result.current.updateQuest("qa", { name: "z" }); });
    await new Promise((r) => setTimeout(r, 0));
    process.off("unhandledRejection", unhandled);
    expect(api.post).toHaveBeenCalled();
    expect(result.current.quests[0].name).toBe("z");
    expect(unhandled).not.toHaveBeenCalled();
  });
  test("addNewQuest inserts an active blank quest with a new id after the given id, without saving", async () => {
    api.get.mockResolvedValue(two);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(2));
    act(() => result.current.addNewQuest("qa"));
    expect(result.current.quests.map((q) => q.name)).toEqual(["a", "", "b"]);
    expect(result.current.quests[1]).toMatchObject({ name: "", status: "Active" });
    expect(typeof result.current.quests[1].id).toBe("string");
    expect(result.current.quests[1].id).not.toBe("");
    expect(api.post).not.toHaveBeenCalled();
    act(() => result.current.addNewQuest("qa"));
    expect(new Set(result.current.quests.map((q) => q.id)).size).toBe(4);
  });
  test("refetch reloads", async () => {
    api.get.mockResolvedValueOnce([{ id: "qa", name: "a" }]).mockResolvedValueOnce([{ id: "qn", name: "new" }]);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests[0].name).toBe("a"));
    await act(() => result.current.refetch());
    expect(result.current.quests[0].name).toBe("new");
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
  test("a changed item replaces the one with its id, rev goes up, the whole array is saved", async () => {
    const { result } = await load();
    let ok;
    await act(async () => { ok = await result.current.savePlotPoint({ ...two[0], name: "Mira" }); });
    expect(ok).toBe(true);
    const sent = api.post.mock.calls.at(-1)[1];
    expect(api.post.mock.calls.at(-1)[0]).toBe(ApiPaths.Api_PlotPoints);
    expect(sent).toHaveLength(2);
    expect(sent[0]).toMatchObject({ id: "pp_aaaaaaaa", name: "Mira", rev: 2 });
    expect(sent[0].updatedAt).not.toBe("t");
    expect(sent[1]).toEqual(two[1]);
    expect(result.current.plotPoints[0].name).toBe("Mira");
  });
  test("two quick actions before the first POST finishes both end up in the saved list", async () => {
    const { result } = await load();
    let release;
    api.post.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    let first, second;
    await act(async () => {
      first = result.current.savePlotPoint({ ...two[0], name: "First" });
      second = result.current.savePlotPoint({ ...two[1], name: "Second" });
    });
    release();
    await act(async () => { await first; await second; });
    const sent = api.post.mock.calls.at(-1)[1];
    expect(sent.map((p) => p.name)).toEqual(["First", "Second"]);
    expect(result.current.plotPoints.map((p) => p.name)).toEqual(["First", "Second"]);
  });
  test("a new item is appended with its own rev", async () => {
    const { result } = await load();
    await act(async () => { await result.current.savePlotPoint(char("pp_cccccccc")); });
    expect(api.post.mock.calls.at(-1)[1].map((p) => p.id)).toEqual(["pp_aaaaaaaa", "pp_bbbbbbbb", "pp_cccccccc"]);
    expect(api.post.mock.calls.at(-1)[1][2].rev).toBe(1);
  });
  test("a 4th pinned Character is refused without saving", async () => {
    const pinned = [char("pp_aaaaaaaa", { pinned: true }), char("pp_bbbbbbbb", { pinned: true }), char("pp_cccccccc", { pinned: true }), char("pp_dddddddd")];
    const { result } = await load(pinned);
    let ok;
    await act(async () => { ok = await result.current.savePlotPoint({ ...pinned[3], pinned: true }); });
    expect(ok).toBe(false);
    expect(api.post).not.toHaveBeenCalled();
    await act(async () => { ok = await result.current.savePlotPoint({ ...pinned[0], name: "still ok" }); });
    expect(ok).toBe(true);
  });
  test("archiving keeps the item, bumps rev and unpins a Character; restoring a pinned one over the limit is refused", async () => {
    const items = [char("pp_aaaaaaaa", { pinned: true }), char("pp_bbbbbbbb", { pinned: true }), char("pp_cccccccc", { pinned: true }), char("pp_dddddddd", { archived: true, pinned: true })];
    const { result } = await load(items);
    let ok;
    await act(async () => { ok = await result.current.setPlotPointArchived("pp_dddddddd", false); });
    expect(ok).toBe(false);
    expect(api.post).not.toHaveBeenCalled();
    await act(async () => { ok = await result.current.setPlotPointArchived("pp_aaaaaaaa", true); });
    expect(ok).toBe(true);
    expect(api.post.mock.calls.at(-1)[1][0]).toMatchObject({ archived: true, pinned: false, rev: 2 });
    expect(api.post.mock.calls.at(-1)[1]).toHaveLength(4);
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
});

describe("useGameState", () => {
  test("has a placeholder, then the fetched day and time", async () => {
    api.get.mockResolvedValue({ dayAndDate: "Mon", timeOfDay: "Noon", extra: 1 });
    const { result } = renderHook(() => useGameState());
    expect(result.current.gameState.dayAndDate).toBe("Unknown Day and Date");
    await waitFor(() => expect(result.current.gameState).toEqual({ dayAndDate: "Mon", timeOfDay: "Noon" }));
  });
  test("updateGameState sets and saves", async () => {
    api.get.mockResolvedValue({ dayAndDate: "Mon", timeOfDay: "Noon" });
    const { result } = renderHook(() => useGameState());
    await waitFor(() => expect(result.current.gameState.dayAndDate).toBe("Mon"));
    act(() => result.current.updateGameState({ dayAndDate: "Tue", timeOfDay: "Dusk" }));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_GameState, { dayAndDate: "Tue", timeOfDay: "Dusk" });
    expect(result.current.gameState.dayAndDate).toBe("Tue");
  });
  test("a failed fetch keeps the placeholder", async () => {
    api.get.mockRejectedValue("x");
    const { result } = renderHook(() => useGameState());
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(result.current.gameState.timeOfDay).toBe("Unknown Time");
  });
});

describe("useSummary", () => {
  test("fetches and saves", async () => {
    api.get.mockResolvedValue([{ text: "s", lastIndex: 1 }]);
    const { result } = renderHook(() => useSummary());
    await waitFor(() => expect(result.current.summary).toHaveLength(1));
    act(() => result.current.saveSummary([]));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Summary, []);
  });
  test("generateSummary posts the model payload and passes the result on", async () => {
    api.get.mockResolvedValue([]);
    api.post.mockResolvedValue("a summary");
    const { result } = renderHook(() => useSummary());
    const onGenerate = jest.fn();
    await act(() => result.current.generateSummary("P", { summaryModel: "m", summaryInstructions: "i", options: { t: 1 } }, onGenerate));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Generate_Summary, { prompt: "P", model: "m", system: "i", options: { t: 1 } });
    expect(onGenerate).toHaveBeenCalledWith("a summary");
  });
  test("generateSummary reports an error string on failure", async () => {
    api.get.mockResolvedValue([]);
    api.post.mockRejectedValue(new Error("no ollama"));
    const { result } = renderHook(() => useSummary());
    const onGenerate = jest.fn();
    await act(() => result.current.generateSummary("P", {}, onGenerate));
    expect(onGenerate).toHaveBeenCalledWith("Error: no ollama");
  });
});

describe("useGameProgress", () => {
  test("saveHistory posts the messages and swallows errors", () => {
    api.post.mockRejectedValue("x");
    const { result } = renderHook(() => useGameProgress());
    expect(() => result.current.saveHistory(["a"])).not.toThrow();
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Progress, ["a"]);
  });
});
