import { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { ApiPaths } from '../utils/constants';
import { newId } from '../utils/ids';

// reachable: from useOllamaStatus (null unknown, false = banner showing). onGenerateError: called when a generation fails.
export function useOllama({ reachable = null, onGenerateError } = {}) {
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const abortControllerRef = useRef(null);
  const streamIdRef = useRef(null);
  const reachableRef = useRef(reachable);
  const wasDownRef = useRef(false);
  reachableRef.current = reachable;

  useEffect(() => {
    async function fetchModels() {
      try {
        // Always quiet: the banner and the empty model list already show the failure.
        const data = await api.get(ApiPaths.Api_Ollama_Models, { silent: true });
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

  // Resolves true when the generation ended normally or the user stopped it, false when it failed.
  async function generateChat(messages, settings, onStream) {
    const { ollamaModel, options } = settings;
    setLoading(true);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const streamId = newId();
    streamIdRef.current = streamId;
    const payload = {
      streamId,
      messages,
      model: ollamaModel,
      options
    };

    let buffer = '';
    let sawDone = false;
    const onChunk = (chunk) => {
      buffer += chunk;
      let boundary = buffer.lastIndexOf('\n');
      if (boundary !== -1) {
        let toComplete = buffer.substring(0, boundary);
        const jsons = toComplete.split('\n').filter(s => s.trim());
        for (const json of jsons) {
          try {
            const parsed = JSON.parse(json);
            if (parsed.done) sawDone = true;
            // Only the reply text; any thinking text the model sends is ignored.
            if (parsed.message?.content) {
              onStream(parsed.message.content);
            }
          } catch (e) {
            console.error("Failed to parse JSON chunk:", json, e);
          }
        }
        buffer = buffer.substring(boundary + 1);
      }
    };

    try {
      await api.postStream(ApiPaths.Api_Ollama_Chat_Stream, payload, onChunk, controller.signal);
      onChunk('\n'); // flush a last line that had no newline
      // A stream that ends without done:true was cut off. A user stop (abort) is not an error.
      if (!sawDone && !controller.signal.aborted) throw new Error('Generation ended early');
      return true;
    } catch (e) {
      const message = e?.message ?? String(e);
      onStream("Error: " + message);
      // Under the banner the toast would only repeat it.
      if (reachableRef.current !== false) toast.error(message);
      onGenerateError?.();
      return false;
    } finally {
      setLoading(false);
      // Only if this run still owns them: Stop then a quick new run must not lose the new run's id.
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      if (streamIdRef.current === streamId) streamIdRef.current = null;
    }
  }

  function stopGeneration() {
    abortControllerRef.current?.abort();
    if (streamIdRef.current) api.post(ApiPaths.Api_Ollama_Stop, { streamId: streamIdRef.current }).catch(() => {});
  }

  return { models, generateChat, loading, stopGeneration };
}
