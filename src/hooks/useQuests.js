import { useState, useEffect, useCallback, useRef } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

export function useQuests() {
  const [quests, setQuests] = useState([]);
  // The newest list, including a change whose POST has not finished, so two quick actions do not drop the first one.
  const latest = useRef([]);

  const refetch = useCallback(() => api.get(ApiPaths.Api_Quests)
    .then((data) => { latest.current = data; setQuests(data); })
    .catch(() => {}), []);

  useEffect(() => { refetch(); }, [refetch]);

  // Saves the whole array. Resolves true when saved; on a failure the list is refetched so the screen matches the file.
  const persist = (next) => {
    latest.current = next;
    return api.post(ApiPaths.Api_Quests, next).then(
      () => { setQuests(latest.current); return true; },
      () => { refetch(); return false; },
    );
  };

  // Adds a new quest, or replaces the one with the same id (rev goes up by 1).
  const saveQuest = (quest) => {
    const current = latest.current;
    const existing = current.find((q) => q.id === quest.id);
    const saved = { ...quest, rev: existing ? existing.rev + 1 : quest.rev };
    return persist(existing ? current.map((q) => (q.id === quest.id ? saved : q)) : [...current, saved]);
  };

  const deleteQuest = (id) => persist(latest.current.filter((q) => q.id !== id));

  return { quests, saveQuest, deleteQuest, refetch };
}
