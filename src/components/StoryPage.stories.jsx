import StoryPage, { OllamaBanner, ProposalCards, WorldUpdateChip } from "../stories/StoryPage";
import { emptyGameState, plotPoints, mira, turns, proposalCtx, pTime, pEnter, noop } from "../stories/fixtures";

export default { title: "Screens/Story view", component: StoryPage };

export const Empty = { args: { turns: [], gameState: emptyGameState } };
export const OneExchange = { args: { turns: turns.slice(0, 2), pending: 0 } };
export const Filled = { args: { turns, pending: 2 } };
export const Generating = { args: { turns: [...turns, { id: "t_00000004", role: "user", text: "I thank Bram and leave.", createdAt: "", updatedAt: "" }, { id: "t_00000005", role: "assistant", text: "The door shuts behind you and the cold", createdAt: "", updatedAt: "" }], generating: true } };
export const ErrorInStory = { args: { turns: [...turns, { id: "t_00000004", role: "user", text: "I ask about the mill.", createdAt: "", updatedAt: "" }, { id: "t_00000005", role: "assistant", text: "Error: could not reach Ollama.", createdAt: "", updatedAt: "" }] } };
export const WorldLoading = { args: { turns, worldStatus: "loading" } };
export const WorldError = { args: { turns, worldStatus: "error" } };
export const OllamaUnreachable = { args: { turns, banner: <OllamaBanner reachable={false} url="http://localhost:11434" serverDown={false} checking={false} onRetry={noop} /> } };
export const WithProposalsAndChips = {
  args: {
    turns,
    pending: 2,
    summaryPending: { kind: "draft", status: "pending", from: 1, to: 4, members: [] },
    extras: (
      <>
        <ProposalCards proposals={[pTime, pEnter]} ctx={proposalCtx} busy={false} onAccept={noop} onDecline={noop} />
        <WorldUpdateChip mode="manual" run={null} turnId="t_00000003" onRun={noop} onStop={noop} />
      </>
    ),
  },
};
export const QuickReviewOpen = { args: { turns, pending: 2, quickOpen: true } };
// V2-S14 and V2-S15 on the story page: a Player Character in the world, and the input row with the Reply length select.
export const PlayerCharacterAndReplyLength = { args: { turns, replyLength: "long", plotPoints: plotPoints.map((p) => (p.id === mira.id ? { ...p, isPlayer: true, pinned: false } : p)) } };
