import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import GameMaster from "./GameMaster";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";

jest.mock("./utils/api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), postStream: jest.fn() },
}));

const settings = { ollamaModel: "m", summaryModel: "m", systemInstructions: "", summaryInstructions: "", options: {} };

let server;
const resetServer = () => {
  server = {
    [ApiPaths.Api_Progress]: ["old story"],
    [ApiPaths.Api_GameState]: { dayAndDate: "Old day", timeOfDay: "Old time" },
    [ApiPaths.Api_PlotPoints]: [],
    [ApiPaths.Api_Quests]: [],
    [ApiPaths.Api_Summary]: [],
    [ApiPaths.Api_Settings]: settings,
    [ApiPaths.Api_Ollama_Models]: [],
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
  await screen.findByText("Old day");
  const paths = [
    ApiPaths.Api_GameState, ApiPaths.Api_PlotPoints, ApiPaths.Api_Quests,
    ApiPaths.Api_Summary, ApiPaths.Api_Settings, ApiPaths.Api_Progress,
  ];
  const before = paths.map(getCalls);

  server[ApiPaths.Api_Progress] = ["loaded story"];
  server[ApiPaths.Api_GameState] = { dayAndDate: "New day", timeOfDay: "New time" };
  await loadGame();

  await screen.findByText(/loaded story/);
  await screen.findByText("New day");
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
  await screen.findByText("Old day");

  fireEvent.change(screen.getByPlaceholderText(/Describe your action/), { target: { value: "go" } });
  fireEvent.keyDown(screen.getByPlaceholderText(/Describe your action/), { key: "Enter" });
  await waitFor(() => expect(api.postStream).toHaveBeenCalled());
  act(() => emit("partial"));
  await screen.findByText(/partial/);

  server[ApiPaths.Api_Progress] = ["loaded story"];
  await loadGame();
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Stop, {}));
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
  await screen.findByText("Old day");

  fireEvent.click(screen.getByTitle("Summarize"));
  fireEvent.click(screen.getByText("Generate"));
  fireEvent.click(screen.getByTitle("Close"));
  await loadGame();
  await act(async () => {});
  await act(async () => { resolveSummary("stale chapter"); });

  fireEvent.click(screen.getByTitle("Summarize"));
  expect(screen.getByPlaceholderText("Current Chapter Summary").value).toBe("");
});
