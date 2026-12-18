import { render, screen, fireEvent } from "@testing-library/react";
import SettingsModal from "./SettingsModal";
import { buildRules } from "../utils/rules";

const base = { ollamaModel: "m", summaryModel: "m", systemInstructions: "Be brief.\nAlways write in third person.", summaryInstructions: "x", options: { num_predict: 512 } };
const open = (settings = base) => {
  const saveSettings = jest.fn();
  render(<SettingsModal settings={settings} saveSettings={saveSettings} ollamaModels={[{ model: "m" }]} closeModal={() => {}} />);
  return saveSettings;
};
const preview = () => screen.getByLabelText("Rules text sent to the model").value;

test("the options sit above the Amendments text area, which holds the stored text unchanged", () => {
  open();
  const reply = screen.getByLabelText("Genre");
  expect(screen.queryByLabelText("Reply length")).toBeNull();
  const amend = screen.getByLabelText("Amendments (added after the options)");
  expect(reply.compareDocumentPosition(amend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByLabelText("Genre").compareDocumentPosition(amend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByLabelText("Player perspective").compareDocumentPosition(amend) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(amend.value).toBe(base.systemInstructions);
  expect(screen.getByText(/repeats or contradicts an option/)).toBeTruthy();
  expect(screen.getByText(/recomputes the whole prompt/)).toBeTruthy();
});

test("the live preview follows the unsaved fields and equals buildRules", () => {
  open();
  expect(preview()).toBe(base.systemInstructions);
  fireEvent.change(screen.getByLabelText("Genre"), { target: { value: " Noir " } });
  fireEvent.change(screen.getByLabelText("Player perspective"), { target: { value: "second" } });
  fireEvent.change(screen.getByLabelText("Amendments (added after the options)"), { target: { value: "Mine." } });
  expect(preview()).toBe(buildRules({ genre: "Noir", perspective: "second", systemInstructions: "Mine." }).text);
  expect(screen.getByLabelText("Rules text sent to the model").readOnly).toBe(true);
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

test("Save sends the options and the amendments text unchanged", () => {
  const saveSettings = open();
  fireEvent.change(screen.getByLabelText("Genre"), { target: { value: " Noir " } });
  fireEvent.change(screen.getByLabelText("Player perspective"), { target: { value: "first" } });
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ genre: "Noir", perspective: "first", systemInstructions: base.systemInstructions }));
});
