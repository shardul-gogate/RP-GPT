import { Button } from "./Button";
import { cx } from "./cx";

// The three states of every screen that is not filled (V2_UI §10, §12.3).
export function EmptyState({ className, children }) {
  return <p className={cx("ui-state ui-state--empty state-note", className)}>{children}</p>;
}

export function LoadingState({ className, children }) {
  return <span aria-live="polite" className={cx("ui-state ui-state--loading state-note state-loading", className)}>{children}</span>;
}

// `message` is read out at once (role="alert"). onRetry draws the Retry button.
export function ErrorState({ message, onRetry, className }) {
  return (
    <>
      <span role="alert" className={cx("ui-state ui-state--error state-note state-error", className)}>{message}</span>
      {onRetry && <Button className="state-retry" onClick={onRetry}>Retry</Button>}
    </>
  );
}
