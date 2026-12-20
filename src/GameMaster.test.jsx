import { render, screen, waitFor, act, fireEvent, within } from "@testing-library/react";
import GameMaster from "./GameMaster";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import toast from "react-hot-toast";
import { blankPlotPoint } from "./utils/plotPoints";
import { CONTINUE_LINE, SHORT_REPLY_RULE } from "./utils/context";
import { ReplyLengthRules, buildRules } from "./utils/rules";

jest.mock("./utils/api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), postRaw: jest.fn(), postStream: jest.fn() },
}));

const settings = { ollamaModel: "m", summaryModel: "m", options: {} };

const T0 = "2026-12-16T10:00:00.000Z";
const mkTurn = (n, text, role = "user", extra = {}) => ({ id: `t_old0000${n}`, role, text, createdAt: T0, updatedAt: T0, ...extra });
const prog = (...turns) => ({ schemaVersion: 2, turns });

const gs = (extra = {}) => ({ schemaVersion: 2, timeOfDay: "", day: "", year: "", currentLocationId: "", presentCharacterIds: [], revision: 1, ...extra });

let server;
const resetServer = () => {
  server = {
    [ApiPaths.Api_Progress]: prog(mkTurn(1, "old story")),
    [ApiPaths.Api_GameState]: gs({ day: "Old day", timeOfDay: "Old time" }),
    [ApiPaths.Api_PlotPoints]: [],
    [ApiPaths.Api_Quests]: [],
    [ApiPaths.Api_Summary]: [],
    [ApiPaths.Api_Changes]: [],
    [ApiPaths.Api_Proposals]: [],
    [ApiPaths.Api_Settings]: settings,
    [ApiPaths.Api_Ollama_Models]: [],
    [ApiPaths.Api_Ollama_Health]: { reachable: true, url: "http://localhost:11434" },
    [ApiPaths.Api_SavedGames]: [{ name: "save1", modified: "2024-01-01T00:00:00.000Z" }],
  };
};

// Reads of the saved-game list (from opening the modal) are not game-data refetches.
const dataGets = () => api.get.mock.calls.filter(([url]) => url !== ApiPaths.Api_SavedGames).length;
const getCalls = (path) => api.get.mock.calls.filter(([url]) => url === path).length;

const loadGame = async (name = "save1") => {
  fireEvent.click(screen.getByTitle("Load"));
  const loadButton = await screen.findByLabelText(`Load ${name}`);
  await act(async () => {
    fireEvent.click(loadButton);
  });
};

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = jest.fn(); // jsdom lacks it; Canvas calls it
  resetServer();
  api.get.mockReset().mockImplementation((url) => Promise.resolve(server[url]));
  api.post.mockReset().mockResolvedValue(undefined);
  api.postStream.mockReset();
});

// N-A: the Load and Save tabs switch the window in the real app (onSwitch is wired in GameMaster).
test("the Save tab in the Load window opens the Save window", async () => {
  render(<GameMaster />);
  fireEvent.click(await screen.findByTitle("Load"));
  await screen.findByLabelText("Load save1");
  fireEvent.click(screen.getByRole("tab", { name: "Save" }));
  expect(await screen.findByLabelText("Game name")).toBeTruthy();
});

test("Load refetches every resource and replaces the transcript", async () => {
  render(<GameMaster />);
  await screen.findByText(/old story/);
  await screen.findByText("Day: Old day");
  const paths = [
    ApiPaths.Api_GameState, ApiPaths.Api_PlotPoints, ApiPaths.Api_Quests,
    ApiPaths.Api_Summary, ApiPaths.Api_Settings, ApiPaths.Api_Progress,
  ];
  const before = paths.map(getCalls);

  server[ApiPaths.Api_Progress] = prog(mkTurn(9, "loaded story"));
  server[ApiPaths.Api_GameState] = gs({ day: "New day", timeOfDay: "New time", revision: 2 });
  await loadGame();

  await screen.findByText(/loaded story/);
  await screen.findByText("Day: New day");
  expect(screen.queryByText(/old story/)).toBeNull();
  expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_LoadGame, { gameName: "save1" });
  paths.forEach((p, i) => expect(getCalls(p)).toBe(before[i] + 1));
});

test("a failed Load leaves the UI and data untouched", async () => {
  render(<GameMaster />);
  await screen.findByText(/old story/);
  const calls = dataGets();
  api.post.mockRejectedValue(new Error("boom"));
  await loadGame();
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_LoadGame, { gameName: "save1" }));
  await act(async () => {});
  expect(dataGets()).toBe(calls);
  expect(screen.getByText(/old story/)).toBeTruthy();
});

test("Load during a running generation stops it and ignores late chunks", async () => {
  let emit;
  let finish;
  api.postStream.mockImplementation((url, payload, onChunk) => {
    emit = (text) => onChunk(JSON.stringify({ message: { role: "assistant", content: text } }) + "\n");
    return new Promise((resolve) => { finish = resolve; });
  });
  render(<GameMaster />);
  await screen.findByText(/old story/);
  await screen.findByText("Day: Old day");

  fireEvent.change(screen.getByLabelText("Describe your action"), { target: { value: "go" } });
  fireEvent.keyDown(screen.getByLabelText("Describe your action"), { key: "Enter" });
  await waitFor(() => expect(api.postStream).toHaveBeenCalled());
  act(() => emit("partial"));
  await screen.findByText(/partial/);

  server[ApiPaths.Api_Progress] = prog(mkTurn(9, "loaded story"));
  await loadGame();
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Stop, { streamId: expect.any(String) }));
  await waitFor(() => expect(screen.queryByText(/partial/)).toBeNull());

  act(() => emit(" late"));
  await act(async () => { finish(); });
  expect(screen.queryByText(/late/)).toBeNull();
  expect(screen.getByText(/loaded story/).textContent.trim()).toBe("loaded story");
});

