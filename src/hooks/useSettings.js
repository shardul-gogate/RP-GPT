import { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import { ApiPaths } from '../utils/constants';

// V2-S16 and V2-S17: an old save may still hold these fields (the two instructions, theme). The server refuses them on a write, so they never reach state or a POST.
const withoutRemoved = ({ systemInstructions, summaryInstructions, theme, ...rest }) => rest;

export function useSettings(availableModels = []) {
  const [settings, setSettings] = useState(null);

  // refetch changes when availableModels changes, so the effect below refetches once more when models
  // arrive. That keeps the model check correct; an onLoaded closure holding an older refetch is harmless.
  const refetch = useCallback(() => api.get(ApiPaths.Api_Settings)
      .then((raw) => {
        const data = withoutRemoved(raw);
        if (availableModels.length > 0) {
          const ollamModelExists = availableModels.some(m => m.model === data.ollamaModel);
          // A blank or absent summaryModel means the story model: it is never rewritten.
          const summaryModelExists = !data.summaryModel || availableModels.some(m => m.model === data.summaryModel);
          if (!ollamModelExists || !summaryModelExists) {
            const correctedSettings = { ...data, ollamaModel: ollamModelExists ? data.ollamaModel : availableModels[0].model, summaryModel: data.summaryModel && !summaryModelExists ? availableModels[0].model : data.summaryModel };
            setSettings(correctedSettings);
            api.post(ApiPaths.Api_Settings, correctedSettings).catch(() => {});
          } else {
            setSettings(data);
          }
        } else {
          setSettings(data);
        }
      })
      .catch(() => {}), [availableModels]);

  useEffect(() => { refetch(); }, [refetch]);

  const saveSettings = (settingsToSave) => {
    const newSettings = withoutRemoved(settingsToSave);
    setSettings(newSettings);
    // A failed save reloads what is stored, so a control never shows a setting that was not stored (the toast says why).
    api.post(ApiPaths.Api_Settings, newSettings).catch(() => refetch());
  };

  return { settings, saveSettings, refetch };
}
