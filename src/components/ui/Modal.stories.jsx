import { Modal, Dialog, ConfirmDialog } from "./Modal";
import { Button } from "./Button";
import { TextField } from "./Fields";

export default { title: "UI/Modal" };
const noop = () => {};
export const Large = { render: () => <Modal label="Example" title="Example window" onClose={noop}><p>A large window: full screen on the phone. Focus moves in, Tab stays inside, Escape closes it.</p><TextField label="A field" value="" onChange={noop} /></Modal> };
export const Small = { render: () => <Dialog title="Save Game" onEscape={noop}><TextField aria-label="Game name" placeholder="Enter the game name" value="" onChange={noop} /><div className="small-modal-buttons"><Button variant="primary">Save</Button><Button>Close</Button></div></Dialog> };
export const Confirm = { render: () => <ConfirmDialog message="Delete 'Tavern night'? This cannot be undone." confirmLabel="Confirm delete" onConfirm={noop} onCancel={noop} /> };
export const ConfirmBusy = { render: () => <ConfirmDialog message="Delete 'Tavern night'? This cannot be undone." confirmLabel="Confirm delete" busy onConfirm={noop} onCancel={noop} /> };
