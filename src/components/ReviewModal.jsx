import { useEffect, useRef } from "react";
import { IconButtonEnum } from "../utils/enums";
import { IconButton } from "./IconButton";
import { useModalFocus } from "../hooks/useModalFocus";
import ProposalCards from "./ProposalCards";
import { pendingCount, turnPreview } from "../utils/proposals";

// Review inbox (V2_UI §5): every proposal not yet applied, newest turn first, with Accept all.
// Accept all skips out-of-date changes. Out of date and declined ones are listed so they can be declined or seen, but are not counted.
export default function ReviewModal({ closeModal, proposals, status, refetch, busy, turns, ctx, onAccept, onDecline, onAcceptAll }) {
  const dialogRef = useRef(null);
  useModalFocus(dialogRef);
  useEffect(() => { refetch(); }, [refetch]);

  const count = pendingCount(proposals);
  const order = new Map(turns.map((t, i) => [t.id, i]));
  const turnIds = [...new Set(proposals.map((p) => p.turnId))].sort((a, b) => (order.get(b) ?? -1) - (order.get(a) ?? -1));

  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === "Escape") closeModal(); }}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label="Review" ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <span>Review</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal} />
        </div>
        <div className="plot-point-toolbar">
          <span role="status">{count === 1 ? "1 pending change" : `${count} pending changes`}</span>
          <button disabled={busy || count === 0} onClick={onAcceptAll}>Accept all</button>
        </div>
        {status === "loading" && <span>Loading proposals…</span>}
        {status === "error" && (
          <>
            <span role="alert">Could not load the proposals</span>
            <button onClick={refetch}>Retry</button>
          </>
        )}
        {status === "ready" && proposals.length === 0 && <span>Nothing to review.</span>}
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
      </div>
    </div>
  );
}
