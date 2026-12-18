// Turns the model's extraction output into proposals (V2_PLAN §1.2, §5 "Extraction ops" and "Validator limits"). Pure: no file access, no Ollama.
//   buildProposals(state, output, { turnId, now, newId }) -> { proposals, dropped, droppedTotal }
// state: { plotpoints, gamestate, quests } as stored. output: whatever JSON the model returned (anything at all; this never throws).
// The ops run one after another on a working copy. After each op the touched file is checked with the shared validators (plotPointValidator,
// worldValidator), so a change that would make a file invalid (a 4th pinned Character, a too-long name, a pointer to nothing) is dropped, not stored.
// What the model says is data: fields are read as own properties only, ids are looked up in Maps, and every stored value is rebuilt from checked parts.
// At the end one change per touched item is emitted, in /api/changes format, so Accept can send it as it is.
import { isDeepStrictEqual } from "node:util";
import { WorldLimits as W, PlotPointLimits as L, QuestLimits as Q, GameStateLimits as G } from "./constants.js";
import { validatePlotPoints } from "./plotPointValidator.js";
import { validateGameState, validateQuests, checkGameStatePointers } from "./worldValidator.js";

const clone = (v) => JSON.parse(JSON.stringify(v));
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const get = (o, k) => (isObj(o) && Object.hasOwn(o, k) ? o[k] : undefined);
const ZeroWidth = /[\u200b-\u200d\u2060\ufeff]/g;
const str = (o, k) => { const v = get(o, k); return typeof v === "string" ? v.replace(ZeroWidth, "").trim() : ""; };
// Names and list items are compared in one canonical form: NFKC (fullwidth, NFD accents), no zero-width characters, one plain space between words, no trailing dot, lower case.
// shortcut: accents are kept ("Cafe" and "Café" differ); an extra proposal costs the owner one decline. Fold diacritics if that turns out common.
const norm = (s) => s.normalize("NFKC").replace(ZeroWidth, "").replace(/\s+/g, " ").trim().replace(/\.+$/, "").trim().toLowerCase();
// A list from the model: strings only, trimmed, not blank, not too long, no repeats (case-insensitive). At most W.inputListMax entries are looked at.
const strList = (o, k, itemMax) => {
    const v = get(o, k);
    if (!Array.isArray(v)) return [];
    const out = [];
    for (const x of v.slice(0, W.inputListMax)) {
        if (typeof x !== "string") continue;
        const t = x.replace(ZeroWidth, "").trim();
        if (t !== "" && t.length <= itemMax && !out.some((y) => norm(y) === norm(t))) out.push(t);
    }
    return out;
};
const RefPattern = /^[A-Za-z0-9_-]{1,40}$/;
const RankOf = { Inactive: 0, Active: 1, Completed: 2, Failed: 2 };

class Drop extends Error {
    constructor(reason, detail = "") { super(reason); this.reason = reason; this.detail = detail; }
}
const drop = (reason, detail) => { throw new Drop(reason, detail); };

const CharacterScalars = ["age", "appearance", "goal", "description"];
const CharacterLists = ["aliases", "skills", "traits"];

export const buildProposals = (state, output, { turnId, now, newId }) => {
    const dropped = [];
    let droppedTotal = 0;
    const note = (entry) => { droppedTotal++; if (dropped.length < W.droppedListMax) dropped.push(entry); };
    try {
        return run(state, output, { turnId, now, newId }, note, dropped, () => droppedTotal);
    } catch (err) {
        // Never throws: an unexpected failure means no proposals, said plainly.
        console.error("buildProposals failed:", err);
        note({ index: -1, op: "", reason: "internal_error", detail: "The model output could not be read." });
        return { proposals: [], dropped, droppedTotal };
    }
};

