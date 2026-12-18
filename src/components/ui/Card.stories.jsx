import { Card } from "./Card";
import { Badge } from "./Chip";

export default { title: "UI/Card", parameters: { layout: "padded" }, decorators: [(Story) => <div style={{ maxWidth: 380, display: "flex", flexDirection: "column", gap: 12 }}><Story /></div>] };

export const Character = { render: () => <Card kind="character" badges={<><Badge>Character</Badge><Badge>Pinned</Badge></>} label="Character: Mira Vale"><span>Mira Vale</span><span>Skills: tracking, archery</span></Card> };
export const Location = { render: () => <Card kind="location" badges={<Badge>Location</Badge>} label="Location: The Gilded Boar"><span>The Gilded Boar</span></Card> };
export const Quest = { render: () => <Card kind="quest" badges={<Badge>Active</Badge>} label="Quest: Find the brother"><span>Find the brother</span><span>[done] Search the mill</span></Card> };
export const StoryByte = { render: () => <Card kind="byte" badges={<Badge>Story Byte</Badge>} label="Story Byte"><span>Mira's brother was last seen at the Old Mill.</span></Card> };
export const Generic = { render: () => <Card><span>A plain card with any content.</span></Card> };
export const Selected = { render: () => <Card kind="quest" state="selected" badges={<Badge>Active</Badge>}><span>Selected quest</span></Card> };
export const Archived = { render: () => <Card kind="location" state="archived" badges={<><Badge>Location</Badge><Badge tone="declined">Archived</Badge></>}><span>Burnt Chapel</span></Card> };
export const PendingAndOutOfDate = { render: () => <><Card kind="character" state="pending" badges={<Badge tone="ai">AI</Badge>}><span>New: Edda the merchant</span></Card><Card kind="character" state="stale" badges={<Badge tone="stale">out of date</Badge>}><span>Tomas: add alias</span></Card></> };
export const Opens = { render: () => <Card kind="quest" label="Quest: Find the brother" onOpen={() => {}}><span>The whole card is one tab stop</span></Card> };
