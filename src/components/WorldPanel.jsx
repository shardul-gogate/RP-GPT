import { useState } from "react"
import { QuestStateEnum } from "../utils/enums"
import { GameStateLimits } from "../utils/constants"

const nameOf = (plotPoints, id) => plotPoints.find((p) => p.id === id)?.name

// Read-only view of the scene (V2_UI §2): time, day, year, location, present characters (at most 6), active quests (at most 5). Can be collapsed.
export function WorldPanel ({ gameState, status = "ready", refreshFailed = false, onRetry, plotPoints, quests, onEdit }) {
  const [collapsed, setCollapsed] = useState(false)
  const present = gameState.presentCharacterIds.map((id) => nameOf(plotPoints, id)).filter(Boolean).slice(0, GameStateLimits.presentMax)
  const active = quests.filter((q) => q.state === QuestStateEnum.ACTIVE && !q.sample).slice(0, 5)
  return (
    <aside className="world-panel" aria-label="World">
      <button onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}>{collapsed ? "Show world" : "Hide world"}</button>
      {!collapsed && status === "loading" && <span className="state-note state-loading">Loading the world…</span>}
      {!collapsed && status === "error" && (
        <>
          <span role="alert" className="state-note state-error">Could not load the world</span>
          <button className="state-retry" onClick={onRetry}>Retry</button>
        </>
      )}
      {!collapsed && status === "ready" && (
        <>
          <span>Time: {gameState.timeOfDay || "-"}</span>
          <span>Day: {gameState.day || "-"}</span>
          <span>Year: {gameState.year || "-"}</span>
          <span>Location: {nameOf(plotPoints, gameState.currentLocationId) || "No location yet"}</span>
          <span>Present: {present.length ? present.join(", ") : "Nobody"}</span>
          <span>Active quests: {active.length ? active.map((q) => q.name).join(", ") : "None"}</span>
          {refreshFailed && <span role="alert" className="state-note state-error">Could not refresh the world</span>}
          <button onClick={onEdit}>Edit</button>
        </>
      )}
    </aside>
  )
}

// One line above the input: current location and time. A click opens the game state editor.
export function LocationChip ({ gameState, plotPoints, onClick }) {
  const location = nameOf(plotPoints, gameState.currentLocationId) || "No location"
  return <button className="world-chip" onClick={onClick}>{location} · {gameState.timeOfDay || "No time"}</button>
}
