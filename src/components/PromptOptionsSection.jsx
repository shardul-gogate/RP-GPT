import { TextField, TextArea, Select } from "./ui/Fields";
import { PromptLimits } from "../utils/constants";
import { buildRules } from "../utils/rules";
import { PerspectiveLabels } from "../utils/settingsForm";

// The Story section of the Settings form (V2-S15): the prompt options, the owner's typed text as amendments, and a live preview of
// the Rules text built from the unsaved values (the same buildRules the prompt and the preview use).
export default function PromptOptionsSection({ fields, setField, errors, systemInstructions, setSystemInstructions }) {
  const rules = buildRules({ genre: fields.genre, perspective: fields.perspective, systemInstructions });
  return (
    <fieldset className="settings-section">
      <legend>Story</legend>
      <TextField
        label="Genre"
        hint={`Optional, one line, at most ${PromptLimits.genreMax} characters. Example: Medieval fantasy.`}
        error={errors.genre}
        value={fields.genre}
        onChange={(e) => setField("genre", e.target.value)}
      />
      <Select label="Player perspective" value={fields.perspective} onChange={(e) => setField("perspective", e.target.value)}>
        {PromptLimits.perspectives.map((p) => <option key={p} value={p}>{PerspectiveLabels[p]}</option>)}
      </Select>
      <TextArea
        className="settings-system-instructions"
        label="Amendments (added after the options)"
        hint="Your own rules. Text that repeats or contradicts an option above is still sent, so the model sees both."
        rows={10}
        value={systemInstructions}
        onChange={(e) => setSystemInstructions(e.target.value)}
        placeholder="Amendments"
      />
      <TextArea
        className="settings-system-instructions"
        label="Rules text sent to the model"
        hint="Changing the genre, the perspective or the amendments changes the start of the prompt, so Ollama recomputes the whole prompt on the next reply, once."
        rows={8}
        readOnly
        value={rules.text}
      />
    </fieldset>
  );
}
