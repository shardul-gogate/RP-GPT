import { faGear, faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { Button, IconButton } from "./Button";

export default { title: "UI/Button", parameters: { layout: "padded" } };
const row = { display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12 };
const noop = () => {};

export const Variants = { render: () => (
  <div>
    <div style={row}><Button variant="primary">Primary</Button><Button>Secondary</Button><Button variant="quiet">Quiet</Button><Button variant="danger">Danger</Button></div>
  </div>
) };
export const Disabled = { render: () => (
  <div style={row}><Button variant="primary" disabled>Primary</Button><Button disabled>Secondary</Button><Button variant="quiet" disabled>Quiet</Button><Button variant="danger" disabled>Danger</Button></div>
) };
export const Busy = { render: () => (
  <div style={row}><Button variant="primary" busy disabled>Accept</Button><Button busy>Working</Button></div>
) };
export const Focused = { render: () => <div style={row}><Button autoFocus>Focused (3 px ring)</Button></div> };
export const Icons = { render: () => (
  <div style={row}><IconButton icon={faGear} label="Settings" onClick={noop} /><IconButton icon={faPaperPlane} label="Send" variant="primary" onClick={noop} /><IconButton icon={faGear} label="Settings off" disabled /></div>
) };
