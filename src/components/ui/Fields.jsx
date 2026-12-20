import { forwardRef, useId } from "react";
import { cx } from "./cx";

// Form controls (V2_UI §12.3). Each is the native control with the shared look. Pass `label` (and `hint`, `error`) to get the full field:
// a visible label, a hint line, and an error line that is linked with aria-describedby and sets aria-invalid. Without them the control stands
// alone, for use inside a screen's own <label> or with an aria-label.
function Field({ label, hint, error, control, id, className }) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cx("ui-field", className)}>
      <label htmlFor={id} className="ui-field__label">{label}</label>
      {control({ id, "aria-invalid": error ? true : undefined, "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined })}
      {hint && <span id={hintId} className="ui-field__hint">{hint}</span>}
      {error && <span id={errorId} role="alert" className="ui-field__error">{error}</span>}
    </div>
  );
}

// fieldClassName: a class for the field wrapper (the label, the control, the hint and the error), when a label is given.
const wrap = (Tag, base) => forwardRef(function Control({ label, hint, error, className, fieldClassName, id, ...rest }, ref) {
  const auto = useId();
  const control = (extra) => <Tag ref={ref} className={cx(base, className)} {...extra} {...rest} />;
  if (!label && !hint && !error) return control({ id });
  return <Field label={label} hint={hint} error={error} id={id ?? auto} control={control} className={fieldClassName} />;
});

export const TextField = wrap("input", "ui-input");
export const TextArea = wrap("textarea", "ui-input ui-textarea");
export const Select = wrap("select", "ui-input ui-select");

// A checkbox. With `label` it is the whole row (the box and its text in one label); without, just the box.
export const Checkbox = forwardRef(function Checkbox({ label, className, ...rest }, ref) {
  const box = <input ref={ref} type="checkbox" className={cx("ui-check", !label && className)} {...rest} />;
  return label ? <label className={cx("ui-check-row", className)}>{box}{label}</label> : box;
});
