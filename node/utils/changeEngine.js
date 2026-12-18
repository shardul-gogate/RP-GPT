// The pure logic behind /api/changes (V2_PLAN §5): validates a request, applies it to copies of the files, builds the log entries,
// and plans an undo. No file access here: routes/changes.js reads the files, calls these, and commits the result with commitFiles.
// Every function returns { status, ... } and never throws.
import { isDeepStrictEqual } from "node:util";
import { ChangeLimits as C } from "./constants.js";
import { validateResourceBody } from "./validator.js";
import { validateGameState, checkGameStatePointers } from "./worldValidator.js";
import { GroupIdPattern, logBytes } from "./changeLogValidator.js";

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const own = (obj, key) => Object.hasOwn(obj, key);
const clone = (v) => JSON.parse(JSON.stringify(v));
const TargetPattern = /^[A-Za-z0-9_-]{1,100}$/;
const Resource = { plotpoints: "plotpoints", gamestate: "gamestate", quests: "quests", summary: "summary" };
const FileName = { plotpoints: "plotpoints.json", gamestate: "gamestate.json", quests: "quests.json", summary: "summary.json" };
const Files = ["plotpoints", "gamestate", "quests", "summary"];
const GameStateKeys = ["timeOfDay", "day", "year", "currentLocationId", "presentCharacterIds"];
const ResetMessage = "The stored game state is invalid, so it cannot be checked. Reset gamestate.json (delete node/data/live/gamestate.json and restart the server).";

const fail = (status, message, extra = {}) => ({ status, message, ...extra });

// rev of an item, or the revision of the game state.
const revOf = (file, current) => (file === "gamestate" ? current.revision : current.rev);
const find = (state, file, target) => (file === "gamestate" ? state.gamestate : (state[file] ?? []).find((x) => x.id === target));
// What an entry's `after` is compared to: the bookkeeping that every write changes is left out.
const stable = (file, v) => {
    if (v === null || v === undefined) return null;
    const { rev, updatedAt, revision, ...rest } = v;
    return rest;
};

// ---- Apply ----

const parseRequest = (body) => {
    if (!isPlainObject(body)) return fail(400, "Invalid changes: expected an object.");
    for (const key of Object.keys(body)) if (!["turnId", "groupId", "source", "changes"].includes(key)) return fail(400, `Invalid changes: unknown field '${key}'.`);
    if (body.turnId !== undefined && !(typeof body.turnId === "string" && /^t_[A-Za-z0-9]{8}$/.test(body.turnId))) return fail(400, "Invalid changes: 'turnId' must be a turn id.");
    if (body.source !== undefined && !["user", "ai"].includes(body.source)) return fail(400, "Invalid changes: 'source' must be user or ai.");
    if (body.groupId !== undefined && !(typeof body.groupId === "string" && GroupIdPattern.test(body.groupId))) return fail(400, "Invalid changes: 'groupId' is not valid.");
    if (!Array.isArray(body.changes) || body.changes.length === 0) return fail(400, "Invalid changes: 'changes' must be a list with at least one change.");
    if (body.changes.length > C.changesMax) return fail(400, `Invalid changes: at most ${C.changesMax} changes in one request.`);
    const list = [];
    const seen = new Set();
    for (const [i, ch] of body.changes.entries()) {
        const label = `Invalid changes: change ${i + 1}`;
        if (!isPlainObject(ch)) return fail(400, `${label} must be an object.`);
        for (const key of Object.keys(ch)) if (!["file", "op", "target", "baseRev", "groupId", "value"].includes(key)) return fail(400, `${label} has an unknown field '${key}'.`);
        if (typeof ch.file !== "string" || !own(C.files, ch.file)) return fail(400, `${label}: 'file' must be one of ${Object.keys(C.files).join(", ")}.`);
        if (typeof ch.op !== "string" || !C.files[ch.file].includes(ch.op)) return fail(400, `${label}: '${ch.file}' accepts only ${C.files[ch.file].join(", ")}.`);
        const groupId = ch.groupId ?? body.groupId ?? "";
        if (groupId !== "" && !(typeof groupId === "string" && GroupIdPattern.test(groupId))) return fail(400, `${label}: 'groupId' is not valid.`);
        let target = ch.target;
        if (ch.op === "create") {
            if (!isPlainObject(ch.value) || typeof ch.value.id !== "string") return fail(400, `${label}: a create needs a 'value' with an id.`);
            if (ch.target !== undefined && ch.target !== ch.value.id) return fail(400, `${label}: 'target' must match the id of the new item.`);
            if (ch.baseRev !== undefined) return fail(400, `${label}: a create has no 'baseRev'.`);
            target = ch.value.id;
        } else {
            if (ch.file === "gamestate") target = target ?? "gamestate";
            if (typeof target !== "string" || !TargetPattern.test(target) || (ch.file === "gamestate" && target !== "gamestate")) return fail(400, `${label} needs a valid 'target'.`);
            if (!Number.isInteger(ch.baseRev) || ch.baseRev < 1) return fail(400, `${label} needs a whole 'baseRev' of 1 or more.`);
            if ((ch.op === "update" || ch.op === "set") && !isPlainObject(ch.value)) return fail(400, `${label} needs a 'value' object.`);
            if ((ch.op === "archive" || ch.op === "delete") && ch.value !== undefined) return fail(400, `${label}: ${ch.op} takes no 'value'.`);
        }
        if (ch.op === "set") {
            const bad = Object.keys(ch.value).find((k) => !GameStateKeys.includes(k));
            if (bad) return fail(400, `${label}: the game state field '${bad}' cannot be set here.`);
        }
        const key = `${ch.file}:${target}`;
        if (seen.has(key)) return fail(400, `${label}: '${target}' is changed twice in one request.`);
        seen.add(key);
        list.push({ file: ch.file, op: ch.op, target, baseRev: ch.baseRev, groupId, value: ch.value });
    }
    return { list };
};

