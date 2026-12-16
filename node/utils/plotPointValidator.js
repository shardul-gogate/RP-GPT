// Shared validator for plotpoints.json (typed plot points, V2_PLAN §3.1).
// Used by the resource route and Load Game now; V2-S6 (/api/changes) and V2-S7 (extraction) reuse it on the array that results from a change.
// Returns an error message, or null when the array is valid.
import { PlotPointLimits as L } from "./constants.js";

export const PlotPointTypes = ["character", "location", "story_byte"];
const Sources = ["user", "ai"];
const IdPattern = /^pp_[A-Za-z0-9]{8}$/;

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const textField = (max) => (v) => typeof v === "string" && v.length <= max;
const nameField = (v) => typeof v === "string" && v.trim() !== "" && v.length <= L.nameMax;
const listField = (maxItems) => (v) =>
    Array.isArray(v) && v.length <= maxItems && v.every((s) => typeof s === "string" && s.trim() !== "" && s.length <= L.listItemMax);
const bool = (v) => typeof v === "boolean";
const timestampField = (v) => isPlainObject(v)
    && Object.keys(v).sort().join() === "day,timeOfDay,year"
    && Object.values(v).every((s) => typeof s === "string" && s.length <= L.nameMax);

const common = {
    id: (v) => typeof v === "string" && IdPattern.test(v),
    type: (v) => PlotPointTypes.includes(v),
    rev: (v) => Number.isInteger(v) && v >= 1,
    locked: bool,
    archived: bool,
    source: (v) => Sources.includes(v),
    createdAt: textField(40),
    updatedAt: textField(40),
    sample: bool,
};
const required = ["id", "type", "rev", "locked", "archived", "source", "createdAt", "updatedAt"];

const byType = {
    character: {
        fields: {
            name: nameField, aliases: listField(L.listMax), age: textField(L.textMax), skills: listField(L.listMax),
            traits: listField(L.listMax), appearance: textField(L.textMax), goal: textField(L.textMax),
            description: textField(L.textMax), pinned: bool,
        },
        required: ["name", "aliases", "age", "skills", "traits", "appearance", "goal", "description", "pinned"],
    },
    location: {
        fields: { name: nameField, aliases: listField(L.listMax), ambience: textField(L.textMax) },
        required: ["name", "aliases", "ambience"],
    },
    story_byte: {
        fields: {
            plot: textField(L.textMax), timestamp: timestampField, locationId: textField(L.idMax),
            characterIds: listField(L.listMax), turnId: textField(L.idMax), legacyKeywords: listField(L.legacyKeywordsMax),
        },
        required: ["plot", "timestamp", "locationId", "characterIds", "turnId"],
    },
};

export const validatePlotPoints = (items) => {
    if (!Array.isArray(items)) return "Invalid plotpoints: expected an array.";
    const byId = new Map();
    for (const item of items) {
        if (!isPlainObject(item)) return "Invalid plotpoints: every entry must be an object.";
        if (!common.id(item.id)) return "Invalid plotpoints: every entry needs an id of the form pp_ plus 8 letters or digits.";
        if (byId.has(item.id)) return `Invalid plotpoints: duplicate id '${item.id}'.`;
        byId.set(item.id, item);
    }
    let pinned = 0;
    for (const item of items) {
        const shape = byType[item.type];
        if (!shape) return `Invalid plotpoints: '${item.id}' has an unknown type.`;
        const fields = { ...common, ...shape.fields };
        for (const key of [...required, ...shape.required]) {
            if (!(key in item)) return `Invalid plotpoints: '${item.id}' is missing '${key}'.`;
        }
        for (const [key, value] of Object.entries(item)) {
            if (!(key in fields)) return `Invalid plotpoints: '${item.id}' has an unknown field '${key}' for type ${item.type}.`;
            if (!fields[key](value)) return `Invalid plotpoints: '${item.id}' has an invalid '${key}'.`;
        }
        if (item.type === "character" && item.pinned && !item.archived) pinned++;
        if (item.type === "story_byte") {
            if (item.locationId !== "" && byId.get(item.locationId)?.type !== "location") return `Invalid plotpoints: '${item.id}' points to a location that does not exist.`;
            for (const cid of item.characterIds) {
                if (byId.get(cid)?.type !== "character") return `Invalid plotpoints: '${item.id}' points to a character that does not exist.`;
            }
        }
    }
    if (pinned > L.pinnedMax) return `Invalid plotpoints: at most ${L.pinnedMax} characters may be pinned.`;
    return null;
};
