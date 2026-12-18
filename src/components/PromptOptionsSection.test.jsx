import { render, screen, fireEvent } from "@testing-library/react";
import SettingsModal from "./SettingsModal";
import { buildRules } from "../utils/rules";
import { COMMON_RULES, PersonaRules } from "../utils/instructions.mjs";

const base = { ollamaModel: "m", summaryModel: "m", options: { num_predict: 512 } };
const open = (settings = base) => {
  const saveSettings = jest.fn();
  render(<SettingsModal settings={settings} saveSettings={saveSettings} ollamaModels={[{ model: "m" }]} closeModal={() => {}} />);
  return saveSettings;
};
const preview = () => screen.getByLabelText("Rules text sent to the model").value;

test("the Story section has Persona, Genre, Player perspective and House rules, and no Amendments or Summary instructions", () => {
  open();
  for (const label of ["Persona", "Genre", "Player perspective", "House rules", "Rules text sent to the model"]) expect(screen.getByLabelText(label)).toBeTruthy();
  expect(screen.queryByLabelText(/Amendments/)).toBeNull();
  expect(screen.queryByLabelText("Summary instructions")).toBeNull();
  expect(screen.queryByLabelText("Reply length")).toBeNull();
  expect(screen.getByLabelText("Persona").value).toBe("game_master");
  expect(screen.getByText(/recomputes the whole prompt/)).toBeTruthy();
  expect(screen.getByText(/0 of 1000 characters/)).toBeTruthy();
});

test("the live preview follows the unsaved fields and equals buildRules", () => {
  open();
  expect(preview()).toBe([COMMON_RULES, PersonaRules.game_master].join("\n\n"));
  fireEvent.change(screen.getByLabelText("Persona"), { target: { value: "storyteller" } });
  fireEvent.change(screen.getByLabelText("Genre"), { target: { value: " Noir " } });
  fireEvent.change(screen.getByLabelText("Player perspective"), { target: { value: "second" } });
  fireEvent.change(screen.getByLabelText("House rules"), { target: { value: "Mine.\nTwo." } });
  expect(preview()).toBe(buildRules({ persona: "storyteller", genre: "Noir", perspective: "second", houseRules: "Mine.\nTwo." }).text);
  expect(screen.getByLabelText("Rules text sent to the model").readOnly).toBe(true);
  expect(screen.getByText(/Parts in order: Common, Persona, Genre, Point of view, House rules/)).toBeTruthy();
  expect(screen.getByText(/10 of 1000 characters/)).toBeTruthy();
});

test("Settings keeps the stored reply length when saving", () => {
  const saveSettings = open({ ...base, replyLength: "very_long" });
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings.mock.calls[0][0].replyLength).toBe("very_long");
});

test("a bad genre shows a message and disables Save; a blank genre removes the stored one", () => {
  const saveSettings = open({ ...base, genre: "Noir" });
  const genre = screen.getByLabelText("Genre");
  fireEvent.change(genre, { target: { value: "a\u200bb" } });
  expect(genre.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByText("Save").disabled).toBe(true);
  fireEvent.change(genre, { target: { value: "x".repeat(101) } });
  expect(screen.getByText("Save").disabled).toBe(true);
  fireEvent.change(genre, { target: { value: "  " } });
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings.mock.calls[0][0]).not.toHaveProperty("genre");
});

test("bad house rules show a message and disable Save; blank house rules remove the stored text", () => {
  const saveSettings = open({ ...base, houseRules: "Old." });
  const box = screen.getByLabelText("House rules");
  expect(box.value).toBe("Old.");
  for (const bad of ["a\tb", "a\u200bb", "a\u2028b", "a\u202eb", "x".repeat(1001)]) {
    fireEvent.change(box, { target: { value: bad } });
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Save").disabled).toBe(true);
  }
  fireEvent.change(box, { target: { value: "x".repeat(1000) } });
  expect(screen.getByText("Save").disabled).toBe(false);
  fireEvent.change(box, { target: { value: " \n " } });
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings.mock.calls[0][0]).not.toHaveProperty("houseRules");
});

test("Save sends persona, genre, perspective and house rules, and drops the two removed fields of an old file", () => {
  const saveSettings = open({ ...base, systemInstructions: "OLD", summaryInstructions: "OLD2" });
  fireEvent.change(screen.getByLabelText("Persona"), { target: { value: "storyteller" } });
  fireEvent.change(screen.getByLabelText("Genre"), { target: { value: " Noir " } });
  fireEvent.change(screen.getByLabelText("Player perspective"), { target: { value: "first" } });
  fireEvent.change(screen.getByLabelText("House rules"), { target: { value: " Be kind. " } });
  fireEvent.click(screen.getByText("Save"));
  const saved = saveSettings.mock.calls[0][0];
  expect(saved).toMatchObject({ persona: "storyteller", genre: "Noir", perspective: "first", houseRules: "Be kind." });
  expect(saved).not.toHaveProperty("systemInstructions");
  expect(saved).not.toHaveProperty("summaryInstructions");
});
