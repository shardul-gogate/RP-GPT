import { useState, useRef, useCallback } from "react";
import toast from "react-hot-toast";
import { ApiPaths } from "../utils/constants";
import { newId } from "../utils/ids";
import { quietPost } from "./useProposals";

// One summary draft or merge at a time (V2_PLAN §6). The server writes it as a pending proposal in proposals.json; nothing else is written.
// getTurns: () => the transcript now. onProposals: runs when a run finished, so the proposal list is refetched.
// run state: null | { kind, status: "running" | "failed" | "waiting" | "cancelled" | "done", runId, message? }
export function useSummaryDraft({ getTurns, onProposals }) {
  const [run, setRunState] = useState(null);
  const runRef = useRef(null);
  // Every start, cancel and reset gets a new token; the answer of an older run is dropped (a cancelled run, or a Load Game since).
  const tokenRef = useRef(0);
  const setRun = (next) => { runRef.current = next; setRunState(next); };

  // kind: "draft" (plan: { fromTurnId, toTurnId, turns } from planDraft) or "merge". manual: the owner pressed the button, so a refusal is shown as a message.
  // Resolves "done" | "failed" | "waiting" | "busy" | "stale" | "cancelled" | "skipped".
  const start = useCallback(async (kind, plan, { manual = false } = {}) => {
    if (runRef.current?.status === "running") return "skipped";
    const token = ++tokenRef.current;
    const runId = `s_${newId()}`;
    setRun({ kind, status: "running", runId });
    const body = kind === "draft" ? { runId, kind, turnIds: getTurns().map((t) => t.id), fromTurnId: plan.fromTurnId, toTurnId: plan.toTurnId, turns: plan.turns } : { runId, kind };
    const result = await quietPost(ApiPaths.Api_Summary_Draft, body);
    if (token !== tokenRef.current) return "cancelled";
    const data = result.body?.data;
    const code = result.body?.code;
    if (result.ok && data?.status === "ok") {
      setRun({ kind, status: "done", runId });
      await onProposals?.();
      return "done";
    }
    if (result.ok && data?.status === "cancelled") { setRun({ kind, status: "cancelled", runId }); return "cancelled"; }
    // Not a failure of the model: something else decides first. The proposal list may have changed, so look again.
    if (result.status === 409 && ["world_running", "running", "pending", "stale", "nothing_to_merge"].includes(code)) {
      if (manual && code !== "world_running") toast.error(result.body.message);
      setRun(code === "world_running" ? { kind, status: "waiting", runId } : null);
      if (code === "pending" || code === "stale") await onProposals?.();
      return code === "world_running" ? "waiting" : code === "stale" ? "stale" : "busy";
    }
    setRun({ kind, status: "failed", runId, message: result.body?.message ?? "Could not reach the server." });
    return "failed";
  }, [getTurns, onProposals]);

  // Stops the running draft (the Stop button, or a Load Game). A late answer is dropped, and the server drops one too.
  const cancel = useCallback(() => {
    const current = runRef.current;
    tokenRef.current++;
    setRun(null);
    if (current?.status === "running") quietPost(ApiPaths.Api_Summary_Cancel, { runId: current.runId });
  }, []);

  return { run, start, cancel };
}
