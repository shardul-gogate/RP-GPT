import { PendingChip, WorldUpdateChip } from "./WorldChips";
import { noop } from "../stories/fixtures";

export default { title: "Shared/Chips", parameters: { layout: "padded" } };

export const PendingZeroHidden = { render: () => <div>(nothing below: 0 pending changes hides the chip)<PendingChip count={0} onClick={noop} /></div> };
export const PendingOne = { render: () => <PendingChip count={1} onClick={noop} /> };
export const PendingMany = { render: () => <PendingChip count={5} onClick={noop} /> };
const state = (run, mode = "manual") => ({ render: () => <WorldUpdateChip mode={mode} run={run} turnId="t_1" onRun={noop} onStop={noop} /> });
export const UpdateWorld = state(null);
export const Skipped = state({ turnId: "t_1", status: "skipped" });
export const Updating = state({ turnId: "t_1", status: "running" });
export const Failed = state({ turnId: "t_1", status: "failed", message: "Ollama did not answer" });
export const Done = state({ turnId: "t_1", status: "done", count: 2 });
