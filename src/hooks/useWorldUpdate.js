import { useState, useRef, useCallback } from "react";
import { ApiPaths, WorldLimits } from "../utils/constants";
import { newId } from "../utils/ids";
import { quietPost } from "./useProposals";

const TurnIdsMax = 1000;

// One world update (extraction call) at a time, for the last reply (V2_PLAN §1.3, §5). It only proposes: the server writes proposals.json, nothing else.
// getTurns: () => the transcript now. onProposals: runs when a run finished, so the proposal list is refetched.
// run state: null | { turnId, status: "running" | "skipped" | "failed" | "done", runId, message?, count? }
export function useWorldUpdate({ getTurns, onProposals }) {
  const [run, setRunState] = useState(null);
  const runRef = useRef(null);
  // Every start, skip and reset gets a new token; a result with an old token is dropped (a cancelled run, or a Load Game since).
  const tokenRef = useRef(0);
  const setRun = (next) => { runRef.current = next; setRunState(next); };

  const start = useCallback(async (turnId) => {
    const turns = getTurns();
    const at = turns.findIndex((t) => t.id === turnId);
    const reply = turns[at];
    if (!reply || reply.role !== "assistant" || reply.text.trim() === "") return;
    if (runRef.current?.status === "running") return;
    const player = [...turns.slice(0, at)].reverse().find((t) => t.role === "user");
    const token = ++tokenRef.current;
    // A new run id on every start and every retry: the server refuses an id that is still running.
    const runId = `w_${newId()}`;
    setRun({ turnId, status: "running", runId });
    const result = await quietPost(ApiPaths.Api_World_Extract, {
      runId,
      turnId,
      playerText: (player?.text ?? "").slice(0, WorldLimits.playerMax),
      replyText: reply.text.slice(0, WorldLimits.replyMax),
      turnIds: turns.map((t) => t.id).slice(-TurnIdsMax),
    });
    if (token !== tokenRef.current) return;
    const data = result.body?.data;
    if (result.ok && data?.status === "ok") {
      setRun({ turnId, status: "done", runId, count: data.proposals.length });
      await onProposals?.();
    } else if (result.ok && data?.status === "cancelled") {
      setRun({ turnId, status: "skipped", runId });
    } else {
      setRun({ turnId, status: "failed", runId, message: result.body?.message ?? "Could not reach the server." });
    }
  }, [getTurns, onProposals]);

  // A new story message: stop a running update and show "skipped, Update world". The story never waits for it.
  const skip = useCallback(() => {
    const current = runRef.current;
    if (current?.status !== "running") return;
    tokenRef.current++;
    setRun({ ...current, status: "skipped" });
    quietPost(ApiPaths.Api_World_Cancel, { runId: current.runId });
  }, []);

  // Load Game, or a retried or erased turn: forget the run. A late result is dropped.
  const reset = useCallback(() => {
    const current = runRef.current;
    tokenRef.current++;
    setRun(null);
    if (current?.status === "running") quietPost(ApiPaths.Api_World_Cancel, { runId: current.runId });
  }, []);

  // A retried or erased turn: forget the run only when it belongs to that turn.
  const resetFor = useCallback((turnId) => { if (runRef.current?.turnId === turnId) reset(); }, [reset]);

  return { run, start, skip, reset, resetFor };
}
