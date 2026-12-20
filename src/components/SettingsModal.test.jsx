import { render, screen, fireEvent, within } from "@testing-library/react";
import SettingsModal from "./SettingsModal";

test("saving keeps settings the form does not show (recentShare, summaryShare and an unknown key)", () => {
  const saveSettings = jest.fn();
  const settings = { ollamaModel: "m", summaryModel: "m", systemInstructions: "s", summaryInstructions: "x", options: {}, recentShare: 0.6, summaryShare: 0.2, futureKey: "kept" };
  render(<SettingsModal settings={settings} saveSettings={saveSettings} ollamaModels={[{ model: "m" }]} closeModal={() => {}} />);
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ recentShare: 0.6, summaryShare: 0.2, futureKey: "kept", ollamaModel: "m" }));
});

test("the summary model can be blank (the story model) and stays blank on Save", () => {
  const saveSettings = jest.fn();
  const settings = { ollamaModel: "m", summaryModel: "", systemInstructions: "s", summaryInstructions: "x", options: {} };
  render(<SettingsModal settings={settings} saveSettings={saveSettings} ollamaModels={[{ model: "m" }, { model: "w" }]} closeModal={() => {}} />);
  const select = screen.getByLabelText("Summary model");
  expect(select.value).toBe("");
  expect(select.closest("fieldset").querySelector("legend").textContent).toBe("Summary"); // V2_UI §8: the summary model sits in the Summary section
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings.mock.calls[0][0].summaryModel).toBe("");
  fireEvent.change(select, { target: { value: "w" } });
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings.mock.calls[1][0].summaryModel).toBe("w");
});

test("an invalid field is marked aria-invalid and tied to its message", () => {
  const settings = { ollamaModel: "m", summaryModel: "m", systemInstructions: "s", summaryInstructions: "x", options: {}, contextBudgetWords: 3000 };
  render(<SettingsModal settings={settings} saveSettings={jest.fn()} ollamaModels={[{ model: "m" }]} closeModal={() => {}} />);
  const input = screen.getByLabelText(/Context budget/);
  expect(input.getAttribute("aria-invalid")).toBeNull();
  fireEvent.change(input, { target: { value: "abc" } });
  expect(input.getAttribute("aria-invalid")).toBe("true");
  const message = input.getAttribute("aria-describedby").split(" ").map((id) => document.getElementById(id)).find((el) => el.getAttribute("role") === "alert"); // the hint is described too
  expect(message).toBeTruthy();
  expect(message.textContent.length).toBeGreaterThan(0);
});

describe("story, context and world fields (V2-S8)", () => {
  const base = { ollamaModel: "m", summaryModel: "m", systemInstructions: "s", summaryInstructions: "x", options: { num_ctx: 8192 }, contextBudgetWords: 3000 };
  const models = [{ model: "m" }, { model: "w" }];
  const open = (settings = base) => {
    const saveSettings = jest.fn();
    render(<SettingsModal settings={settings} saveSettings={saveSettings} ollamaModels={models} closeModal={() => {}} />);
    return saveSettings;
  };

  test("it shows the stored values and saves every changed field", () => {
    const saveSettings = open();
    expect(screen.getByLabelText(/Context budget/).value).toBe("3000");
    fireEvent.change(screen.getByLabelText(/Context budget/), { target: { value: "4000" } });
    fireEvent.change(screen.getByLabelText(/Recent turns kept/), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText(/Turns scanned/), { target: { value: "2" } });
    fireEvent.change(screen.getByLabelText(/World updates/), { target: { value: "review" } });
    fireEvent.change(screen.getByLabelText(/World model/), { target: { value: "w" } });
    fireEvent.click(screen.getByText("Save"));
    expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({
      contextBudgetWords: 4000, minRecentTurns: 5, mentionTurns: 2, worldUpdates: "review", worldModel: "w",
    }));
  });

  test("a blank budget removes the stored value (the default applies)", () => {
    const saveSettings = open();
    fireEvent.change(screen.getByLabelText(/Context budget/), { target: { value: "" } });
    fireEvent.click(screen.getByText("Save"));
    expect(saveSettings.mock.calls[0][0]).not.toHaveProperty("contextBudgetWords");
  });

  test("the cut order is edited as three picks; choosing a layer already used swaps the two", () => {
    const saveSettings = open();
    fireEvent.change(screen.getByLabelText("Cut first"), { target: { value: "mentions" } });
    fireEvent.click(screen.getByText("Save"));
    expect(saveSettings.mock.calls[0][0].cutOrder).toEqual(["mentions", "summary", "memory"]);
  });

  test("an invalid value shows its message and disables Save", () => {
    const saveSettings = open();
    fireEvent.change(screen.getByLabelText(/Recent turns kept/), { target: { value: "0" } });
    expect(screen.getByRole("alert").textContent).toMatch(/whole number from 1 to 20/);
    expect(screen.getByText("Save").disabled).toBe(true);
    fireEvent.click(screen.getByText("Save"));
    expect(saveSettings).not.toHaveBeenCalled();
  });

  test("the warning shows when the world model differs from the story model, not when blank or the same", () => {
    open();
    expect(screen.queryByText(/world model differs/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/World model/), { target: { value: "w" } });
    expect(screen.getByText(/world model differs from the story model/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/World model/), { target: { value: "m" } });
    expect(screen.queryByText(/world model differs/i)).toBeNull();
    fireEvent.change(screen.getByLabelText(/World model/), { target: { value: "w" } });
    fireEvent.change(screen.getByLabelText(/World model/), { target: { value: "" } });
    expect(screen.queryByText(/world model differs/i)).toBeNull();
  });

  test("the warning follows the story model chosen in the same form", () => {
    open({ ...base, worldModel: "w" });
    expect(screen.getByText(/world model differs/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "w" } });
    expect(screen.queryByText(/world model differs/i)).toBeNull();
  });
});

