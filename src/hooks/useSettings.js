import { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import { ApiPaths } from '../utils/constants';

export function useSettings(availableModels = []) {
  const [settings, setSettings] = useState(null);

  // refetch changes when availableModels changes, so the effect below refetches once more when models
  // arrive. That keeps the model check correct; an onLoaded closure holding an older refetch is harmless.
  const refetch = useCallback(() => api.get(ApiPaths.Api_Settings)
      .then((data) => {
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

  const saveSettings = (newSettings) => {
    const before = settings;
    setSettings(newSettings);
    // A failed save puts the saved value back, so a control never shows a setting that was not stored (the toast says why).
    api.post(ApiPaths.Api_Settings, newSettings).catch(() => setSettings(before));
  };

  return { settings, saveSettings, refetch };
}
