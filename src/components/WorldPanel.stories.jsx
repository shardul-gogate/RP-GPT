import { WorldPanel, LocationChip } from "./WorldPanel";
import { gameState, emptyGameState, plotPoints, quests, noop } from "../stories/fixtures";

export default { title: "Screens/World panel", decorators: [(Story) => <div style={{ padding: 16, width: 300 }}><Story /></div>], parameters: { layout: "padded" } };

// The panel (desktop) and the chip row under it, as on the page. At phone width the panel shows only its one-line note, so the chip and the note are what the phone shot proves.
const panel = (props) => ({
  render: () => (
    <>
      <WorldPanel plotPoints={plotPoints} quests={quests} gameState={gameState} onEdit={noop} onRetry={noop} {...props} />
      <div className="chip-strip"><LocationChip gameState={props.gameState ?? gameState} plotPoints={props.plotPoints ?? plotPoints} onClick={noop} /></div>
    </>
  ),
});
export const Filled = panel({});
export const Empty = panel({ gameState: emptyGameState, plotPoints: [], quests: [] });
export const Loading = panel({ status: "loading" });
export const ErrorState = panel({ status: "error" });
export const RefreshFailed = panel({ refreshFailed: true });
export const Chip = { render: () => <LocationChip gameState={gameState} plotPoints={plotPoints} onClick={noop} /> };
export const ChipEmpty = { render: () => <LocationChip gameState={emptyGameState} plotPoints={plotPoints} onClick={noop} /> };
