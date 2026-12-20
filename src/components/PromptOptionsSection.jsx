import { TextField, TextArea, Select } from "./ui/Fields";
import { PromptLimits } from "../utils/constants";
import { buildRules } from "../utils/rules";
import { PerspectiveLabels, PersonaLabels } from "../utils/settingsForm";

// The Story section of the Settings form (V2-S16): persona, genre, point of view and house rules, and a live preview of the Rules text
// built from the unsaved values (the same buildRules the prompt and the preview use). The fixed rule texts are in utils/instructions.mjs.
// lead: a field placed first in the grid (the Settings window puts the story Model there).
export default function PromptOptionsSection({ fields, setField, errors, lead }) {
  const rules = buildRules({ persona: fields.persona, genre: fields.genre, perspective: fields.perspective, houseRules: fields.houseRules });
  const count = [...fields.houseRules.trim()].length;
  return (
    <fieldset className="settings-section settings-grid">
      <legend>Story</legend>
      {lead}
      <Select label="Persona" value={fields.persona} onChange={(e) => setField("persona", e.target.value)}>
        {PromptLimits.personas.map((p) => <option key={p} value={p}>{PersonaLabels[p]}</option>)}
      </Select>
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
        fieldClassName="settings-grid__wide"
        label="House rules"
        hint={`Optional. Your own short rules, added at the end of the rules text. ${count} of ${PromptLimits.houseRulesMax} characters.`}
        error={errors.houseRules}
        rows={5}
        value={fields.houseRules}
        onChange={(e) => setField("houseRules", e.target.value)}
      />
      <TextArea
        className="settings-system-instructions"
        fieldClassName="settings-grid__wide"
        label="Rules text sent to the model"
        hint={`Parts in order: ${rules.parts.map((p) => p.label).join(", ")}. Changing the persona, genre, perspective or house rules changes the start of the prompt, so Ollama recomputes the whole prompt on the next reply, once.`}
        rows={8}
        readOnly
        value={rules.text}
      />
    </fieldset>
  );
}
