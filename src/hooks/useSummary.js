import { useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import { ApiPaths } from '../utils/constants';

export function useSummary() {
  const [summary, setSummary] = useState([]);

  const refetch = useCallback(() => api.get(ApiPaths.Api_Summary)
    .then((data) => setSummary(data))
    .catch(() => {}), []);

  useEffect(() => { refetch(); }, [refetch]);

  const saveSummary = (newSummary) => {
    setSummary(newSummary);
    api.post(ApiPaths.Api_Summary, newSummary).catch(() => {});
  };

  async function generateSummary(prompt, settings, onGenerate) {
    const { summaryModel, summaryInstructions, options } = settings;
    const payload = {
      prompt: prompt,
      // blank or absent summaryModel: the story model (V2_PLAN decision 4)
      model: summaryModel || settings.ollamaModel,
      system: summaryInstructions,
      options: options
    };
    try {
      var summary = await api.post(ApiPaths.Api_Generate_Summary, payload);
      onGenerate(summary);
    } catch (e) {
      onGenerate("Error: " + e.message);
    }
  };

  return { summary, saveSummary, generateSummary, refetch };
}