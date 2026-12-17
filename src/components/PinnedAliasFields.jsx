import ListField from "./ListField";
import { PlotPointLimits as L } from "../utils/constants";

// The aliases of a Character or Location and, for a Character, the Pinned checkbox (V2_UI §8).
// pinLimitReached: three other characters are already pinned, so the box is off and "N of 3 pinned" says why.
export default function PinnedAliasFields({ aliases, onAliasesChange, showPinned = false, pinned = false, onPinnedChange, pinLimitReached = false, pinnedCount = 0 }) {
  return (
    <>
      <ListField label="Aliases" items={aliases} onChange={onAliasesChange} />
      {showPinned && (
        <>
          <label className="check-row">
            <input type="checkbox" checked={pinned} disabled={pinLimitReached} onChange={(e) => onPinnedChange(e.target.checked)} />
            Pinned
          </label>
          {pinLimitReached && <span className="field-note">{pinnedCount} of {L.pinnedMax} pinned</span>}
        </>
      )}
    </>
  );
}
