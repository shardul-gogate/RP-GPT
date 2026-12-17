import ChangesModal from "./ChangesModal";
import { changeEntries, manyEntries, turnIds, noop } from "../stories/fixtures";

export default { title: "Screens/Change log" };
const log = (props) => ({ render: () => <ChangesModal closeModal={noop} refetch={noop} undo={noop} turnIds={turnIds} status="ready" entries={changeEntries} {...props} /> });
export const Rows = log({});
export const Empty = log({ entries: [] });
export const Loading = log({ status: "loading", entries: [] });
export const ErrorState = log({ status: "error", entries: [] });
export const OverTheCap = log({ entries: manyEntries });
