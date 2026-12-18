import StoryLayout, { useIsPhone } from "../components/StoryLayout";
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
import { sceneProps } from "../utils/scene";
import { gameState as defaultState, plotPoints as defaultPlotPoints, quests, turns as defaultTurns, noop, proposalCtx, pTime, pEnter } from "./fixtures";

// The page of the story with static data: the same StoryLayout and parts as GameMaster, no hooks that call the backend.
export default function StoryPage({
  turns = defaultTurns, gameState = defaultState, pending = 0, generating = false, banner = null,
  summaryRun = null, summaryPending = null, extras = null, worldStatus = "ready", input = "", quickOpen = false,
  plotPoints = defaultPlotPoints, replyLength = null,
}) {
  const phone = useIsPhone(); // as in GameMaster: no location chip on a phone
  return (
    <StoryLayout
      banner={banner}
      topBar={<TopAppBar saveHistory={noop} openSmallModal={noop} openLargeModal={noop} />}
      scene={<SceneHeader {...sceneProps({ gameState, plotPoints, quests, status: worldStatus })} />}
      story={<Canvas turns={turns} onEditTurn={noop} renderAfter={extras ? (t) => (t === turns[turns.length - 1] ? <div className="turn-extras">{extras}</div> : null) : undefined} />}
      side={<WorldPanel gameState={gameState} status={worldStatus} plotPoints={plotPoints} quests={quests} onEdit={noop} onRetry={noop} />}
      strip={
        <>
          <PendingChip count={pending} onClick={noop} quick={{ proposals: [pTime, pEnter].slice(0, pending), ctx: proposalCtx, busy: false, onAccept: noop, onDecline: noop, defaultOpen: quickOpen }} />
          {!phone && <LocationChip gameState={gameState} plotPoints={plotPoints} onClick={noop} />}
          <SummaryBanner pending={summaryPending} run={summaryRun} onOpen={noop} onRetry={noop} />
        </>
      }
      input={generating ? <LoadingIndicator onStop={noop} /> : <UserInput value={input} onChange={noop} placeholder="Describe your action or dialogue" onSend={noop} eraseLastMessage={noop} retry={noop} continueChat={noop} {...(replyLength ? { replyLength, onReplyLength: noop, numPredict: 2000 } : {})} />}
    />
  );
}

export { OllamaBanner, ProposalCards, WorldUpdateChip };
