import SummaryModal from "./SummaryModal";
import SummaryBanner from "./SummaryBanner";
import { chapters, turns, summaryPending, summaryStale, summaryMerge, noop } from "../stories/fixtures";

export default { title: "Screens/Summary" };
const editor = (props) => ({ render: () => <SummaryModal chapters={chapters} turns={turns} pending={null} run={null} onSummarizeNow={noop} onMerge={noop} onAccept={noop} onDecline={noop} onEditChapter={noop} onStop={noop} closeModal={noop} {...props} /> });
export const NoChapters = editor({ chapters: [] });
export const Chapters = editor({});
export const Generating = editor({ run: { status: "running", kind: "draft" } });
export const DraftToReview = editor({ pending: summaryPending });
export const MergeToReview = editor({ pending: summaryMerge });
export const OutOfDate = editor({ pending: summaryStale });
export const Failed = editor({ run: { status: "failed", message: "Ollama did not answer" } });
const banner = (props) => ({ render: () => <div style={{ padding: 16 }}><SummaryBanner onOpen={noop} onRetry={noop} {...props} /></div>, parameters: { layout: "padded" } });
export const BannerPending = banner({ pending: summaryPending, run: null });
export const BannerRunning = banner({ pending: null, run: { status: "running" } });
export const BannerFailed = banner({ pending: null, run: { status: "failed", message: "Ollama did not answer" } });
export const BannerWaiting = banner({ pending: null, run: { status: "waiting" } });
