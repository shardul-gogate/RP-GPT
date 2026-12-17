import { IconButton } from './IconButton';
import { IconButtonEnum } from '../utils/enums';
import { useRef, useState } from 'react';
import { useModalFocus } from '../hooks/useModalFocus';
import { ContextLimits } from '../utils/constants';
import { initialFields, validateFields, toSettingsFields, worldModelDiffers, ReplyLengths, WorldUpdateLabels, LayerLabels } from '../utils/settingsForm';

export default function SettingsModal({ settings, saveSettings, ollamaModels, closeModal}) {
  const [ollamaModel, setOllamaModel] = useState(settings.ollamaModel);
  const [summaryModel, setSummaryModel] = useState(settings.summaryModel ?? '');
  const [systemInstructions, setSystemInstructions] = useState(settings.systemInstructions);
  const [summaryInstructions, setSummaryInstructions] = useState(settings.summaryInstructions);
  const [options, setOptions] = useState(settings.options);
  const [fields, setFields] = useState(() => initialFields(settings));
  const setField = (name, value) => setFields((f) => ({ ...f, [name]: value }));
  const errors = validateFields(fields);
  const invalid = Object.keys(errors).length > 0;
  const dialogRef = useRef(null);
  useModalFocus(dialogRef);

  const handleSave = () => {
    if (invalid) return;
    const next = { ...settings, ollamaModel, summaryModel, systemInstructions, summaryInstructions, options, ...toSettingsFields(fields) };
    // A blank budget means the default, so a stored value must go.
    if (fields.contextBudgetWords.trim() === "") delete next.contextBudgetWords;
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

  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === 'Escape') closeModal(); }}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label="Settings" ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <span>Settings</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal} />
        </div>
        <div className='settings-ollama'>
          <span>Select Model: </span>
          <select value={ollamaModel} onChange={(e) => setOllamaModel(e.target.value)}>
            {
              ollamaModels.map(model => (
                <option key={model.model} value={model.model}>{model.model}</option>
              ))
            }
          </select>
        </div>
        <fieldset className="settings-section">
          <legend>Story</legend>
          <label className='settings-ollama'>
            <span>Reply length: </span>
            <select value={fields.replyLength} onChange={(e) => setField('replyLength', e.target.value)}>
              {ReplyLengths.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
        </fieldset>
        <fieldset className="settings-section">
          <legend>Context</legend>
          <label className='settings-ollama'>
            <span>Context budget (words, blank = default): </span>
            <input type="text" inputMode="numeric" value={fields.contextBudgetWords} aria-invalid={errors.contextBudgetWords ? true : undefined} aria-describedby={errors.contextBudgetWords ? 'err-contextBudgetWords' : undefined} onChange={(e) => setField('contextBudgetWords', e.target.value)} />
          </label>
          {errors.contextBudgetWords && <span id="err-contextBudgetWords" role="alert">{errors.contextBudgetWords}</span>}
          <label className='settings-ollama'>
            <span>Recent turns kept whole (minimum): </span>
            <input type="text" inputMode="numeric" value={fields.minRecentTurns} aria-invalid={errors.minRecentTurns ? true : undefined} aria-describedby={errors.minRecentTurns ? 'err-minRecentTurns' : undefined} onChange={(e) => setField('minRecentTurns', e.target.value)} />
          </label>
          {errors.minRecentTurns && <span id="err-minRecentTurns" role="alert">{errors.minRecentTurns}</span>}
          <label className='settings-ollama'>
            <span>Turns scanned for mentions: </span>
            <input type="text" inputMode="numeric" value={fields.mentionTurns} aria-invalid={errors.mentionTurns ? true : undefined} aria-describedby={errors.mentionTurns ? 'err-mentionTurns' : undefined} onChange={(e) => setField('mentionTurns', e.target.value)} />
          </label>
          {errors.mentionTurns && <span id="err-mentionTurns" role="alert">{errors.mentionTurns}</span>}
          {['first', 'second', 'third'].map((place, i) => (
            <label key={place} className='settings-ollama'>
              <span>Cut {place}: </span>
              <select value={fields.cutOrder[i]} aria-invalid={errors.cutOrder ? true : undefined} aria-describedby={errors.cutOrder ? 'err-cutOrder' : undefined} onChange={(e) => setCut(i, e.target.value)}>
                {ContextLimits.layers.map((l) => <option key={l} value={l}>{LayerLabels[l]}</option>)}
              </select>
            </label>
          ))}
          {errors.cutOrder && <span id="err-cutOrder" role="alert">{errors.cutOrder}</span>}
        </fieldset>
        <fieldset className="settings-section">
          <legend>World updates</legend>
          <label className='settings-ollama'>
            <span>World updates: </span>
            <select value={fields.worldUpdates} onChange={(e) => setField('worldUpdates', e.target.value)}>
              {Object.entries(WorldUpdateLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className='settings-ollama'>
            <span>World model: </span>
            <select value={fields.worldModel} onChange={(e) => setField('worldModel', e.target.value)}>
              <option value="">Same as the story model</option>
              {/* A stored model that is not installed stays selectable, so Save does not change it by accident. */}
              {fields.worldModel !== '' && !models.includes(fields.worldModel) && <option value={fields.worldModel}>{fields.worldModel} (not installed)</option>}
              {models.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          {worldModelDiffers(fields.worldModel, ollamaModel) && (
            <span role="alert">The world model differs from the story model. Ollama may have to unload and reload models between a reply and its world update, which can slow the next reply.</span>
          )}
        </fieldset>
        <fieldset className="settings-section">
          <legend>Summary</legend>
          <div className='settings-ollama'>
            <span>Select Summary Model: </span>
            <select value={summaryModel} onChange={(e) => setSummaryModel(e.target.value)}>
              <option value="">Same as the story model</option>
              {
                ollamaModels.map(model => (
                  <option key={model.model} value={model.model}>{model.model}</option>
                ))
              }
            </select>
          </div>
          <label className='settings-ollama'>
            <span>Summarize when the recent story passes this share of the context budget (recentShare): </span>
            <input type="text" inputMode="decimal" value={fields.recentShare} aria-invalid={errors.recentShare ? true : undefined} aria-describedby={errors.recentShare ? 'err-recentShare' : undefined} onChange={(e) => setField('recentShare', e.target.value)} />
          </label>
          {errors.recentShare && <span id="err-recentShare" role="alert">{errors.recentShare}</span>}
          <label className='settings-ollama'>
            <span>Merge old chapters when the summary passes this share (summaryShare): </span>
            <input type="text" inputMode="decimal" value={fields.summaryShare} aria-invalid={errors.summaryShare ? true : undefined} aria-describedby={errors.summaryShare ? 'err-summaryShare' : undefined} onChange={(e) => setField('summaryShare', e.target.value)} />
          </label>
          {errors.summaryShare && <span id="err-summaryShare" role="alert">{errors.summaryShare}</span>}
        </fieldset>
        <textarea
          className='settings-system-instructions'
          rows={10}
          value={systemInstructions}
          onChange={(e) => setSystemInstructions(e.target.value)}
          placeholder='System Instructions'
        />
        <textarea
          className='settings-system-instructions'
          rows={10}
          value={summaryInstructions}
          onChange={(e) => setSummaryInstructions(e.target.value)}
          placeholder='Summary Instructions'
        />
        <div className='settings-ollama'>
          <span>temperature: </span>
          <input
            type="number"
            value={options.temperature}
            onChange={(e) => setOptions(
              { ...options, temperature: parseFloat(e.target.value) }
            )}
          />
        </div>
        <div className='settings-ollama'>
          <span>top-p: </span>
          <input
            type="number"
            value={options.top_p}
            onChange={(e) => setOptions(
              { ...options, top_p: parseFloat(e.target.value) }
            )}
          />
        </div>
        <div className='settings-ollama'>
          <span>top-k: </span>
          <input
            type="number"
            value={options.top_k}
            onChange={(e) => setOptions(
              { ...options, top_k: parseInt(e.target.value) }
            )}
          />
        </div>
        <div className='settings-ollama'>
          <span>num_predict: </span>
          <input
            type="number"
            value={options.num_predict}
            onChange={(e) => setOptions(
              { ...options, num_predict: parseInt(e.target.value) }
            )}
          />
        </div>
        <div className='settings-ollama'>
          <span>repeat_penalty: </span>
          <input
            type="number"
            value={options.repeat_penalty}
            onChange={(e) => setOptions(
              { ...options, repeat_penalty: parseFloat(e.target.value) }
            )}
          />
        </div>
        <div className='settings-ollama'>
          <span>repeat_last_n: </span>
          <input
            type="number"
            value={options.repeat_last_n}
            onChange={(e) => setOptions(
              { ...options, repeat_last_n: parseInt(e.target.value) }
            )}
          />
        </div>
        <div className='settings-ollama'>
          <span>num_ctx: </span>
          <input
            type="number"
            value={options.num_ctx}
            onChange={(e) => setOptions(
              { ...options, num_ctx: parseInt(e.target.value) }
            )}
          />
        </div>
        <button className='settings-save-button' onClick={handleSave} disabled={invalid}>Save</button>
      </div>
    </div>
  );
}
