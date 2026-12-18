import { cx } from "./cx";

// One proposal or one change-log entry (V2_UI §12.3). A list item. The look comes from data attributes, so a caller can keep its own class names.
// state: pending | group | stale | declined | applied | undone. `labels` are Badges; `actions` are Buttons.
export function ReviewRow({ state = "pending", labels, actions, className, children, ...rest }) {
  return (
    <li className={cx(className)} data-review-row={state} {...rest}>
      {labels && <div className="ui-review-row__labels">{labels}</div>}
      {children}
      {actions && <div className="ui-review-row__actions">{actions}</div>}
    </li>
  );
}
