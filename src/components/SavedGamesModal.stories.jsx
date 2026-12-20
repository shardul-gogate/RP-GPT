import { useLayoutEffect, useRef } from "react";
import SavedGamesModal from "./SavedGamesModal";
import { SmallModalTypEnum } from "../utils/enums";
import { savedGames, noop } from "../stories/fixtures";

export default { title: "Screens/Saved games" };
const modal = (type, listGames) => ({ render: () => <SavedGamesModal smallModalTypeEnum={type} listGames={listGames} renameGame={noop} deleteGame={noop} onConfirm={noop} onCancel={noop} onSwitch={noop} /> });
const list = () => Promise.resolve(savedGames);
export const Load = modal(SmallModalTypEnum.LOAD, list);
export const Save = modal(SmallModalTypEnum.SAVE, list);
export const Empty = modal(SmallModalTypEnum.LOAD, () => Promise.resolve([]));
export const Loading = modal(SmallModalTypEnum.LOAD, () => new Promise(() => {}));
export const ListFailed = modal(SmallModalTypEnum.LOAD, () => Promise.reject(new Error("no")));

// Clicks Delete on the first save (after the list has loaded), as a person would, to show the confirm.
function DeleteClicked() {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const id = setInterval(() => {
      const button = ref.current?.querySelector('button[aria-label="Delete Mira at the inn"]');
      if (button) { clearInterval(id); button.click(); }
    }, 20);
    return () => clearInterval(id);
  }, []);
  return <div ref={ref}><SavedGamesModal smallModalTypeEnum={SmallModalTypEnum.LOAD} listGames={list} renameGame={noop} deleteGame={noop} onConfirm={noop} onCancel={noop} onSwitch={noop} /></div>;
}
export const DeleteConfirm = { render: () => <DeleteClicked /> };