// Archiving a Character unpins it and, since V2-S14, clears the Player Character flag.
const archivedCopy = (item) => {
    if (item.type !== "character") return { ...item, archived: true };
    const { isPlayer, ...rest } = item;
    return { ...rest, archived: true, pinned: false };
};

// Applies one change to the working copy. Returns { before, after } (after is null for a delete).
const applyOne = (work, ch, now) => {
    const { file, op, target, value } = ch;
    if (file === "gamestate") {
        const before = clone(work.gamestate);
        work.gamestate = { ...work.gamestate, ...clone(value), revision: work.gamestate.revision + 1 };
        return { before, after: clone(work.gamestate) };
    }
    const list = work[file];
    const index = list.findIndex((x) => x.id === target);
    if (op === "create") {
        const item = file === "plotpoints" ? { ...clone(value), rev: 1, createdAt: now, updatedAt: now } : file === "summary" ? { ...clone(value), rev: 1, updatedAt: now } : { ...clone(value), rev: 1 };
        list.push(item);
        return { before: null, after: clone(item) };
    }
    const before = clone(list[index]);
    if (op === "delete") {
        list.splice(index, 1);
        // A chapter's place in the list is its order in the story, so the log keeps it and undo puts it back there.
        return { before, after: null, ...(file === "summary" ? { index } : {}) };
    }
    let item;
    if (op === "archive") {
        item = archivedCopy(before);
    } else {
        item = { ...clone(value), id: target };
        if (file === "plotpoints") Object.assign(item, { type: before.type, createdAt: before.createdAt });
    }
    item.rev = before.rev + 1;
    if (file === "plotpoints") item.updatedAt = now;
    // A chapter's updatedAt moves only when its text changes: moving its end back (an erased turn) keeps it, so the "edited after summary" mark stays true to the text.
    if (file === "summary") item.updatedAt = item.text !== before.text ? now : before.updatedAt;
    list[index] = item;
    return { before, after: clone(item) };
};

