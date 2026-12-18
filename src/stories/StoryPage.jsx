import StoryLayout from "../components/StoryLayout";
import TopAppBar from "../components/TopAppBar";
import Canvas from "../components/Canvas";
import { WorldPanel, LocationChip } from "../components/WorldPanel";
import { PendingChip, WorldUpdateChip } from "../components/WorldChips";
import SummaryBanner from "../components/SummaryBanner";
import ProposalCards from "../components/ProposalCards";
import UserInput from "../components/UserInput";
import LoadingIndicator from "../components/LoadingIndicator";
import OllamaBanner from "../components/OllamaBanner";
import { SceneHeader } from "../components/ui/SceneHeader";
import { gameState as defaultState, plotPoints, quests, turns as defaultTurns, noop, proposalCtx, pTime, pEnter } from "./fixtures";

// The page of the story with static data: the same StoryLayout and parts as GameMaster, no hooks that call the backend.
export default function StoryPage({
  turns = defaultTurns, gameState = defaultState, pending = 0, generating = false, banner = null,
  summaryRun = null, summaryPending = null, extras = null, worldStatus = "ready", input = "", quickOpen = false,
}) {
  const place = plotPoints.find((p) => p.id === gameState.currentLocationId)?.name;
  const quest = quests.find((q) => q.state === "Active" && !q.sample)?.name;
  return (
    <StoryLayout
      banner={banner}
      topBar={<TopAppBar saveHistory={noop} openSmallModal={noop} openLargeModal={noop} />}
      scene={<SceneHeader location={place} time={[gameState.timeOfDay, gameState.day].filter(Boolean).join(" · ")} quest={quest} state={worldStatus === "loading" ? "loading" : place ? "filled" : "empty"} />}
      story={<Canvas turns={turns} onEditTurn={noop} renderAfter={extras ? (t) => (t === turns[turns.length - 1] ? <div className="turn-extras">{extras}</div> : null) : undefined} />}
      side={<WorldPanel gameState={gameState} status={worldStatus} plotPoints={plotPoints} quests={quests} onEdit={noop} onRetry={noop} />}
      strip={
        <>
          <PendingChip count={pending} onClick={noop} quick={{ proposals: [pTime, pEnter].slice(0, pending), ctx: proposalCtx, busy: false, onAccept: noop, onDecline: noop, defaultOpen: quickOpen }} />
          <LocationChip gameState={gameState} plotPoints={plotPoints} onClick={noop} />
          <SummaryBanner pending={summaryPending} run={summaryRun} onOpen={noop} onRetry={noop} />
        </>
      }
      input={generating ? <LoadingIndicator onStop={noop} /> : <UserInput value={input} onChange={noop} placeholder="Describe your action or dialogue . . ." onSend={noop} eraseLastMessage={noop} retry={noop} continueChat={noop} />}
    />
  );
}

export { OllamaBanner, ProposalCards, WorldUpdateChip };
