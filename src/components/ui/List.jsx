import { cx } from "./cx";

// Any list (V2_UI §12.3). ListRow state: default | selected | archived. `actions` sit on the right; each action is its own tab stop.
export function List({ label, className, children, ...rest }) {
  return <ul className={cx("ui-list", className)} aria-label={label} {...rest}>{children}</ul>;
}

export function ListRow({ state = "default", actions, className, children, ...rest }) {
  return (
    <li className={cx("ui-list-row", state !== "default" && `ui-list-row--${state}`, className)} {...rest}>
      <div className="ui-list-row__body">{children}</div>
      {actions && <div className="ui-list-row__actions">{actions}</div>}
    </li>
  );
}
