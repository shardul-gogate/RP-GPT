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
    <div className="modal-overlay" onKeyDown={handleKeyDown}>
      <div className="small-modal">
        <h2>{isSave ? 'Save Game' : 'Load Game'}</h2>

        {isSave && (
          <div className="saved-games-new">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Enter the game name"
              aria-label="Game name"
              onKeyDown={onEnter(handleSave)}
            />
            <button onClick={handleSave} disabled={!trimmed || saves === null}>Save</button>
          </div>
        )}

        <div className="saved-games-list">
          {saves === null && <p className="state-note state-loading">Loading saves...</p>}
          {listFailed && <p className="state-note state-error">Could not load saves.</p>}
          {saves && saves.length === 0 && !listFailed && <p className="state-note">No saved games yet.</p>}
          {saves && saves.map((save) => (
            <div className="saved-game" key={save.name}>
              {renaming && renaming.name === save.name ? (
                <>
                  <input
                    type="text"
                    aria-label={`New name for ${save.name}`}
                    value={renaming.value}
                    onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
                    onKeyDown={onEnter(handleRename)}
                  />
                  <button onClick={handleRename}>OK</button>
                  <button onClick={() => setRenaming(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <span className="saved-game-name">
                    {save.name}
                    <small> {new Date(save.modified).toLocaleString()}</small>
                  </span>
                  {!isSave && <button aria-label={`Load ${save.name}`} onClick={() => onConfirm(save.name)}>Load</button>}
                  <button aria-label={`Rename ${save.name}`} onClick={() => setRenaming({ name: save.name, value: save.name })}>Rename</button>
                  <button aria-label={`Delete ${save.name}`} onClick={() => setConfirming({ kind: 'delete', name: save.name })}>Delete</button>
                </>
              )}
            </div>
          ))}
        </div>

        {confirming && (
          <div className="saved-games-confirm" role="alertdialog" aria-modal="true" aria-label="Confirm" tabIndex={-1} ref={confirmRef}>
            <p>
              {confirming.kind === 'delete'
                ? `Delete '${confirming.name}'? This cannot be undone.`
                : `A save named '${confirming.name}' exists. Overwrite it?`}
            </p>
            <button onClick={() => setConfirming(null)}>Cancel</button>
            <button onClick={confirming.kind === 'delete' ? handleDelete : () => onConfirm(confirming.name)}>
              {confirming.kind === 'delete' ? 'Confirm delete' : 'Overwrite'}
            </button>
          </div>
        )}

        <div className="small-modal-buttons">
          <button onClick={onCancel}>Close</button>
        </div>
      </div>
    </div>
  );
}
