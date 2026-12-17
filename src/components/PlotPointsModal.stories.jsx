import { useLayoutEffect, useRef } from "react";
import PlotPointsModal from "./PlotPointsModal";
import PinnedAliasFields from "./PinnedAliasFields";
import { plotPoints, mira, noop } from "../stories/fixtures";

export default { title: "Screens/Plot points" };

// Clicks a button of the modal after it mounts (a click, as a person would), to show a form.
function Clicked({ name, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => { [...ref.current.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name).click(); }, [name]);
  return <div ref={ref}>{children}</div>;
}
const modal = (items = plotPoints) => <PlotPointsModal closeModal={noop} plotPoints={items} savePlotPoint={noop} setPlotPointArchived={noop} />;
export const Empty = { render: () => modal([]) };
export const Filled = { render: () => modal() };
export const EditCharacter = { render: () => <Clicked name="Edit Mira Vale">{modal()}</Clicked> };
export const AddLocation = { render: () => <Clicked name="Add Location">{modal()}</Clicked> };
export const AddStoryByte = { render: () => <Clicked name="Add Story Byte">{modal()}</Clicked> };
export const EditStoryByte = { render: () => <Clicked name={`Edit ${plotPoints[5].plot.slice(0, 60)}`}>{modal()}</Clicked> };

const fields = (props) => ({ parameters: { layout: "padded" }, render: () => <div style={{ padding: 16, maxWidth: 420, display: "flex", flexDirection: "column", gap: 12 }}><PinnedAliasFields onAliasesChange={noop} onPinnedChange={noop} showPinned aliases={[]} {...props} /></div> });
export const FieldsNoAliases = fields({});
export const FieldsWithAliases = fields({ aliases: mira.aliases });
export const FieldsPinned = fields({ aliases: mira.aliases, pinned: true });
export const FieldsPinLimitReached = fields({ aliases: [], pinLimitReached: true, pinnedCount: 3 });
export const FieldsAliasLimit = fields({ aliases: ["Ann", "Bea", "Cy", "Di", "Eve", "Fay", "Gus", "Hal"] });
