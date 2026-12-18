import { sceneProps } from "./scene";
import { blankPlotPoints } from "../components/testData";

const { mill } = blankPlotPoints;
const quest = (o) => ({ id: "q_1", name: "Q", state: "Active", sample: false, ...o });
const base = { gameState: { currentLocationId: mill.id, timeOfDay: "Dusk", day: "Monday" }, plotPoints: [mill], quests: [] };

test("the scene is the location name, the time and day joined, and the first active quest that is not a sample", () => {
  const props = sceneProps({ ...base, status: "ready", quests: [quest({ id: "a", name: "Done", state: "Completed" }), quest({ id: "b", name: "Sample", sample: true }), quest({ id: "c", name: "Find it" })] });
  expect(props).toEqual({ location: "Old Mill", time: "Dusk · Monday", quest: "Find it", state: "filled" });
});

test("loading and error pass through, so a failed load is never shown as 'No location yet'", () => {
  expect(sceneProps({ ...base, status: "loading" }).state).toBe("loading");
  expect(sceneProps({ ...base, status: "error" }).state).toBe("error");
});

test("no location and no time give an undefined place and an empty time", () => {
  const props = sceneProps({ ...base, gameState: { currentLocationId: "", timeOfDay: "", day: "" }, status: "ready" });
  expect(props.location).toBeUndefined();
  expect(props.time).toBe("");
});