test("the Summary section has recentShare and summaryShare, saves them as numbers, and refuses a bad one", () => {
  const saveSettings = jest.fn();
  const settings = { ollamaModel: "m", summaryModel: "m", systemInstructions: "s", summaryInstructions: "x", options: {} };
  render(<SettingsModal settings={settings} saveSettings={saveSettings} ollamaModels={[{ model: "m" }]} closeModal={() => {}} />);
  const recent = screen.getByLabelText(/recentShare/);
  const merge = screen.getByLabelText(/summaryShare/);
  expect(recent.value).toBe("0.6");
  expect(merge.value).toBe("0.2");
  fireEvent.change(recent, { target: { value: "0.5" } });
  fireEvent.change(merge, { target: { value: "0.3" } });
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings.mock.calls[0][0]).toMatchObject({ recentShare: 0.5, summaryShare: 0.3 });
  fireEvent.change(recent, { target: { value: "0.95" } });
  expect(recent.getAttribute("aria-invalid")).toBe("true");
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings).toHaveBeenCalledTimes(1);
});

describe("closing", () => {
  const settings = { ollamaModel: "m", summaryModel: "m", systemInstructions: "s", summaryInstructions: "x", options: {} };
  const open = () => {
    const closeModal = jest.fn();
    render(<SettingsModal settings={settings} saveSettings={jest.fn()} ollamaModels={[{ model: "m" }]} closeModal={closeModal} />);
    return closeModal;
  };

  test("Escape closes the modal", () => {
    const closeModal = open();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(closeModal).toHaveBeenCalledTimes(1);
  });

  test("the close button closes the modal", () => {
    const closeModal = open();
    fireEvent.click(screen.getByTitle("Close"));
    expect(closeModal).toHaveBeenCalledTimes(1);
  });
});

// V2-S17: one look. There is no Appearance section and no Theme select, and an old settings object that holds theme saves without it.
test("Settings has no Appearance section and no Theme select, and Save drops an old theme", () => {
  const saveSettings = jest.fn();
  render(<SettingsModal settings={{ ollamaModel: "m", summaryModel: "m", options: {}, theme: "hud" }} saveSettings={saveSettings} ollamaModels={[{ model: "m" }]} closeModal={() => {}} />);
  expect(screen.queryByText("Appearance")).toBeNull();
  expect(screen.queryByText(/Theme/)).toBeNull();
  expect(screen.queryByRole("option", { name: /Tavern|HUD|Storybook|Terminal/ })).toBeNull();
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings.mock.calls[0][0]).not.toHaveProperty("theme");
});

// V2-S17 review S7: every field is the shared labelled field in the field grid, in the sections of the mockup; Cancel and Save are in the footer.
test("Settings: every control has a visible label in a grid fieldset, House rules included, and Cancel closes", () => {
  const closeModal = jest.fn();
  const settings = { ollamaModel: "m", summaryModel: "", options: { temperature: 1, top_p: 1, top_k: 1, num_predict: 1, repeat_penalty: 1, repeat_last_n: 1, num_ctx: 1 } };
  render(<SettingsModal settings={settings} saveSettings={() => {}} ollamaModels={[{ model: "m" }]} closeModal={closeModal} />);
  for (const name of ["Model", "Persona", "Genre", "House rules", "Rules text sent to the model", "Context budget (words)", "Cut first", "World model", "Summary model", "recentShare", "temperature", "num_ctx"]) {
    const control = screen.getByLabelText(name);
    expect(control.closest("fieldset.settings-grid")).toBeTruthy();
    expect(control.closest(".ui-field")).toBeTruthy();
  }
  expect(screen.getByLabelText("House rules").closest(".ui-field").className).toContain("settings-grid__wide");
  expect(document.querySelector(".settings-ollama")).toBeNull();
  const foot = document.querySelector(".ui-modal__foot");
  expect(within(foot).getByText("Save")).toBeTruthy();
  fireEvent.click(within(foot).getByText("Cancel"));
  expect(closeModal).toHaveBeenCalled();
});
