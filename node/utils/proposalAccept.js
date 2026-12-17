// Accept for proposals (V2_PLAN §5): turns a proposal, or its whole linked group, into one /api/changes request built against the files as they are NOW.
// Pure: no file access. routes/world.js reads the files, calls this, runs planChanges and commits.
//
// Why not send the stored `change` as it is: the owner accepts each change on its own, and every accept bumps the game state revision (and a quest's rev).
// A stored baseRev would turn accepting the second change into a 409 for no reason. So the game state and quest-state proposals carry a `delta`
// (what to change, and the value they saw: `from`). Accept re-reads the current revision and rev and applies only the delta. It is stale
// (409) only when the owner really changed the same thing: the current value is neither `from` nor already `to`.
// Everything else (creates, item updates) keeps its stored change and baseRev: one proposal per item, so nothing else of ours can move it.
import { checkRange, minRecentOf } from "./summaryDraft.js";

const clone = (v) => JSON.parse(JSON.stringify(v));
const eq = (a, b) => String(a ?? "").trim().toLowerCase() === String(b ?? "").trim().toLowerCase();
const TimeKeys = ["timeOfDay", "day", "year"];

class Stale extends Error {}
class NeedsTurnIds extends Error {}
const stale = (message) => { throw new Stale(message); };

// A summary change (V2-S9) as Accept sends it. A new chapter must still fit the story as the client sees it now (turnIds: the ids of its turns),
// else it is out of date. opts.text is the text the owner edited the draft to: it replaces the proposed text and marks the chapter edited.
const summaryChange = (m, state, opts) => {
    const c = clone(m.change);
    if (c.file !== "summary") return c;
    if (c.op === "create") {
        if (!Array.isArray(opts.turnIds)) throw new NeedsTurnIds();
        const bad = checkRange({ turnIds: opts.turnIds, fromTurnId: c.value.fromTurnId, toTurnId: c.value.toTurnId, chapters: state.summary ?? [], minRecent: minRecentOf(state.settings) });
        if (bad) stale(bad.message);
    }
    if (typeof opts.text === "string" && c.value && "text" in c.value) {
        const text = opts.text.trim();
        if (text !== c.value.text) c.value = { ...c.value, text, edited: true };
    }
    return c;
};

// proposals: stored list. state: { gamestate, quests, summary, settings }. opts: { text?, turnIds? } for summary proposals. Returns { status: 200, members, body } (body is null when every part already holds),
// or { status, code, message, members? }. status 409 with code "stale" means the owner changed the same thing since the proposal was made.
export const buildAcceptRequest = (proposals, id, state, opts = {}) => {
    const p = proposals.find((x) => x.id === id);
    if (!p) return { status: 404, code: "missing", message: "Unknown proposal id." };
    const members = p.groupId ? proposals.filter((x) => x.groupId === p.groupId) : [p];
    const ids = members.map((m) => m.id);
    if (members.some((m) => m.status !== "pending")) return { status: 409, code: "not_pending", message: "Only a pending proposal can be accepted.", members: ids };
    try {
        const changes = [];
        const gs = clone(state.gamestate);
        let gsTouched = false;
        const quests = new Map();
        const questOf = (target) => {
            if (!quests.has(target)) {
                const q = state.quests.find((x) => x.id === target);
                if (!q) stale("A quest of this change no longer exists.");
                if (q.locked) stale(`'${q.name}' is locked.`);
                quests.set(target, clone(q));
            }
            return quests.get(target);
        };
        for (const m of members) {
            const d = m.delta;
            if (d === undefined) { changes.push(summaryChange(m, state, opts)); continue; }
            if (d.kind === "time") {
                for (const k of TimeKeys) {
                    if (!Object.hasOwn(d.to, k) || eq(gs[k], d.to[k])) continue;
                    if (!eq(gs[k], d.from[k])) stale(`The ${k} was changed since this was proposed.`);
                    gs[k] = d.to[k]; gsTouched = true;
                }
            } else if (d.kind === "location") {
                if (gs.currentLocationId !== d.to) {
                    if (gs.currentLocationId !== d.from) stale("The location was changed since this was proposed.");
                    gs.currentLocationId = d.to; gsTouched = true;
                }
            } else if (d.kind === "enter") {
                if (!gs.presentCharacterIds.includes(d.id)) { gs.presentCharacterIds.push(d.id); gsTouched = true; }
            } else if (d.kind === "leave") {
                if (gs.presentCharacterIds.includes(d.id)) { gs.presentCharacterIds = gs.presentCharacterIds.filter((x) => x !== d.id); gsTouched = true; }
            } else {
                const q = questOf(m.change.target);
                if (d.kind === "quest_state") {
                    if (q.state !== d.to) {
                        if (q.state !== d.from) stale(`'${q.name}' changed state since this was proposed.`);
                        q.state = d.to;
                    }
                } else if (d.kind === "add_objective") {
                    if (!q.objectives.some((o) => eq(o.text, d.text))) q.objectives.push({ id: d.objectiveId, text: d.text, state: "pending" });
                } else if (d.kind === "objective_state") {
                    const o = q.objectives.find((x) => x.id === d.objectiveId);
                    if (!o) stale("An objective of this change no longer exists.");
                    if (o.state !== d.to) {
                        if (o.state !== d.from) stale("An objective changed state since this was proposed.");
                        o.state = d.to;
                    }
                }
            }
        }
        if (gsTouched) {
            const value = {};
            for (const k of [...TimeKeys, "currentLocationId", "presentCharacterIds"]) if (JSON.stringify(gs[k]) !== JSON.stringify(state.gamestate[k])) value[k] = gs[k];
            changes.push({ file: "gamestate", op: "set", target: "gamestate", baseRev: state.gamestate.revision, value });
        }
        for (const [target, q] of quests) {
            const before = state.quests.find((x) => x.id === target);
            if (JSON.stringify(q) !== JSON.stringify(before)) changes.push({ file: "quests", op: "update", target, baseRev: before.rev, value: q });
        }
        if (changes.length === 0) return { status: 200, members: ids, body: null };
        const body = { turnId: p.turnId, source: "ai", changes };
        if (p.groupId) body.groupId = p.groupId;
        return { status: 200, members: ids, body };
    } catch (err) {
        if (err instanceof NeedsTurnIds) return { status: 400, code: "turn_ids", message: "'turnIds' (the ids of the story's turns) is required to accept a summary.", members: ids };
        if (err instanceof Stale) return { status: 409, code: "stale", message: err.message, members: ids };
        throw err;
    }
};
