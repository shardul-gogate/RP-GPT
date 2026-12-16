import { useRef, useState } from "react"
import { IconButtonEnum } from "../utils/enums"
import { IconButton } from "./IconButton"
import { useModalFocus } from "../hooks/useModalFocus"
import { GameStateLimits as L } from "../utils/constants"

// Plain editor for the game state (V2_PLAN §3.2): time, day, year, current location, present characters (at most 6).
// Archived items are not offered. The form is keyed by the revision, so a refetch after a 409 resets it to the stored values.
export default function GameStateModal ({ closeModal, gameState, plotPoints, saveGameState }) {
  const dialogRef = useRef(null)
  useModalFocus(dialogRef)
  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === 'Escape') closeModal() }}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label="Game state" ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <span>Game State</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal}/>
        </div>
        <GameStateForm key={gameState.revision} gameState={gameState} plotPoints={plotPoints} saveGameState={saveGameState} onDone={closeModal} />
      </div>
    </div>
  )
}

function GameStateForm ({ gameState, plotPoints, saveGameState, onDone }) {
  const [timeOfDay, setTimeOfDay] = useState(gameState.timeOfDay)
  const [day, setDay] = useState(gameState.day)
  const [year, setYear] = useState(gameState.year)
  const [locationId, setLocationId] = useState(gameState.currentLocationId)
  const [presentIds, setPresentIds] = useState(gameState.presentCharacterIds)

  const locations = plotPoints.filter((p) => p.type === "location" && !p.archived)
  const characters = plotPoints.filter((p) => p.type === "character" && !p.archived)
  const full = presentIds.length >= L.presentMax

  const toggle = (id) => setPresentIds(presentIds.includes(id) ? presentIds.filter((x) => x !== id) : [...presentIds, id])
  const save = async () => {
    if (await saveGameState({ timeOfDay, day, year, currentLocationId: locationId, presentCharacterIds: presentIds })) onDone()
  }

  return (
    <div className="game-state-form">
      <label>Time of day <input type="text" maxLength={L.fieldMax} value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value)} /></label>
      <label>Day <input type="text" maxLength={L.fieldMax} value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <label>Year <input type="text" maxLength={L.fieldMax} value={year} onChange={(e) => setYear(e.target.value)} /></label>
      <label>
        Location
        <select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">(none)</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      {locations.length === 0 && <span>No locations yet. Add one in Plot Points.</span>}
      <fieldset>
        <legend>Present characters ({presentIds.length} of {L.presentMax})</legend>
        {characters.length === 0 && <span>No characters yet. Add one in Plot Points.</span>}
        {characters.map((c) => (
          <label key={c.id}>
            <input type="checkbox" checked={presentIds.includes(c.id)} disabled={full && !presentIds.includes(c.id)} onChange={() => toggle(c.id)} />
            {c.name}
          </label>
        ))}
      </fieldset>
      <div className="plot-point-actions">
        <button onClick={onDone}>Cancel</button>
        <button onClick={save}>Save</button>
      </div>
    </div>
  )
}
