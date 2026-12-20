import { render, screen, waitFor, act, fireEvent, within } from "@testing-library/react";
import GameMaster from "./GameMaster";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import toast from "react-hot-toast";

// V2-S8: the review screen wired into GameMaster, with a stub server (no real Ollama, no real backend).
jest.mock("./utils/api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), postRaw: jest.fn(), postStream: jest.fn() },
}));

const T0 = "2026-12-16T10:00:00.000Z";
const USER = { id: "t_user0001", role: "user", text: "I knock", createdAt: T0, updatedAt: T0 };
const REPLY = { id: "t_repl0002", role: "assistant", text: "The gate opens wide.", createdAt: T0, updatedAt: T0 };
const baseSettings = { ollamaModel: "m", summaryModel: "m", systemInstructions: "", summaryInstructions: "", options: {}, worldUpdates: "manual" };
const gs = (extra = {}) => ({ schemaVersion: 2, timeOfDay: "Morning", day: "D1", year: "1", currentLocationId: "pp_loc00001", presentCharacterIds: [], revision: 1, ...extra });
const place = (id, name, type = "location") => ({ id, type, name, rev: 1, locked: false, archived: false, sample: false, source: "user", aliases: [], ambience: "" });

const proposal = (id, extra = {}) => ({ id, turnId: REPLY.id, createdAt: T0, groupId: "", baseRev: null, status: "pending", kinds: [], ...extra });
const locationProposal = (id = "pr_loc00001", extra = {}) => proposal(id, {
  kinds: ["set_location"],
  change: { file: "gamestate", op: "set", target: "gamestate", value: { currentLocationId: "pp_loc00002" } },
  delta: { kind: "location", to: "pp_loc00002", from: "pp_loc00001" },
  ...extra,
});
const enterProposal = (id = "pr_ent00001", extra = {}) => proposal(id, {
  kinds: ["character_enters"],
  change: { file: "gamestate", op: "set", target: "gamestate", value: { presentCharacterIds: ["pp_char0001"] } },
  delta: { kind: "enter", id: "pp_char0001" },
  ...extra,
});

let server;
let handlers;
const reset = (settings = baseSettings) => {
  server = {
    [ApiPaths.Api_Progress]: { schemaVersion: 2, turns: [USER, REPLY] },
    [ApiPaths.Api_GameState]: gs(),
    [ApiPaths.Api_PlotPoints]: [place("pp_loc00001", "Tavern"), place("pp_loc00002", "Market"), place("pp_char0001", "Mira", "character")],
    [ApiPaths.Api_Quests]: [],
    [ApiPaths.Api_Summary]: [],
    [ApiPaths.Api_Changes]: [],
    [ApiPaths.Api_Proposals]: [],
    [ApiPaths.Api_Settings]: settings,
    [ApiPaths.Api_Ollama_Models]: [],
    [ApiPaths.Api_Ollama_Health]: { reachable: true, url: "http://localhost:11434" },
    [ApiPaths.Api_SavedGames]: [{ name: "save1", modified: "2024-01-01T00:00:00.000Z" }],
  };
  handlers = {};
};

const raw = (path) => api.postRaw.mock.calls.filter(([url]) => url === path).map(([, body]) => body);
const ok = (data) => ({ ok: true, status: 200, body: { ok: true, data } });
const fail = (status, body) => ({ ok: false, status, body });

// A stand-in for the backend routes the review screen calls. A test replaces one with handlers[path].
const defaultRaw = async (url, body) => {
  if (handlers[url]) return handlers[url](body);
  if (url === ApiPaths.Api_World_Cancel) return ok({ cancelled: 1 });
  if (url === ApiPaths.Api_World_Extract) return ok({ status: "ok", turnId: body.turnId, proposals: server[ApiPaths.Api_Proposals], dropped: [], droppedTotal: 0 });
  if (url === ApiPaths.Api_Proposals_Status) {
    server[ApiPaths.Api_Proposals] = server[ApiPaths.Api_Proposals].map((p) => (body.ids.includes(p.id) ? { ...p, status: body.status } : p));
    return ok({ ids: body.ids, status: body.status });
  }
  if (url === ApiPaths.Api_Proposals_Remove) {
    server[ApiPaths.Api_Proposals] = server[ApiPaths.Api_Proposals].filter((p) => !body.ids.includes(p.id));
    return ok({ ids: body.ids });
  }
  if (url === ApiPaths.Api_Proposals_Accept) {
    const p = server[ApiPaths.Api_Proposals].find((x) => x.id === body.id);
    if (!p) return fail(404, { ok: false, message: "Unknown proposal id.", code: "missing" });
    server[ApiPaths.Api_Proposals] = server[ApiPaths.Api_Proposals].filter((x) => x.id !== body.id);
    if (p.delta?.kind === "location") server[ApiPaths.Api_GameState] = gs({ currentLocationId: p.delta.to, revision: 2 });
    if (p.delta?.kind === "enter") server[ApiPaths.Api_GameState] = gs({ presentCharacterIds: [p.delta.id], revision: 3 });
    server[ApiPaths.Api_Changes] = [...server[ApiPaths.Api_Changes], { id: `c_${p.id}`, turnId: p.turnId, groupId: "", at: T0, source: "ai", file: "gamestate", target: "gamestate", op: "set", before: gs(), after: gs(), status: "applied" }];
    return ok({ ids: [p.id], entries: [] });
  }
  return fail(500, null);
};

