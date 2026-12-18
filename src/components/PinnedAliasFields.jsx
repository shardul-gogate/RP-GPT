import { Checkbox } from "./ui/Fields";
import ListField from "./ListField";
import { PlotPointLimits as L } from "../utils/constants";

// The aliases of a Character or Location and, for a Character, the Pinned checkbox (V2_UI §8).
// isPlayer (V2-S14): the Player Character is always in the prompt, so Pinned is off and disabled.
// pinLimitReached: three other characters are already pinned, so the box is off and "N of 3 pinned" says why.
export default function PinnedAliasFields({ aliases, onAliasesChange, showPinned = false, pinned = false, onPinnedChange, pinLimitReached = false, pinnedCount = 0, isPlayer = false, onPlayerChange, playerDisabled = false }) {
  return (
    <>
      <ListField label="Aliases" items={aliases} onChange={onAliasesChange} />
      {showPinned && (
        <>
          {onPlayerChange && <Checkbox label="Player Character (the one you play)" className="check-row" checked={isPlayer} disabled={playerDisabled} onChange={(e) => onPlayerChange(e.target.checked)} />}
          <Checkbox label="Pinned" className="check-row" checked={pinned} disabled={pinLimitReached || isPlayer} onChange={(e) => onPinnedChange(e.target.checked)} />
          {isPlayer && <span className="field-note">Always in the prompt</span>}
          {!isPlayer && pinLimitReached && <span className="field-note">{pinnedCount} of {L.pinnedMax} pinned</span>}
        </>
      )}
    </>
  );
}
