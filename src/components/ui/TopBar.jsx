import { useRef } from "react";
import { IconButton } from "./Button";
import { cx } from "./cx";

// Grouped actions (V2_UI §12.3). groups: [{ label, items: [{ id, icon, label, onClick }] }]. One toolbar; the left and right arrows move between its buttons
// (inside a group and on to the next). Desktop shows a row with group labels; at 700 px the same bar sits at the bottom of the screen, without the labels.
export function TopBar({ title, groups, className }) {
  const ref = useRef(null);
  const keyDown = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const buttons = [...ref.current.querySelectorAll("button:not(:disabled)")];
    const at = buttons.indexOf(document.activeElement);
    if (at < 0) return;
    e.preventDefault();
    buttons[(at + (e.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length].focus();
  };
  return (
    <div className={cx("ui-topbar", className)}>
      <div className="ui-topbar__title">{title}</div>
      <div className="ui-topbar__tools" role="toolbar" aria-label="Tools" ref={ref} onKeyDown={keyDown}>
        {groups.map((g) => (
          <div key={g.label} className="ui-topbar__group" role="group" aria-label={g.label}>
            <span className="ui-topbar__group-label" aria-hidden="true">{g.label}</span>
            <div className="ui-topbar__items">
              {g.items.map((item) => <IconButton key={item.id} icon={item.icon} label={item.label} onClick={item.onClick} showLabel />)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
