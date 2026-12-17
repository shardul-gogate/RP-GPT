import { useRef } from "react"
import { IconButtonEnum } from "../utils/enums"
import { IconButton } from "./IconButton"
import { useModalFocus } from "../hooks/useModalFocus"

// Read-only view of the prompt the next send would build (V2_PLAN §4, V2_UI §7). `context` is the result of buildContext; this
// component calls nothing and sends nothing. Plain markup; styling comes in V2-S11.
export default function PromptPreviewModal ({ closeModal, context, streaming = false, pendingSummary = null }) {
  const dialogRef = useRef(null)
  useModalFocus(dialogRef)
  const { budget } = context
  return (
    <div className="modal-overlay" onKeyDown={(e) => { if (e.key === 'Escape') closeModal() }}>
      <div className="large-modal" role="dialog" aria-modal="true" aria-label="Prompt preview" ref={dialogRef} tabIndex={-1}>
        <div className="close-large-modal">
          <span>Prompt Preview</span>
          <IconButton icon={IconButtonEnum.CLOSE} onClick={closeModal}/>
        </div>
        {context.empty ? (
          <p>Type a message to see the prompt.</p>
        ) : (
          <div className="prompt-preview">
            {streaming && <p>This prompt includes the reply being written.</p>}
            {pendingSummary && (
              <p role="status">
                {pendingSummary.kind === "draft" ? `Turns ${pendingSummary.from} to ${pendingSummary.to}` : `Chapters ${pendingSummary.from} to ${pendingSummary.to}`} are waiting for a summary to be accepted. They stay in the prompt until then.
              </p>
            )}
            {budget.estimatedTokens > budget.numCtx && (
              <p role="status">Warning: about {budget.estimatedTokens} tokens is more than num_ctx ({budget.numCtx}). The model may lose the start of the prompt.</p>
            )}
            {context.refused && <p role="alert" className="prompt-preview-refused">{context.refused}</p>}
            {context.sections.map((s) => (
              <section key={s.key} aria-label={s.label}>
                <h3>{s.label} ({s.words} words, {s.policy})</h3>
                {s.included.length === 0 && s.cut.length === 0 && <p>Empty.</p>}
                {s.included.length > 0 && (
                  <ul aria-label={`${s.label} included`}>
                    {s.included.map((i, n) => <li key={n}>{i.label}: {i.reason}</li>)}
                  </ul>
                )}
                {s.cut.length > 0 && (
                  <ul aria-label={`${s.label} cut`}>
                    {s.cut.map((i, n) => <li key={n}>Cut: {i.label}: {i.reason}</li>)}
                  </ul>
                )}
                {s.text && <pre>{s.text}</pre>}
              </section>
            ))}
            <p>
              {budget.totalWords} of {budget.budgetWords} words{budget.budgetIsDefault ? " (default from num_ctx)" : ""}.
              About {budget.estimatedTokens} of {budget.numCtx} tokens (num_ctx).
              Never-cut parts: {budget.neverCutWords} words. Cut order: {budget.cutOrder.join(", ")}, then the oldest recent turns.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
