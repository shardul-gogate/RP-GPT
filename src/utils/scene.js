import { QuestStateEnum } from "./enums";

// The props of the scene header above the story (V2_UI §12.3), one place for GameMaster and the Storybook story page.
// status is the game state status ("loading" | "error" | "ready"); a failed load shows as an error, never as "No location yet".
export function sceneProps({ gameState, plotPoints, quests, status }) {
  return {
    location: plotPoints.find((p) => p.id === gameState.currentLocationId)?.name,
    time: [gameState.timeOfDay, gameState.day].filter(Boolean).join(" · "),
    quest: quests.find((q) => q.state === QuestStateEnum.ACTIVE && !q.sample)?.name,
    state: status === "loading" ? "loading" : status === "error" ? "error" : "filled",
  };
}
