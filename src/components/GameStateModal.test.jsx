import { render, screen, fireEvent, act } from "@testing-library/react";
import GameStateModal from "./GameStateModal";
import { blankPlotPoints } from "./testData";

const { mill, tavern, oldInn, people } = blankPlotPoints;
const state = { schemaVersion: 2, timeOfDay: "Dusk", day: "Mon", year: "9", currentLocationId: "pp_mill0001", presentCharacterIds: ["pp_pers0000"], revision: 3 };
let saveGameState, closeModal;
beforeEach(() => {
  saveGameState = jest.fn().mockResolvedValue(true);
  closeModal = jest.fn();
});
const open = (gameState = state, plotPoints = [mill, tavern, { ...oldInn, archived: true }, ...people]) =>
  render(<GameStateModal {...{ closeModal, gameState, plotPoints, saveGameState }} />);

test("shows the stored values, and archived locations and characters are not offered", () => {
  open(state, [mill, { ...oldInn, archived: true }, ...people, { ...people[0], id: "pp_gone0001", name: "Gone", archived: true }]);
  expect(screen.getByLabelText("Time of day").value).toBe("Dusk");
  expect(screen.getByLabelText("Day").value).toBe("Mon");
  expect(screen.getByLabelText("Year").value).toBe("9");
  expect(screen.getByLabelText("Location").value).toBe("pp_mill0001");
  expect(screen.queryByText("Old Inn")).toBeNull();
  expect(screen.queryByLabelText("Gone")).toBeNull();
  expect(screen.getByLabelText("Person0").checked).toBe(true);
});

test("Save sends every field, closes on success", async () => {
  open();
  fireEvent.change(screen.getByLabelText("Time of day"), { target: { value: "Dawn" } });
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: "Tue" } });
  fireEvent.change(screen.getByLabelText("Year"), { target: { value: "10" } });
  fireEvent.change(screen.getByLabelText("Location"), { target: { value: "pp_tave0001" } });
  fireEvent.click(screen.getByLabelText("Person1"));
  await act(async () => { fireEvent.click(screen.getByText("Save")); });
  expect(saveGameState).toHaveBeenCalledWith({ timeOfDay: "Dawn", day: "Tue", year: "10", currentLocationId: "pp_tave0001", presentCharacterIds: ["pp_pers0000", "pp_pers0001"] });
  expect(closeModal).toHaveBeenCalled();
});

test("a failed save keeps the modal open", async () => {
  saveGameState.mockResolvedValue(false);
  open();
  await act(async () => { fireEvent.click(screen.getByText("Save")); });
  expect(closeModal).not.toHaveBeenCalled();
});

test("the location can be cleared", async () => {
  open();
  fireEvent.change(screen.getByLabelText("Location"), { target: { value: "" } });
  await act(async () => { fireEvent.click(screen.getByText("Save")); });
  expect(saveGameState.mock.calls[0][0].currentLocationId).toBe("");
});

test("at most 6 characters can be present: the others are disabled", () => {
  const ids = people.slice(0, 6).map((p) => p.id);
  open({ ...state, presentCharacterIds: ids });
  expect(screen.getByText("Present characters (6 of 6)")).toBeTruthy();
  expect(screen.getByLabelText("Person6").disabled).toBe(true);
  expect(screen.getByLabelText("Person0").disabled).toBe(false);
});

test("empty states say what to add", () => {
  open(state, []);
  expect(screen.getByText("No locations yet. Add one in Plot Points.")).toBeTruthy();
  expect(screen.getByText("No characters yet. Add one in Plot Points.")).toBeTruthy();
});

test("a new revision (after a refetch on 409) resets the form to the stored values", () => {
  const { rerender } = open();
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: "my edit" } });
  rerender(<GameStateModal {...{ closeModal, plotPoints: [mill, ...people], saveGameState }} gameState={{ ...state, day: "Their day", revision: 4 }} />);
  expect(screen.getByLabelText("Day").value).toBe("Their day");
});
