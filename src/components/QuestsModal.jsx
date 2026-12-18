import { Button } from "./ui/Button"
import { Badge } from "./ui/Chip"
import { Card } from "./ui/Card"
import { EmptyState } from "./ui/States"
import { TextField, TextArea, Select } from "./ui/Fields"
import { useState } from "react";
import { QuestStateEnum, ObjectiveStateEnum } from "../utils/enums";
import ModalShell from "./ModalShell";
import { newQuestId, newObjectiveId } from "../utils/ids";
import { QuestLimits as L } from "../utils/constants";

// Plain editor for quests (V2_PLAN §3.3): a state per quest and per objective. Nothing is saved until Save.
const blankQuest = () => ({ id: newQuestId(), rev: 1, name: "", description: "", state: QuestStateEnum.ACTIVE, objectives: [], locked: false, source: "user" })

export default function QuestsModal ({ closeModal, quests, saveQuest, deleteQuest }) {
  const [editing, setEditing] = useState(null) // { quest, isNew }
  const [filter, setFilter] = useState('')

  // Escape closes the open form first, then the modal.
  const handleEscape = () => (editing ? setEditing(null) : closeModal())

  const handleSave = async (quest) => {
    if (await saveQuest(quest)) setEditing(null)
  }

  const needle = filter.toLowerCase()
  const visible = quests.filter((q) => q.name.toLowerCase().includes(needle) || q.description.toLowerCase().includes(needle))

  return (
    <ModalShell label="Quests" onClose={closeModal} onEscape={handleEscape}>
      <div className="plot-point-toolbar">
        <TextField
          type="text"
          placeholder="Filter"
          aria-label="Filter quests"
          value={filter}
          disabled={!!editing}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Button disabled={!!editing} onClick={() => setEditing({ quest: blankQuest(), isNew: true })}>Add quest</Button>
      </div>
      <div className="cards-grid">
        {editing?.isNew && (
          <EditQuestCard key={editing.quest.id} quest={editing.quest} onSave={handleSave} onCancel={() => setEditing(null)} />
        )}
        {visible.length === 0 && !editing && <EmptyState>No quests. Add one.</EmptyState>}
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
    </ModalShell>
  );
}

function QuestCard ({ quest, disabled, onEdit, onDelete }) {
  const isSampleQuest = quest.sample || false
  return (
    <Card
      kind="quest"
      className="quest-card"
      label={`Quest: ${quest.name}`}
      badges={<>
        <Badge className={`quest-${quest.state.toLowerCase()}`}>{quest.state}</Badge>
        {quest.sample && <Badge>Sample</Badge>}
        {quest.source === "ai" && <Badge tone="ai">AI</Badge>}
      </>}
    >
      <span className="quest-name">{quest.name}</span>
      <span className="card-description">{quest.description}</span>
      {quest.objectives.map((objective) => (
        <div key={objective.id}>
          <span>[{objective.state}] {objective.text}</span>
        </div>
      ))}
      <div className="plot-point-actions">
        {!isSampleQuest && <Button disabled={disabled} onClick={onEdit} aria-label={`Edit ${quest.name}`}>Edit</Button>}
        {!isSampleQuest && <Button variant="danger" disabled={disabled} onClick={onDelete} aria-label={`Delete ${quest.name}`}>Delete</Button>}
      </div>
    </Card>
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
    <div className="ui-card ui-card--generic quest-card quest-edit">
      <label>
        State
        <Select aria-label="Quest state" value={state} onChange={(e) => setState(e.target.value)}>
          {Object.values(QuestStateEnum).map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </label>
      <TextField
        type="text"
        aria-label="Quest name"
        maxLength={L.nameMax}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <TextArea
        aria-label="Quest description"
        maxLength={L.textMax}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="quest-objectives-list">
        {objectives.map((objective, index) => (
          <div key={objective.id} className="quest-objective">
            <Select aria-label={`Objective ${index + 1} state`} value={objective.state} onChange={(e) => setObjective(objective.id, { state: e.target.value })}>
              {Object.values(ObjectiveStateEnum).map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <TextField
              className="quest-objective name-input"
              type="text"
              aria-label={`Objective ${index + 1} text`}
              maxLength={L.objectiveTextMax}
              value={objective.text}
              onChange={(e) => setObjective(objective.id, { text: e.target.value })}
            />
            <Button aria-label={`Remove objective ${index + 1}`} onClick={() => setObjectives(objectives.filter((o) => o.id !== objective.id))}>Remove</Button>
          </div>
        ))}
        <Button
          disabled={objectives.length >= L.objectivesMax}
          onClick={() => setObjectives([...objectives, { id: newObjectiveId(), text: "", state: ObjectiveStateEnum.PENDING }])}
        >
          Add objective
        </Button>
      </div>
      <div className="plot-point-actions">
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" disabled={!valid} onClick={() => onSave({ ...quest, name: name.trim(), state, description, objectives: objectives.map((o) => ({ ...o, text: o.text.trim() })) })}>Save</Button>
      </div>
    </div>
  )
}