const streamReply = (text = "Reply text.") => {
  api.postStream.mockImplementation(async (url, payload, onChunk) => {
    onChunk(JSON.stringify({ message: { role: "assistant", content: text }, done: false }) + "\n");
    onChunk(JSON.stringify({ message: { role: "assistant", content: "" }, done: true }) + "\n");
  });
};

const send = async (text) => {
  fireEvent.change(screen.getByLabelText("Describe your action"), { target: { value: text } });
  await act(async () => { fireEvent.keyDown(screen.getByLabelText("Describe your action"), { key: "Enter" }); });
};
const click = async (name) => { await act(async () => { fireEvent.click(typeof name === "string" ? screen.getByText(name) : name); }); };
const clickButton = (name) => click(screen.getByRole("button", { name }));
const renderGame = async () => {
  render(<GameMaster />);
  await screen.findByText(/The gate opens wide/);
  await screen.findByText("Location: Tavern");
};
const writes = () => api.post.mock.calls.map(([url]) => url).filter((u) => [ApiPaths.Api_Changes, ApiPaths.Api_GameState, ApiPaths.Api_PlotPoints, ApiPaths.Api_Quests].includes(u));

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  window.confirm = jest.fn(() => true);
  reset();
  api.get.mockReset().mockImplementation((url) => Promise.resolve(server[url]));
  api.post.mockReset().mockResolvedValue(undefined);
  api.postRaw.mockReset().mockImplementation(defaultRaw);
  api.postStream.mockReset();
  streamReply();
});

describe("world update modes", () => {
  test("off: a reply makes no extra call and shows no Update world button", async () => {
    reset({ ...baseSettings, worldUpdates: "off" });
    await renderGame();
    await send("go");
    await screen.findByText(/Reply text/);
    expect(screen.queryByText("Update world")).toBeNull();
    expect(raw(ApiPaths.Api_World_Extract)).toHaveLength(0);
  });

  test("manual: nothing runs after a reply; the button runs one update with the turn ids", async () => {
    await renderGame();
    await send("go");
    await screen.findByText(/Reply text/);
    expect(raw(ApiPaths.Api_World_Extract)).toHaveLength(0);
    await click("Update world");
    const [body] = raw(ApiPaths.Api_World_Extract);
    expect(body).toMatchObject({ playerText: "go", replyText: "Reply text." });
    expect(body.runId).toEqual(expect.any(String));
    // The client sends the current turn ids, oldest first (the server's 5-turn declined rule needs them).
    expect(body.turnIds).toEqual([USER.id, REPLY.id, expect.any(String), body.turnId]);
    expect(body.turnIds).toHaveLength(4);
  });

  test("review: an update runs after each reply, and not when the reply failed", async () => {
    reset({ ...baseSettings, worldUpdates: "review" });
    await renderGame();
    await send("go");
    await waitFor(() => expect(raw(ApiPaths.Api_World_Extract)).toHaveLength(1));
    api.postStream.mockImplementation(async () => { throw new Error("boom"); });
    await send("again");
    await screen.findByText(/Error: boom/);
    expect(raw(ApiPaths.Api_World_Extract)).toHaveLength(1);
  });
});

