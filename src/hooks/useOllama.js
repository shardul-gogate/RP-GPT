import { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { ApiPaths } from '../utils/constants';

// reachable: from useOllamaStatus (null unknown, false = banner showing). onGenerateError: called when a generation fails.
export function useOllama({ reachable = null, onGenerateError } = {}) {
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const abortControllerRef = useRef(null);
  const reachableRef = useRef(reachable);
  const wasDownRef = useRef(false);
  reachableRef.current = reachable;

  useEffect(() => {
    async function fetchModels() {
      try {
        // Quiet while the banner is showing: it already says Ollama is down.
        const data = await api.get(ApiPaths.Api_Ollama_Models, { silent: reachableRef.current === false });
        setModels(data);
      } catch {}
    }
    // On mount, and again when Ollama comes back (the first fetch failed, so the list is empty).
    if (reachable === false) wasDownRef.current = true;
    if (reachable === null || (reachable === true && wasDownRef.current)) {
      wasDownRef.current = false;
      fetchModels();
    }
  }, [reachable]);

  async function generateStream(prompt, settings, onStream) {
    const { ollamaModel, systemInstructions, options } = settings;
    setLoading(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const payload = {
      prompt: prompt,
      model: ollamaModel,
      system: systemInstructions,
      options: options
    };

    let buffer = '';
    const onChunk = (chunk) => {
      buffer += chunk;
      let boundary = buffer.lastIndexOf('\n');
      if (boundary !== -1) {
        let toComplete = buffer.substring(0, boundary);
        const jsons = toComplete.split('\n').filter(s => s.trim());
        for (const json of jsons) {
          try {
            const parsed = JSON.parse(json);
            if (parsed.response) {
              onStream(parsed.response);
            }
          } catch (e) {
            console.error("Failed to parse JSON chunk:", json, e);
          }
        }
        buffer = buffer.substring(boundary + 1);
      }
    };

    try {
      await api.postStream(ApiPaths.Api_Ollama_Generate_Stream, payload, onChunk, controller.signal);
    } catch (e) {
      const message = e?.message ?? String(e);
      onStream("Error: " + message);
      // Under the banner the toast would only repeat it.
      if (reachableRef.current !== false) toast.error(message);
      onGenerateError?.();
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  }

  function stopGeneration() {
    abortControllerRef.current?.abort();
    api.post(ApiPaths.Api_Ollama_Stop, {}).catch(() => {});
  }

  return { models, generateStream, loading, stopGeneration };
}
