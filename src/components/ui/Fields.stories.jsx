import { TextField, TextArea, Select, Checkbox } from "./Fields";

export default { title: "UI/Fields", parameters: { layout: "padded" }, decorators: [(Story) => <div style={{ maxWidth: 420, display: "flex", flexDirection: "column", gap: 16 }}><Story /></div>] };
const noop = () => {};

export const Default = { render: () => <><TextField label="Name" value="" placeholder="A name" onChange={noop} /><TextArea label="Description" value="" onChange={noop} /><Select label="State" value="Active" onChange={noop}><option>Active</option><option>Completed</option></Select><Checkbox label="Locked (the AI may not change it)" checked={false} onChange={noop} /></> };
export const Filled = { render: () => <><TextField label="Name" value="Mira Vale" onChange={noop} /><TextArea label="Description" value="A ranger of the north road." onChange={noop} /><Checkbox label="Pinned" checked onChange={noop} /></> };
export const WithHint = { render: () => <TextField label="Context budget (words)" hint="Blank means the default." value="" onChange={noop} /> };
export const Invalid = { render: () => <TextField label="Context budget (words)" error="Enter a whole number from 200 up." value="12x" onChange={noop} /> };
export const Focused = { render: () => <TextField label="Name" value="Mira" autoFocus onChange={noop} /> };
export const Disabled = { render: () => <><TextField label="Name" value="Locked" disabled onChange={noop} /><Select label="State" disabled value="Active" onChange={noop}><option>Active</option></Select><Checkbox label="Pinned (3 of 3 pinned)" disabled checked={false} onChange={noop} /></> };
