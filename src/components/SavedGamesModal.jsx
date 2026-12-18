import { Button } from "./ui/Button"
import { List, ListRow } from "./ui/List"
import { Dialog } from "./ui/Modal"
import { EmptyState, ErrorState, LoadingState } from "./ui/States"
import { TextField } from "./ui/Fields"
import { useEffect, useRef, useState } from 'react';
import { SmallModalTypEnum } from '../utils/enums';

// Lists saved games with Load, Rename and Delete. In Save mode it also has a name field and Save.
export default function SavedGamesModal({ smallModalTypeEnum, listGames, renameGame, deleteGame, onConfirm, onCancel }) {
  const isSave = smallModalTypeEnum === SmallModalTypEnum.SAVE;
  const [saves, setSaves] = useState(null); // null while loading
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(null); // { name, value }
  const [confirming, setConfirming] = useState(null); // { kind: 'delete' | 'overwrite', name }

  const [listFailed, setListFailed] = useState(false);
  const confirmRef = useRef(null);

  const refresh = () => listGames().then(
    (list) => { setListFailed(false); setSaves(list); },
    () => { setListFailed(true); setSaves([]); },
  );

  // Move focus into the confirm dialog when it opens.
  useEffect(() => { if (confirming) confirmRef.current?.focus(); }, [confirming]);

  // Escape closes the confirm first, then the modal.
  const handleKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    if (confirming) setConfirming(null);
    else onCancel();
  };
  const onEnter = (fn) => (e) => { if (e.key === 'Enter') fn(); };

  // Once on open. The parent passes a new listGames every render, so it must not be a dependency.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { refresh(); }, []);

  const trimmed = newName.trim();

  const handleSave = () => {
    if (!trimmed) return;
    if (saves.some((s) => s.name === trimmed)) setConfirming({ kind: 'overwrite', name: trimmed });
    else onConfirm(trimmed);
  };

  const handleRename = async () => {
    const value = renaming.value.trim();
    if (!value) return;
    if (await renameGame(renaming.name, value)) setRenaming(null);
    await refresh();
  };

  const handleDelete = async () => {
    const { name } = confirming;
    setConfirming(null);
    await deleteGame(name);
    await refresh();
  };

  return (
    <div onKeyDown={handleKeyDown}>
      <Dialog title={isSave ? 'Save Game' : 'Load Game'}>

        {isSave && (
          <div className="saved-games-new">
            <TextField
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Enter the game name"
              aria-label="Game name"
              onKeyDown={onEnter(handleSave)}
            />
            <Button variant="primary" onClick={handleSave} disabled={!trimmed || saves === null}>Save</Button>
          </div>
        )}

        {saves === null && <LoadingState>Loading saves...</LoadingState>}
        {listFailed && <ErrorState message="Could not load saves." />}
        {saves && saves.length === 0 && !listFailed && <EmptyState>No saved games yet.</EmptyState>}
        {saves && saves.length > 0 && (
          <List label="Saved games" className="saved-games-list">
            {saves.map((save) => (
              renaming && renaming.name === save.name ? (
                <ListRow
                  key={save.name}
                  className="saved-game"
                  actions={
                    <>
                      <Button onClick={handleRename}>OK</Button>
                      <Button onClick={() => setRenaming(null)}>Cancel</Button>
                    </>
                  }
                >
                  <TextField
                    type="text"
                    aria-label={`New name for ${save.name}`}
                    value={renaming.value}
                    onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                    onKeyDown={onEnter(handleRename)}
                  />
                </ListRow>
              ) : (
                <ListRow
                  key={save.name}
                  className="saved-game"
                  actions={
                    <>
                      {!isSave && <Button aria-label={`Load ${save.name}`} onClick={() => onConfirm(save.name)}>Load</Button>}
                      <Button aria-label={`Rename ${save.name}`} onClick={() => setRenaming({ name: save.name, value: save.name })}>Rename</Button>
                      <Button variant="danger" aria-label={`Delete ${save.name}`} onClick={() => setConfirming({ kind: 'delete', name: save.name })}>Delete</Button>
                    </>
                  }
                >
                  <span className="saved-game-name">
                    {save.name}
                    <small> {new Date(save.modified).toLocaleString()}</small>
                  </span>
                </ListRow>
              )
            ))}
          </List>
        )}

        {confirming && (
          <div className="saved-games-confirm" role="alertdialog" aria-modal="true" aria-label="Confirm" tabIndex={-1} ref={confirmRef}>
            <p>
              {confirming.kind === 'delete'
                ? `Delete '${confirming.name}'? This cannot be undone.`
                : `A save named '${confirming.name}' exists. Overwrite it?`}
            </p>
            <Button onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant={confirming.kind === 'delete' ? 'danger' : 'primary'} onClick={confirming.kind === 'delete' ? handleDelete : () => onConfirm(confirming.name)}>
              {confirming.kind === 'delete' ? 'Confirm delete' : 'Overwrite'}
            </Button>
          </div>
        )}

        <div className="small-modal-buttons">
          <Button onClick={onCancel}>Close</Button>
        </div>
      </Dialog>
    </div>
  );
}
