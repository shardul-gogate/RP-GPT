import ChangeLogRow from "./ChangeLogRow";
import { logRows } from "../utils/changes";
import { changeEntries, noop } from "../stories/fixtures";

export default { title: "Shared/ChangeLogRow", parameters: { layout: "padded" }, decorators: [(Story) => <ul style={{ listStyle: "none", padding: 0, margin: 0, maxWidth: 640 }}><Story /></ul>] };
const rows = logRows(changeEntries);
const find = (id) => rows.find((r) => r.entries.some((e) => e.id === id));
const row = (id, props = {}) => ({ render: () => <ChangeLogRow row={find(id)} onUndo={noop} {...props} /> });
export const AppliedByUser = row("c_bbbbbbbb");
export const AppliedByAI = row("c_cccccccc");
export const Undone = row("c_ffffffff");
export const UndoNewerFirst = row("c_aaaaaaaa", { newer: true });
export const GroupWithOneUndo = row("c_dddddddd");
export const TurnRemoved = row("c_cccccccc", { turnRemoved: true });
export const ChapterEndErased = row("c_bbbbbbbb", { endErased: true });
