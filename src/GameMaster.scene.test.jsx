import { render, screen, within } from "@testing-library/react";
import GameMaster from "./GameMaster";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import { blankPlotPoint } from "./utils/plotPoints";

// V2-S12 review S7/N7/N9 and breaks 15 and 21: the scene header above the story shows the stored place, the time and the active quest.
jest.mock("./utils/api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), postRaw: jest.fn(), postStream: jest.fn() },
}));

const T0 = "2026-12-16T10:00:00.000Z";
const quest = (o) => ({ rev: 1, locked: false, source: "user", sample: false, description: "", objectives: [], ...o });
const mill = { ...blankPlotPoint("location"), id: "pp_mill0001", name: "Old Mill" };
let server;

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  server = {
    [ApiPaths.Api_Progress]: { schemaVersion: 2, turns: [{ id: "t_old00001", role: "user", text: "hello", createdAt: T0, updatedAt: T0 }] },
    [ApiPaths.Api_GameState]: { schemaVersion: 2, timeOfDay: "Dusk", day: "Monday", year: "", currentLocationId: "pp_mill0001", presentCharacterIds: [], revision: 1 },
    [ApiPaths.Api_PlotPoints]: [mill],
    [ApiPaths.Api_Quests]: [
      quest({ id: "q_done0001", name: "Old job", state: "Completed" }),
      quest({ id: "q_samp0001", name: "Sample quest", state: "Active", sample: true }),
      quest({ id: "q_live0001", name: "Find the brother", state: "Active" }),
    ],
    [ApiPaths.Api_Summary]: [],
    [ApiPaths.Api_Changes]: [],
    [ApiPaths.Api_Proposals]: [],
    [ApiPaths.Api_Settings]: { ollamaModel: "m", summaryModel: "m", systemInstructions: "", summaryInstructions: "", options: {} },
    [ApiPaths.Api_Ollama_Models]: [],
    [ApiPaths.Api_Ollama_Health]: { reachable: true, url: "http://localhost:11434" },
    [ApiPaths.Api_SavedGames]: [],
  };
  api.get.mockReset().mockImplementation((url) => Promise.resolve(server[url]));
  api.post.mockReset().mockResolvedValue(undefined);
});

test("the scene header shows the place, the time and day, and the active quest (not a completed or sample one)", async () => {
  render(<GameMaster />);
  const scene = await screen.findByRole("banner", { name: "Scene" });
  expect(await within(scene).findByRole("heading", { level: 2, name: "Old Mill" })).toBeTruthy();
  expect(within(scene).getByText("Dusk · Monday")).toBeTruthy();
  expect(within(scene).getByText("Quest: Find the brother")).toBeTruthy();
});

test("a game state that cannot be loaded shows an error in the scene header, not 'No location yet'", async () => {
  api.get.mockImplementation((url) => (url === ApiPaths.Api_GameState ? Promise.reject(new Error("down")) : Promise.resolve(server[url])));
  render(<GameMaster />);
  const scene = await screen.findByLabelText("Scene");
  expect(await within(scene).findByText("Could not load the scene")).toBeTruthy();
  expect(within(scene).queryByText("No location yet")).toBeNull();
});