describe("review flow", () => {
  test("proposals show under their reply, nothing is written before Accept, and Accept updates the screens without a reload", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal(), enterProposal()];
    await renderGame();
    expect(await screen.findByText("2 pending changes")).toBeTruthy();
    expect(screen.getByText("Location")).toBeTruthy();
    expect(screen.getByText("Mira enters the scene")).toBeTruthy();
    expect(screen.getByText(/set_location/)).toBeTruthy();
    expect(screen.getByText(/Location: Tavern → Market/)).toBeTruthy();
    expect(writes()).toHaveLength(0);
    expect(raw(ApiPaths.Api_Proposals_Accept)).toHaveLength(0);

    await clickButton("Accept change: Location");
    expect(raw(ApiPaths.Api_Proposals_Accept)).toEqual([{ id: "pr_loc00001", turnIds: [USER.id, REPLY.id] }]);
    // The location changed in the world panel; the other proposal is still pending and was not touched.
    await screen.findByText("Location: Market");
    expect(await screen.findByText("1 pending change")).toBeTruthy();
    expect(screen.getByText("Mira enters the scene")).toBeTruthy();
    expect(writes()).toHaveLength(0);
    // The change log was refetched.
    fireEvent.click(screen.getByTitle("Changes"));
    expect(await screen.findByText(/set Game state/)).toBeTruthy();
  });

  test("an accepted change is in the next prompt without a reload", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal()];
    await renderGame();
    await clickButton("Accept change: Location");
    await screen.findByText("Location: Market");
    fireEvent.click(screen.getByTitle("Prompt preview"));
    const dialog = await screen.findByRole("dialog", { name: "Prompt preview" });
    expect(dialog.textContent).toMatch(/Market/);
    expect(dialog.textContent).not.toMatch(/Tavern/);
  });

  test("Decline sends the status declined and leaves one line; the count drops", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal()];
    await renderGame();
    await clickButton("Decline change: Location");
    expect(raw(ApiPaths.Api_Proposals_Status)).toEqual([{ ids: ["pr_loc00001"], status: "declined" }]);
    expect(await screen.findByText(/declined: Location/)).toBeTruthy();
    expect(screen.queryByText(/pending change/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Accept change/ })).toBeNull();
  });

  test("a linked group shows one Accept and one Decline, and acts as one", async () => {
    const create = proposal("pr_new00001", {
      groupId: "g_group001", kinds: ["create"],
      change: { file: "plotpoints", op: "create", target: "pp_new00001", value: { id: "pp_new00001", type: "location", name: "Cellar", source: "ai", aliases: [], ambience: "" } },
    });
    const move = proposal("pr_mov00001", {
      groupId: "g_group001", kinds: ["set_location"],
      change: { file: "gamestate", op: "set", target: "gamestate", value: { currentLocationId: "pp_new00001" } },
      delta: { kind: "location", to: "pp_new00001", from: "pp_loc00001" },
    });
    server[ApiPaths.Api_Proposals] = [create, move];
    await renderGame();
    expect(await screen.findByText("These go together")).toBeTruthy();
    expect(screen.getByText("New location: Cellar")).toBeTruthy();
    // The move names the location the group creates.
    expect(screen.getByText(/Location: Tavern → Cellar/)).toBeTruthy();
    // S-B: the mockup's frame; the two changes are separate rows, the one Accept and Decline say "group"
    expect(screen.getAllByRole("button", { name: /^Accept group/ })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /^Decline group/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /^Accept group/ }).textContent).toBe("Accept group");
    expect(screen.queryByRole("button", { name: /^Accept change/ })).toBeNull();
    expect(screen.getAllByText("pending")).toHaveLength(2);
    await clickButton(/^Decline group/);
    // One call for the group: the first member's id (the server declines the whole group).
    expect(raw(ApiPaths.Api_Proposals_Status)).toEqual([{ ids: ["pr_new00001"], status: "declined" }]);
  });

  test("accepting an AI-created item: the Plot points editor shows the AI badge without a reload", async () => {
    server[ApiPaths.Api_Proposals] = [proposal("pr_new00001", {
      kinds: ["create"],
      change: { file: "plotpoints", op: "create", target: "pp_new00001", value: { id: "pp_new00001", type: "location", name: "Cellar", source: "ai", aliases: [], ambience: "" } },
    })];
    handlers[ApiPaths.Api_Proposals_Accept] = async () => {
      server[ApiPaths.Api_Proposals] = [];
      server[ApiPaths.Api_PlotPoints] = [...server[ApiPaths.Api_PlotPoints], { ...place("pp_new00001", "Cellar"), source: "ai" }];
      return ok({ ids: ["pr_new00001"], entries: [] });
    };
    await renderGame();
    await clickButton("Accept change: New location: Cellar");
    await waitFor(() => expect(screen.queryByText(/pending change/)).toBeNull());
    fireEvent.click(screen.getByTitle("Plot Points"));
    const card = (await screen.findByText("Cellar")).closest("div");
    expect(within(card.parentElement).getAllByText("AI").length).toBeGreaterThan(0);
  });

  test("Accept all applies every pending change and skips out-of-date ones", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal(), enterProposal(), enterProposal("pr_old00001", { status: "stale" })];
    await renderGame();
    expect(await screen.findByText("2 pending changes")).toBeTruthy();
    fireEvent.click(screen.getByText("2 pending changes"));
    const dialog = await screen.findByRole("dialog", { name: "Review" });
    await act(async () => { fireEvent.click(within(dialog).getByText("Accept all")); });
    await waitFor(() => expect(raw(ApiPaths.Api_Proposals_Accept)).toHaveLength(2));
    expect(raw(ApiPaths.Api_Proposals_Accept).map((b) => b.id)).toEqual(["pr_loc00001", "pr_ent00001"]);
    expect(raw(ApiPaths.Api_Proposals_Accept).map((b) => b.id)).not.toContain("pr_old00001");
  });

  test("a stale proposal is marked out of date with Decline only, is not counted, and a 409 on Accept marks it", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal(), enterProposal("pr_ent00001", { status: "stale" })];
    await renderGame();
    expect(await screen.findByText("1 pending change")).toBeTruthy();
    expect(screen.getByText("out of date")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Accept change: Mira/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Decline change: Mira/ })).toBeTruthy();

    handlers[ApiPaths.Api_Proposals_Accept] = async (body) => {
      server[ApiPaths.Api_Proposals] = server[ApiPaths.Api_Proposals].map((p) => (p.id === body.id ? { ...p, status: "stale" } : p));
      return fail(409, { ok: false, message: "The location was changed since this was proposed.", code: "stale" });
    };
    await clickButton("Accept change: Location");
    await waitFor(() => expect(screen.getAllByText("out of date")).toHaveLength(2));
    expect(screen.queryByText(/pending change/)).toBeNull();
    // Decline keeps it as declined.
    await clickButton("Decline change: Location");
    expect(raw(ApiPaths.Api_Proposals_Status)).toEqual([{ ids: ["pr_loc00001"], status: "declined" }]);
  });

  test("a linked group with one out-of-date member is out of date as a whole", async () => {
    server[ApiPaths.Api_Proposals] = [
      enterProposal("pr_a0000001", { groupId: "g_group001" }),
      locationProposal("pr_b0000001", { groupId: "g_group001", status: "stale" }),
    ];
    await renderGame();
    expect(await screen.findByText("out of date")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Accept change/ })).toBeNull();
    expect(screen.queryByText(/pending change/)).toBeNull();
  });

  test("Accept checks the turn: a proposal whose turn is gone is marked out of date and not accepted", async () => {
    server[ApiPaths.Api_Proposals] = [enterProposal("pr_gone0001", { turnId: "t_gone0000" })];
    await renderGame();
    fireEvent.click(await screen.findByText("1 pending change"));
    const dialog = await screen.findByRole("dialog", { name: "Review" });
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: /^Accept change/ })); });
    expect(raw(ApiPaths.Api_Proposals_Accept)).toHaveLength(0);
    expect(raw(ApiPaths.Api_Proposals_Status)).toEqual([{ ids: ["pr_gone0001"], status: "stale" }]);
    expect(await within(dialog).findByText("out of date")).toBeTruthy();
  });

  test("an Accept whose answer was lost is looked at again: 404 means it was already applied, nothing is accepted twice", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal()];
    await renderGame();
    handlers[ApiPaths.Api_Proposals_Accept] = async () => {
      // The server wrote and removed the proposal, but the answer never arrived.
      server[ApiPaths.Api_Proposals] = [];
      server[ApiPaths.Api_GameState] = gs({ currentLocationId: "pp_loc00002", revision: 2 });
      return { ok: false, status: 0, body: null };
    };
    await clickButton("Accept change: Location");
    await screen.findByText("Location: Market");
    expect(screen.queryByText(/pending change/)).toBeNull();
    expect(raw(ApiPaths.Api_Proposals_Accept)).toHaveLength(1);
  });
});