// Checks the changed files with the shared validators and the pointer rule. Returns an error result or null.
const validateWork = (work, touched) => {
    for (const file of touched) {
        const invalid = validateResourceBody(Resource[file], work[file]);
        if (invalid) return fail(400, invalid);
    }
    // shortcut: /api/changes cannot see turn order, so it cannot check overlap or order of chapters (the draft and Accept do). It refuses the one case it can see:
    // two chapters that start or end on the same turn. Upgrade if chapters can be made without a draft.
    if (touched.has("summary")) {
        for (const key of ["fromTurnId", "toTurnId"]) {
            const ids = work.summary.map((c) => c[key]);
            const dup = ids.find((id, i) => ids.indexOf(id) !== i);
            if (dup) return fail(400, `Invalid changes: two chapters have the same ${key} '${dup}'. Deleting one of the two chapters repairs it.`);
        }
    }
    if (touched.has("plotpoints") || touched.has("gamestate")) {
        if (validateGameState(work.gamestate)) return fail(500, ResetMessage);
        const bad = checkGameStatePointers(work.gamestate, work.plotpoints);
        if (bad) return fail(400, bad);
    }
    return null;
};

// Keeps the newest entries within the caps: oldest first out, a group goes out whole, the entries of this request stay.
export const trimLog = (log, keepNewest) => {
    const over = (arr) => arr.length > C.logEntriesMax || logBytes(arr) > C.logBytesMax;
    if (!over(log)) return log;
    let lo = 0;
    let hi = Math.max(0, log.length - keepNewest);
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (over(log.slice(mid))) lo = mid + 1; else hi = mid;
    }
    let start = lo;
    while (start > 0 && start < log.length && log[start].groupId !== "" && log[start].groupId === log[start - 1].groupId) start++;
    return log.slice(start);
};

// state: { plotpoints, gamestate, quests, changelog } as stored. Returns { status: 200, files, entries, results } with the files that changed
// (name -> new content, the log last), or { status, message, results? }.
// 409 means at least one change was stale; the changes that were not stale in a group or alone are still applied (results says which).
export const planChanges = (state, body, { now, newId }) => {
    try {
        const parsed = parseRequest(body);
        if (parsed.status) return parsed;
        // A group id belongs to one request: a reused id would join unrelated changes into one undo unit.
        // Only ids still in the log count; once a group has been trimmed out of the log its id can be used again (nothing to merge with).
        const logged = new Set(state.changelog.map((e) => e.groupId));
        const reused = parsed.list.find((ch) => ch.groupId !== "" && logged.has(ch.groupId));
        if (reused) return fail(400, `Invalid changes: the groupId '${reused.groupId}' was already used by an earlier request.`);
        const source = body.source ?? "user";
        const staleGroups = new Set();
        const results = parsed.list.map((ch) => {
            const current = ch.op === "create" ? undefined : find(state, ch.file, ch.target);
            if (ch.op === "create") return { status: "ok" };
            if (!current) return { status: "stale", message: `'${ch.target}' no longer exists.` };
            if (revOf(ch.file, current) !== ch.baseRev) return { status: "stale", message: `'${ch.target}' changed since you loaded it (revision ${revOf(ch.file, current)}, you sent ${ch.baseRev}).` };
            return { status: "ok" };
        });
        for (const [i, ch] of parsed.list.entries()) {
            if (ch.file === "plotpoints" && ch.op === "update" && results[i].status === "ok" && ch.value.type !== find(state, ch.file, ch.target).type) return fail(400, `Invalid changes: '${ch.target}' cannot change its type.`);
            // A chapter keeps its source; only a merge may turn one into a "merge" chapter.
            if (ch.file === "summary" && ch.op === "update" && results[i].status === "ok") {
                const was = find(state, ch.file, ch.target);
                if (ch.value.source !== was.source && ch.value.source !== "merge") return fail(400, `Invalid changes: chapter '${ch.target}' cannot change its source.`);
            }
        }
        results.forEach((r, i) => { if (r.status === "stale" && parsed.list[i].groupId) staleGroups.add(parsed.list[i].groupId); });
        results.forEach((r, i) => { if (r.status === "ok" && staleGroups.has(parsed.list[i].groupId)) { r.status = "skipped"; r.message = "Another change of its group is out of date, so none of the group was written."; } });
        const work = { plotpoints: clone(state.plotpoints), gamestate: clone(state.gamestate), quests: clone(state.quests), summary: clone(state.summary ?? []) };
        const touched = new Set();
        const entries = [];
        parsed.list.forEach((ch, i) => {
            if (results[i].status !== "ok") return;
            const { before, after, index } = applyOne(work, ch, now);
            touched.add(ch.file);
            entries.push({ id: newId(), turnId: body.turnId ?? "", groupId: ch.groupId, at: now, source, file: ch.file, target: ch.target, op: ch.op, before, after, status: "applied", ...(index !== undefined ? { index } : {}) });
            results[i].status = "applied";
        });
        const stale = results.some((r) => r.status === "stale" || r.status === "skipped");
        if (entries.length === 0) return fail(409, results.find((r) => r.status === "stale").message, { results });
        const invalid = validateWork(work, touched);
        if (invalid) return invalid;
        const changelog = trimLog([...state.changelog, ...entries], entries.length);
        const files = {};
        for (const file of Files) if (touched.has(file)) files[FileName[file]] = work[file];
        files["changelog.json"] = changelog;
        if (stale) return fail(409, "Some changes are out of date and were not written. The others were written.", { results, files, entries });
        return { status: 200, files, entries, results };
    } catch (err) {
        console.error("planChanges failed:", err);
        return fail(500, "Failed to plan the changes.");
    }
};

