// Running world updates (extraction calls), by the client's run id. Separate from the story streams in routes/ollama.js on purpose:
// Stop on the story stream never reaches an update, and a new story message cancels an update with /api/world/cancel.
// Every run remembers the epoch it started in. Load Game bumps the epoch (cancelAll), so a result that arrives after a load is dropped
// even if its call could not be aborted in time.
// A run can be cancelled before Ollama has sent its first byte (it is still reading the prompt or loading the model): cancel() frees the
// waiting caller at once through handle.signal, and calls handle.abort, which the extraction call points at its own Ollama client.
const runs = new Map();
let epoch = 0;

export const startRun = (runId) => {
    if (runs.has(runId)) return null;
    let fire;
    const signal = new Promise((resolve) => { fire = resolve; });
    const controller = new AbortController(); // aborts the run's own HTTP request (createWorldClient), even before Ollama's first byte
    const handle = { runId, cancelled: false, timedOut: false, timeoutMs: 0, abort: () => {}, signal, fire, controller, epoch };
    runs.set(runId, handle);
    return handle;
};
export const endRun = (handle) => { if (runs.get(handle.runId) === handle) runs.delete(handle.runId); };
export const isStale = (handle) => handle.cancelled || handle.epoch !== epoch;

export const cancel = (handle) => {
    if (handle.cancelled) return;
    handle.cancelled = true;
    try { handle.controller.abort(); } catch { /* ignore */ }
    try { handle.abort(); } catch { /* an abort that fails must not keep the run alive */ }
    handle.fire();
};
// One run (runId given) or every run. Returns how many were cancelled.
export const cancelRuns = (runId) => {
    const list = runId === undefined ? [...runs.values()] : [runs.get(runId)].filter(Boolean);
    list.forEach(cancel);
    return list.length;
};
export const cancelAll = () => { epoch++; return cancelRuns(); };
