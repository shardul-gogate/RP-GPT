// Running world updates (extraction calls), by the client's run id. Separate from the story streams in routes/ollama.js on purpose:
// Stop on the story stream never reaches an update, and a new story message cancels an update with /api/world/cancel.
// Every run remembers the epoch it started in. Load Game bumps the epoch (cancelAll), so a result that arrives after a load is dropped
// even if its call could not be aborted in time.
// A run can be cancelled before Ollama has sent its first byte (it is still reading the prompt or loading the model): cancel() frees the
// waiting caller at once through handle.signal, and calls handle.abort, which the extraction call points at its own Ollama client.
const runs = new Map();
let epoch = 0;

// kind: "world" (an extraction) or "summary" (a draft or merge, V2-S9). Both share the cancel path and the load epoch.
export const startRun = (runId, kind = "world") => {
    if (runs.has(runId)) return null;
    let fire;
    const signal = new Promise((resolve) => { fire = resolve; });
    const controller = new AbortController(); // aborts the run's own HTTP request (createWorldClient), even before Ollama's first byte
    const handle = { runId, kind, cancelled: false, timedOut: false, timeoutMs: 0, abort: () => {}, signal, fire, controller, epoch };
    runs.set(runId, handle);
    return handle;
};
// True while a run of that kind is still going (a cancelled run that has not ended counts: its call may still be on the model).
export const anyRunning = (kind) => [...runs.values()].some((h) => h.kind === kind);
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
// Cancels every run of one kind. Returns how many.
export const cancelKind = (kind) => {
    const list = [...runs.values()].filter((h) => h.kind === kind);
    list.forEach(cancel);
    return list.length;
};
// Resolves when no run of that kind is left (a cancelled run leaves at once when its call is aborted), or after ms.
export const whenKindEnded = async (kind, ms = 5000) => {
    for (let waited = 0; anyRunning(kind) && waited < ms; waited += 10) await new Promise((r) => setTimeout(r, 10));
};
export const cancelAll = () => { epoch++; return cancelRuns(); };
