import { useRef, useState } from "react"
import { IconButtonEnum } from "../utils/enums"
import { IconButton } from "./IconButton"
import { useModalFocus } from "../hooks/useModalFocus"
import { PlotPointLimits as L } from "../utils/constants"
import { PlotPointTypeEnum as T, PlotPointTypeLabels, blankPlotPoint, canPin, countPinned, plotPointTitle } from "../utils/plotPoints"

// Plain editors for Character, Location and Story Byte (V2_PLAN §3.1). Nothing is saved until Save; items are archived, never deleted.
export default function PlotPointsModal ({ closeModal, plotPoints, savePlotPoint, setPlotPointArchived }) {
  const [editing, setEditing] = useState(null) // { item, isNew }
  const [filter, setFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const dialogRef = useRef(null)
  useModalFocus(dialogRef)

  const handleKeyDown = (e) => {
    if (e.key !== 'Escape') return
    if (editing) setEditing(null)
    else closeModal()
  }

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
    <div className="modal-overlay" onKeyDown={handleKeyDown}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label="Plot points" ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <span>Plot Points</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal}/>
        </div>
        <div className="plot-point-toolbar">
          <input
            type="text"
            placeholder="Filter"
            aria-label="Filter plot points"
            value={filter}
            disabled={!!editing}
            onChange={(e) => setFilter(e.target.value)}
          />
          <select aria-label="Type" value={typeFilter} disabled={!!editing} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="">All types</option>
            {Object.values(T).map((t) => <option key={t} value={t}>{PlotPointTypeLabels[t]}</option>)}
          </select>
          <label>
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
            Show archived
          </label>
          {Object.values(T).map((t) => (
            <button key={t} disabled={!!editing} onClick={() => setEditing({ item: blankPlotPoint(t), isNew: true })}>
              Add {PlotPointTypeLabels[t]}
            </button>
          ))}
        </div>
        <div className="cards-grid">
          {editing?.isNew && (
            <EditPlotPointCard key={editing.item.id} plotPoint={editing.item} plotPoints={plotPoints} onSave={handleSave} onCancel={() => setEditing(null)} />
          )}
          {visible.length === 0 && !editing && <span>No items. Add a Character, Location or Story Byte.</span>}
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
      </div>
    </div>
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
    <div className="plot-point-card" aria-label={`${PlotPointTypeLabels[plotPoint.type]}: ${title}`}>
      <div className="plot-point-badges">
        <span className="plot-point-badge">{PlotPointTypeLabels[plotPoint.type]}</span>
        {plotPoint.pinned && <span className="plot-point-badge">Pinned</span>}
        {plotPoint.locked && <span className="plot-point-badge">Locked</span>}
        {plotPoint.source === "ai" && <span className="plot-point-badge">AI</span>}
        {plotPoint.sample && <span className="plot-point-badge">Sample</span>}
        {plotPoint.archived && <span className="plot-point-badge">Archived</span>}
      </div>
      {plotPoint.type === T.STORY_BYTE ? (
        <>
          <span className="card-description">{plotPoint.plot}</span>
          {stamp && <span>{stamp}</span>}
          {location && <span>At: {location.name}</span>}
          {characters.length > 0 && <span>With: {characters.join(", ")}</span>}
          {plotPoint.legacyKeywords?.length > 0 && (
            <div className="plot-point-triggers" aria-label="Old trigger words">
              {plotPoint.legacyKeywords.map((k) => <span className="plot-point-trigger" key={k}>{k}</span>)}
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
        <button disabled={disabled} onClick={onEdit} aria-label={`Edit ${title}`}>Edit</button>
        <button disabled={disabled || restoreBlocked} onClick={onArchive} aria-label={`${plotPoint.archived ? "Restore" : "Archive"} ${title}`}>
          {plotPoint.archived ? "Restore" : "Archive"}
        </button>
        {restoreBlocked && <span>3 of 3 pinned</span>}
      </div>
    </div>
  )
}

// A list of short items: an input plus chips with a remove button, and a counter.
function ListField ({ label, items, onChange, max = L.listMax, itemMax = L.listItemMax }) {
  const [text, setText] = useState("")
  const add = () => {
    const value = text.trim()
    if (!value || items.length >= max || items.includes(value)) return
    onChange([...items, value])
    setText("")
  }
  return (
    <fieldset className="plot-point-list-field">
      <legend>{label} ({items.length}/{max})</legend>
      <div className="plot-point-triggers">
        {items.map((item) => (
          <span className="plot-point-trigger" key={item}>
            {item}
            <button type="button" aria-label={`Remove ${label}: ${item}`} onClick={() => onChange(items.filter((i) => i !== item))}>x</button>
          </span>
        ))}
      </div>
      <input
        type="text"
        aria-label={`New ${label}`}
        value={text}
        maxLength={itemMax}
        disabled={items.length >= max}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add() } }}
      />
      <button type="button" disabled={items.length >= max || !text.trim()} onClick={add} aria-label={`Add ${label}`}>Add</button>
    </fieldset>
  )
}