test("the Stop button under a running reply stops the generation", async () => {
  api.postStream.mockImplementation(() => new Promise(() => {}));
  render(<GameMaster />);
  await screen.findByText(/old story/);
  fireEvent.change(screen.getByLabelText("Describe your action"), { target: { value: "go" } });
  fireEvent.keyDown(screen.getByLabelText("Describe your action"), { key: "Enter" });
  await waitFor(() => expect(api.postStream).toHaveBeenCalled());
  expect(api.post).not.toHaveBeenCalledWith(ApiPaths.Api_Ollama_Stop, expect.anything());
  fireEvent.click(await screen.findByRole("button", { name: "Stop Generating" }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Stop, { streamId: expect.any(String) }));
});

describe("Ollama banner", () => {
  test("shows when the health check says unreachable, and clears on Retry once it is back", async () => {
    server[ApiPaths.Api_Ollama_Health] = { reachable: false, url: "http://localhost:11434" };
    render(<GameMaster />);
    expect((await screen.findByRole("alert")).textContent).toContain("http://localhost:11434");
    server[ApiPaths.Api_Ollama_Health] = { reachable: true, url: "http://localhost:11434" };
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Retry now" })); });
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  test("a generation that fails with a connection error re-checks health and shows the banner", async () => {
    render(<GameMaster />);
    await screen.findByText(/old story/);
    expect(screen.queryByRole("alert")).toBeNull();
    server[ApiPaths.Api_Ollama_Health] = { reachable: false, url: "http://localhost:11434" };
    api.postStream.mockRejectedValue(new Error("fetch failed"));
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: "go" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    await screen.findByRole("alert");
    expect(screen.getByText(/Error: fetch failed/)).toBeTruthy();
  });
});

describe("transcript autosave", () => {
  const send = async (text = "go") => {
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: text } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
  };
  const progressPosts = () => api.post.mock.calls.filter(([url]) => url === ApiPaths.Api_Progress);

  test("the full transcript is saved after a generation ends, and not before", async () => {
    let emit; let finish;
    api.postStream.mockImplementation((_u, _d, onChunk) => {
      emit = (o) => onChunk(JSON.stringify(o) + "\n");
      return new Promise((resolve) => { finish = resolve; });
    });
    render(<GameMaster />);
    await screen.findByText(/old story/);
    await send();
    await waitFor(() => expect(api.postStream).toHaveBeenCalled());
    act(() => emit({ message: { role: "assistant", content: "The reply" } }));
    await screen.findByText(/The reply/);
    expect(progressPosts()).toHaveLength(0);
    await act(async () => { emit({ done: true }); finish(); });
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    const saved = progressPosts()[0][1];
    expect(saved.schemaVersion).toBe(2);
    expect(saved.turns.map((t) => [t.role, t.text])).toEqual([["user", "old story"], ["user", "go"], ["assistant", "The reply"]]);
    expect(saved.turns[0].id).toBe("t_old00001");
    expect(saved.turns.every((t) => /^t_[a-z0-9]{8}$/.test(t.id))).toBe(true);
    expect(new Set(saved.turns.map((t) => t.id)).size).toBe(3);
  });

  test("a failed generation is not saved", async () => {
    api.postStream.mockRejectedValue(new Error("fetch failed"));
    render(<GameMaster />);
    await screen.findByText(/old story/);
    await send();
    await screen.findByText(/Error: fetch failed/);
    await act(async () => {});
    expect(progressPosts()).toHaveLength(0);
  });

  test("a generation cut off by a Load does not overwrite the loaded game", async () => {
    let finish;
    api.postStream.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    render(<GameMaster />);
    await screen.findByText(/old story/);
    await screen.findByText("Day: Old day");
    await send();
    await waitFor(() => expect(api.postStream).toHaveBeenCalled());
    server[ApiPaths.Api_Progress] = prog(mkTurn(9, "loaded story"));
    await loadGame();
    await act(async () => { finish(); });
    await act(async () => {});
    expect(progressPosts()).toHaveLength(0);
  });
});

describe("world (V2-S4)", () => {
  const loc = (id, name, extra = {}) => ({ ...blankPlotPoint("location"), id, name, ...extra });
  const person = (id, name) => ({ ...blankPlotPoint("character"), id, name });
  const mill = loc("pp_mill0001", "Old Mill");
  const mira = person("pp_mira0001", "Mira");

  beforeEach(() => {
    server[ApiPaths.Api_PlotPoints] = [mill, mira];
    server[ApiPaths.Api_GameState] = gs({ timeOfDay: "Dusk", day: "Mon", currentLocationId: "pp_mill0001", presentCharacterIds: ["pp_mira0001"], revision: 3 });
  });

  test("the chip and the world panel show the stored location, time and present characters", async () => {
    render(<GameMaster />);
    await screen.findByText("Old Mill · Dusk");
    expect(screen.getByText("Present: Mira")).toBeTruthy();
    expect(screen.getByText("Location: Old Mill")).toBeTruthy();
  });

  test("Load Game refreshes the location, time and present characters", async () => {
    render(<GameMaster />);
    await screen.findByText("Old Mill · Dusk");
    server[ApiPaths.Api_PlotPoints] = [mill, mira, loc("pp_tave0001", "Tavern")];
    server[ApiPaths.Api_GameState] = gs({ timeOfDay: "Dawn", currentLocationId: "pp_tave0001", presentCharacterIds: [], revision: 9 });
    await loadGame();
    await screen.findByText("Tavern · Dawn");
    expect(screen.getByText("Present: Nobody")).toBeTruthy();
  });

  test("the editor saves with the revision it read; a rejected (409) save refetches and shows the stored values", async () => {
    render(<GameMaster />);
    await screen.findByText("Old Mill · Dusk");
    fireEvent.click(screen.getByTitle("Game state"));
    fireEvent.change(await screen.findByLabelText("Day"), { target: { value: "Tue" } });
    server[ApiPaths.Api_GameState] = gs({ timeOfDay: "Night", day: "Other", currentLocationId: "pp_mill0001", revision: 4 });
    api.post.mockRejectedValue("The game state changed");
    await act(async () => { fireEvent.click(screen.getByText("Save")); });
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Changes, { changes: [{ file: "gamestate", op: "set", baseRev: 3, value: expect.objectContaining({ day: "Tue" }) }] });
    await screen.findByText("Old Mill · Night");
    expect((await screen.findByLabelText("Day")).value).toBe("Other"); // the editor stays open and shows the stored value
  });

  test("the world panel gets the load status and Retry refetches the game state", async () => {
    api.get.mockImplementation((url) => (url === ApiPaths.Api_GameState ? Promise.reject("down") : Promise.resolve(server[url])));
    render(<GameMaster />);
    await screen.findByText("Could not load the world");
    const before = getCalls(ApiPaths.Api_GameState);
    api.get.mockImplementation((url) => Promise.resolve(server[url]));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Retry" })); });
    expect(getCalls(ApiPaths.Api_GameState)).toBe(before + 1);
    await screen.findByText("Location: Old Mill");
    api.get.mockImplementation((url) => (url === ApiPaths.Api_GameState ? Promise.reject("down") : Promise.resolve(server[url])));
    await loadGame();
    await screen.findByText("Could not refresh the world");
    expect(screen.getByText("Location: Old Mill")).toBeTruthy();
  });

  describe("archiving the current location or a present character", () => {
    const archive = async (name) => {
      fireEvent.click(screen.getByTitle("Plot Points"));
      await act(async () => { fireEvent.click(await screen.findByLabelText(`Archive ${name}`)); });
    };
    afterEach(() => jest.restoreAllMocks());

    const answer = (gameState, archivedId, mills) => ({ entries: [
      { id: "c_archive1", file: "plotpoints", op: "archive", target: archivedId, after: { ...mills.find((p) => p.id === archivedId), archived: true, rev: 2 }, groupId: "g_aaaaaaaa", status: "applied" },
      { id: "c_state001", file: "gamestate", op: "set", target: "gamestate", after: gameState, groupId: "g_aaaaaaaa", status: "applied" },
    ] });

    test("asks first, then archives and clears the pointer in one group request", async () => {
      const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
      api.post.mockResolvedValue(answer(gs({ timeOfDay: "Dusk", currentLocationId: "", presentCharacterIds: ["pp_mira0001"], revision: 4 }), "pp_mill0001", [mill, mira]));
      render(<GameMaster />);
      await screen.findByText("Old Mill · Dusk");
      await archive("Old Mill");
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Old Mill"));
      const [url, body] = api.post.mock.calls.at(-1);
      expect(url).toBe(ApiPaths.Api_Changes);
      expect(body.groupId).toMatch(/^g_/);
      expect(body.changes[0]).toEqual({ file: "plotpoints", op: "archive", target: "pp_mill0001", baseRev: 1 });
      expect(body.changes[1]).toMatchObject({ file: "gamestate", op: "set", baseRev: 3, value: { currentLocationId: "", presentCharacterIds: ["pp_mira0001"] } });
      await screen.findByText("No location · Dusk");
    });

    test("a present character is removed from the present list the same way", async () => {
      jest.spyOn(window, "confirm").mockReturnValue(true);
      api.post.mockResolvedValue(answer(gs({ currentLocationId: "pp_mill0001", revision: 4 }), "pp_mira0001", [mill, mira]));
      render(<GameMaster />);
      await screen.findByText("Old Mill · Dusk");
      await archive("Mira");
      expect(api.post.mock.calls.at(-1)[1].changes[1].value.presentCharacterIds).toEqual([]);
      await screen.findByText("Present: Nobody");
    });

    test("declining the question changes nothing", async () => {
      jest.spyOn(window, "confirm").mockReturnValue(false);
      render(<GameMaster />);
      await screen.findByText("Old Mill · Dusk");
      await archive("Old Mill");
      expect(api.post).not.toHaveBeenCalled();
      expect(screen.getByText("Old Mill · Dusk")).toBeTruthy();
    });

    test("an item that is not in the scene is archived with no question", async () => {
      const confirm = jest.spyOn(window, "confirm");
      const inn = loc("pp_inn00001", "Old Inn");
      server[ApiPaths.Api_PlotPoints] = [mill, mira, inn];
      api.post.mockResolvedValue({ entries: [{ id: "c_inn00001", file: "plotpoints", op: "archive", target: "pp_inn00001", after: { ...inn, archived: true, rev: 2 }, groupId: "", status: "applied" }] });
      render(<GameMaster />);
      await screen.findByText("Old Mill · Dusk");
      await archive("Old Inn");
      expect(confirm).not.toHaveBeenCalled();
      expect(api.post.mock.calls.at(-1)[1].changes).toEqual([{ file: "plotpoints", op: "archive", target: "pp_inn00001", baseRev: 1 }]);
    });
  });
});

