import { describeProposal } from "../utils/proposals";

// One proposal, or one linked group, as a card (V2_UI §5). `group` is from groupProposals(): { key, members, status }.
// Pending: Accept, Decline. Out of date: muted, Decline only. Declined: one line. busy: an Accept or Decline is running (buttons off, spinner).
// Nothing here writes: the buttons call onAccept / onDecline with the first member's id.
export default function ProposalCard({ group, ctx, busy, onAccept, onDecline }) {
  const first = group.members[0];
  const described = group.members.map((p) => ({ p, d: describeProposal(p, ctx) }));
  const summary = described.map(({ d }) => d.title).join("; ");
  if (group.status === "declined") {
    return <li className="proposal proposal-declined">declined: {summary}</li>;
  }
  const stale = group.status === "stale";
  return (
    <li className={`proposal${stale ? " proposal-stale" : ""}${group.members.length > 1 ? " proposal-group" : ""}`} aria-busy={busy || undefined}>
      {(group.members.length > 1 || stale) && (
        <div className="proposal-labels">
          {group.members.length > 1 && <span className="plot-point-badge">These go together</span>}
          {stale && <span className="plot-point-badge">out of date</span>}
        </div>
      )}
      {described.map(({ p, d }) => (
        <div key={p.id} className="proposal-card">
          <div className="proposal-title"><span className="plot-point-badge">AI</span> <strong>{d.title}</strong>
            <span className="proposal-kinds"> ({d.kinds.join(", ")})</span></div>
          <ul className="proposal-rows">
            {d.rows.map((r) => (
              <li key={r.label}>{r.label}: {r.before === "" ? "" : `${r.before} → `}{r.after}</li>
            ))}
          </ul>
        </div>
      ))}
      <div className="proposal-buttons">
        {!stale && (
          <button className="primary" disabled={busy} onClick={() => onAccept(first.id)} aria-label={`Accept change: ${summary}`}>Accept</button>
        )}
        <button disabled={busy} onClick={() => onDecline(first.id)} aria-label={`Decline change: ${summary}`}>Decline</button>
        {busy && <span className="spinner" aria-hidden="true" />}
      </div>
    </li>
  );
}