function EditPlotPointCard ({ plotPoint, plotPoints, onSave, onCancel }) {
  const [draft, setDraft] = useState(plotPoint)
  const set = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }))
  const text = (key) => ({ value: draft[key], onChange: (e) => set(key)(e.target.value) })
  const isCharacter = draft.type === T.CHARACTER
  const isStoryByte = draft.type === T.STORY_BYTE
  const pinLimitReached = isCharacter && !draft.pinned && !canPin(plotPoints, draft.id)
  const valid = isStoryByte ? draft.plot.trim() !== "" : draft.name.trim() !== ""
  const locations = plotPoints.filter((p) => p.type === T.LOCATION && (!p.archived || p.id === draft.locationId))
  const characters = plotPoints.filter((p) => p.type === T.CHARACTER && !draft.characterIds?.includes(p.id) && !p.archived)

  return (
    <form className="plot-point-card plot-point-form" aria-label={`Edit ${PlotPointTypeLabels[draft.type]}`}
      onSubmit={(e) => { e.preventDefault(); if (valid) onSave(draft) }}>
      {!isStoryByte && (
        <label>Name <input type="text" maxLength={L.nameMax} {...text("name")} /></label>
      )}
      {!isStoryByte && <ListField label="Aliases" items={draft.aliases} onChange={set("aliases")} />}
      {isCharacter && (
        <>
          <label>Age <textarea maxLength={L.textMax} {...text("age")} /></label>
          <ListField label="Skills" items={draft.skills} onChange={set("skills")} />
          <ListField label="Personality traits" items={draft.traits} onChange={set("traits")} />
          <label>Appearance <textarea maxLength={L.textMax} {...text("appearance")} /></label>
          <label>Goal <textarea maxLength={L.textMax} {...text("goal")} /></label>
          <label>Description <textarea maxLength={L.textMax} {...text("description")} /></label>
          <label>
            <input type="checkbox" checked={draft.pinned} disabled={pinLimitReached} onChange={(e) => set("pinned")(e.target.checked)} />
            Pinned
          </label>
          {pinLimitReached && <span>{countPinned(plotPoints, draft.id)} of {L.pinnedMax} pinned</span>}
        </>
      )}
      {draft.type === T.LOCATION && (
        <label>Ambience <textarea maxLength={L.textMax} {...text("ambience")} /></label>
      )}
      {isStoryByte && (
        <>
          <label>Plot <textarea maxLength={L.textMax} {...text("plot")} /></label>
          <label>Year <input type="text" maxLength={L.nameMax} value={draft.timestamp.year} onChange={(e) => set("timestamp")({ ...draft.timestamp, year: e.target.value })} /></label>
          <label>Day <input type="text" maxLength={L.nameMax} value={draft.timestamp.day} onChange={(e) => set("timestamp")({ ...draft.timestamp, day: e.target.value })} /></label>
          <label>Time of day <input type="text" maxLength={L.nameMax} value={draft.timestamp.timeOfDay} onChange={(e) => set("timestamp")({ ...draft.timestamp, timeOfDay: e.target.value })} /></label>
          <label>Location
            <select value={draft.locationId} onChange={(e) => set("locationId")(e.target.value)}>
              <option value="">None</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name}{l.archived ? " (archived)" : ""}</option>)}
            </select>
          </label>
          <div>
            Characters ({draft.characterIds.length}/{L.listMax})
            <div className="plot-point-triggers">
              {draft.characterIds.map((id) => {
                const c = byId(plotPoints, id)
                const name = c ? c.name : id
                return (
                  <span className="plot-point-trigger" key={id}>
                    {name}
                    <button type="button" aria-label={`Remove character: ${name}`} onClick={() => set("characterIds")(draft.characterIds.filter((i) => i !== id))}>x</button>
                  </span>
                )
              })}
            </div>
            <select aria-label="Add character" value="" disabled={draft.characterIds.length >= L.listMax}
              onChange={(e) => e.target.value && set("characterIds")([...draft.characterIds, e.target.value])}>
              <option value="">Add a character...</option>
              {characters.filter((c) => !draft.characterIds.includes(c.id)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <ListField label="Old trigger words" items={draft.legacyKeywords ?? []} onChange={set("legacyKeywords")} max={L.legacyKeywordsMax} />
          <span>Old trigger words are no longer matched. Copy the useful ones into the aliases of a Character or Location.</span>
        </>
      )}
      <label>
        <input type="checkbox" checked={draft.locked} onChange={(e) => set("locked")(e.target.checked)} />
        Locked (the AI may not change it)
      </label>
      <div className="plot-point-actions">
        <button type="submit" disabled={!valid}>Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