const run = (state, output, { turnId, now, newId }, note, dropped, total) => {
    const original = { plotpoints: state.plotpoints, gamestate: state.gamestate, quests: state.quests };
    let work = clone(original);
    const refs = new Map(); // batch-local id ("new1") -> real id
    const created = new Set(); // `${file}:${id}` of items made in this batch
    const touched = new Set(); // `${file}:${target}`
    const kindsByNode = new Map();
    const gsOps = []; // game state ops that were kept, so a pair that cancels out can be said so
    const edges = []; // [nodeA, nodeB] pairs that must be accepted together
    let creates = 0;

    const ops = Array.isArray(get(output, "ops")) ? get(output, "ops") : [];
    const resolve = (v) => {
        const id = typeof v === "string" ? v.trim() : "";
        if (id === "") drop("unknown_id", "An id is missing.");
        return refs.get(id) ?? id;
    };
    const pp = (id) => work.plotpoints.find((x) => x.id === id);
    const quest = (id) => work.quests.find((x) => x.id === id);
    const need = (id, type) => {
        const item = pp(id);
        if (!item || item.type !== type) drop("unknown_id", `No ${type.replace("_", " ")} with the id '${String(id).slice(0, 60)}'.`);
        if (item.archived) drop("archived", `'${item.name ?? id}' is archived.`);
        return item;
    };
    const touch = (file, id, kind) => {
        const node = `${file}:${id}`;
        touched.add(node);
        if (!kindsByNode.has(node)) kindsByNode.set(node, new Set());
        kindsByNode.get(node).add(kind);
        return node;
    };
    const link = (a, b) => { if (created.has(a) || created.has(b)) edges.push([a, b]); };
    const check = (file) => {
        const bad = file === "plotpoints" ? validatePlotPoints(work.plotpoints) : file === "quests" ? validateQuests(work.quests) : validateGameState(work.gamestate) ?? checkGameStatePointers(work.gamestate, work.plotpoints);
        if (bad) drop(/characters may be pinned/.test(bad) ? "pinned_limit" : "invalid", bad);
    };
    const appendList = (current, add, max, partial) => {
        const out = [...current];
        for (const x of add) {
            if (out.some((y) => norm(y) === norm(x))) continue;
            if (out.length >= max) { partial("list_full", `A list was full (${max}); extra items were left out.`); break; }
            out.push(x);
        }
        return out;
    };
    const sameName = (list, type, name) => list.find((x) => !x.archived && (type === undefined || x.type === type) && typeof x.name === "string" && norm(x.name) === norm(name));

    ops.slice(0, W.opsMax).forEach((raw, index) => {
        const snapshot = clone(work);
        const savedTouched = new Set(touched);
        const savedKinds = new Map([...kindsByNode].map(([k, v]) => [k, new Set(v)]));
        const savedEdges = edges.length;
        const savedGsOps = gsOps.length;
        const savedCreated = new Set(created);
        const savedRefs = new Map(refs);
        const savedCreates = creates;
        const op = str(raw, "op");
        const partial = (reason, detail) => note({ index, op, reason, detail, partial: true });
        try {
            if (!isObj(raw)) drop("not_an_object", "The change is not an object.");
            applyOp(op);
            // V2-S14: the AI never sets or clears the Player Character flag. The field is never read; it is listed so the owner sees it was ignored.
            if ((op === "create" || op === "update") && Object.hasOwn(raw, "isPlayer")) partial("player_flag_ignored", "The AI may not set or clear the Player Character; that field was ignored.");
        } catch (err) {
            work = snapshot;
            touched.clear(); savedTouched.forEach((x) => touched.add(x));
            kindsByNode.clear(); savedKinds.forEach((v, k) => kindsByNode.set(k, v));
            edges.length = savedEdges;
            gsOps.length = savedGsOps;
            created.clear(); savedCreated.forEach((x) => created.add(x));
            refs.clear(); savedRefs.forEach((v, k) => refs.set(k, v));
            creates = savedCreates;
            if (err instanceof Drop) note({ index, op, reason: err.reason, detail: err.detail + ((op === "create" || op === "update") && isObj(raw) && Object.hasOwn(raw, "isPlayer") ? " The AI may not set or clear the Player Character." : "") });
            else { console.error("world op failed:", err); note({ index, op, reason: "internal_error", detail: "The change could not be read." }); }
        }

        function applyOp(kind) {
            if (!W.ops.includes(kind)) drop(/delete|remove|archive/i.test(kind) ? "delete_not_allowed" : "unknown_op", "The AI may not delete or use unknown changes.");
            if (kind === "set_game_state") {
                const changes = {};
                for (const k of ["timeOfDay", "day", "year"]) { const v = str(raw, k); if (v !== "" && v !== work.gamestate[k]) changes[k] = v; }
                if (Object.keys(changes).length === 0) drop("no_change", "Nothing differs from the current time, day and year.");
                Object.assign(work.gamestate, changes);
                check("gamestate");
                gsOps.push(kind);
            } else if (kind === "set_location") {
                const loc = need(resolve(get(raw, "locationId")), "location");
                if (work.gamestate.currentLocationId === loc.id) drop("no_change", "Already at that location.");
                work.gamestate.currentLocationId = loc.id;
                check("gamestate");
                gsOps.push(kind);
                link("gamestate:location", `plotpoints:${loc.id}`);
            } else if (kind === "character_enters" || kind === "character_leaves") {
                const c = need(resolve(get(raw, "characterId")), "character");
                const here = work.gamestate.presentCharacterIds.includes(c.id);
                if (kind === "character_enters") {
                    if (here) drop("no_change", `${c.name} is already present.`);
                    work.gamestate.presentCharacterIds.push(c.id);
                } else {
                    if (!here) drop("no_change", `${c.name} is not present.`);
                    work.gamestate.presentCharacterIds = work.gamestate.presentCharacterIds.filter((x) => x !== c.id);
                }
                check("gamestate");
                gsOps.push(kind);
                link(`gamestate:${kind === "character_enters" ? "enter" : "leave"}:${c.id}`, `plotpoints:${c.id}`);
            } else if (kind === "create") {
                doCreate();
            } else if (kind === "update") {
                const item = pp(resolve(get(raw, "id")));
                if (!item) drop("unknown_id", "No such item.");
                updateItem(item);
            } else if (kind === "create_quest") {
                doCreateQuest();
            } else {
                doQuestOp(kind);
            }
        }

        function updateItem(item) {
            if (item.archived) drop("archived", `'${item.name ?? item.id}' is archived.`);
            if (item.locked) drop("locked", `'${item.name ?? item.id}' is locked.`);
            const before = clone(item);
            if (item.type !== "story_byte") {
                for (const k of item.type === "character" ? CharacterScalars : ["ambience"]) { const v = str(raw, k); if (v !== "") item[k] = v; }
                for (const k of item.type === "character" ? CharacterLists : ["aliases"]) item[k] = appendList(item[k], strList(raw, k, L.listItemMax), L.listMax, partial);
                if (item.type === "character" && !item.isPlayer && typeof get(raw, "pinned") === "boolean") item.pinned = get(raw, "pinned");
            } else {
                const plot = str(raw, "plot");
                if (plot !== "") item.plot = plot;
                if (str(raw, "locationId") !== "") item.locationId = need(resolve(get(raw, "locationId")), "location").id;
                item.characterIds = appendList(item.characterIds, charIds(partial), L.listMax, partial);
            }
            if (isDeepStrictEqual(before, item)) drop("no_change", "Nothing differs from what is stored.");
            check("plotpoints");
            touch("plotpoints", item.id, "update");
            if (item.type === "story_byte") linkStoryByte(item);
        }

        // Existing characters only; ids the model made up are left out of the list (the rest of the change is kept).
        function charIds(partialFn) {
            const out = [];
            const v = get(raw, "characterIds");
            for (const x of Array.isArray(v) ? v.slice(0, W.inputListMax) : []) {
                const id = typeof x === "string" ? (refs.get(x.trim()) ?? x.trim()) : "";
                const c = pp(id);
                if (c?.type === "character" && !c.archived) { if (!out.includes(id)) out.push(id); } else partialFn("unknown_id", "A character id that does not exist was left out.");
            }
            return out;
        }
        function linkStoryByte(item) {
            const me = `plotpoints:${item.id}`;
            if (item.locationId) link(me, `plotpoints:${item.locationId}`);
            for (const c of item.characterIds) link(me, `plotpoints:${c}`);
        }

        function doCreate() {
            const type = str(raw, "type");
            if (!["character", "location", "story_byte"].includes(type)) drop("invalid", "A create needs a type: character, location or story_byte.");
            const ref = str(raw, "ref");
            if (ref !== "" && !RefPattern.test(ref)) drop("invalid", "The batch id is not valid.");
            const name = str(raw, "name");
            if (type !== "story_byte") {
                if (name === "") drop("invalid", "A create needs a name.");
                const existing = sameName(work.plotpoints, type, name);
                if (existing) {
                    // A create of a name that exists becomes an update of that item.
                    if (ref !== "") refs.set(ref, existing.id);
                    updateItem(existing);
                    return;
                }
            } else if (str(raw, "plot") === "") drop("invalid", "A Story Byte needs a plot.");
            else {
                const same = work.plotpoints.find((x) => x.type === "story_byte" && !x.archived && norm(x.plot) === norm(str(raw, "plot")));
                if (same) drop("no_change", "That Story Byte already exists.");
            }
            if (creates >= W.createsMax) drop("over_create_limit", `At most ${W.createsMax} new items per turn.`);
            const base = { id: newId("pp_"), type, rev: 1, locked: false, archived: false, sample: false, source: "ai", createdAt: now, updatedAt: now };
            let item;
            if (type === "character") {
                item = { ...base, name, aliases: strList(raw, "aliases", L.listItemMax).slice(0, L.listMax), age: str(raw, "age"), skills: strList(raw, "skills", L.listItemMax).slice(0, L.listMax),
                    traits: strList(raw, "traits", L.listItemMax).slice(0, L.listMax), appearance: str(raw, "appearance"), goal: str(raw, "goal"), description: str(raw, "description"), pinned: false };
            } else if (type === "location") {
                item = { ...base, name, aliases: strList(raw, "aliases", L.listItemMax).slice(0, L.listMax), ambience: str(raw, "ambience") };
            } else {
                const { year, day, timeOfDay } = work.gamestate;
                const locId = str(raw, "locationId") !== "" ? need(resolve(get(raw, "locationId")), "location").id : "";
                item = { ...base, plot: str(raw, "plot"), timestamp: { year, day, timeOfDay }, locationId: locId, characterIds: charIds(partial).slice(0, L.listMax), turnId };
            }
            work.plotpoints.push(item);
            check("plotpoints");
            creates++;
            if (ref !== "") refs.set(ref, item.id);
            created.add(`plotpoints:${item.id}`);
            touch("plotpoints", item.id, "create");
            if (type === "story_byte") linkStoryByte(item);
        }

        function doCreateQuest() {
            const ref = str(raw, "ref");
            if (ref !== "" && !RefPattern.test(ref)) drop("invalid", "The batch id is not valid.");
            const name = str(raw, "name");
            if (name === "") drop("invalid", "A quest needs a name.");
            const objectives = strList(raw, "objectives", Q.objectiveTextMax);
            const existing = sameName(work.quests, undefined, name);
            if (existing) {
                if (ref !== "") refs.set(ref, existing.id);
                if (existing.locked) drop("locked", `'${existing.name}' is locked.`);
                if (RankOf[existing.state] >= 2) drop("quest_finished", `'${existing.name}' is finished.`);
                const before = clone(existing);
                for (const text of objectives) {
                    if (!existing.objectives.some((o) => norm(o.text) === norm(text)) && existing.objectives.length < Q.objectivesMax) existing.objectives.push({ id: newId("o_"), text, state: "pending" });
                }
                if (isDeepStrictEqual(before, existing)) drop("no_change", "That quest already exists.");
                check("quests");
                touch("quests", existing.id, "update");
                return;
            }
            if (creates >= W.createsMax) drop("over_create_limit", `At most ${W.createsMax} new items per turn.`);
            const state = str(raw, "state") === "" ? "Active" : str(raw, "state");
            if (!["Inactive", "Active"].includes(state)) drop("invalid", "A new quest starts Inactive or Active.");
            const item = { id: newId("q_"), rev: 1, name, description: str(raw, "description"), state, objectives: objectives.slice(0, Q.objectivesMax).map((text) => ({ id: newId("o_"), text, state: "pending" })), locked: false, sample: false, source: "ai" };
            work.quests.push(item);
            check("quests");
            creates++;
            if (ref !== "") refs.set(ref, item.id);
            created.add(`quests:${item.id}`);
            touch("quests", item.id, "create_quest");
        }

        function doQuestOp(kind) {
            const q = quest(resolve(get(raw, "questId")));
            if (!q) drop("unknown_id", "No quest with that id.");
            if (q.locked) drop("locked", `'${q.name}' is locked.`);
            if (kind === "set_quest_state") {
                const next = str(raw, "state");
                if (!Object.hasOwn(RankOf, next)) drop("invalid", "Unknown quest state.");
                if (next === q.state) drop("no_change", "The quest is already in that state.");
                if (RankOf[next] <= RankOf[q.state]) drop("backwards_state", `A quest cannot go from ${q.state} to ${next}.`);
                q.state = next;
            } else if (kind === "add_objective") {
                const text = str(raw, "text");
                if (text === "") drop("invalid", "An objective needs text.");
                if (RankOf[q.state] >= 2) drop("quest_finished", `'${q.name}' is finished.`);
                if (q.objectives.some((o) => norm(o.text) === norm(text))) drop("no_change", "That objective already exists.");
                if (q.objectives.length >= Q.objectivesMax) drop("invalid", `A quest holds at most ${Q.objectivesMax} objectives.`);
                q.objectives.push({ id: newId("o_"), text, state: "pending" });
            } else {
                const oid = str(raw, "objectiveId");
                const o = q.objectives.find((x) => x.id === oid);
                if (!o) drop("unknown_id", "No objective with that id.");
                const next = str(raw, "state");
                if (!["done", "failed"].includes(next)) drop("invalid", "An objective becomes done or failed.");
                if (next === o.state) drop("no_change", "The objective is already in that state.");
                if (o.state !== "pending") drop("backwards_state", `An objective cannot go from ${o.state} to ${next}.`);
                o.state = next;
            }
            check("quests");
            touch("quests", q.id, kind);
        }
    });

    // Past the limit: listed (up to the list cap) and counted, never read.
    for (let i = W.opsMax; i < ops.length; i++) note({ index: i, op: str(ops[i], "op"), reason: "over_op_limit", detail: `At most ${W.opsMax} changes per turn.` });

    // ---- Emit the changes ----
    // One proposal per change the owner can decide alone: the time words together, the location, each character entering or leaving,
    // each quest state change, each new objective, each objective state change, and one per plot point item. They are compared with the
    // files as they were, so an op that was undone by a later one leaves nothing. A proposal that points at an item created in the same
    // answer is linked to it (same groupId); the rest stand alone. Game state and quest proposals carry a `delta` (see utils/proposalAccept.js).
    const emitted = []; // { node, change, kinds, delta? }
    const origPP = new Map(original.plotpoints.map((x) => [x.id, x]));
    const origQ = new Map(original.quests.map((x) => [x.id, x]));
    const g0 = original.gamestate;
    const g1 = work.gamestate;
    const gsChange = (value) => ({ file: "gamestate", op: "set", target: "gamestate", value });
    const timeTo = {};
    const timeFrom = {};
    for (const k of ["timeOfDay", "day", "year"]) if (g1[k] !== g0[k]) { timeTo[k] = g1[k]; timeFrom[k] = g0[k]; }
    if (Object.keys(timeTo).length > 0) emitted.push({ node: "gamestate:time", kinds: ["set_game_state"], change: gsChange(clone(timeTo)), delta: { kind: "time", to: timeTo, from: timeFrom } });
    if (g1.currentLocationId !== g0.currentLocationId) emitted.push({ node: "gamestate:location", kinds: ["set_location"], change: gsChange({ currentLocationId: g1.currentLocationId }), delta: { kind: "location", to: g1.currentLocationId, from: g0.currentLocationId } });
    for (const id of g1.presentCharacterIds) if (!g0.presentCharacterIds.includes(id)) emitted.push({ node: `gamestate:enter:${id}`, kinds: ["character_enters"], change: gsChange({ presentCharacterIds: [...g0.presentCharacterIds, id] }), delta: { kind: "enter", id } });
    for (const id of g0.presentCharacterIds) if (!g1.presentCharacterIds.includes(id)) emitted.push({ node: `gamestate:leave:${id}`, kinds: ["character_leaves"], change: gsChange({ presentCharacterIds: g0.presentCharacterIds.filter((x) => x !== id) }), delta: { kind: "leave", id } });
    if (gsOps.length > 0 && !emitted.some((e) => e.change.file === "gamestate")) note({ index: -1, op: [...new Set(gsOps)].join("+"), reason: "no_change", detail: "The changes cancel each other out." });
    for (const node of touched) {
        const [file, target] = [node.slice(0, node.indexOf(":")), node.slice(node.indexOf(":") + 1)];
        const kinds = [...kindsByNode.get(node)];
        const item = (file === "plotpoints" ? work.plotpoints : work.quests).find((x) => x.id === target);
        if (created.has(node)) { emitted.push({ node, kinds, change: { file, op: "create", target, value: clone(item) } }); continue; }
        const orig = (file === "plotpoints" ? origPP : origQ).get(target);
        if (isDeepStrictEqual(orig, item)) { note({ index: -1, op: kinds.join("+"), reason: "no_change", detail: "The changes cancel each other out." }); continue; }
        if (file === "plotpoints") { emitted.push({ node, kinds, change: { file, op: "update", target, baseRev: orig.rev, value: clone(item) } }); continue; }
        // An existing quest: one proposal per part. Each carries the whole quest with only its part applied (what the owner sees); Accept re-reads the quest.
        const part = (nodeKey, kind, delta, mutate) => {
            const value = clone(orig);
            mutate(value);
            emitted.push({ node: `${node}:${nodeKey}`, kinds: [kind], change: { file, op: "update", target, baseRev: orig.rev, value }, delta });
        };
        if (item.state !== orig.state) part("state", "set_quest_state", { kind: "quest_state", to: item.state, from: orig.state }, (v) => { v.state = item.state; });
        for (const o of item.objectives) {
            const was = orig.objectives.find((x) => x.id === o.id);
            if (!was) part(`add:${o.id}`, "add_objective", { kind: "add_objective", text: o.text, objectiveId: o.id }, (v) => { v.objectives.push(clone(o)); });
            else if (was.state !== o.state) part(`obj:${o.id}`, "set_objective_state", { kind: "objective_state", objectiveId: o.id, to: o.state, from: was.state }, (v) => { v.objectives.find((x) => x.id === o.id).state = o.state; });
        }
    }
    const order = { create: 0, update: 1, set: 2 };
    emitted.sort((a, b) => order[a.change.op] - order[b.change.op]);

    // ---- Groups: connected items where something was created ----
    const parent = new Map(emitted.map((e) => [e.node, e.node]));
    const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
    for (const [a, b] of edges) if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b));
    const members = new Map();
    for (const e of emitted) { const r = find(e.node); members.set(r, [...(members.get(r) ?? []), e]); }
    const groupOf = new Map();
    for (const [root, list] of members) if (list.length > 1 && list.some((e) => e.change.op === "create")) groupOf.set(root, "pg_" + newId("").slice(0, 8));
    const proposals = emitted.map((e) => ({
        id: newId("pr_"), turnId, createdAt: now, groupId: groupOf.get(find(e.node)) ?? "", change: e.change,
        baseRev: e.change.op === "create" || e.change.file === "gamestate" ? null : e.change.baseRev, status: "pending", kinds: e.kinds,
        ...(e.delta ? { delta: e.delta } : {}),
    }));
    return { proposals, dropped, droppedTotal: total() };
};
