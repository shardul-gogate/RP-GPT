import { IconButtonEnum } from "../utils/enums";
import { IconButton } from "./IconButton";

export default function SummaryModal({ summary, editedChapters = [], latestSummary, saveSummary, generateNewSummary, closeModal}) {
  return (
    <div className="modal-overlay">
      <div className="large-modal">
        <div className="close-large-modal">
          <span>Summarize</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal} />
        </div>
        <textarea
          className='settings-system-instructions'
          disabled={true}
          rows={10}
          value={summary}
          onChange={() => {}}
          placeholder='Current Summary'
        />
        {editedChapters.length > 0 && (
          <p role="status" className="summary-edited">
            Edited after summary: {editedChapters.map((n) => `Chapter ${n}`).join(", ")}. A turn it covers was edited after the chapter was written.
          </p>
        )}
        <div className='summary-label'>
          <button className='settings-save-button' onClick={generateNewSummary}>Generate</button>
        </div>
        <textarea
          className='settings-system-instructions'
          rows={10}
          disabled={true}
          value={latestSummary}
          onChange={() => {}}
          placeholder='Current Chapter Summary'
        />
        <button className='settings-save-button' onClick={saveSummary}>Save</button>
      </div>
    </div>
  );
}