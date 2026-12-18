import { Button } from "./ui/Button"
import { Badge, Chip } from "./ui/Chip"
import { Card } from "./ui/Card"
import { EmptyState } from "./ui/States"
import { TextField, TextArea, Select, Checkbox } from "./ui/Fields"
import { Tabs, tabId } from "./ui/Tabs"
import { useState } from "react"
import ModalShell from "./ModalShell"
import ConfirmDialog from "./ConfirmDialog"
import ListField from "./ListField"
import PinnedAliasFields from "./PinnedAliasFields"
import { PlotPointLimits as L } from "../utils/constants"
import { PlotPointTypeEnum as T, PlotPointTypeLabels, blankPlotPoint, canPin, countPinned, plotPointTitle } from "../utils/plotPoints"

// Plain editors for Character, Location and Story Byte (V2_PLAN §3.1). Nothing is saved until Save; items are archived, never deleted.
export default function PlotPointsModal ({ closeModal, plotPoints, savePlotPoint, setPlotPointArchived }) {
  const [editing, setEditing] = useState(null) // { item, isNew }
  const [filter, setFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [showArchived, setShowArchived] = useState(false)

  // Escape closes the open form first, then the modal.
  const handleEscape = () => (editing ? setEditing(null) : closeModal())

  const handleSave = async (item) => {
    if (await savePlotPoint(item)) setEditing(null)
  }

  const needle = filter.toLowerCase()
  const matches = (p) => {
    if (typeFilter && p.type !== typeFilter) return false
    if (!showArchived && p.archived) return false
    if (!needle) return true
    return [p.name, p.plot, p.description, p.ambience, ...(p.aliases ?? []), ...(p.legacyKeywords ?? [])]
      .some((text) => (text ?? "").toLowerCase().includes(needle))
  }
  const visible = plotPoints.filter(matches)

  return (
    <ModalShell label="Plot points" title="Plot Points" onClose={closeModal} onEscape={handleEscape}>
      <div className="plot-point-toolbar">
        <TextField
          type="text"
          placeholder="Filter"
          aria-label="Filter plot points"
          value={filter}
          disabled={!!editing}
          onChange={(e) => setFilter(e.target.value)}
        />
        <label>
          <Checkbox checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Show archived
        </label>
        {Object.values(T).map((t) => (
          <Button key={t} disabled={!!editing} onClick={() => setEditing({ item: blankPlotPoint(t), isNew: true })}>
            Add {PlotPointTypeLabels[t]}
          </Button>
        ))}
      </div>
      <Tabs
        label="Type"
        idPrefix="pp-type"
        value={typeFilter}
        onChange={setTypeFilter}
        tabs={[{ id: "", label: "All types", disabled: !!editing && typeFilter !== "" }, ...Object.values(T).map((t) => ({ id: t, label: PlotPointTypeLabels[t], disabled: !!editing && typeFilter !== t }))]}
      />
      <div className="cards-grid" role="tabpanel" aria-labelledby={tabId("pp-type", typeFilter)}>
        {editing?.isNew && (
          <EditPlotPointCard key={editing.item.id} plotPoint={editing.item} plotPoints={plotPoints} onSave={handleSave} onCancel={() => setEditing(null)} />
        )}
        {visible.length === 0 && !editing && <EmptyState>No items. Add a Character, Location or Story Byte.</EmptyState>}
        {visible.map((plotPoint) => (
          editing && !editing.isNew && editing.item.id === plotPoint.id ? (
            <EditPlotPointCard key={plotPoint.id} plotPoint={plotPoint} plotPoints={plotPoints} onSave={handleSave} onCancel={() => setEditing(null)} />
          ) : (
            <PlotPointCard
              key={plotPoint.id}
              plotPoint={plotPoint}
              plotPoints={plotPoints}
              disabled={!!editing}
              onEdit={() => setEditing({ item: plotPoint, isNew: false })}
              onArchive={() => setPlotPointArchived(plotPoint.id, !plotPoint.archived)}
            />
          )
        ))}
      </div>
    </ModalShell>
  );
}

const byId = (plotPoints, id) => plotPoints.find((p) => p.id === id)

function PlotPointCard ({ plotPoint, plotPoints, disabled, onEdit, onArchive }) {
  const title = plotPointTitle(plotPoint)
  const location = byId(plotPoints, plotPoint.locationId)
  const characters = (plotPoint.characterIds ?? []).map((id) => byId(plotPoints, id)?.name).filter(Boolean)
  const stamp = plotPoint.timestamp ? [plotPoint.timestamp.year && `Year ${plotPoint.timestamp.year}`, plotPoint.timestamp.day, plotPoint.timestamp.timeOfDay].filter(Boolean).join(", ") : ""
  const restoreBlocked = plotPoint.archived && plotPoint.pinned && !canPin(plotPoints, plotPoint.id)
  return (
    <Card className="plot-point-card" badges={<>
        <Badge>{PlotPointTypeLabels[plotPoint.type]}</Badge>
        {plotPoint.isPlayer && <Badge>Player</Badge>}
        {plotPoint.pinned && <Badge>Pinned</Badge>}
        {plotPoint.locked && <Badge>Locked</Badge>}
        {plotPoint.source === "ai" && <Badge tone="ai">AI</Badge>}
        {plotPoint.sample && <Badge>Sample</Badge>}
        {plotPoint.archived && <Badge tone="declined">Archived</Badge>}
      </>} kind={plotPoint.type === T.CHARACTER ? "character" : plotPoint.type === T.LOCATION ? "location" : "byte"} state={plotPoint.archived ? "archived" : "normal"} label={`${PlotPointTypeLabels[plotPoint.type]}: ${title}`}>
      {plotPoint.type === T.STORY_BYTE ? (
        <>
          <span className="card-description">{plotPoint.plot}</span>
          {stamp && <span>{stamp}</span>}
          {location && <span>At: {location.name}</span>}
          {characters.length > 0 && <span>With: {characters.join(", ")}</span>}
          {plotPoint.legacyKeywords?.length > 0 && (
            <div className="plot-point-triggers" aria-label="Old trigger words">
              {plotPoint.legacyKeywords.map((k) => <Chip key={k}>{k}</Chip>)}
            </div>
          )}
        </>
      ) : (
        <>
          <span className="card-description">{plotPoint.name}</span>
          {(plotPoint.aliases ?? []).length > 0 && <span>Aliases: {plotPoint.aliases.join(", ")}</span>}
          {plotPoint.type === T.CHARACTER && [["Age", "age"], ["Skills", "skills"], ["Traits", "traits"], ["Appearance", "appearance"], ["Goal", "goal"], ["Description", "description"]]
            .map(([label, key]) => {
              const value = Array.isArray(plotPoint[key]) ? plotPoint[key].join(", ") : plotPoint[key]
              return value ? <span key={key}>{label}: {value}</span> : null
            })}
          {plotPoint.type === T.LOCATION && plotPoint.ambience && <span>Ambience: {plotPoint.ambience}</span>}
        </>
      )}
      <div className="plot-point-actions">
        <Button disabled={disabled} onClick={onEdit} aria-label={`Edit ${title}`}>Edit</Button>
        <Button disabled={disabled || restoreBlocked} onClick={onArchive} aria-label={`${plotPoint.archived ? "Restore" : "Archive"} ${title}`}>
          {plotPoint.archived ? "Restore" : "Archive"}
        </Button>
        {restoreBlocked && <span>3 of 3 pinned</span>}
      </div>
    </Card>
  )
}

function EditPlotPointCard ({ plotPoint, plotPoints, onSave, onCancel }) {
  const [draft, setDraft] = useState(plotPoint)
  const [askPlayer, setAskPlayer] = useState(false)
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }))
  const text = (key) => ({ value: draft[key], onChange: (e) => set(key)(e.target.value) })
  const isCharacter = draft.type === T.CHARACTER
  const isStoryByte = draft.type === T.STORY_BYTE
  const pinLimitReached = isCharacter && !draft.pinned && !canPin(plotPoints, draft.id)
  const valid = isStoryByte ? draft.plot.trim() !== "" : draft.name.trim() !== ""
  const holder = isCharacter ? plotPoints.find((p) => p.type === T.CHARACTER && p.isPlayer === true && !p.archived && p.id !== draft.id) : null
  const makePlayer = () => { setDraft((d) => ({ ...d, isPlayer: true, pinned: false })); setAskPlayer(false) }
  const onPlayerChange = (on) => { if (!on) setDraft((d) => ({ ...d, isPlayer: false })); else if (holder) setAskPlayer(true); else makePlayer() }
  const locations = plotPoints.filter((p) => p.type === T.LOCATION && (!p.archived || p.id === draft.locationId))
  const characters = plotPoints.filter((p) => p.type === T.CHARACTER && !draft.characterIds?.includes(p.id) && !p.archived)

  return (
    <>
    <form className="ui-card plot-point-card plot-point-form" aria-label={`Edit ${PlotPointTypeLabels[draft.type]}`}
      onSubmit={(e) => { e.preventDefault(); if (valid) onSave(draft) }}>
      {!isStoryByte && (
        <label>Name <TextField type="text" maxLength={L.nameMax} {...text("name")} /></label>
      )}
      {!isStoryByte && (
        <PinnedAliasFields
          aliases={draft.aliases}
          onAliasesChange={set("aliases")}
          showPinned={isCharacter}
          pinned={draft.pinned}
          onPinnedChange={set("pinned")}
          pinLimitReached={pinLimitReached}
          pinnedCount={countPinned(plotPoints, draft.id)}
          isPlayer={draft.isPlayer === true}
          playerDisabled={draft.sample === true}
          onPlayerChange={isCharacter ? onPlayerChange : undefined}
        />
      )}
      {isCharacter && (
        <>
          <label>Age <TextArea maxLength={L.textMax} {...text("age")} /></label>
          <ListField label="Skills" items={draft.skills} onChange={set("skills")} />
          <ListField label="Personality traits" items={draft.traits} onChange={set("traits")} />
          <label>Appearance <TextArea maxLength={L.textMax} {...text("appearance")} /></label>
          <label>Goal <TextArea maxLength={L.textMax} {...text("goal")} /></label>
          <label>Description <TextArea maxLength={L.textMax} {...text("description")} /></label>
        </>
      )}
      {draft.type === T.LOCATION && (
        <label>Ambience <TextArea maxLength={L.textMax} {...text("ambience")} /></label>
      )}
      {isStoryByte && (
        <>
          <label>Plot <TextArea maxLength={L.textMax} {...text("plot")} /></label>
          <label>Year <TextField type="text" maxLength={L.nameMax} value={draft.timestamp.year} onChange={(e) => set("timestamp")({ ...draft.timestamp, year: e.target.value })} /></label>
          <label>Day <TextField type="text" maxLength={L.nameMax} value={draft.timestamp.day} onChange={(e) => set("timestamp")({ ...draft.timestamp, day: e.target.value })} /></label>
          <label>Time of day <TextField type="text" maxLength={L.nameMax} value={draft.timestamp.timeOfDay} onChange={(e) => set("timestamp")({ ...draft.timestamp, timeOfDay: e.target.value })} /></label>
          <label>Location
            <Select value={draft.locationId} onChange={(e) => set("locationId")(e.target.value)}>
              <option value="">None</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}{l.archived ? " (archived)" : ""}</option>)}
            </Select>
          </label>
          <div>
            Characters ({draft.characterIds.length}/{L.listMax})
            <div className="plot-point-triggers">
              {draft.characterIds.map((id) => {
                const c = byId(plotPoints, id)
                const name = c ? c.name : id
                return (
                  <Chip key={id} onRemove={() => set("characterIds")(draft.characterIds.filter((i) => i !== id))} removeLabel={`Remove character: ${name}`}>{name}</Chip>
                )
              })}
            </div>
            <Select aria-label="Add character" value="" disabled={draft.characterIds.length >= L.listMax}
              onChange={(e) => e.target.value && set("characterIds")([...draft.characterIds, e.target.value])}>
              <option value="">Add a character...</option>
              {characters.filter((c) => !draft.characterIds.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <ListField label="Old trigger words" items={draft.legacyKeywords ?? []} onChange={set("legacyKeywords")} max={L.legacyKeywordsMax} />
          <span>Old trigger words are no longer matched. Copy the useful ones into the aliases of a Character or Location.</span>
        </>
      )}
      <label>
        <Checkbox checked={draft.locked} onChange={(e) => set("locked")(e.target.checked)} />
        Locked (the AI may not change it)
      </label>
      <div className="plot-point-actions">
        <Button type="submit" variant="primary" disabled={!valid}>Save</Button>
        <Button type="button" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
    {askPlayer && holder && (
      <ConfirmDialog message={`${holder.name} is the Player Character. Make ${draft.name.trim() || "this character"} the Player Character instead?`}
        confirmLabel="Make Player Character" onConfirm={makePlayer} onCancel={() => setAskPlayer(false)} />
    )}
    </>
  )
}
