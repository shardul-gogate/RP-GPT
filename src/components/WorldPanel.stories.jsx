import { WorldPanel, LocationChip } from "./WorldPanel";
import { gameState, emptyGameState, plotPoints, quests, noop } from "../stories/fixtures";

export default { title: "Screens/World panel", decorators: [(Story) => <div style={{ padding: 16, width: 300 }}><Story /></div>], parameters: { layout: "padded" } };

const panel = (props) => ({ render: () => <WorldPanel plotPoints={plotPoints} quests={quests} gameState={gameState} onEdit={noop} onRetry={noop} {...props} /> });
export const Filled = panel({});
export const Empty = panel({ gameState: emptyGameState, plotPoints: [], quests: [] });
export const Loading = panel({ status: "loading" });
export const ErrorState = panel({ status: "error" });
export const RefreshFailed = panel({ refreshFailed: true });
export const Chip = { render: () => <LocationChip gameState={gameState} plotPoints={plotPoints} onClick={noop} /> };
export const ChipEmpty = { render: () => <LocationChip gameState={emptyGameState} plotPoints={plotPoints} onClick={noop} /> };
