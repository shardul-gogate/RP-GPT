// Shared validators for progress.json (story turns) and summary.json (chapters), V2_PLAN §2.
// Same style as worldValidator.js: own properties only, never throws, returns an error message or null.
// /api/changes reuses them on the result of a change. A chapter is { id, fromTurnId, toTurnId, text, updatedAt, source, edited, rev } (V2-S9 added the last three).
import { TurnRoles, SummaryLimits } from "./constants.js";

const TurnIdPattern = /^t_[A-Za-z0-9]{8}$/;
const ChapterIdPattern = /^c_[A-Za-z0-9]{8}$/;
// The client writes new Date().toISOString(); the converter writes the same form.
const IsoPattern = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (obj, key) => Object.hasOwn(obj, key);
// The round trip rejects dates that do not exist, such as 2026-02-31.
const isoTime = (v) => typeof v === "string" && IsoPattern.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v;
const turnId = (v) => typeof v === "string" && TurnIdPattern.test(v);

const safe = (name, fn) => (value) => {
    try { return fn(value); } catch { return `Invalid ${name}.`; }
};

const exactKeys = (label, item, fields) => {
    for (const key of Object.keys(fields)) if (!own(item, key)) return `${label} is missing '${key}'.`;
    for (const [key, value] of Object.entries(item)) {
        if (!own(fields, key)) return `${label} has an unknown field '${key}'.`;
        if (!fields[key](value)) return `${label} has an invalid '${key}'.`;
    }
    return null;
};

const turnFields = {
    id: turnId,
    role: (v) => TurnRoles.includes(v),
    text: (v) => typeof v === "string",
    createdAt: isoTime,
    updatedAt: isoTime,
};

export const validateProgress = safe("progress", (body) => {
    if (!isPlainObject(body)) return "Invalid progress: expected an object. Old transcripts need the one-off exec/convert-turns-chapters.mjs.";
    if (!own(body, "schemaVersion") || !own(body, "turns")) return "Invalid progress: expected { schemaVersion, turns }. Old progress needs the one-off exec/convert-turns-chapters.mjs.";
    if (Object.keys(body).length !== 2) return "Invalid progress: unknown field.";
    if (body.schemaVersion !== 2) return "Invalid progress: schemaVersion must be 2.";
    if (!Array.isArray(body.turns)) return "Invalid progress: turns must be an array.";
    const seen = new Set();
    for (const turn of body.turns) {
        if (!isPlainObject(turn)) return "Invalid progress: every turn must be an object.";
        const problem = exactKeys("Turn", turn, turnFields);
        if (problem) return `Invalid progress: ${problem}`;
        if (seen.has(turn.id)) return `Invalid progress: duplicate turn id '${turn.id}'.`;
        seen.add(turn.id);
        if (Date.parse(turn.updatedAt) < Date.parse(turn.createdAt)) return `Invalid progress: turn '${turn.id}' was updated before it was created.`;
    }
    return null;
});

const chapterFields = {
    id: (v) => typeof v === "string" && ChapterIdPattern.test(v),
    fromTurnId: turnId,
    toTurnId: turnId,
    text: (v) => typeof v === "string" && v.length <= SummaryLimits.textMax,
    updatedAt: isoTime,
    source: (v) => SummaryLimits.sources.includes(v),
    edited: (v) => typeof v === "boolean",
    rev: (v) => Number.isInteger(v) && v >= 1 && v <= 1_000_000_000,
};

// Shape only. Whether the turn ids exist is not checked here: the transcript and the summary are separate files written at different times.
export const validateSummary = safe("summary", (items) => {
    if (!Array.isArray(items)) return "Invalid summary: expected an array.";
    const seen = new Set();
    for (const chapter of items) {
        if (!isPlainObject(chapter)) return "Invalid summary: every entry must be an object.";
        const problem = exactKeys("Chapter", chapter, chapterFields);
        if (problem) return `Invalid summary: ${problem}${own(chapter, "lastIndex") ? " Old chapters need the one-off exec/convert-turns-chapters.mjs." : / is missing '(rev|source|edited)'/.test(problem) ? " Chapters from before V2-S9 need the one-off exec/convert-summary-chapters.mjs." : ""}`;
        if (seen.has(chapter.id)) return `Invalid summary: duplicate chapter id '${chapter.id}'.`;
        seen.add(chapter.id);
        if (chapter.text.trim() === "") return `Invalid summary: chapter '${chapter.id}' has no text.`;
    }
    return null;
});
