// Shared validator for proposals.json (V2_PLAN §5). Same style as changeLogValidator.js: own properties only, never throws, returns an error message or null.
// shortcut: `change.value` is only checked to be an object. Accept sends the change through /api/changes, which checks it fully against the files as they are then.
import { ChangeLimits as C, WorldLimits as W } from "./constants.js";
import { GroupIdPattern } from "./changeLogValidator.js";

export const ProposalIdPattern = /^pr_[A-Za-z0-9]{8}$/;
const TurnIdPattern = /^t_[A-Za-z0-9]{8}$/;
const IsoPattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (obj, key) => Object.hasOwn(obj, key);
const iso = (v) => typeof v === "string" && IsoPattern.test(v) && !Number.isNaN(Date.parse(v));
const rev = (v) => Number.isInteger(v) && v >= 1 && v <= 1_000_000_000;

const changeOk = (ch) => {
    if (!isPlainObject(ch)) return false;
    for (const key of Object.keys(ch)) if (!["file", "op", "target", "baseRev", "value"].includes(key)) return false;
    if (typeof ch.file !== "string" || !own(C.files, ch.file) || typeof ch.op !== "string" || !C.files[ch.file].includes(ch.op)) return false;
    if (typeof ch.target !== "string" || ch.target === "" || ch.target.length > C.idMax) return false;
    if (ch.op === "create") return ch.baseRev === undefined && isPlainObject(ch.value);
    return rev(ch.baseRev) && (ch.op === "archive" || ch.op === "delete" ? ch.value === undefined : isPlainObject(ch.value));
};

const fields = {
    id: (v) => typeof v === "string" && ProposalIdPattern.test(v),
    turnId: (v) => typeof v === "string" && TurnIdPattern.test(v),
    createdAt: iso,
    groupId: (v) => v === "" || (typeof v === "string" && GroupIdPattern.test(v)),
    change: changeOk,
    baseRev: (v) => v === null || rev(v),
    status: (v) => W.statuses.includes(v),
    kinds: (v) => Array.isArray(v) && v.length <= 20 && v.every((k) => typeof k === "string" && k.length <= 40),
    decidedAt: iso,
};
const required = ["id", "turnId", "createdAt", "groupId", "change", "baseRev", "status", "kinds"];

export const validateProposals = (items) => {
    try {
        if (!Array.isArray(items)) return "Invalid proposals: expected an array.";
        if (items.length > W.proposalsMax) return `Invalid proposals: at most ${W.proposalsMax}.`;
        for (const p of items) {
            if (!isPlainObject(p)) return "Invalid proposals: every entry must be an object.";
            for (const k of required) if (!own(p, k)) return `Invalid proposals: '${p.id}' is missing '${k}'.`;
            for (const [k, v] of Object.entries(p)) {
                if (!own(fields, k)) return `Invalid proposals: '${p.id}' has an unknown field '${k}'.`;
                if (!fields[k](v)) return `Invalid proposals: '${p.id}' has an invalid '${k}'.`;
            }
            if (p.baseRev !== (p.change.op === "create" ? null : p.change.baseRev)) return `Invalid proposals: '${p.id}' has a baseRev that does not match its change.`;
        }
        return null;
    } catch {
        return "Invalid proposals.";
    }
};
