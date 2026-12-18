import { useState } from "react"
import { QuestStateEnum } from "../utils/enums"
import { GameStateLimits } from "../utils/constants"
import { Button } from "./ui/Button"
import { Card } from "./ui/Card"
import { Chip } from "./ui/Chip"
import { ErrorState, LoadingState } from "./ui/States"

const nameOf = (plotPoints, id) => plotPoints.find((p) => p.id === id)?.name

// Read-only view of the scene (V2_UI §2): time, day, year, location, present characters (at most 6), active quests (at most 5). Can be collapsed.
export function WorldPanel ({ gameState, status = "ready", refreshFailed = false, onRetry, plotPoints, quests, onEdit }) {
  const [collapsed, setCollapsed] = useState(false)
  const present = gameState.presentCharacterIds.map((id) => nameOf(plotPoints, id)).filter(Boolean).slice(0, GameStateLimits.presentMax)
  const active = quests.filter((q) => q.state === QuestStateEnum.ACTIVE && !q.sample).slice(0, 5)
  return (
    <aside className="world-panel" aria-label="World">
      <Button onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed}>{collapsed ? "Show world" : "Hide world"}</Button>
      {!collapsed && status === "loading" && <LoadingState>Loading the world…</LoadingState>}
      {!collapsed && status === "error" && <ErrorState message="Could not load the world" onRetry={onRetry} />}
      {!collapsed && status === "ready" && (
        <>
          <Card className="world-card world-card--time">
            <span>Time: {gameState.timeOfDay || "-"}</span>
            <span>Day: {gameState.day || "-"}</span>
            <span>Year: {gameState.year || "-"}</span>
          </Card>
          <Card kind="location" className="world-card"><span>Location: {nameOf(plotPoints, gameState.currentLocationId) || "No location yet"}</span></Card>
          <Card kind="character" className="world-card"><span>Present: {present.length ? present.join(", ") : "Nobody"}</span></Card>
          <Card kind="quest" className="world-card"><span>Active quests: {active.length ? active.map((q) => q.name).join(", ") : "None"}</span></Card>
          {refreshFailed && <span role="alert" className="state-note state-error">Could not refresh the world</span>}
          <Button onClick={onEdit}>Edit</Button>
        </>
      )}
    </aside>
  )
}

// One line above the input: current location and time. A click opens the game state editor.
export function LocationChip ({ gameState, plotPoints, onClick }) {
  const location = nameOf(plotPoints, gameState.currentLocationId) || "No location"
  return <Chip onClick={onClick}>{location} · {gameState.timeOfDay || "No time"}</Chip>
}
