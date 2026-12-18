import { Select } from "./ui/Fields";
import { ReplyLengths, ReplyLengthLabels, numPredictHint } from "../utils/settingsForm";

// The reply length control, next to the player's input (V2-S15). A saved setting: the parent saves it as soon as it changes.
// A stored value that is not one of the five shows as Normal (the builder ignores it too).
export default function ReplyLengthSelect({ value, onChange, numPredict }) {
  const shown = ReplyLengths.includes(value) ? value : "normal";
  const hint = numPredictHint(shown, numPredict);
  return (
    <Select label="Reply length" value={shown} hint={hint || undefined} onChange={(e) => onChange(e.target.value)}>
      {ReplyLengths.map((r) => <option key={r} value={r}>{ReplyLengthLabels[r]}</option>)}
    </Select>
  );
}
