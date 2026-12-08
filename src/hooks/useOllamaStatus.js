import { useState, useEffect, useRef, useCallback } from 'react';
import api from '../utils/api';
import { ApiPaths } from '../utils/constants';

export const HEALTHY_INTERVAL_MS = 45000;
export const RETRY_MIN_MS = 5000;
export const RETRY_MAX_MS = 30000;

// Tracks whether the backend can reach Ollama. reachable is null until the first answer.
// Checks on mount, on tab focus, and on a timer: slow while healthy, 5s doubling to 30s while not.
// The timer is off while the tab is hidden. recheck() checks now (Retry button, failed generation).
export function useOllamaStatus() {
  const [status, setStatus] = useState({ reachable: null, url: null, serverDown: false, checking: false });
  const timerRef = useRef(null);
  const failuresRef = useRef(0);
  const inFlightRef = useRef(false);
  const aliveRef = useRef(false);

  // manual: Retry, focus, tab shown, failed generation. Only timer-driven failures count toward the backoff.
  const check = useCallback(async (manual) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    clearTimeout(timerRef.current);
    setStatus((s) => ({ ...s, checking: true }));
    let next;
    try {
      const data = await api.get(ApiPaths.Api_Ollama_Health, { silent: true });
      next = { reachable: !!data?.reachable, url: data?.url ?? null, serverDown: false };
    } catch {
      // The RP-GPT server itself did not answer, so Ollama's state is unknown: show the banner, say so.
      next = { reachable: false, url: null, serverDown: true };
    }
    inFlightRef.current = false;
    if (!aliveRef.current) return;
    if (next.reachable) failuresRef.current = 0;
    else if (!manual) failuresRef.current += 1;
    setStatus({ ...next, checking: false });
    if (!document.hidden) {
      const delay = next.reachable
        ? HEALTHY_INTERVAL_MS
        : Math.min(RETRY_MIN_MS * 2 ** Math.max(failuresRef.current - 1, 0), RETRY_MAX_MS);
      timerRef.current = setTimeout(() => check(false), delay);
    }
  }, []);
  const recheck = useCallback(() => check(true), [check]);

  useEffect(() => {
    aliveRef.current = true;
    const onVisibility = () => {
      if (document.hidden) clearTimeout(timerRef.current);
      else recheck();
    };
    const onFocus = () => { if (!document.hidden) recheck(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    check(false);
    return () => {
      aliveRef.current = false;
      clearTimeout(timerRef.current);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
    };
  }, [check, recheck]);

  return { ...status, recheck };
}
