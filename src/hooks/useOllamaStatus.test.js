import { renderHook, act } from "@testing-library/react";
import { useOllamaStatus, HEALTHY_INTERVAL_MS } from "./useOllamaStatus";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn() } }));

const URL_ = "http://localhost:11434";
const up = { reachable: true, url: URL_ };
const down = { reachable: false, url: URL_ };

let hidden;
const setHidden = (v) => {
  hidden = v;
  document.dispatchEvent(new Event("visibilitychange"));
};
const flush = () => act(async () => { await Promise.resolve(); });
// Jest 27 has no advanceTimersByTimeAsync: advance, then let the resolved mock promises settle.
const advance = (ms) => act(async () => {
  jest.advanceTimersByTime(ms);
  for (let i = 0; i < 5; i++) await Promise.resolve();
});
const healthCalls = () => api.get.mock.calls.filter(([u]) => u === ApiPaths.Api_Ollama_Health).length;

beforeEach(() => {
  jest.useFakeTimers();
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  api.get.mockReset();
});
afterEach(() => jest.useRealTimers());

test("checks on mount, quietly, and reports reachable", async () => {
  api.get.mockResolvedValue(up);
  const { result } = renderHook(() => useOllamaStatus());
  expect(result.current.reachable).toBeNull();
  await flush();
  expect(result.current).toMatchObject({ reachable: true, url: URL_ });
  expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Health, { silent: true });
});

test("polls with backoff 5s, 10s, 20s, 30s, 30s while unreachable", async () => {
  api.get.mockResolvedValue(down);
  const { result } = renderHook(() => useOllamaStatus());
  await flush();
  expect(result.current.reachable).toBe(false);
  expect(healthCalls()).toBe(1);
  for (const [wait, calls] of [[4999, 1], [1, 2], [10000, 3], [20000, 4], [30000, 5], [30000, 6]]) {
    await advance(wait);
    expect(healthCalls()).toBe(calls);
  }
});

test("polls slowly while healthy", async () => {
  api.get.mockResolvedValue(up);
  renderHook(() => useOllamaStatus());
  await flush();
  await advance(HEALTHY_INTERVAL_MS - 1);
  expect(healthCalls()).toBe(1);
  await advance(1);
  expect(healthCalls()).toBe(2);
});

test("recovery clears the banner state and resets the backoff", async () => {
  api.get.mockResolvedValue(down);
  const { result } = renderHook(() => useOllamaStatus());
  await flush();
  await advance(5000);
  api.get.mockResolvedValue(up);
  await advance(10000);
  expect(result.current.reachable).toBe(true);
  api.get.mockResolvedValue(down);
  await advance(HEALTHY_INTERVAL_MS);
  expect(result.current.reachable).toBe(false);
  const before = healthCalls();
  await advance(5000); // back to the first backoff step
  expect(healthCalls()).toBe(before + 1);
});

test("recheck checks now and shows checking while it runs", async () => {
  api.get.mockResolvedValue(down);
  const { result } = renderHook(() => useOllamaStatus());
  await flush();
  let release;
  api.get.mockReturnValue(new Promise((r) => { release = r; }));
  act(() => { result.current.recheck(); });
  expect(result.current.checking).toBe(true);
  expect(healthCalls()).toBe(2);
  act(() => { result.current.recheck(); }); // one check at a time
  expect(healthCalls()).toBe(2);
  await act(async () => { release(up); });
  expect(result.current).toMatchObject({ reachable: true, checking: false });
});

test("stops polling while the tab is hidden and checks again when it is shown", async () => {
  api.get.mockResolvedValue(down);
  renderHook(() => useOllamaStatus());
  await flush();
  act(() => setHidden(true));
  await advance(120000);
  expect(healthCalls()).toBe(1);
  await act(async () => { setHidden(false); });
  expect(healthCalls()).toBe(2);
});

test("a check that finishes while the tab is hidden schedules nothing", async () => {
  let release;
  api.get.mockReturnValue(new Promise((r) => { release = r; }));
  renderHook(() => useOllamaStatus());
  act(() => setHidden(true));
  await act(async () => { release(down); });
  await advance(120000);
  expect(healthCalls()).toBe(1);
});

test("window focus checks now", async () => {
  api.get.mockResolvedValue(up);
  renderHook(() => useOllamaStatus());
  await flush();
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(healthCalls()).toBe(2);
});

test("a health request that fails means the server is down: banner state, not an exception", async () => {
  api.get.mockRejectedValue(new Error("offline"));
  const { result } = renderHook(() => useOllamaStatus());
  await flush();
  expect(result.current).toMatchObject({ reachable: false, serverDown: true, url: null });
});

test("unmount stops timers, listeners and late results", async () => {
  api.get.mockResolvedValue(down);
  const { unmount } = renderHook(() => useOllamaStatus());
  await flush();
  unmount();
  await advance(120000);
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(healthCalls()).toBe(1);
});
