import { faCheck, faXmark, faPaperPlane, faArrowsRotate, faDeleteLeft, faAnglesRight } from "@fortawesome/free-solid-svg-icons";
import { IconButton } from "./ui/Button";
import { InputIconEnum } from "../utils/enums";

// The icon buttons of the input area and of the turn editor: icon and tooltip by kind.
const Kinds = {
  [InputIconEnum.DONE]: [faCheck, "Confirm Edit"],
  [InputIconEnum.CANCEL]: [faXmark, "Cancel Edit"],
  [InputIconEnum.SEND]: [faPaperPlane, "Send Prompt"],
  [InputIconEnum.REGENERATE]: [faArrowsRotate, "Regenerate Last Message"],
  [InputIconEnum.DELETE]: [faDeleteLeft, "Delete Last Message"],
  [InputIconEnum.CONTINUE]: [faAnglesRight, "Continue Generation"],
};

export function InputIcon({ icon, onClick, disabled }) {
  const [glyph, label] = Kinds[icon];
  return <IconButton icon={glyph} label={label} onClick={onClick} disabled={disabled} />;
}
