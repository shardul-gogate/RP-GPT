import { Button } from "./ui/Button"
import { useEffect } from "react";
import { EmptyState, ErrorState, LoadingState } from "./ui/States";
import ModalShell from "./ModalShell";
import ProposalCards from "./ProposalCards";
import { pendingCount, turnPreview } from "../utils/proposals";

// Review inbox (V2_UI §5): every proposal not yet applied, newest turn first, with Accept all.
// Accept all skips out-of-date changes. Out of date and declined ones are listed so they can be declined or seen, but are not counted.
export default function ReviewModal({ closeModal, proposals, status, refetch, busy, turns, ctx, onAccept, onDecline, onAcceptAll }) {
  useEffect(() => { refetch(); }, [refetch]);

  const count = pendingCount(proposals);
  const order = new Map(turns.map((t, i) => [t.id, i]));
  const turnIds = [...new Set(proposals.map((p) => p.turnId))].sort((a, b) => (order.get(b) ?? -1) - (order.get(a) ?? -1));

  return (
    <ModalShell label="Review" onClose={closeModal}>
      <div className="plot-point-toolbar">
        <span role="status">{count === 1 ? "1 pending change" : `${count} pending changes`}</span>
        <Button variant="primary" disabled={busy || count === 0} onClick={onAcceptAll}>Accept all</Button>
      </div>
      {status === "loading" && <LoadingState>Loading proposals…</LoadingState>}
      {status === "error" && <ErrorState message="Could not load the proposals" onRetry={refetch} />}
      {status === "ready" && proposals.length === 0 && <EmptyState>Nothing to review.</EmptyState>}
      {status === "ready" && turnIds.map((turnId) => (
        <section key={turnId} aria-label={`From: ${turnPreview(turns, turnId)}`}>
          <h2>From: {turnPreview(turns, turnId)}</h2>
          <ProposalCards
            proposals={proposals.filter((p) => p.turnId === turnId)}
            ctx={ctx}
            busy={busy}
            onAccept={onAccept}
            onDecline={onDecline}
            label={` from ${turnPreview(turns, turnId)}`}
          />
        </section>
      ))}
    </ModalShell>
  );
}
