import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

export function useGameProgress() {
  const saveHistory = (messages) => {
    // api.post already shows an error toast when the autosave fails, so nothing more is needed here.
    api.post(ApiPaths.Api_Progress, messages).catch(() => {});
  };

  return { saveHistory };
}