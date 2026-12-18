import { useEffect, useId, useRef, useState } from "react";
import { cx } from "./cx";

// A small panel that opens from a trigger (V2_UI §12.3). `trigger({ ref, onClick, "aria-expanded", "aria-controls", "aria-haspopup" })` draws the
// trigger. Enter or click opens, Escape closes and puts focus back on the trigger, a click outside closes. `children` is the panel (or a function
// of `close`). Empty: pass `empty` to show that line instead. defaultOpen is for stories.
export function Popover({ trigger, label, children, empty, className, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const id = useId();
  const close = (returnFocus = true) => { setOpen(false); if (returnFocus) triggerRef.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!panelRef.current?.contains(e.target) && !triggerRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);
  return (
    <span className={cx("ui-popover", className)}>
      {trigger({ ref: triggerRef, onClick: () => setOpen((o) => !o), "aria-expanded": open, "aria-controls": open ? id : undefined, "aria-haspopup": "dialog" })}
      {open && (
        <div id={id} role="dialog" aria-label={label} className="ui-popover__panel" ref={panelRef} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
          {empty ? <p className="ui-popover__empty">{empty}</p> : typeof children === "function" ? children(close) : children}
        </div>
      )}
    </span>
  );
}
