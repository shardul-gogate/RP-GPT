import { useId, useRef } from "react";
import { cx } from "./cx";

// Switches between a few views inside a window (V2_UI §12.3). tabs: [{ id, label, disabled }]. The parent owns `value` and renders the panel
// (give it role="tabpanel" and aria-labelledby={tabId(idPrefix, id)}). Left and Right arrows, Home and End move between tabs; Tab leaves the list.
export const tabId = (prefix, id) => `${prefix}-tab-${id}`;

export function Tabs({ tabs, value, onChange, label, idPrefix, className }) {
  const auto = useId();
  const prefix = idPrefix ?? auto;
  const ref = useRef(null);
  const keyDown = (e) => {
    const enabled = tabs.filter((t) => !t.disabled);
    const at = enabled.findIndex((t) => t.id === value);
    const to = e.key === "Home" ? 0 : e.key === "End" ? enabled.length - 1 : e.key === "ArrowRight" ? (at + 1) % enabled.length : e.key === "ArrowLeft" ? (at - 1 + enabled.length) % enabled.length : null;
    if (to === null) return;
    e.preventDefault();
    onChange(enabled[to].id);
    ref.current.querySelectorAll('[role="tab"]')[tabs.indexOf(enabled[to])]?.focus();
  };
  return (
    <div className={cx("ui-tabs", className)} role="tablist" aria-label={label} ref={ref} onKeyDown={keyDown}>
      {tabs.map((t) => (
        <button
          key={t.id}
          id={tabId(prefix, t.id)}
          type="button"
          role="tab"
          className="ui-tab"
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          disabled={t.disabled}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
