import { faChevronUp } from "@fortawesome/free-solid-svg-icons"
import { Button, IconButton } from "./ui/Button"
import { Chip } from "./ui/Chip"
import { Popover } from "./ui/Popover"
import { acceptableGroups, describeProposal } from "../utils/proposals"

// The "N pending changes" chip beside the input (V2_UI §5, §12). Counts pending proposals only; hidden at 0. A click opens the review inbox.
// quick (optional): { proposals, ctx, busy, onAccept, onDecline, defaultOpen (stories) }. It adds a small button beside the chip that opens a popover with
// Accept and Decline for each pending change, so a change can be settled without opening the inbox.
export function PendingChip({ count, onClick, quick }) {
  if (count === 0) return null;
  return (
    <span className="pending-chip">
      <span role="status"><Chip tone="pending" onClick={onClick}>{count === 1 ? "1 pending change" : `${count} pending changes`}</Chip></span>
      {quick && <QuickReview onOpenInbox={onClick} {...quick} />}
    </span>
  );
}

function QuickReview({ proposals, ctx, busy, onAccept, onDecline, onOpenInbox, defaultOpen }) {
  const groups = acceptableGroups(proposals);
  return (
    <Popover
      label="Quick review"
      defaultOpen={defaultOpen}
      empty={groups.length === 0 ? "Nothing to review." : undefined}
      trigger={(props) => <IconButton icon={faChevronUp} iconSize="sm" label="Quick review" {...props} />}
    >
      {(close) => (
        <>
          <ul className="quick-review-list">
            {groups.map((g) => {
              const summary = g.members.map((p) => describeProposal(p, ctx).title).join("; ");
              return (
                <li key={g.key} className="quick-review-row">
                  <span>{summary}</span>
                  <span className="quick-review-actions">
                    <Button variant="primary" disabled={busy} aria-label={`Accept change: ${summary}`} onClick={() => onAccept(g.members[0].id)}>Accept</Button>
                    <Button disabled={busy} aria-label={`Decline change: ${summary}`} onClick={() => onDecline(g.members[0].id)}>Decline</Button>
                  </span>
                </li>
              );
            })}
          </ul>
          <span className="quick-review-actions">
            <Button variant="secondary" onClick={() => { close(false); onOpenInbox(); }}>Open the inbox</Button>
            <Button variant="quiet" onClick={() => close()}>Close</Button>
          </span>
        </>
      )}
    </Popover>
  );
}

// The world update state under the last reply (V2_UI §5): the Update world button, "updating world" with Stop, "skipped, Update world",
// and "world update failed, Retry". It never blocks the input. mode is the worldUpdates setting; `off` shows nothing.
export function WorldUpdateChip({ mode, run, turnId, onRun, onStop }) {
  if (mode === "off") return null;
  const mine = run?.turnId === turnId ? run : null;
  if (mine?.status === "running") {
    return (
      <span role="status">
        updating world <Button onClick={onStop}>Stop</Button>
      </span>
    );
  }
  if (mine?.status === "failed") {
    return (
      <span role="status" className="state-error">
        world update failed{mine.message ? ` (${mine.message})` : ""} <Button onClick={onRun}>Retry</Button>
      </span>
    );
  }
  if (mine?.status === "skipped") {
    return <span role="status"><Button onClick={onRun}>skipped, Update world</Button></span>;
  }
  return (
    <span role="status">
      <Button onClick={onRun}>Update world</Button>
      {mine?.status === "done" && (mine.count === 0 ? " no changes proposed" : ` ${mine.count} ${mine.count === 1 ? "change" : "changes"} proposed`)}
    </span>
  );
}
