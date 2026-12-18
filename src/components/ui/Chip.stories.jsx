import { Chip, Badge } from "./Chip";

export default { title: "UI/Chip and Badge", parameters: { layout: "padded" } };
const row = { display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 12, alignItems: "center" };
const noop = () => {};

export const States = { render: () => <div style={row}><Chip>neutral</Chip><Chip tone="pending">3 pending changes</Chip><Chip tone="accepted">accepted</Chip><Chip tone="declined">declined</Chip><Chip tone="stale">out of date</Chip><Chip tone="error">world update failed</Chip><Chip tone="warning">Summary due</Chip></div> };
export const Filters = { render: () => <div style={row}><Chip onClick={noop} pressed>AI</Chip><Chip onClick={noop} pressed={false}>User</Chip><Chip onClick={noop}>Harbor Inn · Evening</Chip></div> };
export const Removable = { render: () => <div style={row}><Chip onRemove={noop} removeLabel="Remove Aliases: Mira">Mira</Chip><Chip onRemove={noop} removeLabel="Remove Aliases: the ranger">the ranger</Chip></div> };
export const Badges = { render: () => <div style={row}><Badge tone="ai">AI</Badge><Badge>Locked</Badge><Badge>Sample</Badge><Badge>group</Badge><Badge tone="stale">out of date</Badge><Badge tone="declined">declined</Badge><Badge tone="warning">turn removed</Badge></div> };
