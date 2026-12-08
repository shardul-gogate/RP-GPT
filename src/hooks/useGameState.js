import { useState, useEffect, useCallback } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

export function useGameState() {
  const [gameState, setGameState] = useState({ dayAndDate: "Unknown Day and Date", timeOfDay: "Unknown Time" });

  const refetch = useCallback(() => api.get(ApiPaths.Api_GameState)
    .then((data) => {
      setGameState({
        dayAndDate: data.dayAndDate,
        timeOfDay: data.timeOfDay,
      });
    })
    .catch(() => {}), []);

  useEffect(() => { refetch(); }, [refetch]);

  const updateGameState = (newState) => {
    setGameState(newState);
    api.post(ApiPaths.Api_GameState, newState).catch(() => {});
  };

  return { gameState, updateGameState, refetch };
}