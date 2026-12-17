import ModalShell from "./ModalShell"

// Read-only view of the prompt the next send would build (V2_PLAN §4, V2_UI §7). `context` is the result of buildContext; this
// component calls nothing and sends nothing. Plain markup; styling comes in V2-S11.
export default function PromptPreviewModal ({ closeModal, context, streaming = false, pendingSummary = null }) {
  const { budget } = context
  return (
    <ModalShell label="Prompt preview" title="Prompt Preview" onClose={closeModal}>
      {context.empty ? (
        <p className="state-note">Type a message to see the prompt.</p>
      ) : (
        <div className="prompt-preview">
          {streaming && <p className="notice">This prompt includes the reply being written.</p>}
          {pendingSummary && (
            <p role="status" className="notice">
              {pendingSummary.kind === "draft" ? `Turns ${pendingSummary.from} to ${pendingSummary.to}` : `Chapters ${pendingSummary.from} to ${pendingSummary.to}`} are waiting for a summary to be accepted. They stay in the prompt until then.
            </p>
          )}
          {budget.estimatedTokens > budget.numCtx && (
            <p role="status" className="notice notice-warning">Warning: about {budget.estimatedTokens} tokens is more than num_ctx ({budget.numCtx}). The model may lose the start of the prompt.</p>
          )}
          {context.refused && <p role="alert" className="notice notice-error prompt-preview-refused">{context.refused}</p>}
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
    </ModalShell>
  )
}
