import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faUser, faLocationDot, faScroll, faBookOpen } from "@fortawesome/free-solid-svg-icons";
import { cx } from "./cx";

// One world item or quest (V2_UI §12.3). kind: character | location | quest | byte | generic. The type mark is an icon (decoration, aria-hidden): the card text or a Badge always says the kind in words, so the icon is never the only signal.
// state: normal | selected | archived | pending | stale. `label` is the accessible name. When onOpen is given the whole card is one tab stop.
const Marks = {
  character: faUser,
  location: faLocationDot,
  quest: faScroll,
  byte: faBookOpen,
};

export function Card({ kind = "generic", state = "normal", label, title, badges, onOpen, className, children, ...rest }) {
  const mark = Marks[kind];
  const group = label && !onOpen ? { role: "group" } : null; // an aria-label on a plain div is ignored, so a labelled card is a group
  const open = onOpen && { role: "button", tabIndex: 0, onClick: onOpen, onKeyDown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(); } } };
  return (
    <div className={cx("ui-card", `ui-card--${kind}`, state !== "normal" && `ui-card--${state}`, className)} aria-label={label} {...group} {...open} {...rest}>
      {(mark || title || badges) && (
        <div className="ui-card__head">
          {mark && <span className="ui-card__mark"><FontAwesomeIcon icon={mark} aria-hidden="true" /></span>}
          {title && <span className="ui-card__title">{title}</span>}
          {badges}
        </div>
      )}
      {children}
    </div>
  );
}
