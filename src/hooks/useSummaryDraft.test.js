import { renderHook, act } from "@testing-library/react";
import toast from "react-hot-toast";
import { useSummaryDraft } from "./useSummaryDraft";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("react-hot-toast", () => { const t = jest.fn(); t.error = jest.fn(); return { __esModule: true, default: t }; });
jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), postRaw: jest.fn() } }));

const T0 = "2026-12-16T10:00:00.000Z";
const turns = Array.from({ length: 6 }, (_, i) => ({ id: `t_turn000${i + 1}`, role: i % 2 ? "assistant" : "user", text: `text ${i + 1}`, createdAt: T0, updatedAt: T0 }));
const plan = { fromTurnId: "t_turn0001", toTurnId: "t_turn0002", turns: turns.slice(0, 2).map(({ id, role, text }) => ({ id, role, text })) };
const okBody = { ok: true, status: 200, body: { ok: true, data: { status: "ok", proposals: [{}] } } };
const refuse = (status, code, message = "refused") => ({ ok: false, status, body: { ok: false, code, message } });

let pending;
beforeEach(() => {
  pending = [];
  toast.error.mockClear();
  api.postRaw.mockReset().mockImplementation((url) => (url === ApiPaths.Api_Summary_Draft ? new Promise((resolve) => pending.push(resolve)) : Promise.resolve({ ok: true, status: 200, body: { ok: true, data: { cancelled: 1 } } })));
});
const drafts = () => api.postRaw.mock.calls.filter(([u]) => u === ApiPaths.Api_Summary_Draft).map(([, b]) => b);
const setup = (onProposals = jest.fn()) => ({ onProposals, ...renderHook(() => useSummaryDraft({ getTurns: () => turns, onProposals })) });

test("a draft request names the range, its turns and every turn id of the story", async () => {
  const { result } = setup();
  await act(async () => { result.current.start("draft", plan); });
  const [body] = drafts();
  expect(body).toMatchObject({ kind: "draft", fromTurnId: "t_turn0001", toTurnId: "t_turn0002", turnIds: turns.map((t) => t.id), turns: plan.turns });
  expect(body.runId).toMatch(/^s_/);
  expect(result.current.run).toMatchObject({ kind: "draft", status: "running" });
  await act(async () => { pending[0](okBody); });
});

test("a merge request carries no turns: the server picks the chapters", async () => {
  const { result } = setup();
  await act(async () => { result.current.start("merge", null); });
  expect(Object.keys(drafts()[0]).sort()).toEqual(["kind", "runId"]);
  await act(async () => { pending[0](okBody); });
});

test("a finished run refetches the proposals; one run at a time", async () => {
  const { result, onProposals } = setup();
  let outcome;
  await act(async () => { result.current.start("draft", plan); outcome = await result.current.start("draft", plan); });
  expect(outcome).toBe("skipped");
  expect(drafts()).toHaveLength(1);
  await act(async () => { pending[0](okBody); });
  expect(result.current.run.status).toBe("done");
  expect(onProposals).toHaveBeenCalledTimes(1);
});

test("a world update that runs makes the draft wait: no failure, no message", async () => {
  const { result } = setup();
  let outcome;
  await act(async () => { const p = result.current.start("draft", plan, { manual: true }); pending[0](refuse(409, "world_running")); outcome = await p; });
  expect(outcome).toBe("waiting");
  expect(result.current.run.status).toBe("waiting");
  expect(toast.error).not.toHaveBeenCalled();
});

test("other refusals clear the run; a pending or out-of-date answer refetches; a manual start shows the message", async () => {
  const { result, onProposals } = setup();
  for (const [code, outcome, refetched] of [["pending", "busy", 1], ["running", "busy", 1], ["stale", "stale", 2], ["nothing_to_merge", "busy", 2]]) {
    let got;
    pending.length = 0;
    await act(async () => { const p = result.current.start("draft", plan, { manual: true }); pending[0](refuse(409, code, `msg ${code}`)); got = await p; });
    expect(got).toBe(outcome);
    expect(result.current.run).toBeNull();
    expect(toast.error).toHaveBeenLastCalledWith(`msg ${code}`);
    expect(onProposals.mock.calls.length >= refetched).toBe(true);
  }
  toast.error.mockClear();
  await act(async () => { const p = result.current.start("draft", plan); pending[pending.length - 1](refuse(409, "stale")); await p; });
  expect(toast.error).not.toHaveBeenCalled(); // an automatic start is silent
});

test("a model error is a failed run with its message, and a new start is allowed after it", async () => {
  const { result } = setup();
  await act(async () => { const p = result.current.start("draft", plan); pending[0](refuse(502, "invalid_output", "no good answer")); await p; });
  expect(result.current.run).toMatchObject({ status: "failed", message: "no good answer" });
  await act(async () => { result.current.start("draft", plan); });
  expect(drafts()).toHaveLength(2);
  await act(async () => { pending[1](okBody); });
});

test("cancel tells the server which run to stop, and the late answer is dropped", async () => {
  const { result, onProposals } = setup();
  await act(async () => { result.current.start("draft", plan); });
  const { runId } = drafts()[0];
  act(() => result.current.cancel());
  expect(api.postRaw).toHaveBeenCalledWith(ApiPaths.Api_Summary_Cancel, { runId });
  expect(result.current.run).toBeNull();
  await act(async () => { pending[0](okBody); });
  expect(result.current.run).toBeNull();
  expect(onProposals).not.toHaveBeenCalled();
});

test("cancel with nothing running posts nothing", () => {
  const { result } = setup();
  act(() => result.current.cancel());
  expect(api.postRaw).not.toHaveBeenCalled();
});

test("a network failure is a failed run, not a crash", async () => {
  api.postRaw.mockReset().mockRejectedValue(new Error("down"));
  const { result } = setup();
  await act(async () => { await result.current.start("draft", plan); });
  expect(result.current.run).toMatchObject({ status: "failed" });
});
