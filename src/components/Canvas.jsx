import { Fragment, useEffect, useRef, useState } from "react";
import EditCanvasMessage from "./EditCanvasMessage";

// renderAfter(turn): extra content under a turn (the proposals and the world update chip of a reply).
// shortcut: only the last KEYBOARD_TURNS turns are tab stops (a long story would have hundreds); older turns still edit on a click.
const KEYBOARD_TURNS = 4;

export default function Canvas({ turns, onEditTurn, renderAfter }) {
  // The turn being edited is found by its id, so an erase or a new turn cannot move the editor onto another turn.
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState("");

  const handleStartEdit = (id, text) => {
    setEditingId(id);
    setEditValue(text);
  };

  const handleConfirmEdit = (newValue) => {
    onEditTurn(editingId, newValue);
    setEditingId(null);
    setEditValue("");
  };

  const handleDiscardEdit = () => {
    setEditingId(null);
    setEditValue("");
  };

  const refMessagesEnd = useRef(null)

  useEffect(() => {
    refMessagesEnd.current?.scrollIntoView({ behavior: "smooth" })
  }, [turns])

  return (
    <div className="canvas" role="region" aria-label="Story">
      {turns.length === 0 && <p className="canvas-empty">Describe your first action below.</p>}
      {
        turns.map((turn, index) => (
          editingId === turn.id ? (
            <EditCanvasMessage
              key={turn.id}
              value={editValue}
              onConfirmEdit={handleConfirmEdit}
              onDiscard={handleDiscardEdit}
              onChange={setEditValue}
            />
          ) : (
            <Fragment key={turn.id}>
              <span
                className="canvas-message"
                data-turn-id={turn.id}
                data-role={turn.role}
                {...(index >= turns.length - KEYBOARD_TURNS ? { role: "button", tabIndex: 0 } : {})}
                title="Edit this turn"
                onClick={() => handleStartEdit(turn.id, turn.text)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleStartEdit(turn.id, turn.text); } }}
              >
                {turn.text}{' '}
              </span>
              {renderAfter?.(turn)}
            </Fragment>
          )
        ))
      }
      <div ref={refMessagesEnd} />
    </div>
  );
}
