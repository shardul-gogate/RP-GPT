import { useLayoutEffect, useRef } from "react";
import ChangesModal from "./ChangesModal";
import { changeEntries, manyEntries, turnIds, noop } from "../stories/fixtures";

export default { title: "Screens/Change log" };
const log = (props) => ({ render: () => <ChangesModal closeModal={noop} refetch={noop} undo={noop} turnIds={turnIds} status="ready" entries={changeEntries} {...props} /> });
export const Rows = log({});
export const Empty = log({ entries: [] });
export const Loading = log({ status: "loading", entries: [] });
export const ErrorState = log({ status: "error", entries: [] });
// Scrolls the modal body to its end, so the cap note below the list is in the screenshot.
function ScrolledToEnd({ children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const body = ref.current.querySelector(".modal-body");
    body.scrollTop = body.scrollHeight;
  }, []);
  return <div ref={ref}>{children}</div>;
}
export const OverTheCap = { render: () => <ScrolledToEnd>{log({ entries: manyEntries }).render()}</ScrolledToEnd> };
