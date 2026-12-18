import { Badge } from "./ui/Chip";
import { Button } from "./ui/Button";
import { ReviewRow } from "./ui/ReviewRow";
import { describeProposal } from "../utils/proposals";

// One proposal, or one linked group, as a card (V2_UI §5). `group` is from groupProposals(): { key, members, status }.
// Pending: Accept, Decline. Out of date: muted, Decline only. Declined: one line. busy: an Accept or Decline is running (buttons off, spinner).
// Nothing here writes: the buttons call onAccept / onDecline with the first member's id.
export default function ProposalCard({ group, ctx, busy, onAccept, onDecline }) {
  const first = group.members[0];
  const described = group.members.map((p) => ({ p, d: describeProposal(p, ctx) }));
  const summary = described.map(({ d }) => d.title).join("; ");
  if (group.status === "declined") {
    return <ReviewRow state="declined" className="proposal proposal-declined">declined: {summary}</ReviewRow>;
  }
  const stale = group.status === "stale";
  return (
    <ReviewRow
      state={stale ? "stale" : group.members.length > 1 ? "group" : "pending"}
      className={`proposal${stale ? " proposal-stale" : ""}${group.members.length > 1 ? " proposal-group" : ""}`}
      aria-busy={busy || undefined}
      labels={(group.members.length > 1 || stale) ? (
        <>
          {group.members.length > 1 && <Badge tone="warning">These go together</Badge>}
          {stale && <Badge tone="stale">out of date</Badge>}
        </>
      ) : undefined}
      actions={
        <>
          {!stale && (
            <Button variant="primary" disabled={busy} onClick={() => onAccept(first.id)} aria-label={`Accept change: ${summary}`}>Accept</Button>
          )}
          <Button disabled={busy} onClick={() => onDecline(first.id)} aria-label={`Decline change: ${summary}`}>Decline</Button>
          {busy && <span className="ui-spinner" aria-hidden="true" />}
        </>
      }
    >
      {described.map(({ p, d }) => (
        <div key={p.id} className="proposal-card">
          <div className="proposal-title"><Badge tone="ai">AI</Badge> <strong>{d.title}</strong>
            <span className="proposal-kinds"> ({d.kinds.join(", ")})</span></div>
          <ul className="proposal-rows">
            {d.rows.map((r) => (
              <li key={r.label}>{r.label}: {r.before === "" ? "" : `${r.before} → `}{r.after}</li>
            ))}
          </ul>
        </div>
      ))}
    </ReviewRow>
  );
}
