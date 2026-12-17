import { useRef } from "react";
import { IconButtonEnum } from "../utils/enums";
import { IconButton } from "./IconButton";
import { useModalFocus } from "../hooks/useModalFocus";

// The one shell of every large modal (V2_UI §4, §9): an overlay, a labelled dialog (role="dialog", aria-modal),
// a title row that stays put and a body that scrolls. On open, focus moves in; Tab stays inside; on close, focus returns
// to the control that opened it (useModalFocus). Escape calls onEscape (default: onClose), so a modal with an open form can close the form first.
export default function ModalShell({ label, title = label, onClose, onEscape, children }) {
  const dialogRef = useRef(null);
  useModalFocus(dialogRef);
  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === "Escape") (onEscape ?? onClose)(); }}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label={label} ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <h1 className="modal-title">{title}</h1>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={onClose} />
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
