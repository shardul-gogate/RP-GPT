import { SceneHeader } from "./SceneHeader";

export default { title: "UI/SceneHeader", parameters: { layout: "padded" } };
export const Filled = { render: () => <SceneHeader location="The Gilded Boar" time="Evening · Third day" quest="Find the brother" /> };
export const NoQuest = { render: () => <SceneHeader location="Old Mill" time="Dusk" /> };
export const NoLocationYet = { render: () => <SceneHeader state="empty" /> };
export const Loading = { render: () => <SceneHeader state="loading" /> };
