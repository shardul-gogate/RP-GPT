import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

// onLoaded runs only after the backend confirms the load; a failed load leaves the UI untouched.
// api already toasts failures. listGames rejects on failure; rename and delete resolve to true/false.
export function useFullSave(onLoaded) {
  const saveFullGame = (gameName) => {
    api.post(ApiPaths.Api_FullSave, { gameName }).catch(() => {});
  };

  const loadGame = (gameName) =>
    api.post(ApiPaths.Api_LoadGame, { gameName })
      .then(() => { onLoaded && onLoaded(); return true; })
      .catch(() => false);

  const listGames = () =>
    api.get(ApiPaths.Api_SavedGames).then((saves) => (Array.isArray(saves) ? saves : []));

  const renameGame = (gameName, newName) =>
    api.post(ApiPaths.Api_SavedGames_Rename, { gameName, newName }).then(() => true, () => false);

  const deleteGame = (gameName) =>
    api.post(ApiPaths.Api_SavedGames_Delete, { gameName }).then(() => true, () => false);

  return { saveFullGame, loadGame, listGames, renameGame, deleteGame };
}
