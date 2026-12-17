import { groupProposals, describeProposal } from "../utils/proposals";

// Proposal cards (V2_UI §5). One card per change; linked changes sit in one frame with one Accept and one Decline.
// Pending: Accept, Decline. Out of date (a member is stale): Decline only. Declined: one line. Nothing here writes: the buttons call onAccept / onDecline.
export default function ProposalCards({ proposals, ctx, busy, onAccept, onDecline, label = "" }) {
  const groups = groupProposals(proposals);
  if (groups.length === 0) return null;
  return (
    <ul className="proposal-list" aria-label={`Proposed changes${label}`}>
      {groups.map((group) => <ProposalGroup key={group.key} group={group} ctx={ctx} busy={busy} onAccept={onAccept} onDecline={onDecline} />)}
    </ul>
  );
}

function ProposalGroup({ group, ctx, busy, onAccept, onDecline }) {
  const first = group.members[0];
  const described = group.members.map((p) => ({ p, d: describeProposal(p, ctx) }));
  const summary = described.map(({ d }) => d.title).join("; ");
  if (group.status === "declined") {
    return <li className="proposal proposal-declined">declined: {summary}</li>;
  }
  const stale = group.status === "stale";
  return (
    <li className={`proposal${stale ? " proposal-stale" : ""}`}>
      {group.members.length > 1 && <span className="plot-point-badge">These go together</span>}
      {stale && <span className="plot-point-badge">out of date</span>}
      {described.map(({ p, d }) => (
        <div key={p.id} className="proposal-card">
          <span className="plot-point-badge">AI</span> <strong>{d.title}</strong>
          <span className="proposal-kinds"> ({d.kinds.join(", ")})</span>
          <ul>
            {d.rows.map((r) => (
              <li key={r.label}>{r.label}: {r.before === "" ? "" : `${r.before} → `}{r.after}</li>
            ))}
          </ul>
        </div>
      ))}
      {!stale && (
        <button disabled={busy} onClick={() => onAccept(first.id)} aria-label={`Accept change: ${summary}`}>Accept</button>
      )}
      <button disabled={busy} onClick={() => onDecline(first.id)} aria-label={`Decline change: ${summary}`}>Decline</button>
    </li>
  );
}