describe("turns (V2-S2a)", () => {
  const four = () => prog(mkTurn(1, "u1"), mkTurn(2, "a1", "assistant"), mkTurn(3, "u2"), mkTurn(4, "a2", "assistant"));
  const chap = (id, from, to, extra = {}) => ({ id, fromTurnId: `t_old0000${from}`, toTurnId: `t_old0000${to}`, text: `chapter ${id}`, updatedAt: T0, source: "user", edited: false, rev: 1, ...extra });
  const progressPosts = () => api.post.mock.calls.filter(([url]) => url === ApiPaths.Api_Progress);
  const summaryPosts = () => api.post.mock.calls.filter(([url]) => url === ApiPaths.Api_Summary);
  const changePosts = () => api.post.mock.calls.filter(([url]) => url === ApiPaths.Api_Changes);
  const click = (title) => fireEvent.click(screen.getByTitle(title));
  const finishReply = async (reply = "new reply") => {
    api.postStream.mockImplementation(async (_u, _p, onChunk) => {
      onChunk(JSON.stringify({ message: { role: "assistant", content: reply } }) + "\n");
      onChunk(JSON.stringify({ done: true }) + "\n");
    });
  };
  const sys = { role: "system", content: buildRules({}).text + "\n\nScene:\nTime: Old time\nDay: Old day" };
  const sent = (n = 0) => api.postStream.mock.calls[n][1].messages;
  const edit = async (text, newText) => {
    fireEvent.click(screen.getByText(text));
    const box = document.querySelector(".canvas-message-edit");
    fireEvent.change(box, { target: { value: newText } });
    fireEvent.click(screen.getByTitle("Confirm Edit"));
  };

  beforeEach(() => { server[ApiPaths.Api_Progress] = four(); });

  test("erase and retry act on the right turn after earlier erases; retry makes a new id and keeps the others", async () => {
    finishReply("fresh");
    render(<GameMaster />);
    await screen.findByText(/a2/);
    click("Erase: delete last message"); // a2
    click("Erase: delete last message"); // u2
    expect(screen.queryByText(/u2/)).toBeNull();
    expect(screen.getByText(/a1/)).toBeTruthy();
    await act(async () => { click("Retry: regenerate last message"); }); // replaces a1, answers u1
    await screen.findByText(/fresh/);
    expect(screen.queryByText(/a1/)).toBeNull();
    expect(sent()).toEqual([sys, { role: "user", content: "u1" }]);
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    const turns = progressPosts()[0][1].turns;
    expect(turns.map((t) => [t.id === "t_old00001" ? "kept" : "new", t.role, t.text])).toEqual([["kept", "user", "u1"], ["new", "assistant", "fresh"]]);
    expect(turns[1].id).not.toBe("t_old00002");
  });

  test("retry when the last turn is the player's own keeps it and only asks for a reply", async () => {
    server[ApiPaths.Api_Progress] = prog(mkTurn(1, "u1"), mkTurn(2, "a1", "assistant"), mkTurn(3, "u2"));
    finishReply("answer");
    render(<GameMaster />);
    await screen.findByText(/u2/);
    await act(async () => { click("Retry: regenerate last message"); });
    await screen.findByText(/answer/);
    expect(screen.getByText(/u2/)).toBeTruthy();
    expect(sent()).toEqual([sys, { role: "user", content: "u1" }, { role: "assistant", content: "a1" }, { role: "user", content: "u2" }]);
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    expect(progressPosts()[0][1].turns.map((t) => [t.role, t.text])).toEqual([["user", "u1"], ["assistant", "a1"], ["user", "u2"], ["assistant", "answer"]]);
    expect(progressPosts()[0][1].turns[2].id).toBe("t_old00003");
  });

  test("the story is sent to the chat route as roles: one system message, the turns, then the player's input", async () => {
    finishReply();
    render(<GameMaster />);
    await screen.findByText(/a2/);
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: "go" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(api.postStream.mock.calls[0][0]).toBe(ApiPaths.Api_Ollama_Chat_Stream);
    expect(api.postStream.mock.calls[0][1].prompt).toBeUndefined();
    expect(sent()).toEqual([sys, { role: "user", content: "u1" }, { role: "assistant", content: "a1" }, { role: "user", content: "u2" }, { role: "assistant", content: "a2" }, { role: "user", content: "go" }]);
  });

  test("with replyLength short, the rule is the start of the last user message, not in the system message; model and options are sent", async () => {
    server[ApiPaths.Api_Settings] = { ...settings, replyLength: "short", options: { num_ctx: 5000 } };
    finishReply();
    render(<GameMaster />);
    await screen.findByText(/a2/);
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: "go" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    const payload = api.postStream.mock.calls[0][1];
    expect(payload.messages[0].role).toBe("system");
    expect(payload.messages[0].content.startsWith(buildRules({}).text)).toBe(true);
    expect(payload.messages.at(-1)).toEqual({ role: "user", content: `${SHORT_REPLY_RULE}\n\ngo` });
    expect(payload.messages.slice(0, -1).some((m) => m.content.includes(SHORT_REPLY_RULE))).toBe(false);
    expect(payload).toMatchObject({ model: "m", options: { num_ctx: 5000 } });
  });

  test("the Reply length control beside the input saves at once, shows the stored value, and the next request uses it", async () => {
    server[ApiPaths.Api_Settings] = { ...settings, replyLength: "long" };
    finishReply();
    render(<GameMaster />);
    await screen.findByText(/a2/);
    const select = await screen.findByLabelText("Reply length");
    expect(select.value).toBe("long");
    api.post.mockClear();
    fireEvent.change(select, { target: { value: "very_short" } });
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, expect.objectContaining({ replyLength: "very_short" }));
    expect(screen.getByLabelText("Reply length").value).toBe("very_short");
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: "go" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(api.postStream.mock.calls[0][1].messages.at(-1).content).toBe(`${ReplyLengthRules.very_short}\n\ngo`);
  });

  test("the prompt preview shows the reply length rule in its own section before the player's input", async () => {
    server[ApiPaths.Api_Settings] = { ...settings, replyLength: "very_long" };
    render(<GameMaster />);
    await screen.findByText(/a2/);
    fireEvent.change(screen.getByLabelText("Describe your action"), { target: { value: "go" } });
    fireEvent.click(screen.getByTitle("Prompt preview"));
    const dialog = await screen.findByRole("dialog", { name: "Prompt preview" });
    const sections = [...dialog.querySelectorAll("section")].map((x) => x.getAttribute("aria-label"));
    expect(sections.indexOf("Reply length")).toBe(sections.indexOf("Player's input") - 1);
    expect(dialog.textContent).toContain(ReplyLengthRules.very_long);
  });

  test("Continue sends a hidden user line that is not stored as a turn", async () => {
    finishReply("more");
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Continue: continue generation"); });
    await screen.findByText(/more/);
    expect(sent().slice(-2)).toEqual([{ role: "assistant", content: "a2" }, { role: "user", content: CONTINUE_LINE }]);
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    const turns = progressPosts()[0][1].turns;
    expect(turns.map((t) => [t.role, t.text])).toEqual([["user", "u1"], ["assistant", "a1"], ["user", "u2"], ["assistant", "a2"], ["assistant", "more"]]);
    expect(JSON.stringify(turns)).not.toContain(CONTINUE_LINE);
  });

  test("V2-S15 review S2: with a non-normal length, Continue puts the rule before the Continue line and stores neither", async () => {
    server[ApiPaths.Api_Settings] = { ...settings, replyLength: "short" };
    finishReply("more");
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Continue: continue generation"); });
    await screen.findByText(/more/);
    expect(sent().at(-1)).toEqual({ role: "user", content: `${SHORT_REPLY_RULE}\n\n${CONTINUE_LINE}` });
    expect(sent().slice(0, -1).some((m) => m.content.includes(SHORT_REPLY_RULE))).toBe(false);
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    expect(JSON.stringify(progressPosts()[0][1].turns)).not.toContain(SHORT_REPLY_RULE);
  });

  test("V2-S15 review S2: with a non-normal length, Retry puts the rule on the re-sent player's turn and does not store it", async () => {
    server[ApiPaths.Api_Settings] = { ...settings, replyLength: "short" };
    finishReply("fresh");
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Retry: regenerate last message"); });
    await screen.findByText(/fresh/);
    expect(sent().at(-1)).toEqual({ role: "user", content: `${SHORT_REPLY_RULE}\n\nu2` });
    expect(sent().slice(0, -1).some((m) => m.content.includes(SHORT_REPLY_RULE))).toBe(false);
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    expect(progressPosts()[0][1].turns.map((t) => t.text)).toEqual(["u1", "a1", "u2", "fresh"]);
  });

  test("V2-S15 review N3: a failed save of the Reply length puts the saved value back", async () => {
    server[ApiPaths.Api_Settings] = { ...settings, replyLength: "long" };
    render(<GameMaster />);
    await screen.findByText(/a2/);
    const select = await screen.findByLabelText("Reply length");
    api.post.mockImplementation((url, body) => (url === ApiPaths.Api_Settings ? Promise.reject("refused") : Promise.resolve(body)));
    await act(async () => { fireEvent.change(select, { target: { value: "very_short" } }); });
    await waitFor(() => expect(screen.getByLabelText("Reply length").value).toBe("long"));
  });

  test("editing a turn sets its updatedAt, keeps its id and role, and changes no other turn", async () => {
    finishReply();
    render(<GameMaster />);
    await screen.findByText(/a1/);
    await edit("a1", "a1 edited");
    await screen.findByText(/a1 edited/);
    click("Continue: continue generation");
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    const turns = progressPosts()[0][1].turns;
    expect(turns[1]).toMatchObject({ id: "t_old00002", role: "assistant", text: "a1 edited", createdAt: T0 });
    expect(Date.parse(turns[1].updatedAt)).toBeGreaterThan(Date.parse(T0));
    for (const i of [0, 2, 3]) expect(turns[i]).toEqual(four().turns[i]);
  });

  test("erasing the last turn of a chapter asks first; then the chapter ends one turn earlier through the change log and keeps its updatedAt", async () => {
    const original = chap("c_aaaaaaa1", 1, 4, { updatedAt: "2026-12-16T10:30:00.000Z" });
    server[ApiPaths.Api_Summary] = [original];
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Erase: delete last message"); });
    expect(confirm.mock.calls[0][0]).toMatch(/chapter 1/);
    expect(changePosts()).toHaveLength(1);
    expect(changePosts()[0][1]).toEqual({ source: "user", changes: [{ file: "summary", op: "update", target: "c_aaaaaaa1", baseRev: 1, value: { ...original, toTurnId: "t_old00003" } }] });
    expect(summaryPosts()).toHaveLength(0);
    expect(screen.queryByText(/a2/)).toBeNull();
    confirm.mockRestore();
  });

  test("an erase whose chapter write fails erases nothing and says so (the chapter must not keep an end on a missing turn)", async () => {
    server[ApiPaths.Api_Summary] = [chap("c_aaaaaaa1", 1, 4)];
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    const error = jest.spyOn(toast, "error").mockImplementation(() => {});
    api.post.mockImplementation((url) => (url === ApiPaths.Api_Changes ? Promise.reject(new Error("stale")) : Promise.resolve(undefined)));
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Erase: delete last message"); });
    expect(changePosts()).toHaveLength(1);
    expect(screen.getByText(/a2/)).toBeTruthy();
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/turn was not erased/));
    confirm.mockRestore();
    error.mockRestore();
  });

  // The chapter write is held: the second click (or a Send) comes while it is in flight.
  const holdChangesWrite = () => {
    let release;
    api.post.mockImplementation((url) => (url === ApiPaths.Api_Changes ? new Promise((resolve) => { release = () => resolve({}); }) : Promise.resolve(undefined)));
    return () => act(async () => { release(); });
  };

  test("a second Erase click while the chapter write runs does not write twice", async () => {
    server[ApiPaths.Api_Summary] = [chap("c_aaaaaaa1", 1, 4)];
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    const done = holdChangesWrite();
    render(<GameMaster />);
    await screen.findByText(/a2/);
    // Both clicks in one tick: no render between them, so the second still sees the chapter that ends on the turn.
    await act(async () => { click("Erase: delete last message"); click("Erase: delete last message"); });
    expect(changePosts()).toHaveLength(1);
    expect(confirm).toHaveBeenCalledTimes(1);
    await done();
    expect(screen.queryByText(/a2/)).toBeNull();
    expect(screen.getByText(/u2/)).toBeTruthy();
    confirm.mockRestore();
  });

  test("a Send while the chapter write runs: the turn to erase is no longer the last one, so nothing is erased", async () => {
    server[ApiPaths.Api_Summary] = [chap("c_aaaaaaa1", 1, 4)];
    finishReply("fresh reply");
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    const done = holdChangesWrite();
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Erase: delete last message"); });
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: "meanwhile" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    await screen.findByText(/fresh reply/);
    await done();
    expect(screen.getByText(/a2/)).toBeTruthy();
    expect(screen.getByText("meanwhile")).toBeTruthy();
    confirm.mockRestore();
  });

  test("a retry whose chapter write fails starts no reply and keeps the turn", async () => {
    server[ApiPaths.Api_Summary] = [chap("c_aaaaaaa1", 1, 4)];
    finishReply();
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
    const error = jest.spyOn(toast, "error").mockImplementation(() => {});
    api.post.mockImplementation((url) => (url === ApiPaths.Api_Changes ? Promise.reject(new Error("stale")) : Promise.resolve(undefined)));
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Retry: regenerate last message"); });
    expect(api.postStream).not.toHaveBeenCalled();
    expect(screen.getByText(/a2/)).toBeTruthy();
    expect(error).toHaveBeenCalledWith(expect.stringMatching(/turn was not erased/));
    confirm.mockRestore();
    error.mockRestore();
  });

  test("a refused erase into a chapter changes nothing: the turn stays, no write", async () => {
    server[ApiPaths.Api_Summary] = [chap("c_aaaaaaa1", 1, 4)];
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    render(<GameMaster />);
    await screen.findByText(/a2/);
    click("Erase: delete last message");
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/a2/)).toBeTruthy();
    expect(changePosts()).toHaveLength(0);
    confirm.mockRestore();
  });

  test("a refused retry into a chapter asks nothing of the model: no reply is started, the turn stays", async () => {
    server[ApiPaths.Api_Summary] = [chap("c_aaaaaaa1", 1, 4)];
    finishReply();
    const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Retry: regenerate last message"); });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(api.postStream).not.toHaveBeenCalled();
    expect(screen.getByText(/a2/)).toBeTruthy();
    expect(changePosts()).toHaveLength(0);
    confirm.mockRestore();
  });

  test("the only turn of a chapter cannot be erased", async () => {
    server[ApiPaths.Api_Summary] = [chap("c_aaaaaaa1", 1, 3), chap("c_aaaaaaa2", 4, 4)];
    render(<GameMaster />);
    await screen.findByText(/a2/);
    click("Erase: delete last message");
    expect(screen.getByText(/a2/)).toBeTruthy();
    expect(summaryPosts()).toHaveLength(0);
  });

  test("the prompt after a retry in a chaptered story uses the moved chapter end", async () => {
    server[ApiPaths.Api_Summary] = [chap("c_aaaaaaa1", 1, 2)];
    finishReply();
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Retry: regenerate last message"); });
    const m = sent();
    expect(m[0].content).toContain("Previous story summary:\nChapter 1 - chapter c_aaaaaaa1");
    expect(m.at(-1)).toEqual({ role: "user", content: "u2" });
  });

  test("turns keep their ids and roles through Load: the loaded game's ids are shown, not the old ones", async () => {
    render(<GameMaster />);
    await screen.findByText(/a2/);
    server[ApiPaths.Api_Progress] = prog(mkTurn(7, "loaded user"), mkTurn(8, "loaded reply", "assistant"));
    await loadGame();
    await screen.findByText(/loaded reply/);
    expect(document.querySelector('[data-turn-id="t_old00008"]').dataset.role).toBe("assistant");
    expect(document.querySelector('[data-turn-id="t_old00002"]')).toBeNull();
  });
});

