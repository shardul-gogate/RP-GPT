import { useEffect, useState } from "react"
import ModalShell from "./ModalShell"
import ChangeLogRow from "./ChangeLogRow"
import { FileLabels, logRows, newerEntries, rowHasNewer } from "../utils/changes"

// Plain change log (V2_UI §6): one row per change or group, newest first, filters for source and file, and Undo.
// Undo reverts a whole group; on a row with newer changes on the same items it asks to undo those too (the hook asks).
// A row whose turn was erased shows "turn removed".
export default function ChangesModal ({ closeModal, entries, status, refetch, undo, turnIds }) {
  const [source, setSource] = useState("")
  const [file, setFile] = useState("")
  const [busy, setBusy] = useState(false)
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
    <ModalShell label="Changes" onClose={closeModal}>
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
      {status === "loading" && <span className="state-note state-loading">Loading changes…</span>}
      {status === "error" && (
        <>
          <span role="alert" className="state-note state-error">Could not load the changes</span>
          <button onClick={refetch}>Retry</button>
        </>
      )}
      {status === "ready" && rows.length === 0 && <span className="state-note">No changes yet.</span>}
      {status === "ready" && (
        <ul className="change-log" aria-label="Change log">
          {rows.map((row) => <ChangeLogRow key={row.entries[0].id} row={row} {...rowFlags(row, entries, turnIds)} busy={busy} onUndo={() => handleUndo(row)} />)}
        </ul>
      )}
    </ModalShell>
  )
}

// What the log knows about a row: newer changes on the same items, an erased turn, a chapter end on an erased turn.
function rowFlags (row, entries, turnIds) {
  const first = row.entries[0]
  const undone = row.entries.every((e) => e.status === "undone")
  return {
    turnRemoved: first.turnId !== "" && !turnIds.has(first.turnId),
    newer: !undone && rowHasNewer(entries, row),
    // Undoing a moved chapter end would put the end back on an erased turn, and the chapter would drop out of the prompt (V2-S9).
    endErased: !undone && row.entries.some((e) => e.file === "summary" && e.op === "update" && e.status === "applied" && e.before?.toTurnId && !turnIds.has(e.before.toTurnId)),
  }
}
