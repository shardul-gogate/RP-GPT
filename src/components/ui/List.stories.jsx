import { List, ListRow } from "./List";
import { Button } from "./Button";
import { Badge } from "./Chip";

export default { title: "UI/List", parameters: { layout: "padded" }, decorators: [(Story) => <div style={{ maxWidth: 520 }}><Story /></div>] };
const actions = <><Button>Rename</Button><Button variant="danger">Delete</Button></>;

export const Rows = { render: () => <List label="Saved games"><ListRow actions={actions}>Tavern night</ListRow><ListRow actions={actions}>Before the mill</ListRow></List> };
export const SelectedAndArchived = { render: () => <List label="Plot points"><ListRow state="selected">Mira Vale <Badge>Pinned</Badge></ListRow><ListRow>Bram</ListRow><ListRow state="archived">Burnt Chapel <Badge tone="declined">Archived</Badge></ListRow></List> };
