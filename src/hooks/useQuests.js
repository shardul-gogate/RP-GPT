import { useState, useEffect, useCallback, useRef } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";
import { postChanges, applyEntries } from "../utils/changes";

export function useQuests() {
  const [quests, setQuests] = useState([]);
  // The newest list the server confirmed; writers take baseRev from it and every answer is applied to it with a functional update.
  const latest = useRef([]);

  const refetch = useCallback(() => api.get(ApiPaths.Api_Quests)
    .then((data) => { latest.current = data; setQuests(data); return data; })
    .catch(() => {}), []);

  useEffect(() => { refetch(); }, [refetch]);

  // Resolves true when saved; on a failure (including a stale rev, 409) the list is refetched so the screen matches the file.
  const send = (change) => postChanges([change]).then(
    (data) => { latest.current = applyEntries(latest.current, data.entries, "quests"); setQuests(latest.current); return true; },
    () => { refetch(); return false; },
  );

  // Adds a new quest, or replaces the one with the same id (the server raises rev by 1).
  const saveQuest = (quest) => {
    const existing = latest.current.find((q) => q.id === quest.id);
    return send(existing
      ? { file: "quests", op: "update", target: quest.id, baseRev: existing.rev, value: quest }
      : { file: "quests", op: "create", value: quest });
  };

  const deleteQuest = (id) => {
    const existing = latest.current.find((q) => q.id === id);
    if (!existing) return Promise.resolve(false);
    return send({ file: "quests", op: "delete", target: id, baseRev: existing.rev });
  };

  return { quests, saveQuest, deleteQuest, refetch };
}
