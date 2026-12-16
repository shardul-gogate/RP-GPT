import { useState, useEffect, useCallback } from "react";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";
import { newId } from "../utils/ids";

export function usePlotPoints() {
  const [plotPoints, setPlotPoints] = useState([]);

  const refetch = useCallback(() => api.get(ApiPaths.Api_PlotPoints)
    .then((data) => setPlotPoints(data))
    .catch(() => {}), []);

  useEffect(() => { refetch(); }, [refetch]);

  // Inserts a blank plot point after the one with id afterId (at the start when afterId is not found).
  const addPlotPoint = (afterId) => {
    setPlotPoints(prev => {
      const newPlotPoints = [...prev];
      const at = newPlotPoints.findIndex(p => p.id === afterId) + 1;
      newPlotPoints.splice(at, 0, { id: newId(), description: "", triggers: [], sample: false });
      return newPlotPoints;
    });
  };

  const updatePlotPoint = (id, updatedPlotPoint) => {
    const currentPlotPoints = plotPoints.map(p => (p.id === id ? { ...updatedPlotPoint, id } : p));
    setPlotPoints(currentPlotPoints);
    api.post(ApiPaths.Api_PlotPoints, currentPlotPoints).catch(() => {});
  };

  const deletePlotPoint = (id) => {
    const currentPlotPoints = plotPoints.filter(p => p.id !== id);
    setPlotPoints(currentPlotPoints);
    api.post(ApiPaths.Api_PlotPoints, currentPlotPoints).catch(() => {});
  };

  return { plotPoints, addPlotPoint, updatePlotPoint, deletePlotPoint, refetch };
}