// ---- Undo ----

const entryLine = (e) => `${e.file} ${e.target} (${e.op})`;

// Which entries one undo takes with it: the entry's group (or the entry alone), plus every newer applied entry on any target
// of those, and their groups in turn. Returns indexes into the log, newest first.
const undoClosure = (log, startIndex) => {
    const unit = (i) => {
        const g = log[i].groupId;
        return g === "" ? [i] : log.flatMap((e, j) => (e.groupId === g && e.status === "applied" ? [j] : []));
    };
    const chosen = new Set(unit(startIndex));
    const base = new Set(chosen);
    let grew = true;
    while (grew) {
        grew = false;
        for (const i of [...chosen]) {
            for (let j = i + 1; j < log.length; j++) {
                const e = log[j];
                if (e.status !== "applied" || chosen.has(j) || e.file !== log[i].file || e.target !== log[i].target) continue;
                for (const k of unit(j)) if (!chosen.has(k)) { chosen.add(k); grew = true; }
            }
        }
    }
    return { all: [...chosen].sort((a, b) => b - a), base };
};

// Undoes one entry (its group, and newer entries on the same targets when withNewer). Undo restores the values of `before`;
// rev, updatedAt and revision keep going up. Returns { status: 200, files, undone, cleared } or { status, message, code, entries? }.
export const planUndo = (state, body, { now }) => {
    try {
        if (!isPlainObject(body) || typeof body.entryId !== "string") return fail(400, "Invalid undo: 'entryId' is required.");
        for (const key of Object.keys(body)) if (!["entryId", "withNewer", "force"].includes(key)) return fail(400, `Invalid undo: unknown field '${key}'.`);
        for (const key of ["withNewer", "force"]) if (body[key] !== undefined && typeof body[key] !== "boolean") return fail(400, `Invalid undo: '${key}' must be true or false.`);
        const log = state.changelog;
        const start = log.findIndex((e) => e.id === body.entryId);
        if (start < 0) return fail(404, "That change is not in the log (it may have been trimmed).", { code: "missing" });
        if (log[start].status !== "applied") return fail(409, "That change is already undone.", { code: "undone" });
        const { all, base } = undoClosure(log, start);
        const newer = all.filter((i) => !base.has(i));
        if (newer.length > 0 && !body.withNewer) {
            return fail(409, "Newer changes touch the same items. Undo them as well?", { code: "newer", entries: newer.map((i) => ({ id: log[i].id, line: entryLine(log[i]) })) });
        }
        const work = { plotpoints: clone(state.plotpoints), gamestate: clone(state.gamestate), quests: clone(state.quests), summary: clone(state.summary ?? []) };
        const nextLog = clone(log);
        const touched = new Set();
        const cleared = [];
        const changedLater = [];
        for (const i of all) {
            const e = log[i];
            const current = e.file === "gamestate" ? work.gamestate : work[e.file].find((x) => x.id === e.target);
            if (e.op !== "delete" && !current) return fail(409, `Cannot undo: ${entryLine(e)} no longer exists.`, { code: "missing" });
            if (e.op === "delete" && current) return fail(409, `Cannot undo: ${entryLine(e)} exists again.`, { code: "exists" });
            if (e.op !== "delete" && !isDeepStrictEqual(stable(e.file, current), stable(e.file, e.after))) changedLater.push({ id: e.id, line: entryLine(e) });
            undoOne(work, e, current, now, cleared);
            touched.add(e.file);
            nextLog[i].status = "undone";
            nextLog[i].undoneAt = now;
        }
        if (changedLater.length > 0 && !body.force) {
            return fail(409, "The item was changed outside the log since this change. Undo anyway and overwrite it?", { code: "changed", entries: changedLater });
        }
        for (const c of cleared) touched.add(c.file);
        const invalid = validateWork(work, touched);
        if (invalid) return fail(409, `Cannot undo: ${invalid.message}`, { code: "invalid" });
        // An undone create records which links it cleared.
        for (const i of all) {
            const mine = cleared.filter((c) => c.by === log[i].target);
            if (log[i].op === "create" && mine.length > 0) nextLog[i].cleared = mine.map(({ file, target, field }) => ({ file, target, field }));
        }
        const files = {};
        for (const file of Files) if (touched.has(file)) files[FileName[file]] = work[file];
        // Undo adds undoneAt and cleared to entries, so the log can grow: trim it like a write does (oldest first, a group whole).
        files["changelog.json"] = trimLog(nextLog, 0);
        return { status: 200, files, undone: all.map((i) => log[i].id), cleared: cleared.map(({ file, target, field }) => ({ file, target, field })) };
    } catch (err) {
        console.error("planUndo failed:", err);
        return fail(500, "Failed to plan the undo.");
    }
};