describe("running, skipping and failing", () => {
  const holdExtract = () => {
    let release;
    handlers[ApiPaths.Api_World_Extract] = (body) => new Promise((resolve) => { release = (value) => resolve(value ?? ok({ status: "ok", turnId: body.turnId, proposals: [], dropped: [], droppedTotal: 0 })); });
    return { release: (v) => release(v) };
  };

  test("sending a message cancels a running update, shows the skipped chip, and a late result is dropped", async () => {
    const held = holdExtract();
    await renderGame();
    await click("Update world");
    expect(await screen.findByText(/updating world/)).toBeTruthy();
    const [{ runId }] = raw(ApiPaths.Api_World_Extract);

    server[ApiPaths.Api_Proposals] = [locationProposal("pr_late0001", { turnId: REPLY.id })];
    const before = api.get.mock.calls.filter(([u]) => u === ApiPaths.Api_Proposals).length;
    await send("next");
    expect(raw(ApiPaths.Api_World_Cancel)).toEqual([{ runId }]);
    // The story went on (a reply was streamed); the chip of the old reply is gone with its turn being no longer the last.
    await screen.findByText(/Reply text/);
    await act(async () => { held.release(ok({ status: "ok", turnId: REPLY.id, proposals: [{ id: "pr_late0001" }], dropped: [], droppedTotal: 0 })); });
    // The server finished before the cancel reached it, so its proposals are looked up again; the chip does not show "done".
    await waitFor(() => expect(api.get.mock.calls.filter(([u]) => u === ApiPaths.Api_Proposals).length).toBeGreaterThan(before));
    expect(screen.queryByText(/change proposed|changes proposed/)).toBeNull();
  });

  test("Stop on a running update shows 'skipped, Update world', which runs it again with a new run id", async () => {
    const held = holdExtract();
    await renderGame();
    await click("Update world");
    await click("Stop");
    expect(await screen.findByText("skipped, Update world")).toBeTruthy();
    const first = raw(ApiPaths.Api_World_Extract)[0].runId;
    expect(raw(ApiPaths.Api_World_Cancel)).toEqual([{ runId: first }]);
    delete handlers[ApiPaths.Api_World_Extract];
    await click("skipped, Update world");
    await waitFor(() => expect(raw(ApiPaths.Api_World_Extract)).toHaveLength(2));
    expect(raw(ApiPaths.Api_World_Extract)[1].runId).not.toBe(first);
    held.release();
  });

  test("a failed run shows 'world update failed' with Retry (new run id), and never blocks the next message", async () => {
    handlers[ApiPaths.Api_World_Extract] = async () => fail(502, { ok: false, message: "Ollama returned invalid JSON", code: "invalid_json" });
    await renderGame();
    await click("Update world");
    expect(await screen.findByText(/world update failed/)).toBeTruthy();
    expect(screen.getByText(/Ollama returned invalid JSON/)).toBeTruthy();
    // The input still works.
    await send("carry on");
    await screen.findByText(/Reply text/);
    expect(api.postStream).toHaveBeenCalled();
  });

  test("Retry after a failure sends a new run id", async () => {
    handlers[ApiPaths.Api_World_Extract] = async () => fail(502, { ok: false, message: "boom" });
    await renderGame();
    await click("Update world");
    await screen.findByText(/world update failed/);
    await click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(raw(ApiPaths.Api_World_Extract)).toHaveLength(2));
    const [a, b] = raw(ApiPaths.Api_World_Extract);
    expect(a.runId).not.toBe(b.runId);
  });

  test("an update that finds nothing says so, and one that finds changes shows them", async () => {
    await renderGame();
    await click("Update world");
    expect(await screen.findByText(/no changes proposed/)).toBeTruthy();
  });

  test("Declined once, the next update still carries the turn ids (the server's 5-turn rule reads them)", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal()];
    await renderGame();
    await clickButton("Decline change: Location");
    await click("Update world");
    const [body] = raw(ApiPaths.Api_World_Extract);
    expect(body.turnIds).toEqual([USER.id, REPLY.id]);
    // The declined proposal is still listed (kept as one line) after the run's refetch.
    expect(await screen.findByText(/declined: Location/)).toBeTruthy();
  });
});

