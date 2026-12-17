import { useState, useCallback, useRef } from "react";
import toast from "react-hot-toast";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";
import { groupProposals, acceptableGroups } from "../utils/proposals";
import { worldProposalsOnly } from "../utils/summary";

// A POST that never throws and never toasts: { ok, status, body }. Network failures are status 0.
export const quietPost = async (url, data) => {
  try {
    return (await api.postRaw(url, data)) ?? { ok: false, status: 0, body: null };
  } catch {
    return { ok: false, status: 0, body: null };
  }
};

// The pending proposals (proposals.json) and what the owner does with them (V2_PLAN §5). The AI only proposes: nothing is written until accept.
// turnIds: () => Set of the ids of the turns now in the transcript. Accept checks it: a proposal whose turn is gone is out of date.
// onAccepted: runs after something was written, so the editors, the world panel and the change log refetch.
export function useProposals({ turnIds, onAccepted }) {
  const [proposals, setProposalsState] = useState([]);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"
  const [busy, setBusy] = useState(false);
  const listRef = useRef([]);
  const busyRef = useRef(false);
  const setProposals = (list) => { listRef.current = list; setProposalsState(list); };

  // Each refetch gets a number; an older answer arriving after a newer one is dropped.
  const seqRef = useRef(0);
  const refetch = useCallback(() => {
    const seq = ++seqRef.current;
    setStatus((s) => (s === "ready" ? s : "loading"));
    return api.get(ApiPaths.Api_Proposals, { silent: true })
      .then((data) => { if (seq === seqRef.current) { setProposals(Array.isArray(data) ? data : []); setStatus("ready"); } })
      .catch(() => { if (seq === seqRef.current) setStatus("error"); });
  }, []);

  // Marks a proposal (and its group) out of date on the server, then refetches.
  const markStale = async (ids) => {
    await quietPost(ApiPaths.Api_Proposals_Status, { ids, status: "stale" });
    await refetch();
  };

  // Accepts one proposal or its whole group. Resolves "accepted" | "stale" | "gone" | "failed".
  // extra: { text } for a summary the owner edited. The ids of the story's turns always go along: a summary must still fit them (the server checks).
  const acceptGroup = async (group, extra = {}) => {
    const first = group.members[0];
    // The turn it came from must still be in the story; a retried or erased turn made its proposals meaningless.
    if (group.members.some((m) => !turnIds().has(m.turnId))) {
      await markStale(group.members.map((m) => m.id));
      return "stale";
    }
    const result = await quietPost(ApiPaths.Api_Proposals_Accept, { id: first.id, turnIds: [...turnIds()], ...extra });
    if (result.ok) {
      await refetch();
      onAccepted?.();
      return "accepted";
    }
    const code = result.body?.code;
    if (result.status === 409 && code === "stale") { await refetch(); toast.error("Out of date: this change no longer fits. Decline it."); return "stale"; }
    // Gone (404) or no longer pending: another click or a lost answer already settled it. Look at what the files say now.
    if (result.status === 404 || (result.status === 409 && code === "not_pending")) {
      await refetch();
      onAccepted?.();
      return "gone";
    }
    // A lost answer (network failure) may still have written: look again.
    if (result.status === 0) {
      toast.error("Could not confirm the change; checking.");
      await refetch();
      onAccepted?.();
    } else {
      toast.error(result.body?.message ?? "Could not accept the change.");
    }
    return "failed";
  };

  const exclusive = async (fn) => {
    if (busyRef.current) return undefined;
    busyRef.current = true;
    setBusy(true);
    try { return await fn(); } finally { busyRef.current = false; setBusy(false); }
  };

  const accept = (id, extra) => exclusive(async () => {
    const group = groupProposals(listRef.current).find((g) => g.members.some((m) => m.id === id));
    if (!group || group.status !== "pending") return "gone";
    return acceptGroup(group, extra);
  });

  // Every pending group that is not out of date, one after another. Stops at the first failure.
  const acceptAll = () => exclusive(async () => {
    const counts = { accepted: 0, stale: 0 };
    // Summary proposals are accepted one by one in the summary editor (the owner may edit them), never by Accept all.
    for (const group of acceptableGroups(worldProposalsOnly(listRef.current))) {
      const outcome = await acceptGroup(group);
      if (outcome === "failed") break;
      if (outcome === "accepted") counts.accepted++;
      if (outcome === "stale") counts.stale++;
    }
    toast(`Accepted ${counts.accepted}${counts.stale ? `, ${counts.stale} out of date` : ""}`);
    return counts;
  });

  // Decline keeps the proposal as declined (the server does not propose it again for 5 turns); a group is declined as a whole.
  const decline = (id) => exclusive(async () => {
    const result = await quietPost(ApiPaths.Api_Proposals_Status, { ids: [id], status: "declined" });
    if (!result.ok) toast.error(result.body?.message ?? "Could not decline the change.");
    await refetch();
    return result.ok;
  });

  // Retry or erase of a turn: its pending and out-of-date proposals go (a declined one stays: it still blocks a re-proposal).
  // The list is read again first: a run that finished on the server but whose answer was dropped left proposals this screen has not seen.
  const discardTurn = async (turnId) => {
    await refetch();
    const ids = worldProposalsOnly(listRef.current).filter((p) => p.turnId === turnId && p.status !== "declined").map((p) => p.id);
    if (ids.length === 0) return;
    await quietPost(ApiPaths.Api_Proposals_Remove, { ids });
    await refetch();
  };

  return { proposals, status, busy, refetch, accept, acceptAll, decline, discardTurn };
}
