import { ReviewRow } from "./ReviewRow";
import { Button } from "./Button";
import { Badge } from "./Chip";

export default { title: "UI/ReviewRow", parameters: { layout: "padded" }, decorators: [(Story) => <ul style={{ listStyle: "none", padding: 0, margin: 0, maxWidth: 560 }}><Story /></ul>] };
const accept = <><Button variant="primary">Accept</Button><Button>Decline</Button></>;

export const Pending = { render: () => <ReviewRow state="pending" labels={<Badge tone="ai">AI</Badge>} actions={accept}><strong>Time: Evening → Night</strong></ReviewRow> };
export const LinkedGroup = { render: () => <ReviewRow state="group" labels={<Badge tone="warning">These go together</Badge>} actions={<><Button variant="primary">Accept</Button><Button>Decline</Button></>}><strong>New location: Docks</strong><strong>Move party to Docks</strong></ReviewRow> };
export const OutOfDate = { render: () => <ReviewRow state="stale" labels={<Badge tone="stale">out of date</Badge>} actions={<Button>Decline</Button>}><strong>Quest: Find the ledger, objective done</strong></ReviewRow> };
export const Declined = { render: () => <ReviewRow state="declined">declined: Location Docks: rename</ReviewRow> };
export const AppliedByAI = { render: () => <ReviewRow state="applied" labels={<><Badge tone="ai">AI</Badge><Badge>Game state</Badge></>} actions={<Button>Undo</Button>}>Time: Evening → Night</ReviewRow> };
export const Undone = { render: () => <ReviewRow state="undone" labels={<Badge tone="declined">undone</Badge>}><span style={{ textDecoration: "line-through" }}>Time: Evening → Night</span></ReviewRow> };
