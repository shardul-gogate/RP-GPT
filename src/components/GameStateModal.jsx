import { Button } from "./ui/Button"
import { TextField, Select, Checkbox } from "./ui/Fields"
import { useState } from "react"
import ModalShell from "./ModalShell"
import { GameStateLimits as L } from "../utils/constants"

// Plain editor for the game state (V2_PLAN §3.2): time, day, year, current location, present characters (at most 6).
// Archived items are not offered. The form is keyed by the revision, so a refetch after a 409 resets it to the stored values.
export default function GameStateModal ({ closeModal, gameState, plotPoints, saveGameState }) {
  return (
    <ModalShell label="Game state" title="Game State" onClose={closeModal}>
      <GameStateForm key={gameState.revision} gameState={gameState} plotPoints={plotPoints} saveGameState={saveGameState} onDone={closeModal} />
    </ModalShell>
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
      <label>Time of day <TextField type="text" maxLength={L.fieldMax} value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value)} /></label>
      <label>Day <TextField type="text" maxLength={L.fieldMax} value={day} onChange={(e) => setDay(e.target.value)} /></label>
      <label>Year <TextField type="text" maxLength={L.fieldMax} value={year} onChange={(e) => setYear(e.target.value)} /></label>
      <label>
        Location
        <Select value={locationId} onChange={(e) => setLocationId(e.target.value)}>
          <option value="">(none)</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select>
      </label>
      {locations.length === 0 && <span>No locations yet. Add one in Plot Points.</span>}
      <fieldset>
        <legend>Present characters ({presentIds.length} of {L.presentMax})</legend>
        {characters.length === 0 && <span>No characters yet. Add one in Plot Points.</span>}
        {characters.map((c) => (
          <label key={c.id}>
            <Checkbox checked={presentIds.includes(c.id)} disabled={full && !presentIds.includes(c.id)} onChange={() => toggle(c.id)} />
            {c.name}
          </label>
        ))}
      </fieldset>
      <div className="plot-point-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button variant="primary" onClick={save}>Save</Button>
      </div>
    </div>
  )
}