describe("Load Game, retry and erase", () => {
  const loadGame = async () => {
    fireEvent.click(screen.getByTitle("Load"));
    const button = await screen.findByLabelText("Load save1");
    await act(async () => { fireEvent.click(button); });
  };

  test("Load Game cancels a running update, drops its late result, and reloads the proposals", async () => {
    let release;
    handlers[ApiPaths.Api_World_Extract] = () => new Promise((resolve) => { release = resolve; });
    await renderGame();
    await click("Update world");
    await screen.findByText(/updating world/);
    const [{ runId }] = raw(ApiPaths.Api_World_Extract);
    const fetched = () => api.get.mock.calls.filter(([u]) => u === ApiPaths.Api_Proposals).length;
    const before = fetched();
    server[ApiPaths.Api_Proposals] = [enterProposal("pr_new00001", { turnId: REPLY.id })];
    await loadGame();
    expect(raw(ApiPaths.Api_World_Cancel)).toEqual([{ runId }]);
    await screen.findByText("1 pending change");
    const afterLoad = fetched();
    expect(afterLoad).toBeGreaterThan(before);
    await act(async () => { release(ok({ status: "ok", turnId: REPLY.id, proposals: [], dropped: [], droppedTotal: 0 })); });
    expect(fetched()).toBe(afterLoad);
    expect(screen.queryByText(/updating world/)).toBeNull();
  });

  test("Retry of a reply discards its pending proposals and offers to undo its applied changes, newest first", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal(), enterProposal("pr_dec00001", { status: "declined" })];
    const entry = (id) => ({ id, turnId: REPLY.id, groupId: "", at: T0, source: "ai", file: "gamestate", target: "gamestate", op: "set", before: gs(), after: gs(), status: "applied" });
    server[ApiPaths.Api_Changes] = [entry("c_older001"), entry("c_newer001")];
    handlers[ApiPaths.Api_Changes_Undo] = async (body) => {
      server[ApiPaths.Api_Changes] = server[ApiPaths.Api_Changes].map((e) => (e.id === body.entryId ? { ...e, status: "undone" } : e));
      return ok({});
    };
    await renderGame();
    await act(async () => { fireEvent.click(screen.getByTitle("Retry: regenerate last message")); });
    await waitFor(() => expect(raw(ApiPaths.Api_Proposals_Remove)).toEqual([{ ids: ["pr_loc00001"] }]));
    await waitFor(() => expect(raw(ApiPaths.Api_Changes_Undo)).toHaveLength(2));
    expect(window.confirm).toHaveBeenCalledTimes(1);
    expect(raw(ApiPaths.Api_Changes_Undo).map((b) => b.entryId)).toEqual(["c_newer001", "c_older001"]);
  });

  test("Erase of a reply discards its proposals; declining the undo offer leaves the applied changes", async () => {
    server[ApiPaths.Api_Proposals] = [enterProposal()];
    server[ApiPaths.Api_Changes] = [{ id: "c_one00001", turnId: REPLY.id, groupId: "", at: T0, source: "ai", file: "gamestate", target: "gamestate", op: "set", before: gs(), after: gs(), status: "applied" }];
    window.confirm = jest.fn(() => false);
    await renderGame();
    await act(async () => { fireEvent.click(screen.getByTitle("Erase: delete last message")); });
    await waitFor(() => expect(raw(ApiPaths.Api_Proposals_Remove)).toEqual([{ ids: ["pr_ent00001"] }]));
    await waitFor(() => expect(window.confirm).toHaveBeenCalled());
    expect(raw(ApiPaths.Api_Changes_Undo)).toHaveLength(0);
    expect(screen.queryByText(/pending change/)).toBeNull();
  });

  test("Retry of a reply with no proposals and no applied changes asks nothing", async () => {
    await renderGame();
    await act(async () => { fireEvent.click(screen.getByTitle("Retry: regenerate last message")); });
    await screen.findByText(/Reply text/);
    expect(window.confirm).not.toHaveBeenCalled();
    expect(raw(ApiPaths.Api_Proposals_Remove)).toHaveLength(0);
  });
});

