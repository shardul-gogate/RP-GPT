// Shared by GameMaster.summary*.test.jsx (V2-S9): a stub server for the summary routes, and small helpers. Not a test file.
import { render, screen, act, fireEvent } from "@testing-library/react";
import GameMaster from "./GameMaster";
import { ApiPaths } from "./utils/constants";
import { pickMergeRun } from "./utils/summary";
import api from "./utils/api";

export const T0 = "2026-12-16T10:00:00.000Z";
export const DECLINED_AT = "2026-12-16T12:00:00.000Z"; // after the fixture turns, before any turn made during a test
export const word = (n) => Array.from({ length: n }, () => "w").join(" ");
export const tid = (i) => `t_turn${String(i).padStart(4, "0")}`;
// n turns of `words` words each; odd ones are the player's. The first word of each turn is its number.
export const story = (n, words = 100) => Array.from({ length: n }, (_, i) => ({ id: tid(i + 1), role: i % 2 ? "assistant" : "user", text: `turn${i + 1} ${word(words - 1)}`, createdAt: T0, updatedAt: T0 }));
export const chapter = (i, from, to, extra = {}) => ({ id: `c_chap${String(i).padStart(4, "0")}`, fromTurnId: tid(from), toTurnId: tid(to), text: `Chapter ${i} text.`, updatedAt: T0, source: "ai", edited: false, rev: 1, ...extra });
export const baseSettings = { ollamaModel: "m", summaryModel: "sm", systemInstructions: "", summaryInstructions: "", options: {}, worldUpdates: "manual", contextBudgetWords: 1000, minRecentTurns: 3 };
const gs = () => ({ schemaVersion: 2, timeOfDay: "Morning", day: "D1", year: "1", currentLocationId: "", presentCharacterIds: [], revision: 1 });

export const kit = { server: null, handlers: {}, drafts: [], n: 0 };
export const reset = (turns, settings = baseSettings, chapters = []) => {
  kit.n = 0;
  kit.drafts = [];
  kit.handlers = {};
  kit.server = {
    [ApiPaths.Api_Progress]: { schemaVersion: 2, turns },
    [ApiPaths.Api_GameState]: gs(),
    [ApiPaths.Api_PlotPoints]: [],
    [ApiPaths.Api_Quests]: [],
    [ApiPaths.Api_Summary]: chapters,
    [ApiPaths.Api_Changes]: [],
    [ApiPaths.Api_Proposals]: [],
    [ApiPaths.Api_Settings]: settings,
    [ApiPaths.Api_Ollama_Models]: [],
    [ApiPaths.Api_Ollama_Health]: { reachable: true, url: "http://localhost:11434" },
    [ApiPaths.Api_SavedGames]: [{ name: "save1", modified: "2024-01-01T00:00:00.000Z" }],
  };
};

export const raw = (path) => api.postRaw.mock.calls.filter(([url]) => url === path).map(([, body]) => body);
export const ok = (data) => ({ ok: true, status: 200, body: { ok: true, data } });
export const refuse = (status, code, message = "refused") => ({ ok: false, status, body: { ok: false, code, message } });
const prop = (extra) => ({ id: `pr_sum${String(++kit.n).padStart(5, "0")}`, createdAt: T0, groupId: "", baseRev: null, status: "pending", ...extra });

