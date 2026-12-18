import { render, screen, waitFor, act, fireEvent } from "@testing-library/react";
import GameMaster from "./GameMaster";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import { applyTheme, resolveTheme, setSavedTheme } from "./utils/theme";

// V2-S13: the theme is applied from settings, the picker previews it and Save keeps it.
jest.mock("./utils/api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), postRaw: jest.fn(), postStream: jest.fn() },
}));

const base = { ollamaModel: "m", summaryModel: "m", systemInstructions: "", summaryInstructions: "", options: {} };
const gs = { schemaVersion: 2, timeOfDay: "", day: "", year: "", currentLocationId: "", presentCharacterIds: [], revision: 1 };
let server;
const root = () => document.documentElement;

beforeEach(() => {
  window.HTMLElement.prototype.scrollIntoView = jest.fn();
  server = {
    [ApiPaths.Api_Progress]: { schemaVersion: 2, turns: [] }, [ApiPaths.Api_GameState]: gs, [ApiPaths.Api_PlotPoints]: [], [ApiPaths.Api_Quests]: [],
    [ApiPaths.Api_Summary]: [], [ApiPaths.Api_Changes]: [], [ApiPaths.Api_Proposals]: [], [ApiPaths.Api_Settings]: base,
    [ApiPaths.Api_Ollama_Models]: [{ model: "m" }], [ApiPaths.Api_Ollama_Health]: { reachable: true, url: "x" }, [ApiPaths.Api_SavedGames]: [],
  };
  api.get.mockReset().mockImplementation((url) => Promise.resolve(server[url]));
  api.post.mockReset().mockResolvedValue(undefined);
  api.postStream.mockReset();
  root().removeAttribute("data-theme");
  setSavedTheme(undefined);
});

const openSettings = async () => {
  fireEvent.click(await screen.findByTitle("Settings"));
  return screen.findByLabelText("Theme:", { exact: false });
};
const loaded = async () => { render(<GameMaster />); await screen.findByTitle("Settings"); await act(async () => {}); };

test("with no theme in settings the page is Storybook: no data-theme attribute, and the picker shows Storybook", async () => {
  await loaded();
  expect(root().hasAttribute("data-theme")).toBe(false);
  const picker = await openSettings();
  expect(picker.value).toBe("storybook");
  expect([...picker.options].map((o) => o.value)).toEqual(["tavern", "hud", "storybook", "terminal"]);
});

test("a saved theme is applied when the app loads", async () => {
  server[ApiPaths.Api_Settings] = { ...base, theme: "terminal" };
  await loaded();
  await waitFor(() => expect(root().getAttribute("data-theme")).toBe("terminal"));
});

test("an invalid saved theme (a hand-edited file) falls back to Storybook", async () => {
  server[ApiPaths.Api_Settings] = { ...base, theme: "classic" };
  await loaded();
  expect(root().hasAttribute("data-theme")).toBe(false);
  expect((await openSettings()).value).toBe("storybook");
});

test("choosing a theme applies it at once, with no reload and nothing saved", async () => {
  await loaded();
  const picker = await openSettings();
  fireEvent.change(picker, { target: { value: "hud" } });
  expect(root().getAttribute("data-theme")).toBe("hud");
  expect(api.post).not.toHaveBeenCalledWith(ApiPaths.Api_Settings, expect.anything());
});

test("Save keeps the chosen theme in settings and on the page", async () => {
  await loaded();
  fireEvent.change(await openSettings(), { target: { value: "tavern" } });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, expect.objectContaining({ theme: "tavern" })));
  expect(screen.queryByRole("dialog", { name: "Settings" })).toBeNull();
  expect(root().getAttribute("data-theme")).toBe("tavern");
});

test("Save with the Storybook choice writes theme storybook and removes the attribute", async () => {
  server[ApiPaths.Api_Settings] = { ...base, theme: "hud" };
  await loaded();
  await waitFor(() => expect(root().getAttribute("data-theme")).toBe("hud"));
  fireEvent.change(await openSettings(), { target: { value: "storybook" } });
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, expect.objectContaining({ theme: "storybook" })));
  expect(root().hasAttribute("data-theme")).toBe(false);
});

test("Close without Save puts the saved theme back", async () => {
  server[ApiPaths.Api_Settings] = { ...base, theme: "terminal" };
  await loaded();
  await waitFor(() => expect(root().getAttribute("data-theme")).toBe("terminal"));
  fireEvent.change(await openSettings(), { target: { value: "hud" } });
  expect(root().getAttribute("data-theme")).toBe("hud");
  fireEvent.click(screen.getByLabelText("Close"));
  expect(root().getAttribute("data-theme")).toBe("terminal");
});

test("Escape without Save also puts the saved theme back (no saved theme: Storybook)", async () => {
  await loaded();
  fireEvent.change(await openSettings(), { target: { value: "hud" } });
  fireEvent.keyDown(screen.getByRole("dialog", { name: "Settings" }), { key: "Escape" });
  expect(root().hasAttribute("data-theme")).toBe(false);
});

test("an untouched Save adds no theme to settings", async () => {
  await loaded();
  await openSettings();
  fireEvent.click(screen.getByText("Save"));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Settings, expect.anything()));
  expect(api.post.mock.calls.find(([u]) => u === ApiPaths.Api_Settings)[1]).not.toHaveProperty("theme");
});

test("resolveTheme and applyTheme: only the four ids count, anything else is Storybook", () => {
  for (const bad of [undefined, null, "", "classic", "HUD", "__proto__", 3, ["hud"], { a: 1 }]) expect(resolveTheme(bad)).toBe("storybook");
  for (const ok of ["tavern", "hud", "storybook", "terminal"]) expect(resolveTheme(ok)).toBe(ok);
  applyTheme("hud");
  expect(root().getAttribute("data-theme")).toBe("hud");
  applyTheme("<script>");
  expect(root().hasAttribute("data-theme")).toBe(false);
});

test("Load Game keeps the page theme (review r1 S1): the server keeps the player's theme, the client changes and re-saves nothing", async () => {
  server[ApiPaths.Api_Settings] = { ...base, theme: "terminal" };
  server[ApiPaths.Api_SavedGames] = [{ name: "save1", modified: "2024-01-01T00:00:00.000Z" }];
  await loaded();
  await waitFor(() => expect(root().getAttribute("data-theme")).toBe("terminal"));
  fireEvent.click(screen.getByTitle("Load"));
  const loadButton = await screen.findByLabelText("Load save1");
  await act(async () => { fireEvent.click(loadButton); });
  await waitFor(() => expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_LoadGame, { gameName: "save1" }));
  await act(async () => {});
  expect(root().getAttribute("data-theme")).toBe("terminal");
  expect(api.post.mock.calls.some(([u]) => u === ApiPaths.Api_Settings)).toBe(false);
});
