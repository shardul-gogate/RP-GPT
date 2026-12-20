import { render, screen, fireEvent } from "@testing-library/react";
import { WorldPanel, LocationChip } from "./WorldPanel";
import { blankPlotPoints } from "./testData";

const { mill, people } = blankPlotPoints;
const state = { schemaVersion: 2, timeOfDay: "Dusk", day: "Mon", year: "9", currentLocationId: "pp_mill0001", presentCharacterIds: ["pp_pers0000", "pp_pers0001"], revision: 1 };
const quest = (id, extra = {}) => ({ id, rev: 1, name: id, description: "", state: "Active", objectives: [], locked: false, source: "user", ...extra });

test("the chip shows the location name and the time, and opens the editor on click", () => {
  const onClick = jest.fn();
  render(<LocationChip gameState={state} plotPoints={[mill]} onClick={onClick} />);
  fireEvent.click(screen.getByText("Old Mill · Dusk"));
  expect(onClick).toHaveBeenCalled();
});

test("the chip says so when there is no location or time", () => {
  render(<LocationChip gameState={{ ...state, currentLocationId: "", timeOfDay: "" }} plotPoints={[mill]} onClick={() => {}} />);
  expect(screen.getByText("No location · No time")).toBeTruthy();
});

test("the panel shows time, day, year, location, present characters and active quests only", () => {
  const quests = [quest("Active1"), quest("Done1", { state: "Completed" }), quest("Failed1", { state: "Failed" }), quest("Idle1", { state: "Inactive" }), quest("Sample1", { sample: true })];
  render(<WorldPanel gameState={state} plotPoints={[mill, ...people]} quests={quests} onEdit={() => {}} />);
  for (const text of ["Time: Dusk", "Day: Mon", "Year: 9", "Location: Old Mill", "Present: Person0, Person1", "Active quests: Active1"]) expect(screen.getByText(text)).toBeTruthy();
});

test("at most 6 present characters and 5 active quests are listed", () => {
  const ids = people.map((p) => p.id);
  const quests = Array.from({ length: 7 }, (_, i) => quest(`Quest${i}`));
  render(<WorldPanel gameState={{ ...state, presentCharacterIds: ids }} plotPoints={people} quests={quests} onEdit={() => {}} />);
  expect(screen.getByText("Present: Person0, Person1, Person2, Person3, Person4, Person5")).toBeTruthy();
  expect(screen.getByText("Active quests: Quest0, Quest1, Quest2, Quest3, Quest4")).toBeTruthy();
});

test("empty values read as none, Edit opens the editor and the panel collapses", () => {
  const onEdit = jest.fn();
  render(<WorldPanel gameState={{ ...state, currentLocationId: "", presentCharacterIds: [], timeOfDay: "" }} plotPoints={[]} quests={[]} onEdit={onEdit} />);
  for (const text of ["Time: -", "Location: No location yet", "Present: Nobody", "Active quests: None"]) expect(screen.getByText(text)).toBeTruthy();
  fireEvent.click(screen.getByText("Edit"));
  expect(onEdit).toHaveBeenCalled();
  fireEvent.click(screen.getByText("Hide world"));
  expect(screen.queryByText("Location: No location yet")).toBeNull();
  fireEvent.click(screen.getByText("Show world"));
  expect(screen.getByText("Location: No location yet")).toBeTruthy();
});

test("while loading the panel says so, and when the load failed it says so and Retry calls onRetry", () => {
  const onRetry = jest.fn();
  const { rerender } = render(<WorldPanel gameState={state} status="loading" plotPoints={[]} quests={[]} onEdit={() => {}} />);
  expect(screen.getByText("Loading the world…")).toBeTruthy();
  expect(screen.queryByText(/^Location:/)).toBeNull();
  rerender(<WorldPanel gameState={state} status="error" onRetry={onRetry} plotPoints={[]} quests={[]} onEdit={() => {}} />);
  expect(screen.getByText("Could not load the world")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(onRetry).toHaveBeenCalled();
});

test("a failed refresh keeps the panel and adds a small error line", () => {
  const state = { schemaVersion: 2, timeOfDay: "Dusk", day: "Mon", year: "", currentLocationId: "", presentCharacterIds: [], revision: 1 }
  render(<WorldPanel gameState={state} status="ready" refreshFailed plotPoints={[]} quests={[]} onEdit={() => {}} />)
  expect(screen.getByText("Time: Dusk")).toBeTruthy()
  expect(screen.getByText("Could not refresh the world")).toBeTruthy()
})