// What the real routes do, in a few lines each. A test replaces one with kit.handlers[path].
export const defaultRaw = async (url, body) => {
  const S = kit.server;
  if (kit.handlers[url]) return kit.handlers[url](body);
  if (url === ApiPaths.Api_Summary_Draft) {
    kit.drafts.push(body);
    let list;
    if (body.kind === "draft") {
      const id = `c_new${String(++kit.n).padStart(5, "0")}`;
      list = [prop({ turnId: body.toTurnId, kinds: ["summary"], change: { file: "summary", op: "create", target: id, value: { id, fromTurnId: body.fromTurnId, toTurnId: body.toTurnId, text: "Drafted summary.", source: "ai", edited: false } } })];
    } else {
      const run = pickMergeRun(S[ApiPaths.Api_Summary]);
      const groupId = `g_merge${++kit.n}`;
      list = run.map((c, i) => prop({ turnId: run.at(-1).toTurnId, groupId, baseRev: c.rev, kinds: ["summary_merge"], change: i === 0
        ? { file: "summary", op: "update", target: c.id, baseRev: c.rev, value: { ...c, toTurnId: run.at(-1).toTurnId, text: "Merged text.", source: "merge", edited: false } }
        : { file: "summary", op: "delete", target: c.id, baseRev: c.rev } }));
    }
    S[ApiPaths.Api_Proposals] = [...S[ApiPaths.Api_Proposals].filter((p) => p.change.file !== "summary"), ...list];
    return ok({ status: "ok", kind: body.kind, proposals: list });
  }
  if (url === ApiPaths.Api_Summary_Cancel || url === ApiPaths.Api_World_Cancel) return ok({ cancelled: 1 });
  if (url === ApiPaths.Api_World_Extract) return ok({ status: "ok", turnId: body.turnId, proposals: [], dropped: [], droppedTotal: 0 });
  if (url === ApiPaths.Api_Proposals_Status) {
    S[ApiPaths.Api_Proposals] = S[ApiPaths.Api_Proposals].map((p) => (body.ids.includes(p.id) || (p.groupId && S[ApiPaths.Api_Proposals].some((q) => body.ids.includes(q.id) && q.groupId === p.groupId)) ? { ...p, status: body.status, decidedAt: DECLINED_AT } : p));
    return ok({ ids: body.ids, status: body.status });
  }
  if (url === ApiPaths.Api_Proposals_Remove) {
    S[ApiPaths.Api_Proposals] = S[ApiPaths.Api_Proposals].filter((p) => !body.ids.includes(p.id));
    return ok({ ids: body.ids });
  }
  if (url === ApiPaths.Api_Proposals_Accept) {
    const p = S[ApiPaths.Api_Proposals].find((x) => x.id === body.id);
    if (!p) return refuse(404, "missing");
    const group = p.groupId ? S[ApiPaths.Api_Proposals].filter((x) => x.groupId === p.groupId) : [p];
    for (const m of group) {
      const { op, target, value } = m.change;
      const text = body.text ?? value?.text;
      if (op === "create") S[ApiPaths.Api_Summary] = [...S[ApiPaths.Api_Summary], { ...value, text, edited: body.text !== undefined, rev: 1, updatedAt: "2026-12-16T13:00:00.000Z" }];
      if (op === "update") S[ApiPaths.Api_Summary] = S[ApiPaths.Api_Summary].map((c) => (c.id === target ? { ...value, text, edited: body.text !== undefined, rev: c.rev + 1 } : c));
      if (op === "delete") S[ApiPaths.Api_Summary] = S[ApiPaths.Api_Summary].filter((c) => c.id !== target);
    }
    S[ApiPaths.Api_Proposals] = S[ApiPaths.Api_Proposals].filter((x) => !group.includes(x));
    return ok({ ids: group.map((x) => x.id), entries: [] });
  }
  return { ok: false, status: 500, body: null };
};

export const streamReply = (text = "Reply text.") => {
  api.postStream.mockImplementation(async (url, payload, onChunk) => {
    onChunk(JSON.stringify({ message: { role: "assistant", content: text }, done: false }) + "\n");
    onChunk(JSON.stringify({ message: { role: "assistant", content: "" }, done: true }) + "\n");
  });
};
export const send = async (text) => {
  fireEvent.change(screen.getByPlaceholderText(/Describe your action/), { target: { value: text } });
  await act(async () => { fireEvent.keyDown(screen.getByPlaceholderText(/Describe your action/), { key: "Enter" }); });
};
export const click = async (name) => { await act(async () => { fireEvent.click(typeof name === "string" ? screen.getByText(name) : name); }); };
export const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
export const renderGame = async (find = /turn1 /) => {
  render(<GameMaster />);
  await screen.findByText(find);
};
export const openSummary = async () => { await click(screen.getByTitle("Summarize")); return screen.getByRole("dialog", { name: "Summary" }); };
export const summaryDialog = () => screen.getByRole("dialog", { name: "Summary" });

// Call in beforeEach of each summary test file (after jest.mock of ./utils/api).
export const setup = () => {
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  window.confirm = jest.fn(() => true);
  reset(story(12));
  api.get.mockReset().mockImplementation((url) => Promise.resolve(kit.server[url]));
  api.post.mockReset().mockResolvedValue(undefined);
  api.postRaw.mockReset().mockImplementation(defaultRaw);
  api.postStream.mockReset();
  streamReply();
};
// After reset() inside a test, point the GET stub at the new server.
export const rewire = () => api.get.mockImplementation((url) => Promise.resolve(kit.server[url]));
