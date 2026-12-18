import { useState, useEffect, useCallback, useRef } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";
import { canPin } from "../utils/plotPoints";
import { postChanges, applyEntries } from "../utils/changes";
import { newGroupId } from "../utils/ids";

// onGameState gets the game state a change saved (archiving the current location also clears the pointer in the same request);
// refetchGameState runs when that request fails (a stale revision gets 409).
export function usePlotPoints({ onGameState, refetchGameState } = {}) {
  const [plotPoints, setPlotPoints] = useState([]);
  // The newest list the server confirmed. Writers read their baseRev from this, never from the render closure,
  // and every answer is applied to it with a functional update, so two answers cannot overwrite each other.
  const latest = useRef([]);

  const refetch = useCallback(() => api.get(ApiPaths.Api_PlotPoints)
    .then((data) => { latest.current = data; setPlotPoints(data); return data; })
    .catch(() => {}), []);

  useEffect(() => { refetch(); }, [refetch]);

  // Sends the changes, then applies the entries the server answered with. Resolves true when saved; on a failure the list is refetched.
  const send = (changes, options) => postChanges(changes, options).then(
    (data) => {
      latest.current = applyEntries(latest.current, data.entries, "plotpoints");
      setPlotPoints(latest.current);
      const gs = data.entries.filter((e) => e.file === "gamestate").at(-1);
      if (gs) onGameState?.(gs.after);
      return true;
    },
    () => { refetch(); if (options?.groupId) refetchGameState?.(); return false; },
  );

  // Adds a new item, or replaces the one with the same id (the server raises rev by 1). A 4th pinned Character is refused here too.
  const savePlotPoint = (item) => {
    const existing = latest.current.find((p) => p.id === item.id);
    if (item.type === "character" && item.pinned && !item.archived && !canPin(latest.current, item.id)) return Promise.resolve(false);
    const change = existing
      ? { file: "plotpoints", op: "update", target: item.id, baseRev: existing.rev, value: item }
      : { file: "plotpoints", op: "create", value: item };
    // Making this Character the Player Character while another holds the flag: one group clears the old one and sets the new one (one undo).
    const old = item.type === "character" && item.isPlayer === true && !item.archived
      ? latest.current.find((p) => p.type === "character" && p.isPlayer === true && !p.archived && p.id !== item.id) : null;
    if (!old) return send([change]);
    const { isPlayer, ...cleared } = old;
    return send([{ file: "plotpoints", op: "update", target: old.id, baseRev: old.rev, value: cleared }, change], { groupId: newGroupId() });
  };

  // Items are archived, never deleted. Archiving a Character also unpins it (the server does that).
  const setPlotPointArchived = (id, archived) => {
    const existing = latest.current.find((p) => p.id === id);
    if (!existing) return Promise.resolve(false);
    if (!archived && existing.pinned && !canPin(latest.current, id)) return Promise.resolve(false);
    return send([archived
      ? { file: "plotpoints", op: "archive", target: id, baseRev: existing.rev }
      : { file: "plotpoints", op: "update", target: id, baseRev: existing.rev, value: { ...existing, archived: false } }]);
  };

  // Archives an item together with the game state change that clears the pointer to it (one group: both or neither).
  // clearedGameState is the whole current game state with the pointer removed and its revision unchanged.
  const archiveAndClear = (id, clearedGameState) => {
    const existing = latest.current.find((p) => p.id === id);
    if (!existing) return Promise.resolve(false);
    const { revision, schemaVersion, ...value } = clearedGameState;
    return send([
      { file: "plotpoints", op: "archive", target: id, baseRev: existing.rev },
      { file: "gamestate", op: "set", baseRev: revision, value },
    ], { groupId: newGroupId() });
  };

  return { plotPoints, savePlotPoint, setPlotPointArchived, archiveAndClear, refetch };
}
