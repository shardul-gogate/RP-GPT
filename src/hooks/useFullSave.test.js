import { renderHook } from "@testing-library/react";
import { useFullSave } from "./useFullSave";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("../utils/api", () => ({ __esModule: true, default: { post: jest.fn() } }));

beforeEach(() => api.post.mockReset());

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
