import { forwardRef } from "react";
import { Icon } from "./Icon";
import { cx } from "./cx";

// The one button (V2_UI §12.3). variant: primary | secondary | quiet | danger. busy: shows a spinner and sets aria-busy (it does not disable;
// pass disabled for that). All other props (type, onClick, aria-*, title ...) go to the native button. Real button: Enter and Space work.
export const Button = forwardRef(function Button({ variant = "secondary", busy = false, className, children, ...rest }, ref) {
  return (
    <button ref={ref} className={cx("ui-btn", `ui-btn--${variant}`, className)} aria-busy={busy || undefined} {...rest}>
      {busy && <span className="ui-spinner" aria-hidden="true" />}
      {children}
    </button>
  );
});

// An icon-only button. `label` is required: it is the accessible name and the tooltip. `icon` is the name of an Icon. `text` shows a short word beside the icon with CSS (data-text), so the accessible name stays `label` and the DOM text is unchanged. `showLabel` writes the label itself the label beside the icon (the top bar on a wide screen; CSS hides it on the phone).
export const IconButton = forwardRef(function IconButton({ icon, label, text, variant = "quiet", showLabel = false, className, ...rest }, ref) {
  return (
    <Button ref={ref} variant={variant} className={cx("ui-icon-btn", showLabel && "ui-icon-btn--labelled", className)} title={label} aria-label={label} data-text={text} {...rest}>
      <Icon name={icon} />
      {showLabel && <span className="ui-icon-btn__label">{label}</span>}
    </Button>
  );
});
