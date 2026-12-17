// Running world updates (extraction calls), by the client's run id. Separate from the story streams in routes/ollama.js on purpose:
// Stop on the story stream never reaches an update, and a new story message cancels an update with /api/world/cancel.
// Every run remembers the epoch it started in. Load Game bumps the epoch (cancelAll), so a result that arrives after a load is dropped
// even if its call could not be aborted in time.
const runs = new Map();
let epoch = 0;

export const startRun = (runId) => {
    if (runs.has(runId)) return null;
    const handle = { runId, cancelled: false, stream: null, epoch };
    runs.set(runId, handle);
    return handle;
};
export const endRun = (handle) => { if (runs.get(handle.runId) === handle) runs.delete(handle.runId); };
export const isStale = (handle) => handle.cancelled || handle.epoch !== epoch;

const cancel = (handle) => { handle.cancelled = true; handle.stream?.abort(); };
// One run (runId given) or every run. Returns how many were cancelled.
export const cancelRuns = (runId) => {
    const list = runId === undefined ? [...runs.values()] : [runs.get(runId)].filter(Boolean);
    list.forEach(cancel);
    return list.length;
};
export const cancelAll = () => { epoch++; return cancelRuns(); };
