import { useState, useEffect, useCallback } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";
import { newId } from "../utils/ids";
import { QuestStatusEnum } from "../utils/enums";

export function useQuests() {
  const [quests, setQuests] = useState([]);

  const refetch = useCallback(() => api.get(ApiPaths.Api_Quests)
    .then((data) => setQuests(data))
    .catch(() => {}), []);

  useEffect(() => { refetch(); }, [refetch]);

  // Inserts a blank quest after the one with id afterId (at the start when afterId is not found).
  const addNewQuest = (afterId) => {
    setQuests(prev => {
      const newQuests = [...prev];
      const at = newQuests.findIndex(q => q.id === afterId) + 1;
      newQuests.splice(at, 0, { id: newId(), name: "", status: QuestStatusEnum.ACTIVE, description: "", objectives: [], sample: false });
      return newQuests;
    });
  };

  const updateQuest = (id, updatedQuest) => {
    const newQuests = quests.map(q => (q.id === id ? { ...updatedQuest, id } : q));
    setQuests(newQuests);
    api.post(ApiPaths.Api_Quests, newQuests).catch(() => {});
  };

  const deleteQuest = (id) => {
    const currentQuests = quests.filter(q => q.id !== id);
    setQuests(currentQuests);
    api.post(ApiPaths.Api_Quests, currentQuests).catch(() => {});
  };

  return { quests, addNewQuest, updateQuest, deleteQuest, refetch };
}