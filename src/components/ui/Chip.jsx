import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { cx } from "./cx";

// A short status or filter (V2_UI §12.3). tone: neutral | pending | accepted | declined | stale | error | warning.
// With onClick it is a button (a filter chip also takes `pressed`); with onRemove it gets a remove button; otherwise it is plain text.
// The tone only styles. The words carry the meaning, so colour is never the only signal.
export function Chip({ tone = "neutral", onClick, pressed, onRemove, removeLabel = "Remove", className, children, ...rest }) {
  const classes = cx("ui-chip", `ui-chip--${tone}`, onClick && "ui-chip--action", className);
  if (onClick) {
    return <button type="button" className={classes} aria-pressed={pressed} onClick={onClick} {...rest}>{children}</button>;
  }
  return (
    <span className={classes} {...rest}>
      {children}
      {onRemove && <button type="button" className="ui-chip__remove" aria-label={removeLabel} onClick={onRemove}><FontAwesomeIcon icon={faXmark} aria-hidden="true" /></button>}
    </span>
  );
}

// A small label on a row or card: AI, Locked, Sample, group, out of date, declined. Text, not colour alone.
export function Badge({ tone = "neutral", className, children, ...rest }) {
  return <span className={cx("ui-badge", `ui-badge--${tone}`, className)} {...rest}>{children}</span>;
}
