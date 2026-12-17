import { groupProposals } from "../utils/proposals";
import ProposalCard from "./ProposalCard";

// The list of proposal cards (V2_UI §5). Linked changes sit in one card with one Accept and one Decline.
export default function ProposalCards({ proposals, ctx, busy, onAccept, onDecline, label = "" }) {
  const groups = groupProposals(proposals);
  if (groups.length === 0) return null;
  return (
    <ul className="proposal-list" aria-label={`Proposed changes${label}`}>
      {groups.map((group) => <ProposalCard key={group.key} group={group} ctx={ctx} busy={busy} onAccept={onAccept} onDecline={onDecline} />)}
    </ul>
  );
}
