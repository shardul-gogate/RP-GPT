import { Button } from "./ui/Button"
// The strip above the input that says what the summary is doing (V2_UI §2 (layout)): a draft or merge waiting for the owner, one being written, or one that failed.
// Plain markup; V2-S11 styles it. It announces itself politely (role="status").
// pending: from pendingSummary() or null. run: the draft hook's state or null.
export default function SummaryBanner ({ pending, run, onOpen, onRetry }) {
  if (run?.status === "running") return <div className="summary-banner" role="status">Writing a summary…</div>
  if (run?.status === "failed") {
    return (
      <div className="summary-banner summary-banner-failed" role="status">
        Summary failed: {run.message}
        <Button onClick={onRetry}>Retry</Button>
      </div>
    )
  }
  if (run?.status === "waiting") return <div className="summary-banner" role="status">A summary is waiting for the world update to finish.</div>
  if (!pending) return null
  const draft = pending.kind === "draft"
  const what = draft ? `turns ${pending.from} to ${pending.to}` : `chapters ${pending.from} to ${pending.to}`
  return (
    <div className="summary-banner" role="status">
      {pending.status === "stale"
        ? `The summary of ${what} is out of date. Decline it.`
        : draft ? `Turns ${pending.from} to ${pending.to} are pending a summary. A draft is ready to review.` : `Chapters ${pending.from} to ${pending.to} can be merged. A merge is ready to review.`}
      <Button onClick={onOpen}>Review</Button>
    </div>
  )
}
