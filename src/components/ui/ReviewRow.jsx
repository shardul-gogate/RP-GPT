import { cx } from "./cx";

// One proposal or one change-log entry (V2_UI §12.3). A list item. The look comes from data attributes, so a caller can keep its own class names.
// state: pending | group | stale | declined | applied | undone. `labels` are Badges; `actions` are Buttons. Layout (the Tavern mockup): the labels (status word first) on a header line, the body beside the buttons, the buttons on the right.
export function ReviewRow({ state = "pending", labels, actions, className, children, ...rest }) {
  return (
    <li className={cx(className)} data-review-row={state} {...rest}>
      {labels && <div className="ui-review-row__labels">{labels}</div>}
      {children && <div className="ui-review-row__body">{children}</div>}
      {actions && <div className="ui-review-row__actions">{actions}</div>}
    </li>
  );
}
