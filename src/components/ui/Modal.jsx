import { useEffect, useRef } from "react";
import { IconButton, Button } from "./Button";
import { useModalFocus } from "../../hooks/useModalFocus";

// The windows of the app (V2_UI §4, §9, §12.3).
//   Modal: a large window. role="dialog", aria-modal, labelled; on open, focus moves in; Tab stays inside; on close, focus returns to the opener.
//          Escape calls onEscape (default onClose), so a window with an open form can close the form first. Full screen on the phone.
//   Dialog: a small window with a title (the saved games dialog). Escape calls onEscape.
//   ConfirmDialog: role="alertdialog", takes focus, Escape cancels. It asks; the caller acts. busy turns both buttons off.
//   Modal takes an optional `footer` (buttons, right-aligned under a rule). Dialog takes the same.
export function Modal({ label, title = label, onClose, onEscape, footer, children }) {
  const dialogRef = useRef(null);
  useModalFocus(dialogRef);
  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === "Escape") (onEscape ?? onClose)(); }}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label={label} ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <h1 className="modal-title">{title}</h1>
          <IconButton icon="close" label="Close" variant="secondary" onClick={onClose} />
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="ui-modal__foot">{footer}</div>}
      </div>
    </div>
  );
}

// Dialog head as in the mockup: the title and a boxed Close at the right (when onClose is given). `label` is the accessible name when it differs from the visible title. `tabs` (a node) sits under the head.
export function Dialog({ title, label = title, onClose, onEscape, tabs, footer, children }) {
  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === "Escape") onEscape?.(); }}>
      <div className="small-modal" role="dialog" aria-modal="true" aria-label={label}>
        <div className="close-large-modal">
          <h2>{title}</h2>
          {onClose && <IconButton icon="close" label="Close" variant="secondary" onClick={onClose} />}
        </div>
        {tabs}
        <div className="modal-body">{children}</div>
        {footer && <div className="ui-modal__foot">{footer}</div>}
      </div>
    </div>
  );
}

// title (optional) is the bold question above the message, as in the mockup ("Delete 'Before the heist'?"). It is a small window over a dimmed window: the second dimming is --scrim.
export function ConfirmDialog({ title, message, confirmLabel = "Confirm", cancelLabel = "Cancel", busy = false, onConfirm, onCancel }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return (
    <div className="modal-overlay modal-overlay--confirm">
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
        {title && <h2 className="ui-modal__title">{title}</h2>}
        <p id="confirm-dialog-message">{message}</p>
        <div className="confirm-dialog-buttons">
          <Button disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
          <Button variant="danger" disabled={busy} onClick={onConfirm}>{busy ? "Working…" : confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}
