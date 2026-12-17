import ConfirmDialog from "./ConfirmDialog";
import ModalShell from "./ModalShell";
import { noop } from "../stories/fixtures";

export default { title: "Shared/Dialogs" };
export const Confirm = { render: () => <ConfirmDialog message="Delete 'Mira at the inn'? This cannot be undone." confirmLabel="Confirm delete" onConfirm={noop} onCancel={noop} /> };
export const Busy = { render: () => <ConfirmDialog message="Delete 'Mira at the inn'? This cannot be undone." confirmLabel="Confirm delete" busy onConfirm={noop} onCancel={noop} /> };
export const LargeModalShellOpen = { render: () => <ModalShell label="Example" title="Example modal" onClose={noop}><p>Focus moves to the first control when the modal opens, Tab stays inside, Escape closes it.</p><input type="text" aria-label="First field" /><button>Action</button></ModalShell> };
