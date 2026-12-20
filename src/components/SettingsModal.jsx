import { Button } from "./ui/Button"
import { TextField, Select } from "./ui/Fields"
import ModalShell from './ModalShell';
import { useState } from 'react';
import { ContextLimits } from '../utils/constants';
import PromptOptionsSection from './PromptOptionsSection';
import { initialFields, validateFields, toSettingsFields, worldModelDiffers, WorldUpdateLabels, LayerLabels } from '../utils/settingsForm';

export default function SettingsModal({ settings, saveSettings, ollamaModels, closeModal}) {
  const [ollamaModel, setOllamaModel] = useState(settings.ollamaModel);
  const [summaryModel, setSummaryModel] = useState(settings.summaryModel ?? '');
  const [options, setOptions] = useState(settings.options);
  const [fields, setFields] = useState(() => initialFields(settings));
  const setField = (name, value) => setFields((f) => ({ ...f, [name]: value }));
  const errors = validateFields(fields);
  const invalid = Object.keys(errors).length > 0;

  const handleSave = () => {
    if (invalid) return;
    const next = { ...settings, ollamaModel, summaryModel, options, ...toSettingsFields(fields) };
    // An old file may still hold a removed field (V2-S16: the two instructions, V2-S17: theme); the server refuses a POST that has one, so they are dropped here.
    delete next.systemInstructions;
    delete next.summaryInstructions;
    delete next.theme;
    // A blank budget means the default, so a stored value must go.
    if (fields.contextBudgetWords.trim() === "") delete next.contextBudgetWords;
    if (fields.genre.trim() === "") delete next.genre;
    if (fields.houseRules.trim() === "") delete next.houseRules;
    saveSettings(next);
    closeModal();
  };

  // The cut order is three picks, first cut to last cut; picking a layer already used swaps the two.
  const setCut = (position, layer) => {
    const order = [...fields.cutOrder];
    const other = order.indexOf(layer);
    order[other] = order[position];
    order[position] = layer;
    setField('cutOrder', order);
  };
  const models = ollamaModels.map((m) => m.model);

  // One option field of the Ollama sampling block: a labelled number box that keeps the other options.
  const option = (key, label, parse) => (
    <TextField label={label} type="number" value={options[key]} onChange={(e) => setOptions({ ...options, [key]: parse(e.target.value) })} />
  );
  const numeric = (name, label, extra) => (
    <TextField label={label} type="text" inputMode="numeric" error={errors[name]} value={fields[name]} onChange={(e) => setField(name, e.target.value)} {...extra} />
  );
  const modelOptions = ollamaModels.map((model) => <option key={model.model} value={model.model}>{model.model}</option>);

  // V2-S17 review S7: every field is the shared labelled field in the mockup's field grid (settings-grid), a section is a fieldset, Cancel and Save sit in the window's footer.
  return (
    <ModalShell label="Settings" onClose={closeModal} footer={<><Button onClick={closeModal}>Cancel</Button><Button variant="primary" onClick={handleSave} disabled={invalid}>Save</Button></>}>
      <PromptOptionsSection
        fields={fields}
        setField={setField}
        errors={errors}
        lead={<Select label="Model" value={ollamaModel} onChange={(e) => setOllamaModel(e.target.value)}>{modelOptions}</Select>}
      />
      <fieldset className="settings-section settings-grid">
        <legend>Context</legend>
        {numeric("contextBudgetWords", "Context budget (words)", { hint: "Blank = default" })}
        {numeric("minRecentTurns", "Recent turns kept whole (minimum)")}
        {numeric("mentionTurns", "Turns scanned for mentions")}
        {['first', 'second', 'third'].map((place, i) => (
          <Select key={place} label={`Cut ${place}`} value={fields.cutOrder[i]} aria-invalid={errors.cutOrder ? true : undefined} onChange={(e) => setCut(i, e.target.value)}>
            {ContextLimits.layers.map((l) => <option key={l} value={l}>{LayerLabels[l]}</option>)}
          </Select>
        ))}
        {errors.cutOrder && <span id="err-cutOrder" role="alert" className="ui-field__error settings-grid__wide">{errors.cutOrder}</span>}
      </fieldset>
      <fieldset className="settings-section settings-grid">
        <legend>World updates</legend>
        <Select label="World updates" value={fields.worldUpdates} onChange={(e) => setField('worldUpdates', e.target.value)}>
          {Object.entries(WorldUpdateLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select label="World model" value={fields.worldModel} onChange={(e) => setField('worldModel', e.target.value)}>
          <option value="">Same as the story model</option>
          {/* A stored model that is not installed stays selectable, so Save does not change it by accident. */}
          {fields.worldModel !== '' && !models.includes(fields.worldModel) && <option value={fields.worldModel}>{fields.worldModel} (not installed)</option>}
          {models.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        {worldModelDiffers(fields.worldModel, ollamaModel) && (
          <p role="alert" className="notice notice-warning settings-grid__wide"><strong>Warning:</strong> The world model differs from the story model. Ollama may have to unload and reload models between a reply and its world update, which can slow the next reply.</p>
        )}
      </fieldset>
      <fieldset className="settings-section settings-grid">
        <legend>Summary</legend>
        <Select label="Summary model" value={summaryModel} onChange={(e) => setSummaryModel(e.target.value)}>
          <option value="">Same as the story model</option>
          {modelOptions}
        </Select>
        <TextField label="recentShare" hint="Summarize when the recent story passes this share of the context budget." type="text" inputMode="decimal" error={errors.recentShare} value={fields.recentShare} onChange={(e) => setField('recentShare', e.target.value)} />
        <TextField label="summaryShare" hint="Merge old chapters when the summary passes this share." type="text" inputMode="decimal" error={errors.summaryShare} value={fields.summaryShare} onChange={(e) => setField('summaryShare', e.target.value)} />
      </fieldset>
      <fieldset className="settings-section settings-grid">
        <legend>Ollama options</legend>
        {option("temperature", "temperature", parseFloat)}
        {option("top_p", "top-p", parseFloat)}
        {option("top_k", "top-k", parseInt)}
        {option("num_predict", "num_predict", parseInt)}
        {option("repeat_penalty", "repeat_penalty", parseFloat)}
        {option("repeat_last_n", "repeat_last_n", parseInt)}
        {option("num_ctx", "num_ctx", parseInt)}
      </fieldset>
    </ModalShell>
  );
}
