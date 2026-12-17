import { useEffect, useRef } from "react";

// A shared confirm (V2_UI §4): role="alertdialog", focus moves to it on open, Escape cancels. It asks; the caller acts.
// busy: the action is running, so both buttons are off. The modals that still call window.confirm keep doing so (their tests rely on it).
export default function ConfirmDialog({ message, confirmLabel = "Confirm", cancelLabel = "Cancel", busy = false, onConfirm, onCancel }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="modal-overlay">
      <div
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-label="Confirm"
        aria-describedby="confirm-dialog-message"
        aria-busy={busy || undefined}
        tabIndex={-1}
        ref={ref}
        onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onCancel(); } }}
      >
        <p id="confirm-dialog-message">{message}</p>
        <div className="confirm-dialog-buttons">
          <button type="button" disabled={busy} onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className="danger" disabled={busy} onClick={onConfirm}>{busy ? "Working…" : confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
