import { useState, useEffect, useCallback, useRef } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";
import { postChanges, applyGameStateEntries } from "../utils/changes";

const GameStateFields = ["timeOfDay", "day", "year", "currentLocationId", "presentCharacterIds"];

export const blankGameState = { schemaVersion: 2, timeOfDay: "", day: "", year: "", currentLocationId: "", presentCharacterIds: [], revision: 1 };

export function useGameState() {
  const [gameState, setGameStateState] = useState(blankGameState);
  // The newest state, so a write takes its baseRev from here and not from a render closure.
  const latest = useRef(blankGameState);
  const setGameState = useCallback((next) => {
    latest.current = typeof next === "function" ? next(latest.current) : next;
    setGameStateState(latest.current);
  }, []);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"

  const [refreshFailed, setRefreshFailed] = useState(false); // a refetch failed but a loaded state is kept

  const refetch = useCallback(() => {
    setStatus((s) => (s === "ready" ? s : "loading"));
    return api.get(ApiPaths.Api_GameState)
      .then((data) => { setGameState(data); setStatus("ready"); setRefreshFailed(false); return data; })
      .catch(() => { setStatus((s) => (s === "ready" ? s : "error")); setRefreshFailed(true); });
  }, [setGameState]);

  useEffect(() => { refetch(); }, [refetch]);

  // Sends the fields as one change with the revision this screen has. The server stores revision + 1 and answers with the saved state.
  // A stale revision gets 409 (api shows the message); either way a failure refetches so the screen shows what is stored. Resolves true when saved.
  const saveGameState = (changes) => {
    const value = Object.fromEntries(Object.entries(changes).filter(([k]) => GameStateFields.includes(k)));
    return postChanges([{ file: "gamestate", op: "set", baseRev: latest.current.revision, value }]).then(
      (data) => { setGameState((current) => applyGameStateEntries(current, data.entries)); return true; },
      () => { refetch(); return false; },
    );
  };

  // For a save made elsewhere (the archive route answers with the new game state).
  return { gameState, status, refreshFailed, saveGameState, setGameState, refetch };
}
