import { useState, useCallback } from "react";
import toast from "react-hot-toast";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

const lines = (entries) => (entries ?? []).map((e) => `- ${e.line}`).join("\n");

// The change log (V2_PLAN §5) and Undo. onUndone runs after a successful undo so the screens refetch what the undo changed.
export function useChangeLog(onUndone) {
  const [entries, setEntries] = useState([]);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"

  const refetch = useCallback(() => {
    setStatus((s) => (s === "ready" ? s : "loading"));
    return api.get(ApiPaths.Api_Changes, { silent: true })
      .then((data) => { setEntries(data); setStatus("ready"); })
      .catch(() => setStatus("error"));
  }, []);

  // Undoes an entry (and its group). The server answers 409 with a code when it needs a decision; this asks and sends again:
  // "newer" = newer changes touch the same items (undo them too), "changed" = the item was changed outside the log (overwrite).
  // Resolves true when something was undone.
  const undo = async (entryId) => {
    let body = { entryId };
    for (let round = 0; round < 3; round++) {
      let result;
      try { result = await api.postRaw(ApiPaths.Api_Changes_Undo, body); } catch { result = { ok: false, body: { message: "Could not reach the server." } }; }
      if (result.ok) {
        toast.success("Undone");
        await refetch();
        onUndone?.();
        return true;
      }
      const { code, message, entries: asked } = result.body ?? {};
      // A question is asked once per kind; when it was declined the user already knows why nothing happened, otherwise toast.
      const asks = (code === "newer" && !body.withNewer) || (code === "changed" && !body.force);
      if (asks && window.confirm(`${message}\n${lines(asked)}`)) { body = { ...body, [code === "newer" ? "withNewer" : "force"]: true }; continue; }
      if (!asks) toast.error(message ?? "Could not undo.");
      await refetch();
      return false;
    }
    return false;
  };

  return { entries, status, refetch, undo };
}
