import { renderHook, act } from "@testing-library/react";
import { useWorldUpdate, SkippedMax } from "./useWorldUpdate";
import { ApiPaths, WorldLimits } from "../utils/constants";
import api from "../utils/api";

jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), postRaw: jest.fn() } }));

const T0 = "2026-12-16T10:00:00.000Z";
const turn = (id, role, text) => ({ id, role, text, createdAt: T0, updatedAt: T0 });
const okResult = { ok: true, status: 200, body: { ok: true, data: { status: "ok", proposals: [] } } };

let pending;
beforeEach(() => {
  pending = [];
  api.postRaw.mockReset().mockImplementation((url) => {
    if (url === ApiPaths.Api_World_Extract) return new Promise((resolve) => pending.push(resolve));
    return Promise.resolve({ ok: true, status: 200, body: { ok: true, data: {} } });
  });
});

const extracts = () => api.postRaw.mock.calls.filter(([u]) => u === ApiPaths.Api_World_Extract).map(([, b]) => b);
const setup = (turns, onProposals = jest.fn()) => ({ onProposals, ...renderHook(() => useWorldUpdate({ getTurns: () => turns, onProposals })) });

test("one run at a time: a second start while one is running makes no call", async () => {
  const turns = [turn("t_u1", "user", "go"), turn("t_a1", "assistant", "ok")];
  const { result } = setup(turns);
  await act(async () => { result.current.start("t_a1"); result.current.start("t_a1"); });
  expect(extracts()).toHaveLength(1);
  await act(async () => { pending[0](okResult); });
});

test("a reply over the limit keeps its end, where the scene change is", async () => {
  const text = "A".repeat(WorldLimits.replyMax) + "THE END";
  const { result } = setup([turn("t_u1", "user", "go"), turn("t_a1", "assistant", text)]);
  await act(async () => { result.current.start("t_a1"); });
  const [body] = extracts();
  expect(body.replyText).toHaveLength(WorldLimits.replyMax);
  expect(body.replyText.endsWith("THE END")).toBe(true);
  await act(async () => { pending[0](okResult); });
});

test("turnIds are capped at 1000, newest kept", async () => {
  const turns = Array.from({ length: 1200 }, (_, i) => turn(`t_${String(i).padStart(5, "0")}`, i % 2 ? "assistant" : "user", "x"));
  const { result } = setup(turns);
  await act(async () => { result.current.start(turns[1199].id); });
  const [body] = extracts();
  expect(body.turnIds).toHaveLength(1000);
  expect(body.turnIds[999]).toBe(turns[1199].id);
  expect(body.turnIds[0]).toBe(turns[200].id);
  await act(async () => { pending[0](okResult); });
});

test("a result that arrives after a skip refetches the proposals; after a reset it does not", async () => {
  const turns = [turn("t_u1", "user", "go"), turn("t_a1", "assistant", "ok")];
  const { result, onProposals } = setup(turns);
  await act(async () => { result.current.start("t_a1"); });
  await act(async () => { result.current.skip(); });
  await act(async () => { pending[0](okResult); });
  expect(onProposals).toHaveBeenCalledTimes(1);

  await act(async () => { result.current.start("t_a1"); });
  await act(async () => { result.current.reset(); });
  await act(async () => { pending[1](okResult); });
  expect(onProposals).toHaveBeenCalledTimes(1);
});

test("a cancelled answer after a skip refetches nothing", async () => {
  const turns = [turn("t_u1", "user", "go"), turn("t_a1", "assistant", "ok")];
  const { result, onProposals } = setup(turns);
  await act(async () => { result.current.start("t_a1"); });
  await act(async () => { result.current.skip(); });
  await act(async () => { pending[0]({ ok: true, status: 200, body: { ok: true, data: { status: "cancelled" } } }); });
  expect(onProposals).not.toHaveBeenCalled();
});

test("the skipped set is capped: the oldest skipped runs are forgotten, the newest still refetch", async () => {
  const turns = [turn("t_u1", "user", "go"), turn("t_a1", "assistant", "ok")];
  const { result, onProposals } = setup(turns);
  const runs = SkippedMax + 5;
  for (let i = 0; i < runs; i++) {
    await act(async () => { result.current.start("t_a1"); });
    await act(async () => { result.current.skip(); });
  }
  await act(async () => { pending[0](okResult); });
  expect(onProposals).not.toHaveBeenCalled();
  await act(async () => { pending[runs - 1](okResult); });
  expect(onProposals).toHaveBeenCalledTimes(1);
});
