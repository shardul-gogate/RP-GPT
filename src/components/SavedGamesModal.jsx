import { useEffect, useState } from 'react';
import { SmallModalTypEnum } from '../utils/enums';

// Lists saved games with Load, Rename and Delete. In Save mode it also has a name field and Save.
export default function SavedGamesModal({ smallModalTypeEnum, listGames, renameGame, deleteGame, onConfirm, onCancel }) {
  const isSave = smallModalTypeEnum === SmallModalTypEnum.SAVE;
  const [saves, setSaves] = useState(null); // null while loading
  const [newName, setNewName] = useState('');
  const [renaming, setRenaming] = useState(null); // { name, value }
  const [confirming, setConfirming] = useState(null); // { kind: 'delete' | 'overwrite', name }

  const refresh = () => listGames().then(setSaves, () => setSaves([]));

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
    <div className="modal-overlay">
      <div className="small-modal">
        <h2>{isSave ? 'Save Game' : 'Load Game'}</h2>

        {isSave && (
          <div className="saved-games-new">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Enter the game name"
            />
            <button onClick={handleSave} disabled={!trimmed || saves === null}>Save</button>
          </div>
        )}

        <div className="saved-games-list">
          {saves === null && <p>Loading saves...</p>}
          {saves && saves.length === 0 && <p>No saved games yet.</p>}
          {saves && saves.map((save) => (
            <div className="saved-game" key={save.name}>
              {renaming && renaming.name === save.name ? (
                <>
                  <input
                    type="text"
                    aria-label={`New name for ${save.name}`}
                    value={renaming.value}
                    onChange={(e) => setRenaming({ ...renaming, value: e.target.value })}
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
          <div className="saved-games-confirm" role="alertdialog">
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
