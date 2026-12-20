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
  const linked = group.members.length > 1;
  const member = ({ p, d }) => (
    <div key={p.id} className="proposal-card">
      <div className="proposal-title"><Badge tone="ai">AI</Badge> <strong>{d.title}</strong>
        <span className="proposal-kinds"> ({d.kinds.join(", ")})</span></div>
      <ul className="proposal-rows">
        {d.rows.map((r) => (
          <li key={r.label}>{r.label}: {r.before === "" ? "" : `${r.before} → `}{r.after}</li>
        ))}
      </ul>
    </div>
  );
  const word = linked ? " group" : "";
  const actions = (
    <>
      {!stale && (
        <Button variant="primary" disabled={busy} onClick={() => onAccept(first.id)} aria-label={`Accept${linked ? " group" : " change"}: ${summary}`}>Accept{word}</Button>
      )}
      <Button disabled={busy} onClick={() => onDecline(first.id)} aria-label={`Decline${linked ? " group" : " change"}: ${summary}`}>Decline{word}</Button>
      {busy && <span className="ui-spinner" aria-hidden="true" />}
    </>
  );
  if (linked) {
    // The mockup's frame: a dashed box titled "These go together", one plain row per change, then Accept group and Decline group. The server still handles the group as one (the buttons use the first member's id).
    return (
      <ReviewRow
        state="group"
        className={`proposal proposal-group${stale ? " proposal-stale" : ""}`}
        aria-busy={busy || undefined}
        labels={<><span className="ui-review-row__group-title">These go together</span>{stale && <span className="ui-review-row__state">out of date</span>}</>}
        actions={actions}
      >
        <ul className="proposal-group-rows">
          {described.map((m) => (
            <ReviewRow key={m.p.id} state="pending" labels={!stale && <span className="ui-review-row__state">pending</span>}>{member(m)}</ReviewRow>
          ))}
        </ul>
      </ReviewRow>
    );
  }
  return (
    <ReviewRow
      state={stale ? "stale" : "pending"}
      className={`proposal${stale ? " proposal-stale" : ""}`}
      aria-busy={busy || undefined}
      labels={<span className="ui-review-row__state">{stale ? "out of date" : "pending"}</span>}
      actions={actions}
    >
      {described.map(member)}
    </ReviewRow>
  );
}
