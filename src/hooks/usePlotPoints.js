import { useState, useEffect, useCallback, useRef } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";
import { canPin } from "../utils/plotPoints";

export function usePlotPoints() {
  const [plotPoints, setPlotPoints] = useState([]);
  // The newest list, including a change whose POST has not finished. Writers build on this, not on the render closure,
  // so two quick actions do not drop the first one.
  const latest = useRef([]);

  const refetch = useCallback(() => api.get(ApiPaths.Api_PlotPoints)
    .then((data) => { latest.current = data; setPlotPoints(data); })
    .catch(() => {}), []);

  useEffect(() => { refetch(); }, [refetch]);

  // Saves the whole array. Resolves true when saved; on a failure the list is refetched so the screen matches the file.
  const persist = (next) => {
    latest.current = next;
    return api.post(ApiPaths.Api_PlotPoints, next).then(
      () => { setPlotPoints(latest.current); return true; },
      () => { refetch(); return false; },
    );
  };

  // Adds a new item, or replaces the one with the same id (rev goes up by 1). A 4th pinned Character is refused here too.
  const savePlotPoint = (item) => {
    const plotPoints = latest.current;
    const existing = plotPoints.find((p) => p.id === item.id);
    if (item.type === "character" && item.pinned && !item.archived && !canPin(plotPoints, item.id)) return Promise.resolve(false);
    const saved = { ...item, rev: existing ? existing.rev + 1 : item.rev, updatedAt: new Date().toISOString() };
    return persist(existing ? plotPoints.map((p) => (p.id === item.id ? saved : p)) : [...plotPoints, saved]);
  };

  // Items are archived, never deleted. Archiving a Character also unpins it.
  const setPlotPointArchived = (id, archived) => {
    const plotPoints = latest.current;
    const existing = plotPoints.find((p) => p.id === id);
    if (!existing) return Promise.resolve(false);
    if (!archived && existing.pinned && !canPin(plotPoints, id)) return Promise.resolve(false);
    const saved = { ...existing, archived, ...(archived && existing.type === "character" ? { pinned: false } : {}), rev: existing.rev + 1, updatedAt: new Date().toISOString() };
    return persist(plotPoints.map((p) => (p.id === id ? saved : p)));
  };

  return { plotPoints, savePlotPoint, setPlotPointArchived, refetch };
}
