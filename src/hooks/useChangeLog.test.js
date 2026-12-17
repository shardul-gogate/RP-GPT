import { renderHook, act, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import { useChangeLog } from "./useChangeLog";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("react-hot-toast", () => ({ __esModule: true, default: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), postRaw: jest.fn() } }));

beforeEach(() => {
  api.get.mockReset().mockResolvedValue([]);
  api.postRaw.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  jest.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());

const fail = (status, body) => ({ ok: false, status, body });

test("refetch loads the log silently; a failure sets the error status", async () => {
  api.get.mockResolvedValueOnce([{ id: "c_aaaaaaaa" }]).mockRejectedValueOnce("down");
  const { result } = renderHook(() => useChangeLog());
  await act(async () => { await result.current.refetch(); });
  expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Changes, { silent: true });
  expect(result.current.status).toBe("ready");
  expect(result.current.entries).toHaveLength(1);
  await act(async () => { await result.current.refetch(); });
  expect(result.current.status).toBe("error");
});

test("a good undo toasts, refetches the log and calls onUndone", async () => {
  const onUndone = jest.fn();
  api.postRaw.mockResolvedValue({ ok: true, status: 200, body: {} });
  const { result } = renderHook(() => useChangeLog(onUndone));
  let ok;
  await act(async () => { ok = await result.current.undo("c_aaaaaaaa"); });
  expect(ok).toBe(true);
  expect(api.postRaw).toHaveBeenCalledWith(ApiPaths.Api_Changes_Undo, { entryId: "c_aaaaaaaa" });
  expect(toast.success).toHaveBeenCalledWith("Undone");
  expect(onUndone).toHaveBeenCalled();
});

test("a 'newer' answer asks first, then sends withNewer; declining sends nothing more", async () => {
  api.postRaw
    .mockResolvedValueOnce(fail(409, { code: "newer", message: "Newer changes touch the same items. Undo them as well?", entries: [{ id: "c_bbbbbbbb", line: "plotpoints pp_1 (update)" }] }))
    .mockResolvedValueOnce({ ok: true, status: 200, body: {} });
  const { result } = renderHook(() => useChangeLog());
  await act(async () => { await result.current.undo("c_aaaaaaaa"); });
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("plotpoints pp_1 (update)"));
  expect(api.postRaw).toHaveBeenLastCalledWith(ApiPaths.Api_Changes_Undo, { entryId: "c_aaaaaaaa", withNewer: true });

  api.postRaw.mockReset().mockResolvedValueOnce(fail(409, { code: "newer", message: "m", entries: [] }));
  window.confirm.mockReturnValue(false);
  let ok;
  await act(async () => { ok = await result.current.undo("c_aaaaaaaa"); });
  expect(ok).toBe(false);
  expect(api.postRaw).toHaveBeenCalledTimes(1);
});

test("a 'changed' answer asks, then sends force; newer then changed asks twice", async () => {
  api.postRaw
    .mockResolvedValueOnce(fail(409, { code: "newer", message: "n", entries: [] }))
    .mockResolvedValueOnce(fail(409, { code: "changed", message: "changed outside", entries: [{ id: "c_x", line: "x" }] }))
    .mockResolvedValueOnce({ ok: true, status: 200, body: {} });
  const { result } = renderHook(() => useChangeLog());
  await act(async () => { await result.current.undo("c_aaaaaaaa"); });
  expect(window.confirm).toHaveBeenCalledTimes(2);
  expect(api.postRaw).toHaveBeenLastCalledWith(ApiPaths.Api_Changes_Undo, { entryId: "c_aaaaaaaa", withNewer: true, force: true });
});

test("any other failure toasts the server message and refetches; a network failure is reported too", async () => {
  api.postRaw.mockResolvedValueOnce(fail(409, { code: "invalid", message: "Cannot undo: at most 3 characters may be pinned." }));
  const { result } = renderHook(() => useChangeLog());
  let ok;
  await act(async () => { ok = await result.current.undo("c_aaaaaaaa"); });
  expect(ok).toBe(false);
  expect(toast.error).toHaveBeenCalledWith("Cannot undo: at most 3 characters may be pinned.");
  expect(api.get).toHaveBeenCalled();
  api.postRaw.mockRejectedValueOnce(new Error("offline"));
  await act(async () => { await result.current.undo("c_aaaaaaaa"); });
  expect(toast.error).toHaveBeenLastCalledWith("Could not reach the server.");
});

test("a second 409 after the user agreed (the item exists again) is toasted, not silent", async () => {
  api.postRaw
    .mockResolvedValueOnce(fail(409, { code: "changed", message: "changed outside", entries: [] }))
    .mockResolvedValueOnce(fail(409, { code: "changed", message: "still changed", entries: [] }));
  const { result } = renderHook(() => useChangeLog());
  let ok;
  await act(async () => { ok = await result.current.undo("c_aaaaaaaa"); });
  expect(ok).toBe(false);
  expect(toast.error).toHaveBeenCalledWith("still changed");
});

test("a declined question does not toast", async () => {
  window.confirm.mockReturnValue(false);
  api.postRaw.mockResolvedValueOnce(fail(409, { code: "changed", message: "changed outside", entries: [] }));
  const { result } = renderHook(() => useChangeLog());
  await act(async () => { await result.current.undo("c_aaaaaaaa"); });
  expect(toast.error).not.toHaveBeenCalled();
});

test("the 'exists' answer is toasted with the server message", async () => {
  api.postRaw.mockResolvedValueOnce(fail(409, { code: "exists", message: "Cannot undo: quests q (delete) exists again." }));
  const { result } = renderHook(() => useChangeLog());
  await act(async () => { await result.current.undo("c_aaaaaaaa"); });
  expect(toast.error).toHaveBeenCalledWith("Cannot undo: quests q (delete) exists again.");
});
