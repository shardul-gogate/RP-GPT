import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

// onLoaded runs only after the backend confirms the load; a failed load leaves the UI untouched.
export function useFullSave(onLoaded) {
  const saveFullGame = (gameName) => {
    api.post(ApiPaths.Api_FullSave, { gameName }).catch(() => {});
  };

  const loadGame = (gameName) =>
    api.post(ApiPaths.Api_LoadGame, { gameName })
      .then(() => onLoaded && onLoaded())
      .catch(() => {});

  return { saveFullGame, loadGame };
}
