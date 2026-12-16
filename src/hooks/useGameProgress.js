import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

export function useGameProgress() {
  const saveHistory = (turns) => {
    // api.post already shows an error toast when the autosave fails, so nothing more is needed here.
    api.post(ApiPaths.Api_Progress, { schemaVersion: 2, turns }).catch(() => {});
  };

  return { saveHistory };
}