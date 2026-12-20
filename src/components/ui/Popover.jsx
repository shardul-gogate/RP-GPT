import { useEffect, useId, useRef, useState } from "react";
import { cx } from "./cx";
import { IconButton } from "./Button";

// A small panel that opens from a trigger (V2_UI §12.3). `trigger({ ref, onClick, "aria-expanded", "aria-controls", "aria-haspopup" })` draws the
// trigger. Enter or click opens and moves focus into the panel; Escape closes and puts focus back on the trigger; a click outside, or Tab or a click
// that leaves the panel, closes it. The panel has a head as in the mockup: the label as a title and a boxed Close. `children` is the panel (or a function of `close`). Empty: pass `empty` to show that line instead. defaultOpen is for stories.
export function Popover({ trigger, label, children, empty, className, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const focusIn = useRef(false);
  const id = useId();
  const close = (returnFocus = true) => { setOpen(false); if (returnFocus) triggerRef.current?.focus(); };
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!panelRef.current?.contains(e.target) && !triggerRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);
  useEffect(() => {
    if (open && focusIn.current) panelRef.current?.focus();
    focusIn.current = false;
  }, [open]);
  // relatedTarget is null when a click lands on something that takes no focus (Safari buttons); the outside-click listener covers real outside clicks
  const leaves = (e) => { if (e.relatedTarget && !panelRef.current?.contains(e.relatedTarget) && !triggerRef.current?.contains(e.relatedTarget)) setOpen(false); };
  return (
    <span className={cx("ui-popover", className)}>
      {trigger({ ref: triggerRef, onClick: () => setOpen((o) => { focusIn.current = !o; return !o; }), "aria-expanded": open, "aria-controls": open ? id : undefined, "aria-haspopup": "dialog" })}
      {open && (
        <div id={id} role="dialog" aria-label={label} className="ui-popover__panel" ref={panelRef} tabIndex={-1} onBlur={leaves} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
          <div className="ui-popover__head"><h2 className="ui-popover__title">{label}</h2><IconButton icon="close" label="Close" variant="secondary" onClick={() => close()} /></div>
          {empty ? <p className="ui-popover__empty">{empty}</p> : typeof children === "function" ? children(close) : children}
        </div>
      )}
    </span>
  );
}
