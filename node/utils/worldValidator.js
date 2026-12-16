// Shared validators for gamestate.json and quests.json (V2_PLAN §3.2, §3.3), in the style of plotPointValidator.js:
// own properties only, never throws, returns an error message or null. V2-S6 (/api/changes) reuses them on the result of a change.
import { GameStateLimits as G, QuestLimits as Q } from "./constants.js";

export const QuestStates = ["Inactive", "Active", "Completed", "Failed"];
export const ObjectiveStates = ["pending", "done", "failed"];
const Sources = ["user", "ai"];
export const RevMax = 1_000_000_000;
const PlotPointIdPattern = /^pp_[A-Za-z0-9]{8}$/;
const QuestIdPattern = /^q_[A-Za-z0-9]{8}$/;
const ObjectiveIdPattern = /^o_[A-Za-z0-9]{8}$/;

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (obj, key) => Object.hasOwn(obj, key);
const rev = (v) => Number.isInteger(v) && v >= 1 && v <= RevMax;

// Never throws: anything unexpected is an invalid body, so the route answers 400 and not 500.
const safe = (name, fn) => (value, ...rest) => {
    try { return fn(value, ...rest); } catch { return `Invalid ${name}.`; }
};

// Compares an object against { key: check } tables: every required key present, no unknown key, every value valid.
const checkFields = (label, item, fields, required) => {
    for (const key of required) if (!own(item, key)) return `${label} is missing '${key}'.`;
    for (const [key, value] of Object.entries(item)) {
        if (!own(fields, key)) return `${label} has an unknown field '${key}'.`;
        if (!fields[key](value)) return `${label} has an invalid '${key}'.`;
    }
    return null;
};

const shortText = (v) => typeof v === "string" && v.length <= G.fieldMax;
const gameStateFields = {
    schemaVersion: (v) => v === 2,
    timeOfDay: shortText,
    day: shortText,
    year: shortText,
    currentLocationId: (v) => v === "" || (typeof v === "string" && PlotPointIdPattern.test(v)),
    presentCharacterIds: (v) => Array.isArray(v) && v.length <= G.presentMax && new Set(v).size === v.length
        && v.every((id) => typeof id === "string" && PlotPointIdPattern.test(id)),
    revision: rev,
};

// Shape only: fields, types and limits. Pointers need the plot points (checkGameStatePointers).
export const validateGameState = safe("gamestate", (state) => {
    if (!isPlainObject(state)) return "Invalid gamestate: expected an object.";
    const problem = checkFields("Game state", state, gameStateFields, Object.keys(gameStateFields));
    if (problem) return `Invalid gamestate: ${problem}${own(state, "dayAndDate") ? " Old game state needs the one-off exec/convert-gamestate-quests.mjs." : ""}`;
    return null;
});

// The current location must be a non-archived Location and every present character a non-archived Character.
// Archiving either is allowed only together with a write that clears the pointer, so this is checked on every plot point and game state write.
export const checkGameStatePointers = safe("gamestate", (state, plotPoints) => {
    const byId = new Map(plotPoints.map((p) => [p.id, p]));
    if (state.currentLocationId !== "") {
        const loc = byId.get(state.currentLocationId);
        if (loc?.type !== "location") return "Invalid gamestate: the current location does not exist.";
        if (loc.archived) return "Invalid gamestate: the current location is archived.";
    }
    for (const id of state.presentCharacterIds) {
        const c = byId.get(id);
        if (c?.type !== "character") return "Invalid gamestate: a present character does not exist.";
        if (c.archived) return "Invalid gamestate: a present character is archived.";
    }
    return null;
});

const objectiveFields = {
    id: (v) => typeof v === "string" && ObjectiveIdPattern.test(v),
    text: (v) => typeof v === "string" && v.trim() !== "" && v.length <= Q.objectiveTextMax,
    state: (v) => ObjectiveStates.includes(v),
};
const questFields = {
    id: (v) => typeof v === "string" && QuestIdPattern.test(v),
    rev,
    name: (v) => typeof v === "string" && v.trim() !== "" && v.length <= Q.nameMax,
    description: (v) => typeof v === "string" && v.length <= Q.textMax,
    state: (v) => QuestStates.includes(v),
    objectives: (v) => Array.isArray(v) && v.length <= Q.objectivesMax,
    locked: (v) => typeof v === "boolean",
    sample: (v) => typeof v === "boolean",
    source: (v) => Sources.includes(v),
};
const questRequired = ["id", "rev", "name", "description", "state", "objectives", "locked", "source"];

export const validateQuests = safe("quests", (items) => {
    if (!Array.isArray(items)) return "Invalid quests: expected an array.";
    const seen = new Set();
    for (const quest of items) {
        if (!isPlainObject(quest)) return "Invalid quests: every entry must be an object.";
        if (seen.has(quest.id)) return `Invalid quests: duplicate id '${quest.id}'.`;
        seen.add(quest.id);
        const label = `Quest '${quest.id}'`;
        const problem = checkFields(label, quest, questFields, questRequired);
        if (problem) return `Invalid quests: ${problem}${own(quest, "status") ? " Old quests need the one-off exec/convert-gamestate-quests.mjs." : ""}`;
        const objectiveIds = new Set();
        for (const o of quest.objectives) {
            if (!isPlainObject(o)) return `Invalid quests: ${label} has an objective that is not an object.`;
            const bad = checkFields(`${label} objective`, o, objectiveFields, Object.keys(objectiveFields));
            if (bad) return `Invalid quests: ${bad}`;
            if (objectiveIds.has(o.id)) return `Invalid quests: ${label} has a duplicate objective id '${o.id}'.`;
            objectiveIds.add(o.id);
        }
    }
    return null;
});
