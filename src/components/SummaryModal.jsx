import { useRef, useState } from "react";
import { IconButtonEnum } from "../utils/enums";
import { IconButton } from "./IconButton";
import { useModalFocus } from "../hooks/useModalFocus";
import { chapterEditedAfterSummary } from "../utils/turns";
import { SummaryLimits } from "../utils/constants";

// The summary editor (V2_PLAN §6, V2_UI §8 (forms and editors)). Plain markup; V2-S11 styles it.
//   - the pending draft or merge, with an editable text, Accept and Decline (nothing is saved before Accept);
//   - "Summarize now" and "Merge older chapters";
//   - the chapters, each editable (a saved edit goes through the change log and can be undone) with the "edited after summary" mark.
// pending: from pendingSummary() or null. run: the draft hook's state. busy: an Accept or Decline is running.
const SourceLabels = { ai: "AI", user: "You", merge: "Merged" };

const turnRange = (turns, c) => {
  const from = turns.findIndex((t) => t.id === c.fromTurnId) + 1;
  const to = turns.findIndex((t) => t.id === c.toTurnId) + 1;
  return from > 0 && to > 0 ? `turns ${from} to ${to}` : "turns not in the story";
};

function ChapterEditor ({ chapter, number, turns, onSave }) {
  const [text, setText] = useState(chapter.text);
  const [saving, setSaving] = useState(false);
  const changed = text.trim() !== chapter.text && text.trim() !== "";
  const editedAfter = chapterEditedAfterSummary(turns, chapter);
  const save = async () => {
    setSaving(true);
    try { await onSave(chapter, text.trim()); } finally { setSaving(false); }
  };
  return (
    <li className="summary-chapter">
      <strong>Chapter {number}</strong>{" "}
      <span>{turnRange(turns, chapter)}</span>{" "}
      <span className="plot-point-badge">{SourceLabels[chapter.source]}</span>
      {chapter.edited && <span className="plot-point-badge">edited</span>}
      {editedAfter && <span className="plot-point-badge" role="status">Edited after summary: a turn it covers was edited after the chapter was written.</span>}
      <textarea
        className="settings-system-instructions"
        rows={4}
        aria-label={`Chapter ${number} text`}
        maxLength={SummaryLimits.textMax}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button className="settings-save-button" disabled={!changed || saving} onClick={save}>Save chapter {number}</button>
    </li>
  );
}

function PendingEditor ({ pending, busy, onAccept, onDecline }) {
  // The draft is the model's proposal; the owner's edits are only sent with Accept.
  const [text, setText] = useState(pending.text);
  const stale = pending.status === "stale";
  const label = pending.kind === "draft" ? `Draft: turns ${pending.from} to ${pending.to}` : `Merge: chapters ${pending.from} to ${pending.to} become one chapter`;
  return (
    <section aria-label="Pending summary">
      <h3>{label}</h3>
      {stale ? (
        <p role="status">Out of date: the story or the chapters changed since this was written. Decline it, then ask again.</p>
      ) : (
        <textarea
          className="settings-system-instructions"
          rows={8}
          aria-label="Draft text"
          maxLength={SummaryLimits.textMax}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      )}
      <div className="summary-label">
        {!stale && <button className="settings-save-button" disabled={busy || text.trim() === ""} onClick={() => onAccept(text.trim() === pending.text ? undefined : text.trim())}>Accept</button>}
        <button className="settings-save-button" disabled={busy} onClick={onDecline}>Decline</button>
      </div>
    </section>
  );
}

export default function SummaryModal ({ chapters, turns, pending, run, busy = false, replying = false, onSummarizeNow, onMerge, onAccept, onDecline, onEditChapter, onStop, closeModal }) {
  const dialogRef = useRef(null);
  useModalFocus(dialogRef);
  const running = run?.status === "running";
  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === "Escape") closeModal(); }}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label="Summary" ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <span>Summary</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal} />
        </div>
        {running && (
          <p role="status">
            Writing a summary…
            <button onClick={onStop}>Stop</button>
          </p>
        )}
        {run?.status === "failed" && <p role="alert">The summary failed: {run.message}</p>}
        {run?.status === "waiting" && <p role="status">Waiting for the world update to finish.</p>}
        {pending && <PendingEditor key={pending.members[0].id} pending={pending} busy={busy} onAccept={onAccept} onDecline={onDecline} />}
        <div className="summary-label">
          <button className="settings-save-button" disabled={running || replying || !!pending} onClick={onSummarizeNow}>Summarize now</button>
          <button className="settings-save-button" disabled={running || replying || !!pending} onClick={onMerge}>Merge older chapters</button>
        </div>
        {chapters.length === 0 ? <p>No chapters yet.</p> : (
          <ul aria-label="Chapters">
            {chapters.map((c, i) => <ChapterEditor key={`${c.id}:${c.rev}`} chapter={c} number={i + 1} turns={turns} onSave={onEditChapter} />)}
          </ul>
        )}
      </div>
    </div>
  );
}
