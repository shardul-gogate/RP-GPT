import { useEffect } from 'react';
import { Select } from './ui/Fields';
import { ThemeLimits } from '../utils/constants';
import { ThemeLabels, applyTheme, resolveTheme, restoreSavedTheme } from '../utils/theme';

// The Appearance section of Settings (V2-S13). Choosing a theme shows it at once; Save keeps it in settings (the parent saves `value`),
// and leaving Settings without saving puts the saved theme back.
export default function ThemePicker({ value, onChange }) {
  useEffect(() => restoreSavedTheme, []);
  return (
    <fieldset className="settings-section">
      <legend>Appearance</legend>
      <label className='settings-ollama'>
        <span>Theme: </span>
        <Select value={resolveTheme(value)} onChange={(e) => { applyTheme(e.target.value); onChange(e.target.value); }}>
          {ThemeLimits.themes.map((t) => <option key={t} value={t}>{ThemeLabels[t]}</option>)}
        </Select>
      </label>
    </fieldset>
  );
}
