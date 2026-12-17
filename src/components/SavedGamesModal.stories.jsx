import SavedGamesModal from "./SavedGamesModal";
import { SmallModalTypEnum } from "../utils/enums";
import { savedGames, noop } from "../stories/fixtures";

export default { title: "Screens/Saved games" };
const modal = (type, listGames) => ({ render: () => <SavedGamesModal smallModalTypeEnum={type} listGames={listGames} renameGame={noop} deleteGame={noop} onConfirm={noop} onCancel={noop} /> });
const list = () => Promise.resolve(savedGames);
export const Load = modal(SmallModalTypEnum.LOAD, list);
export const Save = modal(SmallModalTypEnum.SAVE, list);
export const Empty = modal(SmallModalTypEnum.LOAD, () => Promise.resolve([]));
export const Loading = modal(SmallModalTypEnum.LOAD, () => new Promise(() => {}));
export const ListFailed = modal(SmallModalTypEnum.LOAD, () => Promise.reject(new Error("no")));