describe("context builder (V2-S5)", () => {
  const four = () => prog(mkTurn(1, "u1"), mkTurn(2, "a1", "assistant"), mkTurn(3, "u2"), mkTurn(4, "a2", "assistant"));
  const click = (title) => fireEvent.click(screen.getByTitle(title));
  const progressPosts = () => api.post.mock.calls.filter(([url]) => url === ApiPaths.Api_Progress);
  const tooBig = { ...settings, contextBudgetWords: 200 };
  const finishReply = () => api.postStream.mockImplementation(async (_u, _p, onChunk) => {
    onChunk(JSON.stringify({ message: { role: "assistant", content: "ok" } }) + "\n");
    onChunk(JSON.stringify({ done: true }) + "\n");
  });
  beforeEach(() => { server[ApiPaths.Api_Progress] = four(); jest.spyOn(toast, "error").mockImplementation(() => {}); });
  afterEach(() => jest.restoreAllMocks());

  test("a Character mentioned in the player's input reaches the system message", async () => {
    server[ApiPaths.Api_PlotPoints] = [{ ...blankPlotPoint("character"), name: "Mira", aliases: ["the ranger"] }];
    finishReply();
    render(<GameMaster />);
    await screen.findByText(/a2/);
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: "I greet the Ranger and Mira" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(api.postStream.mock.calls[0][1].messages[0].content).toContain("Mira (background, not in the scene)");
  });

  test("when the never-cut parts exceed the budget, Send is refused with the message: nothing is sent, the text stays, the transcript is unchanged", async () => {
    server[ApiPaths.Api_Settings] = tooBig;
    render(<GameMaster />);
    await screen.findByText(/a2/);
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: "go" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    expect(api.postStream).not.toHaveBeenCalled();
    expect(input.value).toBe("go");
    expect(progressPosts()).toHaveLength(0);
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/^Cannot send: the rules/));
  });

  test("a refused Retry leaves the last reply in place; a refused Continue sends nothing", async () => {
    server[ApiPaths.Api_Settings] = tooBig;
    render(<GameMaster />);
    await screen.findByText(/a2/);
    await act(async () => { click("Retry: regenerate last message"); });
    await act(async () => { click("Continue: continue generation"); });
    expect(api.postStream).not.toHaveBeenCalled();
    expect(screen.getByText(/a2/)).toBeTruthy();
  });

  test("the prompt preview shows the sections and the refusal, uses the draft text, and calls nothing", async () => {
    server[ApiPaths.Api_Settings] = tooBig;
    render(<GameMaster />);
    await screen.findByText(/a2/);
    fireEvent.change(screen.getByLabelText("Describe your action"), { target: { value: "my draft" } });
    const calls = api.get.mock.calls.length + api.post.mock.calls.length;
    fireEvent.click(screen.getByTitle("Prompt preview"));
    const dialog = await screen.findByRole("dialog", { name: "Prompt preview" });
    for (const name of ["Rules", "Summary", "Memory", "Mentions", "Scene", "Recent story", "Player's input"]) expect(dialog.querySelector(`section[aria-label="${name}"]`)).not.toBeNull();
    expect(dialog.textContent).toContain("my draft");
    expect(screen.getByRole("alert").textContent).toMatch(/Cannot send/);
    expect(dialog.textContent).toMatch(/of 200 words/);
    expect(dialog.textContent).toMatch(/tokens \(num_ctx\)/);
    expect(api.postStream).not.toHaveBeenCalled();
    expect(api.get.mock.calls.length + api.post.mock.calls.length).toBe(calls);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Prompt preview" })).toBeNull();
  });

  test("the prompt preview lists what was cut and why", async () => {
    const bytes = Array.from({ length: 4 }, (_, i) => ({ ...blankPlotPoint("story_byte"), plot: `event ${i} ${Array(60).fill("w").join(" ")}`, createdAt: `2026-12-1${i}T10:00:00.000Z` }));
    server[ApiPaths.Api_PlotPoints] = bytes;
    server[ApiPaths.Api_Settings] = { ...settings, contextBudgetWords: 200 };
    render(<GameMaster />);
    await screen.findByText(/a2/);
    fireEvent.click(screen.getByTitle("Prompt preview"));
    const cutList = await screen.findByRole("list", { name: "Memory cut" });
    expect(cutList.textContent).toMatch(/Cut: event \d.*: over budget/);
  });

  test("the prompt preview warns, in a status, when the estimate is above num_ctx", async () => {
    server[ApiPaths.Api_Settings] = { ...settings, options: { num_ctx: 8 }, contextBudgetWords: 200000 };
    render(<GameMaster />);
    await screen.findByText(/a2/);
    fireEvent.click(screen.getByTitle("Prompt preview"));
    expect((await within(await screen.findByRole("dialog")).findByRole("status")).textContent).toMatch(/more than num_ctx \(8\)/);
  });

  test("the prompt preview has no warning when the estimate fits num_ctx", async () => {
    render(<GameMaster />);
    await screen.findByText(/a2/);
    fireEvent.click(screen.getByTitle("Prompt preview"));
    await screen.findByRole("dialog", { name: "Prompt preview" });
    expect(within(screen.getByRole("dialog")).queryByRole("status")).toBeNull();
  });

  test("while a reply is streaming the preview says it includes the reply being written; otherwise not", async () => {
    let finish;
    api.postStream.mockImplementation((url, payload, onChunk) => {
      onChunk(JSON.stringify({ message: { role: "assistant", content: "partial" } }) + "\n");
      return new Promise((resolve) => { finish = resolve; });
    });
    render(<GameMaster />);
    await screen.findByText(/a2/);
    const input = screen.getByLabelText("Describe your action");
    fireEvent.change(input, { target: { value: "go" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    await screen.findByText(/partial/);
    fireEvent.click(screen.getByTitle("Prompt preview"));
    expect((await screen.findByRole("dialog", { name: "Prompt preview" })).textContent).toMatch(/includes the reply being written/);
    fireEvent.click(screen.getByTitle("Close"));
    await act(async () => { finish(true); });
    await waitFor(() => expect(screen.queryByText(/Stop/)).toBeNull());
    fireEvent.click(screen.getByTitle("Prompt preview"));
    expect((await screen.findByRole("dialog", { name: "Prompt preview" })).textContent).not.toMatch(/includes the reply being written/);
  });

  test("the prompt preview of an empty story with no draft says to type a message", async () => {
    server[ApiPaths.Api_Progress] = prog();
    render(<GameMaster />);
    await waitFor(() => expect(getCalls(ApiPaths.Api_Progress)).toBeGreaterThan(0));
    fireEvent.click(screen.getByTitle("Prompt preview"));
    expect(await screen.findByText("Type a message to see the prompt.")).toBeTruthy();
  });
});

describe("change log (V2-S6)", () => {
  const entry = (id, extra = {}) => ({
    id, turnId: "", groupId: "", at: T0, source: "user", file: "gamestate", target: "gamestate", op: "set",
    before: gs({ day: "a" }), after: gs({ day: "b", revision: 2 }), status: "applied", ...extra,
  });

  test("the Changes panel lists the log from the server and shows 'turn removed' once the turn is erased", async () => {
    server[ApiPaths.Api_Changes] = [entry("c_aaaaaaaa", { turnId: "t_old00001", source: "ai" })];
    render(<GameMaster />);
    await screen.findByText(/old story/);
    fireEvent.click(screen.getByTitle("Changes"));
    expect(await screen.findByText("set Game state: day")).toBeTruthy();
    expect(screen.queryByText("turn removed")).toBeNull();
    fireEvent.click(screen.getAllByTitle("Close")[0]);
    fireEvent.click(screen.getByTitle("Erase: delete last message"));
    fireEvent.click(screen.getByTitle("Changes"));
    expect(await screen.findByText("turn removed")).toBeTruthy();
  });

  test("Undo posts the entry id and then refetches plot points, quests and the game state", async () => {
    server[ApiPaths.Api_Changes] = [entry("c_aaaaaaaa")];
    api.postRaw.mockResolvedValue({ ok: true, status: 200, body: {} });
    render(<GameMaster />);
    await screen.findByText("Day: Old day");
    fireEvent.click(screen.getByTitle("Changes"));
    const before = [ApiPaths.Api_GameState, ApiPaths.Api_PlotPoints, ApiPaths.Api_Quests].map(getCalls);
    const undoButton = await screen.findByLabelText("Undo: set Game state: day");
    await act(async () => { fireEvent.click(undoButton); });
    expect(api.postRaw).toHaveBeenCalledWith(ApiPaths.Api_Changes_Undo, { entryId: "c_aaaaaaaa" });
    [ApiPaths.Api_GameState, ApiPaths.Api_PlotPoints, ApiPaths.Api_Quests].forEach((p, i) => expect(getCalls(p)).toBe(before[i] + 1));
  });
});
