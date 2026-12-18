import { forwardRef } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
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

// An icon-only button. `label` is required: it is the accessible name and the tooltip. `icon` is a FontAwesome icon definition.
export const IconButton = forwardRef(function IconButton({ icon, label, variant = "quiet", iconSize = "lg", className, ...rest }, ref) {
  return (
    <Button ref={ref} variant={variant} className={cx("ui-icon-btn", className)} title={label} aria-label={label} {...rest}>
      <FontAwesomeIcon icon={icon} size={iconSize} />
    </Button>
  );
});