const undoOne = (work, e, current, now, cleared) => {
    if (e.file === "gamestate") {
        work.gamestate = { ...clone(e.before), revision: current.revision + 1 };
        return;
    }
    const list = work[e.file];
    const index = list.findIndex((x) => x.id === e.target);
    if (e.op === "delete") {
        const back = { ...clone(e.before), rev: e.before.rev + 1 };
        // Undo goes newest first, so each chapter returns to the place it was deleted from.
        if (e.file === "summary" && Number.isInteger(e.index)) list.splice(Math.min(e.index, list.length), 0, back); else list.push(back);
        return;
    }
    if (e.op === "create" && (e.file === "quests" || e.file === "summary")) {
        list.splice(index, 1);
        return;
    }
    if (e.op === "create") {
        list[index] = { ...archivedCopy(current), rev: current.rev + 1, updatedAt: now };
        clearLinks(work, e.target, now, cleared);
        return;
    }
    list[index] = { ...clone(e.before), rev: current.rev + 1, ...(e.file === "plotpoints" ? { updatedAt: now } : {}) };
};

// Removes every link that points at an item: the current location, present characters, and the location and characters of Story Bytes.
const clearLinks = (work, id, now, cleared) => {
    const gs = work.gamestate;
    const note = (file, target, field) => cleared.push({ file, target, field, by: id });
    if (gs.currentLocationId === id) { gs.currentLocationId = ""; note("gamestate", "gamestate", "currentLocationId"); gs.revision += 1; }
    if (gs.presentCharacterIds.includes(id)) { gs.presentCharacterIds = gs.presentCharacterIds.filter((x) => x !== id); note("gamestate", "gamestate", "presentCharacterIds"); gs.revision += 1; }
    work.plotpoints = work.plotpoints.map((p) => {
        if (p.type !== "story_byte") return p;
        const next = { ...p };
        if (p.locationId === id) { next.locationId = ""; note("plotpoints", p.id, "locationId"); }
        if (p.characterIds.includes(id)) { next.characterIds = p.characterIds.filter((x) => x !== id); note("plotpoints", p.id, "characterIds"); }
        return next === p || (next.locationId === p.locationId && next.characterIds.length === p.characterIds.length) ? p : { ...next, rev: p.rev + 1, updatedAt: now };
    });
};
