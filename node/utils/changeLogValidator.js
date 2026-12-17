// Shared validator for changelog.json (V2_PLAN §5). Same style as plotPointValidator.js:
// own properties only, never throws, returns an error message or null.
import { ChangeLimits as C } from "./constants.js";

const Sources = ["user", "ai"];
const Statuses = ["applied", "undone"];
export const LogIdPattern = /^c_[A-Za-z0-9]{8}$/;
const TurnIdPattern = /^t_[A-Za-z0-9]{8}$/;
const IsoPattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
export const GroupIdPattern = /^[A-Za-z0-9_-]{1,100}$/;

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (obj, key) => Object.hasOwn(obj, key);
const objectOrNull = (v) => v === null || isPlainObject(v);
const iso = (v) => typeof v === "string" && IsoPattern.test(v) && !Number.isNaN(Date.parse(v));

const fields = {
    id: (v) => typeof v === "string" && LogIdPattern.test(v),
    turnId: (v) => v === "" || (typeof v === "string" && TurnIdPattern.test(v)),
    groupId: (v) => v === "" || (typeof v === "string" && GroupIdPattern.test(v)),
    at: iso,
    source: (v) => Sources.includes(v),
    file: (v) => typeof v === "string" && own(C.files, v),
    target: (v) => typeof v === "string" && v !== "" && v.length <= C.idMax,
    op: (v) => typeof v === "string" && Object.values(C.files).some((ops) => ops.includes(v)),
    before: objectOrNull,
    after: objectOrNull,
    status: (v) => Statuses.includes(v),
    undoneAt: iso,
    index: (v) => Number.isInteger(v) && v >= 0 && v <= 100000,
    cleared: (v) => Array.isArray(v) && v.length <= 1000 && v.every((c) => isPlainObject(c) && typeof c.file === "string" && typeof c.target === "string" && typeof c.field === "string"),
};
const required = ["id", "turnId", "groupId", "at", "source", "file", "target", "op", "before", "after", "status"];

// Size in bytes of the log as it is stored (the same JSON.stringify the writer uses, with indentation).
export const logBytes = (entries) => Buffer.byteLength(JSON.stringify(entries, null, 2));

export const validateChangeLog = (entries) => {
    try {
        return check(entries);
    } catch {
        return "Invalid changelog.";
    }
};

const check = (entries) => {
    if (!Array.isArray(entries)) return "Invalid changelog: expected an array.";
    if (entries.length > C.logEntriesMax) return `Invalid changelog: more than ${C.logEntriesMax} entries.`;
    if (logBytes(entries) > C.logBytesMax) return `Invalid changelog: larger than ${C.logBytesMax} bytes.`;
    const seen = new Set();
    for (const e of entries) {
        if (!isPlainObject(e)) return "Invalid changelog: every entry must be an object.";
        for (const key of required) if (!own(e, key)) return `Invalid changelog: an entry is missing '${key}'.`;
        for (const [key, value] of Object.entries(e)) {
            if (!own(fields, key)) return `Invalid changelog: an entry has an unknown field '${key}'.`;
            if (!fields[key](value)) return `Invalid changelog: entry '${e.id}' has an invalid '${key}'.`;
        }
        if (seen.has(e.id)) return `Invalid changelog: duplicate id '${e.id}'.`;
        seen.add(e.id);
        if (!C.files[e.file].includes(e.op)) return `Invalid changelog: entry '${e.id}' has the operation '${e.op}' that '${e.file}' does not allow.`;
        if ((e.op === "create") !== (e.before === null)) return `Invalid changelog: entry '${e.id}' has a 'before' that does not fit its operation.`;
        if ((e.op === "delete") !== (e.after === null)) return `Invalid changelog: entry '${e.id}' has an 'after' that does not fit its operation.`;
    }
    return null;
};
