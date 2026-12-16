import { newPlotPointId } from "./ids";
import { PlotPointLimits } from "./constants";

export const PlotPointTypeEnum = { CHARACTER: "character", LOCATION: "location", STORY_BYTE: "story_byte" };

export const PlotPointTypeLabels = { character: "Character", location: "Location", story_byte: "Story Byte" };

// A new, unsaved plot point of the given type with every required field (V2_PLAN §3.1).
export const blankPlotPoint = (type) => {
  const now = new Date().toISOString();
  const common = { id: newPlotPointId(), type, rev: 1, locked: false, archived: false, source: "user", createdAt: now, updatedAt: now };
  switch (type) {
    case PlotPointTypeEnum.CHARACTER:
      return { ...common, name: "", aliases: [], age: "", skills: [], traits: [], appearance: "", goal: "", description: "", pinned: false };
    case PlotPointTypeEnum.LOCATION:
      return { ...common, name: "", aliases: [], ambience: "" };
    default:
      return { ...common, type: PlotPointTypeEnum.STORY_BYTE, plot: "", timestamp: { year: "", day: "", timeOfDay: "" }, locationId: "", characterIds: [], turnId: "", legacyKeywords: [] };
  }
};

export const countPinned = (plotPoints, exceptId) =>
  plotPoints.filter((p) => p.type === PlotPointTypeEnum.CHARACTER && p.pinned && !p.archived && p.id !== exceptId).length;

export const canPin = (plotPoints, id) => countPinned(plotPoints, id) < PlotPointLimits.pinnedMax;

// The name shown for an item in lists and pickers.
export const plotPointTitle = (p) => p.name || (p.plot ? p.plot.slice(0, 60) : "(untitled)");
