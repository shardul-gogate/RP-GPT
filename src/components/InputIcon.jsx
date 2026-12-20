import { IconButton } from "./ui/Button";
import { InputIconEnum } from "../utils/enums";

// The icon buttons of the input area and of the turn editor: icon and tooltip by kind.
const Kinds = {
  [InputIconEnum.DONE]: ["check", "Confirm Edit"],
  [InputIconEnum.CANCEL]: ["close", "Cancel Edit"],
  [InputIconEnum.SEND]: ["send", "Send Prompt"],
  [InputIconEnum.REGENERATE]: ["again", "Regenerate Last Message"],
  [InputIconEnum.DELETE]: ["erase", "Delete Last Message"],
  [InputIconEnum.CONTINUE]: ["next", "Continue Generation"],
};

// In the input area the four actions are labelled buttons, as in the Tavern mockup (Send primary, Retry and Continue secondary, Erase danger).
// The accessible name stays the long one ("Send Prompt"); the short word is what you see. In the turn editor they are plain icon buttons.
const Labelled = {
  [InputIconEnum.SEND]: ["Send", "primary"],
  [InputIconEnum.REGENERATE]: ["Retry", "secondary"],
  [InputIconEnum.CONTINUE]: ["Continue", "secondary"],
  [InputIconEnum.DELETE]: ["Erase", "danger"],
};

export function InputIcon({ icon, onClick, disabled, labelled = false }) {
  const [glyph, label] = Kinds[icon];
  const [word, variant] = labelled ? Labelled[icon] : [undefined, undefined];
  return <IconButton icon={glyph} label={label} text={word} variant={variant} onClick={onClick} disabled={disabled} />;
}
