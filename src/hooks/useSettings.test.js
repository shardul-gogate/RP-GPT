import { renderHook, act, waitFor } from "@testing-library/react";
import { useSettings } from "./useSettings";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

const models = [{ model: "m1" }, { model: "m2" }];
beforeEach(() => {
  api.get.mockReset();
  api.post.mockReset().mockResolvedValue(undefined);
});

describe("useSettings", () => {
  test("fetches on mount", async () => {
    api.get.mockResolvedValue({ ollamaModel: "x", summaryModel: "x" });
    const { result } = renderHook(() => useSettings());
    await waitFor(() => expect(result.current.settings).toEqual({ ollamaModel: "x", summaryModel: "x" }));
    expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Settings);
  });
  // V2-S16 review r1 S1: old fields from a loaded old save never reach state or a POST.
  const old = { ollamaModel: "m1", summaryModel: "m1", systemInstructions: "OLD", summaryInstructions: "S", genre: "Noir" };
  test("the two removed fields are dropped on fetch, so a quick control posts neither", async () => {
    api.get.mockResolvedValue(old);
    const { result } = renderHook(() => useSettings());
    await waitFor(() => expect(result.current.settings).toEqual({ ollamaModel: "m1", summaryModel: "m1", genre: "Noir" }));
    act(() => result.current.saveSettings({ ...result.current.settings, replyLength: "long" }));
    expect(api.post.mock.calls[0][1]).toEqual({ ollamaModel: "m1", summaryModel: "m1", genre: "Noir", replyLength: "long" });
  });
  test("saveSettings and the model auto-correct strip the two fields from what they post", async () => {
    api.get.mockResolvedValue({ ...old, ollamaModel: "gone" });
    const { result } = renderHook(() => useSettings(models));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post.mock.calls[0][1]).toEqual({ ollamaModel: "m1", summaryModel: "m1", genre: "Noir" });
    act(() => result.current.saveSettings(old));
    expect(api.post.mock.calls.at(-1)[1]).toEqual({ ollamaModel: "m1", summaryModel: "m1", genre: "Noir" });
  });
  // V2-S17: an old save or file may still hold theme. It never reaches state or a POST, so the server's 400 is never hit by the app.
  test("theme is dropped on fetch, on save and on the model auto-correct", async () => {
    api.get.mockResolvedValue({ ollamaModel: "gone", summaryModel: "m1", theme: "hud" });
    const { result } = renderHook(() => useSettings(models));
    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post.mock.calls[0][1]).toEqual({ ollamaModel: "m1", summaryModel: "m1" });
    expect(result.current.settings).not.toHaveProperty("theme");
    act(() => result.current.saveSettings({ ollamaModel: "m1", theme: "terminal" }));
    expect(api.post.mock.calls.at(-1)[1]).toEqual({ ollamaModel: "m1" });
  });
  test("saveSettings sets and saves", async () => {
    api.get.mockResolvedValue({ a: 1 });
    const { result } = renderHook(() => useSettings());
    await waitFor(() => expect(result.current.settings).toEqual({ a: 1 }));
    act(() => result.current.saveSettings({ a: 2 }));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, { a: 2 });
    expect(result.current.settings).toEqual({ a: 2 });
  });
  test("a model that is not installed is replaced by the first one and saved", async () => {
    api.get.mockResolvedValue({ ollamaModel: "gone", summaryModel: "gone2" });
    const { result } = renderHook(() => useSettings(models));
    await waitFor(() => expect(result.current.settings?.ollamaModel).toBe("m1"));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, { ollamaModel: "m1", summaryModel: "m1" });
  });
  test("an installed summaryModel is kept when only the story model is missing", async () => {
    api.get.mockResolvedValue({ ollamaModel: "gone", summaryModel: "m2" });
    const { result } = renderHook(() => useSettings(models));
    await waitFor(() => expect(result.current.settings?.ollamaModel).toBe("m1"));
    expect(result.current.settings.summaryModel).toBe("m2");
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, { ollamaModel: "m1", summaryModel: "m2" });
  });
  test("an installed story model is kept when only the summary model is missing", async () => {
    api.get.mockResolvedValue({ ollamaModel: "m2", summaryModel: "gone" });
    const { result } = renderHook(() => useSettings(models));
    await waitFor(() => expect(result.current.settings?.summaryModel).toBe("m1"));
    expect(result.current.settings.ollamaModel).toBe("m2");
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, { ollamaModel: "m2", summaryModel: "m1" });
  });
  test("a blank or absent summaryModel is never rewritten, even when the story model is replaced", async () => {
    api.get.mockResolvedValue({ ollamaModel: "gone", summaryModel: "" });
    const { result } = renderHook(() => useSettings(models));
    await waitFor(() => expect(result.current.settings?.ollamaModel).toBe("m1"));
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, { ollamaModel: "m1", summaryModel: "" });
  });
  test("a blank summaryModel with an installed story model changes nothing and saves nothing", async () => {
    api.get.mockResolvedValue({ ollamaModel: "m2", summaryModel: "" });
    const { result } = renderHook(() => useSettings(models));
    await waitFor(() => expect(result.current.settings).toEqual({ ollamaModel: "m2", summaryModel: "" }));
    expect(api.post).not.toHaveBeenCalled();
  });
  test("a failed save reloads the stored settings, even after two quick changes", async () => {
    api.get.mockResolvedValue({ ollamaModel: "m1", summaryModel: "m1", a: 1 });
    const { result } = renderHook(() => useSettings(models));
    await waitFor(() => expect(result.current.settings?.a).toBe(1));
    const getsBefore = api.get.mock.calls.length;
    api.post.mockRejectedValueOnce("x");
    act(() => result.current.saveSettings({ ollamaModel: "m1", summaryModel: "m1", a: 2 }));
    act(() => result.current.saveSettings({ ollamaModel: "m1", summaryModel: "m1", a: 3 }));
    await waitFor(() => expect(api.get.mock.calls.length).toBe(getsBefore + 1));
    await waitFor(() => expect(result.current.settings.a).toBe(1));
  });
  test("a failed fetch leaves settings null", async () => {
    api.get.mockRejectedValue("x");
    const { result } = renderHook(() => useSettings());
    await waitFor(() => expect(api.get).toHaveBeenCalled());
    expect(result.current.settings).toBeNull();
  });
});