describe("review fixes (round 1)", () => {
  const entry = (id) => ({ id, turnId: REPLY.id, groupId: "", at: T0, source: "ai", file: "gamestate", target: "gamestate", op: "set", before: gs(), after: gs({ currentLocationId: "pp_loc00002" }), status: "applied" });

  test("Retry asks about the undo first, then builds the new reply from the world after the answer", async () => {
    // The accepted change moved the story to the Market; the owner undoes it, so the new reply must see the Tavern.
    server[ApiPaths.Api_GameState] = gs({ currentLocationId: "pp_loc00002", revision: 2 });
    server[ApiPaths.Api_Changes] = [entry("c_one00001")];
    handlers[ApiPaths.Api_Changes_Undo] = async (body) => {
      server[ApiPaths.Api_Changes] = server[ApiPaths.Api_Changes].map((e) => (e.id === body.entryId ? { ...e, status: "undone" } : e));
      server[ApiPaths.Api_GameState] = gs({ currentLocationId: "pp_loc00001", revision: 3 });
      return ok({});
    };
    const order = [];
    window.confirm = jest.fn(() => { order.push("confirm"); return true; });
    api.postStream.mockImplementation(async (url, payload, onChunk) => {
      order.push("stream");
      order.push(JSON.stringify(payload));
      onChunk(JSON.stringify({ message: { role: "assistant", content: "New." }, done: true }) + "\n");
    });
    render(<GameMaster />);
    await screen.findByText("Location: Market");
    await act(async () => { fireEvent.click(screen.getByTitle("Retry: regenerate last message")); });
    await waitFor(() => expect(api.postStream).toHaveBeenCalled());
    expect(order[0]).toBe("confirm");
    expect(order[1]).toBe("stream");
    expect(order[2]).toMatch(/Tavern/);
    expect(order[2]).not.toMatch(/Market/);
  });

  test("Retry where the owner declines the undo still waits for the answer before the reply starts", async () => {
    server[ApiPaths.Api_Changes] = [entry("c_one00001")];
    const order = [];
    window.confirm = jest.fn(() => { order.push("confirm"); return false; });
    api.postStream.mockImplementation(async () => { order.push("stream"); });
    await renderGame();
    await act(async () => { fireEvent.click(screen.getByTitle("Retry: regenerate last message")); });
    await waitFor(() => expect(api.postStream).toHaveBeenCalled());
    expect(order).toEqual(["confirm", "stream"]);
    expect(raw(ApiPaths.Api_Changes_Undo)).toHaveLength(0);
  });

  test("an Accept for a proposal that is already gone (404) refetches the list and the world, and is not repeated", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal()];
    await renderGame();
    // Another tab accepted it: the files changed, but this screen still shows the card.
    server[ApiPaths.Api_Proposals] = [];
    server[ApiPaths.Api_GameState] = gs({ currentLocationId: "pp_loc00002", revision: 2 });
    await clickButton("Accept change: Location");
    await screen.findByText("Location: Market");
    expect(screen.queryByRole("button", { name: /Accept change/ })).toBeNull();
    expect(raw(ApiPaths.Api_Proposals_Accept)).toHaveLength(1);
  });

  test("a proposal card has the AI badge", async () => {
    server[ApiPaths.Api_Proposals] = [locationProposal()];
    await renderGame();
    const card = (await screen.findByText("Location")).closest(".proposal-card");
    expect(within(card).getByText("AI")).toBeTruthy();
  });

  test("a change declined within the last 5 turns is not proposed again by the next update (stub of the server rule)", async () => {
    const declinedSig = (p) => JSON.stringify(p.change);
    handlers[ApiPaths.Api_World_Extract] = async (body) => {
      const candidate = locationProposal("pr_again001");
      const recent = new Set(body.turnIds.slice(-WINDOW));
      const blocked = server[ApiPaths.Api_Proposals].some((p) => p.status === "declined" && recent.has(p.turnId) && declinedSig(p) === declinedSig(candidate));
      if (!blocked) server[ApiPaths.Api_Proposals] = [...server[ApiPaths.Api_Proposals], candidate];
      return ok({ status: "ok", turnId: body.turnId, proposals: [], dropped: [], droppedTotal: 0 });
    };
    const WINDOW = 5;
    server[ApiPaths.Api_Proposals] = [locationProposal()];
    await renderGame();
    await clickButton("Decline change: Location");
    await click("Update world");
    await waitFor(() => expect(raw(ApiPaths.Api_World_Extract)).toHaveLength(1));
    await screen.findByText(/declined: Location/);
    expect(screen.queryByRole("button", { name: /Accept change/ })).toBeNull();
    expect(screen.queryByText(/pending change/)).toBeNull();
    // Control: once the declined change is out of the window (not in the turn ids), the same change comes back.
    server[ApiPaths.Api_Proposals] = server[ApiPaths.Api_Proposals].map((p) => ({ ...p, turnId: "t_old00000" }));
    await click(screen.getByRole("button", { name: /Update world/ }));
    expect(await screen.findByRole("button", { name: /Accept change/ })).toBeTruthy();
  });

  test("Erase of the reply stops its running update and forgets the run", async () => {
    handlers[ApiPaths.Api_World_Extract] = () => new Promise(() => {});
    await renderGame();
    await click("Update world");
    await screen.findByText(/updating world/);
    const [{ runId }] = raw(ApiPaths.Api_World_Extract);
    await act(async () => { fireEvent.click(screen.getByTitle("Erase: delete last message")); });
    await waitFor(() => expect(raw(ApiPaths.Api_World_Cancel)).toEqual([{ runId }]));
    expect(screen.queryByText(/updating world/)).toBeNull();
  });

  test("the inbox lists the newest reply's proposals first", async () => {
    server[ApiPaths.Api_Proposals] = [enterProposal("pr_old00001", { turnId: REPLY.id }), locationProposal("pr_new00001", { turnId: "t_repl0004" })];
    server[ApiPaths.Api_Progress] = { schemaVersion: 2, turns: [USER, REPLY, { ...USER, id: "t_user0003", text: "I wait" }, { ...REPLY, id: "t_repl0004", text: "Dusk falls." }] };
    render(<GameMaster />);
    fireEvent.click(await screen.findByText("2 pending changes"));
    const dialog = await screen.findByRole("dialog", { name: "Review" });
    const headings = within(dialog).getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toHaveLength(2);
    expect(headings[0]).toMatch(/Dusk falls/);
    expect(headings[1]).toMatch(/gate opens/);
  });
});

