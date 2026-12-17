import { renderHook, act } from "@testing-library/react";
import { useProposals } from "./useProposals";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("react-hot-toast", () => { const t = jest.fn(); t.error = jest.fn(); t.success = jest.fn(); return { __esModule: true, default: t }; });
jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), postRaw: jest.fn() } }));

const T0 = "2026-12-16T10:00:00.000Z";
const p = (id, turnId, extra = {}) => ({ id, turnId, createdAt: T0, groupId: "", baseRev: null, status: "pending", kinds: [], change: { file: "gamestate", op: "set", target: "gamestate", value: {} }, ...extra });

let list;
beforeEach(() => {
  list = [];
  api.get.mockReset().mockImplementation(() => Promise.resolve(list));
  api.postRaw.mockReset();
});

const accepts = () => api.postRaw.mock.calls.filter(([u]) => u === ApiPaths.Api_Proposals_Accept);
const load = async (turnIds = ["t_a"]) => {
  const hook = renderHook(() => useProposals({ turnIds: () => new Set(turnIds), onAccepted: jest.fn() }));
  await act(async () => { await hook.result.current.refetch(); });
  return hook;
};

test("a second Accept while one is in flight is ignored", async () => {
  list = [p("pr_one00001", "t_a"), p("pr_two00001", "t_a")];
  let release;
  api.postRaw.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
  const { result } = await load();
  await act(async () => { result.current.accept("pr_one00001"); result.current.accept("pr_two00001"); });
  expect(accepts()).toHaveLength(1);
  expect(result.current.busy).toBe(true);
  list = [];
  await act(async () => { release({ ok: true, status: 200, body: { ok: true, data: {} } }); });
  expect(result.current.busy).toBe(false);
});

test("Decline is ignored while an Accept is in flight", async () => {
  list = [p("pr_one00001", "t_a")];
  let release;
  api.postRaw.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
  const { result } = await load();
  await act(async () => { result.current.accept("pr_one00001"); result.current.decline("pr_one00001"); });
  expect(api.postRaw.mock.calls.filter(([u]) => u === ApiPaths.Api_Proposals_Status)).toHaveLength(0);
  await act(async () => { release({ ok: true, status: 200, body: { ok: true, data: {} } }); });
});

test("a repeat Accept (404, or 409 not_pending) refetches the list and the screens, and writes nothing twice", async () => {
  for (const answer of [{ ok: false, status: 404, body: { code: "missing" } }, { ok: false, status: 409, body: { code: "not_pending" } }]) {
    list = [p("pr_one00001", "t_a")];
    api.postRaw.mockReset().mockResolvedValue(answer);
    const onAccepted = jest.fn();
    const hook = renderHook(() => useProposals({ turnIds: () => new Set(["t_a"]), onAccepted }));
    await act(async () => { await hook.result.current.refetch(); });
    list = []; // another tab, or a lost answer, already settled it
    const before = api.get.mock.calls.length;
    let outcome;
    await act(async () => { outcome = await hook.result.current.accept("pr_one00001"); });
    expect(outcome).toBe("gone");
    expect(accepts()).toHaveLength(1);
    expect(api.get.mock.calls.length).toBeGreaterThan(before);
    expect(onAccepted).toHaveBeenCalled();
    expect(hook.result.current.proposals).toEqual([]);
  }
});

test("discarding a turn reads the list again and removes proposals this screen had not seen", async () => {
  const { result } = await load();
  list = [p("pr_late0001", "t_a"), p("pr_keep0001", "t_b"), p("pr_dec00001", "t_a", { status: "declined" })];
  api.postRaw.mockResolvedValue({ ok: true, status: 200, body: { ok: true, data: {} } });
  await act(async () => { await result.current.discardTurn("t_a"); });
  expect(api.postRaw).toHaveBeenCalledWith(ApiPaths.Api_Proposals_Remove, { ids: ["pr_late0001"] });
});

