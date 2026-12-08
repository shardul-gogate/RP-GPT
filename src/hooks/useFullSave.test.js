import { renderHook } from "@testing-library/react";
import { useFullSave } from "./useFullSave";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn() } }));

beforeEach(() => { api.post.mockReset(); api.get.mockReset(); });

test("loadGame calls onLoaded after a successful load", async () => {
  api.post.mockResolvedValue(undefined);
  const onLoaded = jest.fn();
  const { result } = renderHook(() => useFullSave(onLoaded));
  await result.current.loadGame("save1");
  expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_LoadGame, { gameName: "save1" });
  expect(onLoaded).toHaveBeenCalledTimes(1);
});

test("loadGame does not call onLoaded when the load fails", async () => {
  api.post.mockRejectedValue(new Error("boom"));
  const onLoaded = jest.fn();
  const { result } = renderHook(() => useFullSave(onLoaded));
  await result.current.loadGame("save1");
  expect(onLoaded).not.toHaveBeenCalled();
});

test("listGames returns the saves from the API", async () => {
  const saves = [{ name: "a", modified: "2024-01-01T00:00:00.000Z" }];
  api.get.mockResolvedValue(saves);
  const { result } = renderHook(() => useFullSave());
  expect(await result.current.listGames()).toEqual(saves);
  expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_SavedGames);
});

test("listGames gives an empty list for a missing payload and rejects on failure", async () => {
  const { result } = renderHook(() => useFullSave());
  api.get.mockResolvedValue(undefined);
  expect(await result.current.listGames()).toEqual([]);
  api.get.mockRejectedValue(new Error("boom"));
  await expect(result.current.listGames()).rejects.toThrow("boom");
});

test("renameGame posts both names and resolves true, or false on failure", async () => {
  const { result } = renderHook(() => useFullSave());
  api.post.mockResolvedValue(undefined);
  expect(await result.current.renameGame("a", "b")).toBe(true);
  expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_SavedGames_Rename, { gameName: "a", newName: "b" });
  api.post.mockRejectedValue("exists");
  expect(await result.current.renameGame("a", "b")).toBe(false);
});

test("deleteGame posts the name and resolves true, or false on failure", async () => {
  const { result } = renderHook(() => useFullSave());
  api.post.mockResolvedValue(undefined);
  expect(await result.current.deleteGame("a")).toBe(true);
  expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_SavedGames_Delete, { gameName: "a" });
  api.post.mockRejectedValue("nope");
  expect(await result.current.deleteGame("a")).toBe(false);
});
