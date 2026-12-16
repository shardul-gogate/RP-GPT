import { useEffect, useRef, useState } from "react";
import EditCanvasMessage from "./EditCanvasMessage";

export default function Canvas({ turns, onEditTurn }) {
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
    <div className="canvas">
      {
        turns.map((turn) => (
          editingId === turn.id ? (
            <EditCanvasMessage
              key={turn.id}
              value={editValue}
              onConfirmEdit={handleConfirmEdit}
              onDiscard={handleDiscardEdit}
              onChange={setEditValue}
            />
          ) : (
            <span
              className="canvas-message"
              key={turn.id}
              data-turn-id={turn.id}
              data-role={turn.role}
              onClick={() => handleStartEdit(turn.id, turn.text)}
            >
              {turn.text}{' '}
            </span>
          )
        ))
      }
      <div ref={refMessagesEnd} />
    </div>
  );
}