test("a lost answer says it is checking, not that it failed", async () => {
  list = [p("pr_one00001", "t_a")];
  api.postRaw.mockResolvedValue({ ok: false, status: 0, body: null });
  const toast = require("react-hot-toast").default;
  const { result } = await load();
  await act(async () => { await result.current.accept("pr_one00001"); });
  expect(toast.error).toHaveBeenCalledWith("Could not confirm the change; checking.");
});

test("an older refetch answer that arrives after a newer one is dropped", async () => {
  const waits = [];
  api.get.mockImplementation(() => new Promise((resolve) => waits.push(resolve)));
  const hook = renderHook(() => useProposals({ turnIds: () => new Set(["t_a"]), onAccepted: jest.fn() }));
  let first, second;
  await act(async () => { first = hook.result.current.refetch(); second = hook.result.current.refetch(); });
  await act(async () => { waits[1]([]); await second; });
  await act(async () => { waits[0]([p("pr_old00001", "t_a")]); await first; });
  expect(hook.result.current.proposals).toEqual([]);
  expect(hook.result.current.status).toBe("ready");
});

test("an older refetch that fails after a newer one answered does not set the error status", async () => {
  const waits = [];
  api.get.mockImplementation(() => new Promise((resolve, reject) => waits.push({ resolve, reject })));
  const hook = renderHook(() => useProposals({ turnIds: () => new Set(["t_a"]), onAccepted: jest.fn() }));
  let first, second;
  await act(async () => { first = hook.result.current.refetch(); second = hook.result.current.refetch(); });
  await act(async () => { waits[1].resolve([]); await second; });
  await act(async () => { waits[0].reject(new Error("late")); await first; });
  expect(hook.result.current.status).toBe("ready");
});

describe("summary proposals (V2-S9)", () => {
  const sum = (id, turnId, extra = {}) => p(id, turnId, { kinds: ["summary"], change: { file: "summary", op: "create", target: "c_new00001", value: {} }, ...extra });

  test("Accept sends the ids of the story's turns in order, and the owner's text when there is one", async () => {
    list = [sum("pr_sum00001", "t_a")];
    api.postRaw.mockResolvedValue({ ok: true, status: 200, body: { ok: true, data: {} } });
    const { result } = await load(["t_a", "t_b", "t_c"]);
    await act(async () => { await result.current.accept("pr_sum00001", { text: "my words" }); });
    expect(accepts()[0][1]).toEqual({ id: "pr_sum00001", turnIds: ["t_a", "t_b", "t_c"], text: "my words" });
    list = [sum("pr_sum00002", "t_a")];
    await act(async () => { await result.current.refetch(); await result.current.accept("pr_sum00002"); });
    expect(accepts()[1][1]).toEqual({ id: "pr_sum00002", turnIds: ["t_a", "t_b", "t_c"] });
  });

  test("Accept all leaves summary proposals to the summary editor", async () => {
    list = [p("pr_world001", "t_a"), sum("pr_sum00001", "t_a")];
    api.postRaw.mockResolvedValue({ ok: true, status: 200, body: { ok: true, data: {} } });
    const { result } = await load();
    await act(async () => { await result.current.acceptAll(); });
    expect(accepts().map(([, b]) => b.id)).toEqual(["pr_world001"]);
  });

  test("retrying or erasing a turn never removes a summary proposal", async () => {
    list = [p("pr_world001", "t_a"), sum("pr_sum00001", "t_a")];
    api.postRaw.mockResolvedValue({ ok: true, status: 200, body: { ok: true, data: {} } });
    const { result } = await load();
    await act(async () => { await result.current.discardTurn("t_a"); });
    const removed = api.postRaw.mock.calls.filter(([u]) => u === ApiPaths.Api_Proposals_Remove).map(([, b]) => b.ids);
    expect(removed).toEqual([["pr_world001"]]);
  });
});
