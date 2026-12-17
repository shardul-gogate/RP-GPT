import { render, screen, fireEvent } from "@testing-library/react";
import SettingsModal from "./SettingsModal";

test("saving keeps settings the form does not show, such as replyLength", () => {
  const saveSettings = jest.fn();
  const settings = { ollamaModel: "m", summaryModel: "m", systemInstructions: "s", summaryInstructions: "x", options: {}, replyLength: "short" };
  render(<SettingsModal settings={settings} saveSettings={saveSettings} ollamaModels={[{ model: "m" }]} closeModal={() => {}} />);
  fireEvent.click(screen.getByText("Save"));
  expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ replyLength: "short", ollamaModel: "m" }));
});
