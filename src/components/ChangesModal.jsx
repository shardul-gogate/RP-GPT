import { useEffect, useRef, useState } from "react"
import { IconButtonEnum } from "../utils/enums"
import { IconButton } from "./IconButton"
import { useModalFocus } from "../hooks/useModalFocus"
import { entrySummary, FileLabels, logRows, newerEntries, rowHasNewer } from "../utils/changes"

// Plain change log (V2_UI §6): one row per change or group, newest first, filters for source and file, and Undo.
// Undo reverts a whole group; on a row with newer changes on the same items it asks to undo those too (the hook asks).
// A row whose turn was erased shows "turn removed".
export default function ChangesModal ({ closeModal, entries, status, refetch, undo, turnIds }) {
  const dialogRef = useRef(null)
  const [source, setSource] = useState("")
  const [file, setFile] = useState("")
  const [busy, setBusy] = useState(false)
  useModalFocus(dialogRef)
  useEffect(() => { refetch() }, [refetch])

  const rows = logRows(entries).filter((r) => r.entries.some((e) => (!source || e.source === source) && (!file || e.file === file)))

  const handleUndo = async (row) => {
    const creates = row.entries.filter((e) => e.op === "create" && e.file === "plotpoints" && e.status === "applied")
    // Creates pulled in by the "newer first" cascade are hidden too, so they are named here as well.
    const hidden = [...creates, ...newerEntries(entries, row).filter((e) => e.op === "create" && e.file === "plotpoints")]
    if (hidden.length > 0 && !window.confirm(`Undoing this hides ${hidden.map((e) => `"${e.after.name || e.after.plot || e.target}"`).join(", ")} (archived, not deleted) and clears links to it: the current location, present characters and Story Byte links. Continue?`)) return
    setBusy(true)
    try { await undo(row.entries[0].id) } finally { setBusy(false) }
  }

  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === 'Escape') closeModal() }}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label="Changes" ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <span>Changes</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal}/>
        </div>
        <div className="plot-point-toolbar">
          <select aria-label="Filter by source" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">All sources</option>
            <option value="user">User</option>
            <option value="ai">AI</option>
          </select>
          <select aria-label="Filter by file" value={file} onChange={(e) => setFile(e.target.value)}>
            <option value="">All files</option>
            {Object.entries(FileLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        {status === "loading" && <span>Loading changes…</span>}
        {status === "error" && (
          <>
            <span role="alert">Could not load the changes</span>
            <button onClick={refetch}>Retry</button>
          </>
        )}
        {status === "ready" && rows.length === 0 && <span>No changes yet.</span>}
        {status === "ready" && (
          <ul className="change-log" aria-label="Change log">
            {rows.map((row) => <ChangeRow key={row.entries[0].id} row={row} entries={entries} turnIds={turnIds} busy={busy} onUndo={() => handleUndo(row)} />)}
          </ul>
        )}
      </div>
    </div>
  )
}

function ChangeRow ({ row, entries, turnIds, busy, onUndo }) {
  const first = row.entries[0]
  const undone = row.entries.every((e) => e.status === "undone")
  const turnRemoved = first.turnId !== "" && !turnIds.has(first.turnId)
  const newer = !undone && rowHasNewer(entries, row)
  // Undoing a moved chapter end would put the end back on an erased turn, and the chapter would drop out of the prompt (V2-S9).
  const endErased = !undone && row.entries.some((e) => e.file === "summary" && e.op === "update" && e.status === "applied" && e.before?.toTurnId && !turnIds.has(e.before.toTurnId))
  return (
    <li className="change-row" style={undone ? { textDecoration: "line-through" } : undefined}>
      <span>{new Date(first.at).toLocaleString()}</span>
      {" "}
      <span className="plot-point-badge">{first.source === "ai" ? "AI" : "User"}</span>
      {row.groupId && <span className="plot-point-badge">group</span>}
      {turnRemoved && <span className="plot-point-badge">turn removed</span>}
      {undone && <span className="plot-point-badge">undone</span>}
      {" "}
      <span>{FileLabels[first.file]}</span>
      <ul>
        {row.entries.map((e) => <li key={e.id}>{entrySummary(e)}</li>)}
      </ul>
      {endErased && <span role="note">The turn this chapter ended on was erased, so this cannot be undone.</span>}
      {!undone && (
        <button disabled={busy || endErased} onClick={onUndo} aria-label={`${newer ? "Undo newer first" : "Undo"}: ${entrySummary(first)}${row.groupId ? " (whole group)" : ""}`}>
          {newer ? "Undo newer first" : "Undo"}
        </button>
      )}
    </li>
  )
}
