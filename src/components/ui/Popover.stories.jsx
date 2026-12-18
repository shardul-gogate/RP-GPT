import { Popover } from "./Popover";
import { Button } from "./Button";

export default { title: "UI/Popover", parameters: { layout: "padded" }, decorators: [(Story) => <div style={{ paddingTop: 220 }}><Story /></div>] };
const trigger = (p) => <Button {...p}>Quick review</Button>;

export const Closed = { render: () => <Popover label="Quick review" trigger={trigger}>Panel</Popover> };
export const Open = { render: () => <Popover label="Quick review" defaultOpen trigger={trigger}><span>Time: Evening → Night</span><Button variant="primary">Accept</Button></Popover> };
export const Empty = { render: () => <Popover label="Quick review" defaultOpen empty="Nothing to review." trigger={trigger}>x</Popover> };
