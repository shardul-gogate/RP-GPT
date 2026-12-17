import ReviewModal from "./ReviewModal";
import { turns, proposalCtx, pTime, pEnter, pQuest, pCreate, pMove, stale, declined, noop } from "../stories/fixtures";

export default { title: "Screens/Review inbox" };

const inbox = (props) => ({ render: () => <ReviewModal closeModal={noop} refetch={noop} busy={false} turns={turns} ctx={proposalCtx} onAccept={noop} onDecline={noop} onAcceptAll={noop} status="ready" proposals={[]} {...props} /> });
const older = (p, id) => ({ ...p, id, turnId: "t_00000001" });
export const Pending = inbox({ proposals: [pTime, pEnter, older(pQuest, "pr_ques0002")] });
export const Stale = inbox({ proposals: [stale(pTime), pEnter] });
export const LinkedGroup = inbox({ proposals: [pCreate, pMove, pTime] });
export const Accepting = inbox({ proposals: [pTime, pEnter], busy: true });
export const WithDeclined = inbox({ proposals: [declined(pTime), pEnter] });
export const Empty = inbox({});
export const Running = inbox({ status: "loading" });
export const Failed = inbox({ status: "error" });