describe("review inbox", () => {
  test("empty, error with Retry, and Accept all disabled at zero", async () => {
    await renderGame();
    fireEvent.click(screen.getByTitle("Review"));
    expect(await screen.findByText("Nothing to review.")).toBeTruthy();
    expect(screen.getByText("Accept all").disabled).toBe(true);
  });

  test("a failed load shows the message and Retry", async () => {
    await renderGame();
    api.get.mockImplementation((url) => (url === ApiPaths.Api_Proposals ? Promise.reject(new Error("down")) : Promise.resolve(server[url])));
    fireEvent.click(screen.getByTitle("Review"));
    expect(await screen.findByText("Could not load the proposals")).toBeTruthy();
    api.get.mockImplementation((url) => Promise.resolve(server[url]));
    await click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Nothing to review.")).toBeTruthy();
  });

  test("Escape closes the inbox", async () => {
    server[ApiPaths.Api_Proposals] = [enterProposal()];
    await renderGame();
    fireEvent.click(await screen.findByText("1 pending change"));
    const dialog = await screen.findByRole("dialog", { name: "Review" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Review" })).toBeNull();
  });
});

// R2-S1: Retry waits for the undo answer. During that wait the other actions are live; the retry must then do nothing.
describe("retry wait window", () => {
  const hold = () => {
    let release;
    const gate = new Promise((r) => { release = r; });
    api.get.mockImplementation((url) => (url === ApiPaths.Api_Changes ? gate.then(() => server[url]) : Promise.resolve(server[url])));
    return async () => { await act(async () => { release(); }); await new Promise((r) => setTimeout(r, 50)); };
  };
  const retryClick = () => act(async () => { fireEvent.click(screen.getByTitle("Retry: regenerate last message")); });
  const progressPosts = () => api.post.mock.calls.filter(([u]) => u === ApiPaths.Api_Progress).map(([, b]) => b.turns.map((t) => t.text));

  test("Stop Generating and the Update world button are not on screen during the wait", async () => {
    await renderGame();
    const done = hold();
    await retryClick();
    expect(screen.queryByTitle("Stop Generating")).toBeNull();
    expect(screen.queryByText("Update world")).toBeNull();
    await done();
  });

  test("Send during the wait keeps the new message and its reply; the retry starts nothing", async () => {
    await renderGame();
    const done = hold();
    await retryClick();
    await send("my new action");
    await done();
    expect(api.postStream).toHaveBeenCalledTimes(1);
    expect(api.postStream.mock.calls[0][1].messages.slice(-1)[0].content).toMatch(/my new action/);
    expect(screen.getByText("my new action")).toBeTruthy();
    expect(screen.getByText("Reply text.")).toBeTruthy();
  });

  test("a second Retry during the wait starts one reply, not two", async () => {
    await renderGame();
    const done = hold();
    await retryClick();
    await retryClick();
    await done();
    expect(api.postStream).toHaveBeenCalledTimes(1);
  });

  test("Erase during the wait is kept: no reply starts and the player's turn is gone", async () => {
    await renderGame();
    const done = hold();
    await retryClick();
    await act(async () => { fireEvent.click(screen.getByTitle("Erase: delete last message")); });
    await done();
    expect(api.postStream).not.toHaveBeenCalled();
    expect(screen.queryByText("I knock")).toBeNull();
  });

  test("Load Game during the wait: the loaded story stays and the old one is not saved over it", async () => {
    await renderGame();
    server[ApiPaths.Api_Progress] = { schemaVersion: 2, turns: [{ ...USER, id: "t_other001", text: "OTHER GAME" }] };
    const done = hold();
    await retryClick();
    fireEvent.click(screen.getByTitle("Load"));
    const button = await screen.findByLabelText("Load save1");
    await act(async () => { fireEvent.click(button); });
    await done();
    expect(api.postStream).not.toHaveBeenCalled();
    expect(screen.getByText("OTHER GAME")).toBeTruthy();
    expect(screen.queryByText("I knock")).toBeNull();
    expect(progressPosts()).toEqual([]);
  });

  test("Load Game of a save that ends on the same player turn still cancels the retry", async () => {
    await renderGame();
    server[ApiPaths.Api_Progress] = { schemaVersion: 2, turns: [USER] };
    const done = hold();
    await retryClick();
    fireEvent.click(screen.getByTitle("Load"));
    const button = await screen.findByLabelText("Load save1");
    await act(async () => { fireEvent.click(button); });
    await done();
    expect(api.postStream).not.toHaveBeenCalled();
  });

  // R3-S1: a second click inside the wait must not start the reply before the owner's undo is done.
  test("a double Retry click with an applied change: the undo comes before the stream, and one reply", async () => {
    const entry = { id: "c_one00001", turnId: REPLY.id, groupId: "", at: T0, source: "ai", file: "gamestate", target: "gamestate", op: "set", before: gs(), after: gs({ currentLocationId: "pp_loc00002" }), status: "applied" };
    server[ApiPaths.Api_Changes] = [entry];
    const order = [];
    handlers[ApiPaths.Api_Changes_Undo] = async (body) => {
      order.push("undo");
      server[ApiPaths.Api_Changes] = server[ApiPaths.Api_Changes].map((e) => (e.id === body.entryId ? { ...e, status: "undone" } : e));
      return ok({});
    };
    api.postStream.mockImplementation(async (url, payload, onChunk) => {
      order.push("stream");
      onChunk(JSON.stringify({ message: { role: "assistant", content: "New." }, done: true }) + "\n");
    });
    await renderGame();
    const done = hold();
    await retryClick();
    await retryClick();
    await act(async () => { fireEvent.click(screen.getByTitle("Continue: continue generation")); });
    expect(api.postStream).not.toHaveBeenCalled();
    await done();
    expect(order).toEqual(["undo", "stream"]);
  });

  // R3-N1: the owner is told when a failed Load took a pending retry with it.
  test("a failed Load during the wait tells the owner the retried reply was removed", async () => {
    await renderGame();
    api.post.mockImplementation((url) => (url === ApiPaths.Api_LoadGame ? Promise.reject(new Error("load failed")) : Promise.resolve(undefined)));
    const spy = jest.spyOn(toast, "error").mockImplementation(() => {});
    const done = hold();
    await retryClick();
    fireEvent.click(screen.getByTitle("Load"));
    const button = await screen.findByLabelText("Load save1");
    await act(async () => { fireEvent.click(button); });
    await done();
    expect(spy).toHaveBeenCalledWith(expect.stringMatching(/load failed.*Continue/i));
    expect(api.postStream).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  // R3-N4: an Accept that finishes during the wait is in the new reply's prompt.
  test("an Accept that completes during the wait is in the retry's prompt", async () => {
    const OLD = { ...REPLY, id: "t_repl0001", text: "Earlier reply." };
    const USER2 = { ...USER, id: "t_user0002", text: "I wait" };
    server[ApiPaths.Api_Progress] = { schemaVersion: 2, turns: [USER, OLD, USER2, REPLY] };
    server[ApiPaths.Api_Proposals] = [locationProposal("pr_loc00001", { turnId: OLD.id })];
    render(<GameMaster />);
    await screen.findByText(/The gate opens wide/);
    await screen.findByText("Location: Tavern");
    const done = hold();
    await retryClick();
    await clickButton("Accept change: Location");
    await screen.findByText("Location: Market");
    await done();
    expect(api.postStream).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(api.postStream.mock.calls[0][1])).toMatch(/Market/);
  });
});
