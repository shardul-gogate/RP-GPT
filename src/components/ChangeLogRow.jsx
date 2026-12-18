import { Badge } from "./ui/Chip"
import { Button } from "./ui/Button"
import { ReviewRow } from "./ui/ReviewRow"
import { entrySummary, FileLabels } from "../utils/changes"

// One row of the change log (V2_UI §6): time, source, file, one line per change, status badges and Undo.
// row: { groupId, entries } from logRows(). newer: a newer change touches the same items, so the button says "Undo newer first".
// turnRemoved: the turn the change came from was erased. endErased: undoing would put a chapter end back on an erased turn.
export default function ChangeLogRow ({ row, newer = false, turnRemoved = false, endErased = false, busy = false, onUndo }) {
  const first = row.entries[0]
  const undone = row.entries.every((e) => e.status === "undone")
  return (
    <ReviewRow
      state={undone ? "undone" : "applied"}
      className="change-row"
      style={undone ? { textDecoration: "line-through" } : undefined}
      actions={!undone ? (
        <Button disabled={busy || endErased} onClick={onUndo} aria-label={`${newer ? "Undo newer first" : "Undo"}: ${entrySummary(first)}${row.groupId ? " (whole group)" : ""}`}>
          {newer ? "Undo newer first" : "Undo"}
        </Button>
      ) : undefined}
    >
      <div className="change-row-head">
        <span>{new Date(first.at).toLocaleString()}</span>
        <Badge tone={first.source === "ai" ? "ai" : "neutral"}>{first.source === "ai" ? "AI" : "User"}</Badge>
        {row.groupId && <Badge>group</Badge>}
        {turnRemoved && <Badge tone="warning">turn removed</Badge>}
        {undone && <Badge tone="declined">undone</Badge>}
        <span className="change-row-file">{FileLabels[first.file]}</span>
      </div>
      <ul>
        {row.entries.map((e) => <li key={e.id}>{entrySummary(e)}</li>)}
      </ul>
      {endErased && <span role="note">The turn this chapter ended on was erased, so this cannot be undone.</span>}
    </ReviewRow>
  )
}
