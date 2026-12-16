import { useState, useEffect, useCallback } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

export const blankGameState = { schemaVersion: 2, timeOfDay: "", day: "", year: "", currentLocationId: "", presentCharacterIds: [], revision: 1 };

export function useGameState() {
  const [gameState, setGameState] = useState(blankGameState);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"

  const [refreshFailed, setRefreshFailed] = useState(false); // a refetch failed but a loaded state is kept

  const refetch = useCallback(() => {
    setStatus((s) => (s === "ready" ? s : "loading"));
    return api.get(ApiPaths.Api_GameState)
      .then((data) => { setGameState(data); setStatus("ready"); setRefreshFailed(false); })
      .catch(() => { setStatus((s) => (s === "ready" ? s : "error")); setRefreshFailed(true); });
  }, []);

  useEffect(() => { refetch(); }, [refetch]);

  // Sends the change with the revision this screen has. The server stores revision + 1 and answers with the saved state.
  // A stale revision gets 409 (api shows the message); either way a failure refetches so the screen shows what is stored. Resolves true when saved.
  const saveGameState = (changes) =>
    api.post(ApiPaths.Api_GameState, { ...gameState, ...changes, revision: gameState.revision }).then(
      (saved) => { setGameState(saved); return true; },
      () => { refetch(); return false; },
    );

  // For a save made elsewhere (the archive route answers with the new game state).
  return { gameState, status, refreshFailed, saveGameState, setGameState, refetch };
}
