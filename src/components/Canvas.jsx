import { Fragment, useEffect, useRef, useState } from "react";
import EditCanvasMessage from "./EditCanvasMessage";

// renderAfter(turn): extra content under a turn (the proposals and the world update chip of a reply).
// Roving tabindex: the story is ONE tab stop (a long story would have hundreds of turns). The arrow keys, Home and End
// move between the turns, Enter or Space edits the focused one. Every turn also edits on a click.
const MOVE = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 };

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
  const refCanvas = useRef(null)
  // The turn that holds the tab stop; the last turn until the user moves.
  const [activeId, setActiveId] = useState(null)
  // The first reply of the story opens with a drop cap (CSS on this class).
  const firstReplyId = turns.find((t) => t.role === "assistant")?.id
  const tabStopId = turns.some((t) => t.id === activeId) ? activeId : turns[turns.length - 1]?.id

  const handleKeyDown = (e, turn) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleStartEdit(turn.id, turn.text); return; }
    const nodes = [...refCanvas.current.querySelectorAll("[data-turn-id]")];
    const at = nodes.indexOf(e.currentTarget);
    const to = e.key === "Home" ? 0 : e.key === "End" ? nodes.length - 1 : at + (MOVE[e.key] ?? 0);
    if (to === at || !nodes[to] || !(e.key in MOVE || e.key === "Home" || e.key === "End")) return;
    e.preventDefault();
    setActiveId(nodes[to].dataset.turnId);
    nodes[to].focus();
  };

  useEffect(() => {
    refMessagesEnd.current?.scrollIntoView({ behavior: "smooth" })
  }, [turns])

  return (
    <div className="canvas" role="region" aria-label="Story" ref={refCanvas}>
      {turns.length === 0 && <p className="canvas-empty">Describe your first action below.</p>}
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
            <Fragment key={turn.id}>
              <span
                className={turn.id === firstReplyId ? "canvas-message canvas-message--first-reply" : "canvas-message"}
                data-turn-id={turn.id}
                data-role={turn.role}
                role="button"
                tabIndex={turn.id === tabStopId ? 0 : -1}
                title="Edit this turn"
                onClick={() => handleStartEdit(turn.id, turn.text)}
                onFocus={() => setActiveId(turn.id)}
                onKeyDown={(e) => handleKeyDown(e, turn)}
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
