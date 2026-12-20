import { Button, IconButton } from "./ui/Button";
import { InputIconEnum } from "../utils/enums";

// The icon buttons of the input area and of the turn editor: icon and tooltip by kind.
const Kinds = {
  [InputIconEnum.DONE]: ["check", "Confirm Edit"],
  [InputIconEnum.CANCEL]: ["close", "Cancel Edit"],
  [InputIconEnum.SEND]: ["send", "Send: send prompt"],
  [InputIconEnum.REGENERATE]: ["again", "Retry: regenerate last message"],
  [InputIconEnum.DELETE]: ["erase", "Erase: delete last message"],
  [InputIconEnum.CONTINUE]: ["next", "Continue: continue generation"],
};

// In the input area the four actions are buttons with the word only (no icon), as in the Tavern mockup (Send primary, Retry and Continue secondary, Erase danger).
// The accessible name starts with the visible word ("Retry: regenerate last message"), so a voice user saying "click Retry" hits it (WCAG 2.5.3). In the turn editor they are plain icon buttons.
const Labelled = {
  [InputIconEnum.SEND]: ["Send", "primary"],
  [InputIconEnum.REGENERATE]: ["Retry", "secondary"],
  [InputIconEnum.CONTINUE]: ["Continue", "secondary"],
  [InputIconEnum.DELETE]: ["Erase", "danger"],
};

export function InputIcon({ icon, onClick, disabled, labelled = false }) {
  const [glyph, label] = Kinds[icon];
  if (!labelled) return <IconButton icon={glyph} label={label} onClick={onClick} disabled={disabled} />;
  const [word, variant] = Labelled[icon];
  return <Button variant={variant} title={label} aria-label={label} onClick={onClick} disabled={disabled}>{word}</Button>;
}
