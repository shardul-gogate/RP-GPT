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
  test("a changed quest replaces the one with its id, rev goes up, the whole array is saved", async () => {
    const { result } = await load();
    let ok;
    await act(async () => { ok = await result.current.saveQuest({ ...two[1], name: "B2", state: "Failed" }); });
    expect(ok).toBe(true);
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Quests, [two[0], { ...two[1], name: "B2", state: "Failed", rev: 2 }]);
    expect(result.current.quests[1]).toMatchObject({ name: "B2", state: "Failed", rev: 2 });
  });
  test("a new quest is appended with its own rev", async () => {
    const { result } = await load();
    await act(async () => { await result.current.saveQuest(q("q_cccccccc")); });
    expect(api.post.mock.calls.at(-1)[1].map((x) => x.id)).toEqual(["q_aaaaaaaa", "q_bbbbbbbb", "q_cccccccc"]);
    expect(api.post.mock.calls.at(-1)[1][2].rev).toBe(1);
  });
  test("two quick saves before the first POST finishes both end up in the saved list", async () => {
    const { result } = await load();
    let release;
    api.post.mockImplementationOnce(() => new Promise((r) => { release = r; }));
    let first, second;
    await act(async () => {
      first = result.current.saveQuest({ ...two[0], name: "First" });
      second = result.current.saveQuest({ ...two[1], name: "Second" });
    });
    release();
    await act(async () => { await first; await second; });
    expect(api.post.mock.calls.at(-1)[1].map((x) => x.name)).toEqual(["First", "Second"]);
  });
  test("deleteQuest removes by id and saves", async () => {
    const { result } = await load();
    await act(async () => { await result.current.deleteQuest("q_aaaaaaaa"); });
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Quests, [two[1]]);
    expect(result.current.quests).toEqual([two[1]]);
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
  test("archiveAndClear sends the archived list with the cleared game state, then passes the saved state on", async () => {
    const onGameState = jest.fn();
    api.get.mockResolvedValue(two);
    const hook = renderHook(() => usePlotPoints({ onGameState }));
    await waitFor(() => expect(hook.result.current.plotPoints).toHaveLength(2));
    const cleared = { schemaVersion: 2, revision: 3, currentLocationId: "" };
    api.post.mockResolvedValue({ gameState: { ...cleared, revision: 4 } });
    let ok;
    await act(async () => { ok = await hook.result.current.archiveAndClear("pp_aaaaaaaa", cleared); });
    expect(ok).toBe(true);
    const [url, body] = api.post.mock.calls.at(-1);
    expect(url).toBe(ApiPaths.Api_PlotPoints_Archive);
    expect(body.gameState).toEqual(cleared);
    expect(body.plotPoints[0]).toMatchObject({ id: "pp_aaaaaaaa", archived: true, rev: 2 });
    expect(onGameState).toHaveBeenCalledWith({ ...cleared, revision: 4 });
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
  test("saveGameState sends the changes with the revision it has, then shows the saved state", async () => {
    api.get.mockResolvedValue(stored);
    api.post.mockResolvedValue({ ...stored, day: "Tue", revision: 5 });
    const { result } = renderHook(() => useGameState());
    await waitFor(() => expect(result.current.gameState.revision).toBe(4));
    let ok;
    await act(async () => { ok = await result.current.saveGameState({ day: "Tue", revision: 99 }); });
    expect(ok).toBe(true);
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_GameState, { ...stored, day: "Tue", revision: 4 });
    expect(result.current.gameState).toMatchObject({ day: "Tue", revision: 5 });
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
  test("saveHistory posts the turns in the schema 2 envelope and swallows errors", () => {
    api.post.mockRejectedValue("x");
    const { result } = renderHook(() => useGameProgress());
    const turns = [{ id: "t_aaaaaaaa", role: "user", text: "a", createdAt: "2026-12-16T10:00:00.000Z", updatedAt: "2026-12-16T10:00:00.000Z" }];
    expect(() => result.current.saveHistory(turns)).not.toThrow();
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Progress, { schemaVersion: 2, turns });
  });
});
