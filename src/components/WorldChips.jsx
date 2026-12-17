// The "N pending changes" chip beside the input (V2_UI §5). Counts pending proposals only; hidden at 0. A click opens the review inbox.
export function PendingChip({ count, onClick }) {
  if (count === 0) return null;
  return (
    <span role="status">
      <button className="world-chip" onClick={onClick}>{count === 1 ? "1 pending change" : `${count} pending changes`}</button>
    </span>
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
        updating world <button onClick={onStop}>Stop</button>
      </span>
    );
  }
  if (mine?.status === "failed") {
    return (
      <span role="status" className="state-error">
        world update failed{mine.message ? ` (${mine.message})` : ""} <button onClick={onRun}>Retry</button>
      </span>
    );
  }
  if (mine?.status === "skipped") {
    return <span role="status"><button onClick={onRun}>skipped, Update world</button></span>;
  }
  return (
    <span role="status">
      <button onClick={onRun}>Update world</button>
      {mine?.status === "done" && (mine.count === 0 ? " no changes proposed" : ` ${mine.count} ${mine.count === 1 ? "change" : "changes"} proposed`)}
    </span>
  );
}
