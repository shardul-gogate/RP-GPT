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
  test("fetches on mount", async () => {
    api.get.mockResolvedValue([{ name: "q1" }]);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toEqual([{ name: "q1" }]));
    expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Quests);
  });
  test("a failed fetch leaves the list empty and does not throw", async () => {
    api.get.mockRejectedValue("boom");
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(result.current.quests).toEqual([]);
  });
  test("updateQuest saves the whole array", async () => {
    api.get.mockResolvedValue([{ name: "a" }, { name: "b" }]);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(2));
    act(() => result.current.updateQuest(1, { name: "B2" }));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Quests, [{ name: "a" }, { name: "B2" }]);
    expect(result.current.quests[1].name).toBe("B2");
  });
  test("deleteQuest removes and saves", async () => {
    api.get.mockResolvedValue([{ name: "a" }, { name: "b" }]);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(2));
    act(() => result.current.deleteQuest(0));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Quests, [{ name: "b" }]);
  });
  test("a failed save keeps the local change and leaves no unhandled rejection", async () => {
    api.get.mockResolvedValue([{ name: "a" }]);
    api.post.mockRejectedValue("nope");
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(1));
    const unhandled = jest.fn();
    process.on("unhandledRejection", unhandled);
    await act(async () => { result.current.updateQuest(0, { name: "z" }); });
    await new Promise((r) => setTimeout(r, 0));
    process.off("unhandledRejection", unhandled);
    expect(api.post).toHaveBeenCalled();
    expect(result.current.quests[0].name).toBe("z");
    expect(unhandled).not.toHaveBeenCalled();
  });
  test("addNewQuest inserts an active blank quest locally without saving", async () => {
    api.get.mockResolvedValue([{ name: "a" }]);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests).toHaveLength(1));
    act(() => result.current.addNewQuest(0));
    expect(result.current.quests[0]).toMatchObject({ name: "", status: "Active" });
    expect(api.post).not.toHaveBeenCalled();
  });
  test("refetch reloads", async () => {
    api.get.mockResolvedValueOnce([{ name: "a" }]).mockResolvedValueOnce([{ name: "new" }]);
    const { result } = renderHook(() => useQuests());
    await waitFor(() => expect(result.current.quests[0].name).toBe("a"));
    await act(() => result.current.refetch());
    expect(result.current.quests[0].name).toBe("new");
  });
});

describe("usePlotPoints", () => {
  test("fetch on mount, update and delete save the whole array", async () => {
    api.get.mockResolvedValue([{ description: "x", triggers: [] }, { description: "y", triggers: [] }]);
    const { result } = renderHook(() => usePlotPoints());
    await waitFor(() => expect(result.current.plotPoints).toHaveLength(2));
    expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_PlotPoints);
    act(() => result.current.updatePlotPoint(0, { description: "X", triggers: ["t"] }));
    expect(api.post).toHaveBeenLastCalledWith(ApiPaths.Api_PlotPoints, [{ description: "X", triggers: ["t"] }, { description: "y", triggers: [] }]);
    act(() => result.current.deletePlotPoint(1));
    expect(api.post).toHaveBeenLastCalledWith(ApiPaths.Api_PlotPoints, [{ description: "X", triggers: ["t"] }]);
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
