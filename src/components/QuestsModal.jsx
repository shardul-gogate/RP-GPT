import { useRef, useState } from "react";
import { IconButtonEnum, QuestStateEnum, ObjectiveStateEnum } from "../utils/enums";
import { IconButton } from "./IconButton";
import { useModalFocus } from "../hooks/useModalFocus";
import { newQuestId, newObjectiveId } from "../utils/ids";
import { QuestLimits as L } from "../utils/constants";

// Plain editor for quests (V2_PLAN §3.3): a state per quest and per objective. Nothing is saved until Save.
const blankQuest = () => ({ id: newQuestId(), rev: 1, name: "", description: "", state: QuestStateEnum.ACTIVE, objectives: [], locked: false, source: "user" })

export default function QuestsModal ({ closeModal, quests, saveQuest, deleteQuest }) {
  const [editing, setEditing] = useState(null) // { quest, isNew }
  const [filter, setFilter] = useState('')
  const dialogRef = useRef(null)
  useModalFocus(dialogRef)

  const handleKeyDown = (e) => {
    if (e.key !== 'Escape') return
    if (editing) setEditing(null)
    else closeModal()
  }

  const handleSave = async (quest) => {
    if (await saveQuest(quest)) setEditing(null)
  }

  const needle = filter.toLowerCase()
  const visible = quests.filter((q) => q.name.toLowerCase().includes(needle) || q.description.toLowerCase().includes(needle))

  return (
    <div className="modal-overlay" onKeyDown={handleKeyDown}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label="Quests" ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <span>Quests</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal}/>
        </div>
        <div className="plot-point-toolbar">
          <input
            type="text"
            placeholder="Filter"
            aria-label="Filter quests"
            value={filter}
            disabled={!!editing}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button disabled={!!editing} onClick={() => setEditing({ quest: blankQuest(), isNew: true })}>Add quest</button>
        </div>
        <div className="cards-grid">
          {editing?.isNew && (
            <EditQuestCard key={editing.quest.id} quest={editing.quest} onSave={handleSave} onCancel={() => setEditing(null)} />
          )}
          {visible.length === 0 && !editing && <span>No quests. Add one.</span>}
          {visible.map((quest) => (
            editing && !editing.isNew && editing.quest.id === quest.id ? (
              <EditQuestCard key={quest.id} quest={quest} onSave={handleSave} onCancel={() => setEditing(null)} />
            ) : (
              <QuestCard
                key={quest.id}
                quest={quest}
                disabled={!!editing}
                onEdit={() => setEditing({ quest, isNew: false })}
                onDelete={() => { if (window.confirm(`Delete "${quest.name}"? You can undo it in Changes.`)) deleteQuest(quest.id) }}
              />
            )
          ))}
        </div>
      </div>
    </div>
  );
}

function QuestCard ({ quest, disabled, onEdit, onDelete }) {
  const isSampleQuest = quest.sample || false
  return (
    <div className="quest-card" aria-label={`Quest: ${quest.name}`}>
      <div className="plot-point-badges">
        <span className={`plot-point-badge quest-${quest.state.toLowerCase()}`}>{quest.state}</span>
        {quest.sample && <span className="plot-point-badge">Sample</span>}
        {quest.source === "ai" && <span className="plot-point-badge">AI</span>}
      </div>
      <span className="quest-name">{quest.name}</span>
      <span className="card-description">{quest.description}</span>
      {quest.objectives.map((objective) => (
        <div key={objective.id}>
          <span>[{objective.state}] {objective.text}</span>
        </div>
      ))}
      <div className="plot-point-actions">
        {!isSampleQuest && <button disabled={disabled} onClick={onEdit} aria-label={`Edit ${quest.name}`}>Edit</button>}
        {!isSampleQuest && <button disabled={disabled} onClick={onDelete} aria-label={`Delete ${quest.name}`}>Delete</button>}
      </div>
    </div>
  )
}

function EditQuestCard ({ quest, onSave, onCancel }) {
  const [name, setName] = useState(quest.name)
  const [state, setState] = useState(quest.state)
  const [description, setDescription] = useState(quest.description)
  const [objectives, setObjectives] = useState(quest.objectives)

  const setObjective = (id, change) => setObjectives(objectives.map((o) => (o.id === id ? { ...o, ...change } : o)))
  const valid = name.trim() !== "" && objectives.every((o) => o.text.trim() !== "")

  return (
    <div className="quest-card">
      <label>
        State
        <select aria-label="Quest state" value={state} onChange={(e) => setState(e.target.value)}>
          {Object.values(QuestStateEnum).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <input
        type="text"
        aria-label="Quest name"
        maxLength={L.nameMax}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <textarea
        aria-label="Quest description"
        maxLength={L.textMax}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="quest-objectives-list">
        {objectives.map((objective, index) => (
          <div key={objective.id} className="quest-objective">
            <select aria-label={`Objective ${index + 1} state`} value={objective.state} onChange={(e) => setObjective(objective.id, { state: e.target.value })}>
              {Object.values(ObjectiveStateEnum).map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input
              className="quest-objective name-input"
              type="text"
              aria-label={`Objective ${index + 1} text`}
              maxLength={L.objectiveTextMax}
              value={objective.text}
              onChange={(e) => setObjective(objective.id, { text: e.target.value })}
            />
            <button aria-label={`Remove objective ${index + 1}`} onClick={() => setObjectives(objectives.filter((o) => o.id !== objective.id))}>Remove</button>
          </div>
        ))}
        <button
          disabled={objectives.length >= L.objectivesMax}
          onClick={() => setObjectives([...objectives, { id: newObjectiveId(), text: "", state: ObjectiveStateEnum.PENDING }])}
        >
          Add objective
        </button>
      </div>
      <div className="plot-point-actions">
        <button onClick={onCancel}>Cancel</button>
        <button disabled={!valid} onClick={() => onSave({ ...quest, name: name.trim(), state, description, objectives: objectives.map((o) => ({ ...o, text: o.text.trim() })) })}>Save</button>
      </div>
    </div>
  )
}
