import ProposalCard from "./ProposalCard";
import { groupProposals } from "../utils/proposals";
import { pTime, pQuest, pCreate, pMove, stale, declined, proposalCtx, noop } from "../stories/fixtures";

export default { title: "Shared/ProposalCard", parameters: { layout: "padded" }, decorators: [(Story) => <ul style={{ listStyle: "none", padding: 0, margin: 0, maxWidth: 640 }}><Story /></ul>] };

const card = (list, busy = false) => ({ render: () => <ProposalCard group={groupProposals(list)[0]} ctx={proposalCtx} busy={busy} onAccept={noop} onDecline={noop} /> });
export const Pending = card([pTime]);
export const Quest = card([pQuest]);
export const LinkedGroup = card([pCreate, pMove]);
export const LinkedGroupOutOfDate = card([pCreate, stale(pMove)]);
export const OutOfDate = card([stale(pTime)]);
export const Declined = card([declined(pTime)]);
export const Accepting = card([pTime], true);
