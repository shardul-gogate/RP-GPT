// Plot points for the world tests (V2-S4). Not a test file itself.
import { blankPlotPoint } from "../utils/plotPoints";

const loc = (id, name) => ({ ...blankPlotPoint("location"), id, name });
export const blankPlotPoints = {
  mill: loc("pp_mill0001", "Old Mill"),
  tavern: loc("pp_tave0001", "Tavern"),
  oldInn: loc("pp_inn00001", "Old Inn"),
  people: Array.from({ length: 7 }, (_, i) => ({ ...blankPlotPoint("character"), id: `pp_pers000${i}`, name: `Person${i}` })),
};
