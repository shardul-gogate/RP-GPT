import { useLayoutEffect, useRef } from "react";
import QuestsModal from "./QuestsModal";
import GameStateModal from "./GameStateModal";
import { quests, gameState, plotPoints, noop } from "../stories/fixtures";

export default { title: "Screens/Quests and game state" };
function Clicked({ name, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => { [...ref.current.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === name || b.textContent === name).click(); }, [name]);
  return <div ref={ref}>{children}</div>;
}
const modal = (q = quests) => <QuestsModal closeModal={noop} quests={q} saveQuest={noop} deleteQuest={noop} />;
export const QuestsEmpty = { render: () => modal([]) };
export const QuestsFilled = { render: () => modal() };
export const QuestEditor = { render: () => <Clicked name="Edit Find the brother">{modal()}</Clicked> };
const state = (gs = gameState) => <GameStateModal closeModal={noop} gameState={gs} plotPoints={plotPoints} saveGameState={noop} />;
export const GameStateFilled = { render: () => state() };
export const GameStateNoPlotPoints = { render: () => <GameStateModal closeModal={noop} gameState={gameState} plotPoints={[]} saveGameState={noop} /> };
