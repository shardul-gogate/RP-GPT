import { render, screen, fireEvent } from "@testing-library/react";
import PlotPointsModal from "./PlotPointsModal";
import QuestsModal from "./QuestsModal";

const plotPoints = [
  { id: "pa", description: "first", triggers: ["a"] },
  { id: "pb", description: "second", triggers: ["b"] },
];
const quests = [
  { id: "qa", name: "Quest A", description: "da", status: "Active", objectives: [] },
  { id: "qb", name: "Quest B", description: "db", status: "Active", objectives: [] },
];

test("Plot points modal passes ids, not indexes, to add, edit and delete", () => {
  const props = { closeModal: jest.fn(), plotPoints, addPlotPoint: jest.fn(), updatePlotPoint: jest.fn(), deletePlotPoint: jest.fn() };
  const { container } = render(<PlotPointsModal {...props} />);
  const cards = container.querySelectorAll(".plot-point-card");
  const buttons = (card) => card.querySelectorAll(".card-icon-button-row button");
  fireEvent.click(buttons(cards[1])[0]);
  expect(props.addPlotPoint).toHaveBeenCalledWith("pb");
  fireEvent.click(buttons(cards[1])[2]);
  expect(props.deletePlotPoint).toHaveBeenCalledWith("pb");
  fireEvent.click(buttons(cards[1])[1]); // edit
  fireEvent.click(container.querySelectorAll(".plot-point-card")[1].querySelectorAll(".card-icon-button-row button")[1]); // done
  expect(props.updatePlotPoint).toHaveBeenCalledWith("pb", { description: "second", triggers: ["b"] });
});

test("Quests modal passes ids, not indexes, to add, edit and delete", () => {
  const props = { closeModal: jest.fn(), quests, addNewQuest: jest.fn(), updateQuest: jest.fn(), deleteQuests: jest.fn() };
  const { container } = render(<QuestsModal {...props} />);
  const row = (i) => container.querySelectorAll(".quest-card")[i].querySelectorAll(".card-icon-button-row button");
  fireEvent.click(row(1)[0]);
  expect(props.addNewQuest).toHaveBeenCalledWith("qb");
  fireEvent.click(row(1)[2]);
  expect(props.deleteQuests).toHaveBeenCalledWith("qb");
  fireEvent.click(row(1)[1]); // edit
  const editRow = container.querySelectorAll(".quest-card")[1].querySelectorAll(".card-icon-button-row button");
  fireEvent.click(editRow[editRow.length - 1]); // done
  expect(props.updateQuest).toHaveBeenCalledWith("qb", expect.objectContaining({ name: "Quest B" }));
});
