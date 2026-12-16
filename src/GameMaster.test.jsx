import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import GameMaster from "./GameMaster";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import { blankPlotPoint } from "./utils/plotPoints";

jest.mock("./utils/api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), postStream: jest.fn() },
}));

const settings = { ollamaModel: "m", summaryModel: "m", systemInstructions: "", summaryInstructions: "", options: {} };

const gs = (extra = {}) => ({ schemaVersion: 2, timeOfDay: "", day: "", year: "", currentLocationId: "", presentCharacterIds: [], revision: 1, ...extra });

let server;
const resetServer = () => {
  server = {
    [ApiPaths.Api_Progress]: ["old story"],
    [ApiPaths.Api_GameState]: gs({ day: "Old day", timeOfDay: "Old time" }),
    [ApiPaths.Api_PlotPoints]: [],
    [ApiPaths.Api_Quests]: [],
    [ApiPaths.Api_Summary]: [],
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

test("Load refetches every resource and replaces the transcript", async () => {
  render(<GameMaster />);
  await screen.findByText(/old story/);
  await screen.findByText("Day: Old day");
  const paths = [
    ApiPaths.Api_GameState, ApiPaths.Api_PlotPoints, ApiPaths.Api_Quests,
    ApiPaths.Api_Summary, ApiPaths.Api_Settings, ApiPaths.Api_Progress,
  ];
  const before = paths.map(getCalls);

  server[ApiPaths.Api_Progress] = ["loaded story"];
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
    emit = (text) => onChunk(JSON.stringify({ response: text }) + "\n");
    return new Promise((resolve) => { finish = resolve; });
  });
  render(<GameMaster />);
  await screen.findByText(/old story/);
  await screen.findByText("Day: Old day");

  fireEvent.change(screen.getByPlaceholderText(/Describe your action/), { target: { value: "go" } });
  fireEvent.keyDown(screen.getByPlaceholderText(/Describe your action/), { key: "Enter" });
  await waitFor(() => expect(api.postStream).toHaveBeenCalled());
  act(() => emit("partial"));
  await screen.findByText(/partial/);

  server[ApiPaths.Api_Progress] = ["loaded story"];
  await loadGame();
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Stop, { streamId: expect.any(String) }));
  await waitFor(() => expect(screen.queryByText(/partial/)).toBeNull());

  act(() => emit(" late"));
  await act(async () => { finish(); });
  expect(screen.queryByText(/late/)).toBeNull();
  expect(screen.getByText(/loaded story/).textContent.trim()).toBe("loaded story");
});

test("a summary that finishes after a Load is dropped", async () => {
  let resolveSummary;
  api.post.mockImplementation((url) => {
    if (url === ApiPaths.Api_Generate_Summary) return new Promise((r) => { resolveSummary = r; });
    return Promise.resolve(undefined);
  });
  render(<GameMaster />);
  await screen.findByText(/old story/);
  await screen.findByText("Day: Old day");

  fireEvent.click(screen.getByTitle("Summarize"));
  fireEvent.click(screen.getByText("Generate"));
  fireEvent.click(screen.getByTitle("Close"));
  await loadGame();
  await act(async () => {});
  await act(async () => { resolveSummary("stale chapter"); });

  fireEvent.click(screen.getByTitle("Summarize"));
  expect(screen.getByPlaceholderText("Current Chapter Summary").value).toBe("");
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
    const input = screen.getByPlaceholderText(/Describe your action/);
    fireEvent.change(input, { target: { value: "go" } });
    await act(async () => { fireEvent.keyDown(input, { key: "Enter" }); });
    await screen.findByRole("alert");
    expect(screen.getByText(/Error: fetch failed/)).toBeTruthy();
  });
});

describe("transcript autosave", () => {
  const send = async (text = "go") => {
    const input = screen.getByPlaceholderText(/Describe your action/);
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
    act(() => emit({ response: "The reply" }));
    await screen.findByText(/The reply/);
    expect(progressPosts()).toHaveLength(0);
    await act(async () => { emit({ done: true }); finish(); });
    await waitFor(() => expect(progressPosts()).toHaveLength(1));
    expect(progressPosts()[0][1]).toEqual(["old story", "go", "The reply"]);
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
    server[ApiPaths.Api_Progress] = ["loaded story"];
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
    expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_GameState, expect.objectContaining({ day: "Tue", revision: 3 }));
    await screen.findByText("Old Mill · Night");
    expect((await screen.findByLabelText("Day")).value).toBe("Other"); // the editor stays open and shows the stored value
  });

  test("the world panel gets the load status and Retry refetches the game state", async () => {
    api.get.mockImplementation((url) => (url === ApiPaths.Api_GameState ? Promise.reject("down") : Promise.resolve(server[url])));
    render(<GameMaster />);
    await screen.findByText("Could not load the world");
    const before = getCalls(ApiPaths.Api_GameState);
    api.get.mockImplementation((url) => Promise.resolve(server[url]));
    await act(async () => { fireEvent.click(screen.getByText("Retry")); });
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

    test("asks first, then archives and clears the pointer in one request", async () => {
      const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
      api.post.mockResolvedValue({ gameState: gs({ timeOfDay: "Dusk", currentLocationId: "", presentCharacterIds: ["pp_mira0001"], revision: 4 }) });
      render(<GameMaster />);
      await screen.findByText("Old Mill · Dusk");
      await archive("Old Mill");
      expect(confirm).toHaveBeenCalledWith(expect.stringContaining("Old Mill"));
      const [url, body] = api.post.mock.calls.at(-1);
      expect(url).toBe(ApiPaths.Api_PlotPoints_Archive);
      expect(body.gameState).toMatchObject({ currentLocationId: "", presentCharacterIds: ["pp_mira0001"], revision: 3 });
      expect(body.plotPoints.find((p) => p.id === "pp_mill0001").archived).toBe(true);
      await screen.findByText("No location · Dusk");
    });

    test("a present character is removed from the present list the same way", async () => {
      jest.spyOn(window, "confirm").mockReturnValue(true);
      api.post.mockResolvedValue({ gameState: gs({ currentLocationId: "pp_mill0001", revision: 4 }) });
      render(<GameMaster />);
      await screen.findByText("Old Mill · Dusk");
      await archive("Mira");
      expect(api.post.mock.calls.at(-1)[1].gameState.presentCharacterIds).toEqual([]);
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
      server[ApiPaths.Api_PlotPoints] = [mill, mira, loc("pp_inn00001", "Old Inn")];
      render(<GameMaster />);
      await screen.findByText("Old Mill · Dusk");
      await archive("Old Inn");
      expect(confirm).not.toHaveBeenCalled();
      expect(api.post.mock.calls.at(-1)[0]).toBe(ApiPaths.Api_PlotPoints);
    });
  });
});
