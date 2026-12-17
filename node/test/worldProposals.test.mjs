// V2-S7: the validator that turns model output into proposals (utils/worldProposals.js), one test per rule, and the proposals.json / settings validators.
import "./helpers.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { buildProposals } from "../utils/worldProposals.js";
import { validatePlotPoints } from "../utils/plotPointValidator.js";
import { validateResourceBody } from "../utils/validator.js";
import { WorldLimits, PlotPointLimits } from "../utils/constants.js";
import { mergeProposals } from "../routes/world.js";
import { buildExtractionMessages, extractionSchema } from "../utils/worldExtract.js";
import { proposedUnits } from "../scripts/score-model.mjs";
import { character, location, storyByte, gameState, quest, objective } from "./plotPointFixtures.mjs";

const NOW = "2026-12-17T10:00:00.000Z";
const TURN = "t_turn0009";
let n = 0;
const newId = (prefix) => prefix + String(++n).padStart(8, "0");
const mira = character("pp_mira0001", { name: "Mira", aliases: ["the ranger"], skills: ["archery"] });
const bram = character("pp_bram0001", { name: "Bram", locked: true });
const mill = location("pp_mill0001", { name: "Old Mill" });
const harbor = location("pp_harb0001", { name: "Harbor" });
const q1 = quest("q_quest001", { name: "Find the key", objectives: [objective("o_obj00001"), objective("o_obj00002", { text: "Ask Mira", state: "done" })] });
const qLocked = quest("q_lock0001", { name: "Secret", locked: true });
const qDone = quest("q_done0001", { name: "Done", state: "Completed" });
const base = () => ({
  plotpoints: [mira, bram, mill, harbor, storyByte("pp_byte0001", { plot: "They met." })],
  gamestate: gameState({ currentLocationId: "pp_mill0001", presentCharacterIds: ["pp_mira0001"], revision: 4 }),
  quests: [q1, qLocked, qDone],
});
const build = (ops, state = base()) => buildProposals(state, { ops }, { turnId: TURN, now: NOW, newId });
const reasons = (r) => r.dropped.map((d) => d.reason);
const only = (r) => { assert.equal(r.proposals.length, 1, JSON.stringify(r)); return r.proposals[0]; };

test("a valid set_game_state becomes one time proposal with only the changed fields, no baseRev, and a delta that remembers the old value", () => {
  const p = only(build([{ op: "set_game_state", timeOfDay: "Night", day: "Third day", year: "" }]));
  assert.deepEqual(p.change, { file: "gamestate", op: "set", target: "gamestate", value: { timeOfDay: "Night" } });
  assert.deepEqual(p.delta, { kind: "time", to: { timeOfDay: "Night" }, from: { timeOfDay: "Evening" } });
  assert.equal(p.baseRev, null);
  assert.equal(p.status, "pending");
  assert.equal(p.turnId, TURN);
  assert.equal(p.groupId, "");
  assert.match(p.id, /^pr_/);
});

test("unknown ids are dropped and listed", () => {
  const r = build([
    { op: "set_location", locationId: "pp_nope0001" }, { op: "character_enters", characterId: "pp_nope0002" },
    { op: "update", id: "pp_nope0003", age: "5" }, { op: "set_quest_state", questId: "q_nope0001", state: "Completed" },
    { op: "set_location", locationId: "pp_mira0001" }, // a character is not a location
    { op: "set_location", locationId: "__proto__" }, { op: "update", id: "constructor", age: "5" },
  ]);
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(reasons(r), Array(7).fill("unknown_id"));
  assert.deepEqual(r.dropped.map((d) => d.index), [0, 1, 2, 3, 4, 5, 6]);
});

test("deletes and unknown ops are dropped", () => {
  const r = build([{ op: "delete", id: "pp_mira0001" }, { op: "archive", id: "pp_mira0001" }, { op: "remove_quest", questId: "q_quest001" }, { op: "explode" }, { op: "" }, {}, "text", null, 5, []]);
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(reasons(r).slice(0, 5), ["delete_not_allowed", "delete_not_allowed", "delete_not_allowed", "unknown_op", "unknown_op"]);
  assert.equal(r.dropped.length, 10); // the first 8 are read, the other 2 are over the limit
});

test("locked items cannot be changed: plot points and quests", () => {
  const r = build([
    { op: "update", id: "pp_bram0001", age: "40" },
    { op: "create", type: "character", name: "Bram", age: "40" }, // a create of a locked name becomes an update of it, which is dropped
    { op: "set_quest_state", questId: "q_lock0001", state: "Completed" }, { op: "add_objective", questId: "q_lock0001", text: "x" },
  ]);
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(reasons(r), ["locked", "locked", "locked", "locked"]);
});

test("archived items cannot be targeted", () => {
  const state = base();
  state.plotpoints.push(location("pp_arch0001", { name: "Gone", archived: true }));
  const r = build([{ op: "set_location", locationId: "pp_arch0001" }, { op: "update", id: "pp_arch0001", ambience: "x" }], state);
  assert.deepEqual(reasons(r), ["archived", "archived"]);
});

test("at most 8 ops are read; the rest are dropped with over_op_limit", () => {
  const ops = Array.from({ length: 12 }, (_, i) => ({ op: "add_objective", questId: "q_quest001", text: `Objective ${i}` }));
  const r = build(ops);
  // 8 ops read, but a quest holds only 10 objectives (2 already there): 8 are added, each as a proposal of its own
  assert.equal(r.proposals.length, 8);
  assert.ok(r.proposals.every((p) => p.delta.kind === "add_objective"));
  assert.equal(reasons(r).filter((x) => x === "over_op_limit").length, 4);
  assert.deepEqual(r.dropped.map((d) => d.index), [8, 9, 10, 11]);
});

test("at most 3 creates per turn; the 4th is dropped; a create that becomes an update does not count", () => {
  const four = ["A", "B", "C", "D"].map((name) => ({ op: "create", type: "location", name: `Place ${name}` }));
  const r = build(four);
  assert.equal(r.proposals.length, 3);
  assert.deepEqual(reasons(r), ["over_create_limit"]);
  const mixed = build([{ op: "create", type: "location", name: "Place A" }, { op: "create", type: "location", name: "Place B" }, { op: "create", type: "character", name: "Mira", age: "31" }, { op: "create", type: "location", name: "Place C" }]);
  assert.equal(mixed.proposals.length, 4); // 3 creates + 1 update
  assert.equal(mixed.dropped.length, 0);
});

test("a create of an existing name becomes an update (case-insensitive, same type)", () => {
  const p = only(build([{ op: "create", type: "character", name: "  mira ", age: "31", skills: ["tracking"] }]));
  assert.equal(p.change.op, "update");
  assert.equal(p.change.target, "pp_mira0001");
  assert.equal(p.change.baseRev, 1);
  assert.equal(p.change.value.age, "31");
  assert.equal(p.change.value.name, "Mira");
  // the same name of another type is a new item
  const q = only(build([{ op: "create", type: "location", name: "Mira" }]));
  assert.equal(q.change.op, "create");
});

test("list fields are appended, never replaced; duplicates are skipped; the cap holds", () => {
  const p = only(build([{ op: "update", id: "pp_mira0001", skills: ["Archery", "tracking"], aliases: ["Mira the Bold"] }]));
  assert.deepEqual(p.change.value.skills, ["archery", "tracking"]);
  assert.deepEqual(p.change.value.aliases, ["the ranger", "Mira the Bold"]);
  const state = base();
  state.plotpoints[0] = character("pp_mira0001", { name: "Mira", skills: ["a", "b", "c", "d", "e", "f", "g"] });
  const r = build([{ op: "update", id: "pp_mira0001", skills: ["h", "i", "j"] }], state);
  assert.equal(only(r).change.value.skills.length, 8);
  assert.deepEqual(r.dropped.map((d) => [d.reason, d.partial]), [["list_full", true]]);
});

test("a change that alters nothing is dropped as no_change", () => {
  const r = build([
    { op: "set_game_state", timeOfDay: "Evening", day: "Third day", year: "412" }, { op: "set_location", locationId: "pp_mill0001" },
    { op: "character_enters", characterId: "pp_mira0001" }, { op: "character_leaves", characterId: "pp_bram0001" },
    { op: "update", id: "pp_mira0001", skills: ["archery"], age: "" }, { op: "set_quest_state", questId: "q_quest001", state: "Active" },
    { op: "add_objective", questId: "q_quest001", text: "look in the MILL" }, { op: "create", type: "story_byte", plot: "they met." },
  ]);
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(reasons(r), Array(8).fill("no_change"));
});

test("two identical ops in one turn give one proposal; ops that cancel each other give none", () => {
  const twice = build([{ op: "set_location", locationId: "pp_harb0001" }, { op: "set_location", locationId: "pp_harb0001" }]);
  assert.equal(only(twice).delta.to, "pp_harb0001");
  assert.deepEqual(reasons(twice), ["no_change"]);
  const back = build([{ op: "character_leaves", characterId: "pp_mira0001" }, { op: "character_enters", characterId: "pp_mira0001" }]);
  assert.equal(back.proposals.length, 0);
  assert.deepEqual(reasons(back), ["no_change"]);
});

test("quest states never go backwards; a finished quest takes no new objective; objectives move pending to done or failed only", () => {
  const r = build([
    { op: "set_quest_state", questId: "q_done0001", state: "Active" }, { op: "set_quest_state", questId: "q_done0001", state: "Failed" },
    { op: "set_quest_state", questId: "q_quest001", state: "Inactive" }, { op: "add_objective", questId: "q_done0001", text: "More" },
    { op: "set_objective_state", questId: "q_quest001", objectiveId: "o_obj00002", state: "failed" }, { op: "set_objective_state", questId: "q_quest001", objectiveId: "o_obj00002", state: "pending" },
    { op: "set_objective_state", questId: "q_quest001", objectiveId: "o_nope0001", state: "done" },
  ]);
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(reasons(r), ["backwards_state", "backwards_state", "backwards_state", "quest_finished", "backwards_state", "invalid", "unknown_id"]);
  const two = build([{ op: "set_quest_state", questId: "q_quest001", state: "Completed" }, { op: "set_objective_state", questId: "q_quest001", objectiveId: "o_obj00001", state: "done" }]);
  assert.equal(two.proposals.length, 2); // the owner decides each on its own
  const [st, ob] = two.proposals;
  assert.deepEqual(st.delta, { kind: "quest_state", to: "Completed", from: "Active" });
  assert.equal(st.change.value.state, "Completed");
  assert.equal(st.change.value.objectives[0].state, "pending"); // only its own part is applied
  assert.deepEqual(ob.delta, { kind: "objective_state", objectiveId: "o_obj00001", to: "done", from: "pending" });
  assert.equal(ob.change.value.state, "Active");
  assert.equal(ob.change.value.objectives[0].state, "done");
  assert.deepEqual([st.kinds, ob.kinds], [["set_quest_state"], ["set_objective_state"]]);
});

test("a create location plus a move there share one groupId, creates first, the game state last", () => {
  const r = build([
    { op: "create", type: "location", ref: "new1", name: "The Harbour Inn", ambience: "Loud." },
    { op: "set_location", locationId: "new1" },
    { op: "create", type: "character", ref: "new2", name: "Tom" },
    { op: "character_enters", characterId: "new2" },
  ]);
  assert.equal(r.proposals.length, 4); // two creates, the move, the entrance: each on its own
  assert.deepEqual(r.proposals.map((p) => p.change.op), ["create", "create", "set", "set"]);
  const ids = new Set(r.proposals.map((p) => p.groupId));
  assert.equal(ids.size, 2); // the location + the move are one group, the character + the entrance another
  for (const id of ids) { assert.match(id, /^[A-Za-z0-9_-]{1,100}$/); assert.notEqual(id, ""); }
  const [loc, chr, move, enter] = r.proposals;
  assert.equal(move.delta.to, loc.change.target);
  assert.equal(enter.delta.id, chr.change.target);
  assert.equal(loc.groupId, move.groupId);
  assert.equal(chr.groupId, enter.groupId);
  assert.notEqual(loc.groupId, chr.groupId);
});

test("a create and a move to an existing place do not form a group; a lone create has no groupId", () => {
  const r = build([{ op: "set_location", locationId: "pp_harb0001" }, { op: "create", type: "location", name: "Cellar" }]);
  assert.equal(r.proposals.length, 2);
  assert.deepEqual(r.proposals.map((p) => p.groupId), ["", ""]);
});

test("if the create of a linked group is dropped, what points at it is dropped too", () => {
  const r = build([{ op: "create", type: "location", ref: "new1", name: "" }, { op: "set_location", locationId: "new1" }]);
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(reasons(r), ["invalid", "unknown_id"]);
});

test("a linked batch id that names an existing item after a create became an update", () => {
  const r = build([{ op: "create", type: "location", ref: "new1", name: "harbor", ambience: "Gulls." }, { op: "set_location", locationId: "new1" }]);
  assert.equal(r.proposals.length, 2);
  assert.deepEqual(r.proposals.map((p) => p.change.op), ["update", "set"]);
  assert.equal(r.proposals[1].delta.to, "pp_harb0001");
  assert.deepEqual(r.proposals.map((p) => p.groupId), ["", ""]);
});

test("the shared validator rejects a 4th pinned Character in an update", () => {
  const state = base();
  state.plotpoints = [
    character("pp_pin00001", { name: "A", pinned: true }), character("pp_pin00002", { name: "B", pinned: true }), character("pp_pin00003", { name: "C", pinned: true }),
    mira, mill,
  ];
  state.gamestate = gameState({ revision: 1 });
  const r = build([{ op: "update", id: "pp_mira0001", pinned: true }], state);
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(reasons(r), ["pinned_limit"]);
  assert.match(r.dropped[0].detail, /at most 3/);
  state.plotpoints[2] = character("pp_pin00003", { name: "C", pinned: false });
  assert.equal(only(build([{ op: "update", id: "pp_mira0001", pinned: true }], state)).change.value.pinned, true);
});

test("over-long or invalid values are dropped by the shared validators, not stored", () => {
  const r = build([
    { op: "create", type: "location", name: "n".repeat(81) }, { op: "update", id: "pp_mira0001", appearance: "x".repeat(601) },
    { op: "set_game_state", day: "d".repeat(81) }, { op: "add_objective", questId: "q_quest001", text: "t".repeat(201) },
  ]);
  assert.equal(r.proposals.length, 0);
  assert.deepEqual(reasons(r), Array(4).fill("invalid"));
});

test("proposals are in /api/changes format and a created item passes the shared validators", () => {
  const p = only(build([{ op: "create", type: "character", name: "Tom", aliases: ["Tommy"], skills: ["x".repeat(41), "ok"] }]));
  assert.equal(p.change.op, "create");
  assert.equal(p.change.value.source, "ai");
  assert.equal(p.baseRev, null);
  assert.deepEqual(p.change.value.skills, ["ok"]); // an over-long list item is left out
  assert.equal(validatePlotPoints([...base().plotpoints, p.change.value]), null);
});

test("a created Story Byte takes the current time and links existing characters; made-up ids are left out", () => {
  const r = build([{ op: "create", type: "story_byte", plot: "Mira found a key.", locationId: "pp_mill0001", characterIds: ["pp_mira0001", "pp_made0001", "__proto__"] }]);
  const p = only(r);
  assert.deepEqual(p.change.value.timestamp, { year: "412", day: "Third day", timeOfDay: "Evening" });
  assert.deepEqual(p.change.value.characterIds, ["pp_mira0001"]);
  assert.equal(p.change.value.turnId, TURN);
  assert.deepEqual(r.dropped.map((d) => [d.reason, d.partial]), [["unknown_id", true], ["unknown_id", true]]);
});

test("a created quest and its objectives get ids; a create of an existing quest name only appends objectives", () => {
  const p = only(build([{ op: "create_quest", name: "Cross the river", description: "d", objectives: ["Find a boat", "Find a boat", "Pay the ferryman"] }]));
  assert.equal(p.change.value.state, "Active");
  assert.equal(p.change.value.source, "ai");
  assert.deepEqual(p.change.value.objectives.map((o) => o.text), ["Find a boat", "Pay the ferryman"]);
  assert.match(p.change.value.objectives[0].id, /^o_/);
  const same = only(build([{ op: "create_quest", name: "find the KEY", objectives: ["Look in the mill", "Check the well"] }]));
  assert.equal(same.change.op, "update");
  assert.deepEqual(same.change.value.objectives.map((o) => o.text), ["Look in the mill", "Ask Mira", "Check the well"]);
});

test("one change per item: several ops on one quest or one character merge", () => {
  const r = build([{ op: "update", id: "pp_mira0001", age: "30" }, { op: "update", id: "pp_mira0001", goal: "Find the road" }, { op: "add_objective", questId: "q_quest001", text: "A" }, { op: "set_quest_state", questId: "q_quest001", state: "Completed" }]);
  assert.equal(r.proposals.length, 3); // one update for Mira; the objective and the state change of the quest are separate
  const mira2 = r.proposals.find((p) => p.change.target === "pp_mira0001");
  assert.equal(mira2.change.value.age, "30");
  assert.equal(mira2.change.value.goal, "Find the road");
  assert.deepEqual(mira2.kinds, ["update"]);
});

test("prototype keys and hostile shapes in the output never throw and never reach the result", () => {
  const evil = JSON.parse('{"ops":[{"op":"update","id":"pp_mira0001","__proto__":{"locked":true},"constructor":{"x":1},"age":"31","skills":{"length":1e9},"aliases":"nope"},{"__proto__":{"op":"create"}},{"op":"create","type":"__proto__","name":"x"},{"op":"create","type":"location","name":["a"]}]}');
  const r = buildProposals(base(), evil, { turnId: TURN, now: NOW, newId });
  assert.equal(r.proposals.length, 1);
  assert.equal(r.proposals[0].change.value.age, "31");
  assert.equal(({}).locked, undefined);
  assert.equal(Object.hasOwn(r.proposals[0].change.value, "constructor"), false);
});

test("anything at all as model output gives no proposals and no exception", () => {
  for (const out of [null, undefined, 5, "text", [], {}, { ops: null }, { ops: "x" }, { ops: {} }, { ops: [[[[]]]] }, { ops: Array(100000).fill(1) }, { ops: [{ op: "create", type: "location", name: "x", aliases: Array(1e5).fill("a") }] }]) {
    const r = buildProposals(base(), out, { turnId: TURN, now: NOW, newId });
    assert.ok(Array.isArray(r.proposals) && Array.isArray(r.dropped));
    assert.ok(r.dropped.length <= WorldLimits.droppedListMax + 1);
  }
  // a broken state also gives a plain answer
  const r = buildProposals({}, { ops: [{ op: "set_game_state", day: "x" }] }, { turnId: TURN, now: NOW, newId });
  assert.deepEqual(r.proposals, []);
  assert.equal(r.dropped[0].reason, "internal_error");
});

test("the dropped list is capped but the count is kept", () => {
  const r = build(Array.from({ length: 500 }, () => ({ op: "delete" })));
  assert.equal(r.droppedTotal, 8 + 492);
  assert.ok(r.dropped.length <= WorldLimits.droppedListMax);
});

test("the state is never changed by a build", () => {
  const state = base();
  const copy = JSON.stringify(state);
  build([{ op: "create", type: "location", ref: "new1", name: "X" }, { op: "set_location", locationId: "new1" }, { op: "update", id: "pp_mira0001", age: "9" }], state);
  assert.equal(JSON.stringify(state), copy);
});

// ---- proposals.json and the world settings ----

const stored = (extra = {}) => ({
  id: "pr_abcd1234", turnId: "t_turn0001", createdAt: NOW, groupId: "", baseRev: null, status: "pending", kinds: ["set_location"],
  change: { file: "gamestate", op: "set", target: "gamestate", value: { currentLocationId: "pp_mill0001" } }, delta: { kind: "location", to: "pp_mill0001", from: "" }, ...extra,
});

test("proposals.json: the validator accepts built proposals and refuses broken ones", () => {
  assert.equal(validateResourceBody("proposals", []), null);
  assert.equal(validateResourceBody("proposals", [stored()]), null);
  assert.equal(validateResourceBody("proposals", build([{ op: "create", type: "location", ref: "new1", name: "X" }, { op: "set_location", locationId: "new1" }]).proposals), null);
  const bad = [
    { status: "accepted" }, { id: "x" }, { turnId: "turn" }, { change: null }, { baseRev: 4 }, { delta: undefined }, { delta: { kind: "enter" } }, { delta: { kind: "quest_state", to: "Active", from: "Inactive" } }, { delta: { kind: "location", to: "a", from: "b", extra: 1 } },
    { change: { file: "gamestate", op: "set", target: "gamestate", baseRev: 4, value: {} } }, { change: { file: "summary", op: "set", target: "x", baseRev: 1, value: {} } },
    { change: { file: "plotpoints", op: "delete", target: "pp_x", baseRev: 1 } }, { extra: 1 }, { groupId: "a b" }, { kinds: "x" },
  ];
  for (const e of bad) assert.match(validateResourceBody("proposals", [stored(e)]) ?? "", /Invalid proposals/, JSON.stringify(e));
  assert.match(validateResourceBody("proposals", [stored(), stored()]), /duplicate id/);
  assert.match(validateResourceBody("proposals", {}), /expected an array/);
  assert.match(validateResourceBody("proposals", Array.from({ length: 501 }, (_, i) => stored({ id: `pr_${String(i).padStart(8, "0")}` }))), /at most 500/);
});

test("world settings are validated and optional", () => {
  const ok = (extra) => validateResourceBody("settings", { ollamaModel: "m", ...extra });
  assert.equal(ok({}), null);
  assert.equal(ok({ worldUpdates: "off", worldModel: "qwen3:8b", summaryModel: "" }), null);
  for (const v of ["off", "manual", "review"]) assert.equal(ok({ worldUpdates: v }), null);
  for (const extra of [{ worldUpdates: "auto" }, { worldUpdates: 1 }, { worldModel: 5 }, { worldModel: "x".repeat(201) }, { summaryModel: null }, { worldModel: "a\nb" }]) assert.match(ok(extra) ?? "", /Invalid settings/, JSON.stringify(extra));
});

// ---- review round 1 ----

test("N2: a create whose name differs only in spacing, zero-width characters, a trailing dot, width or accent form becomes an update", () => {
  const state = base();
  state.plotpoints.push(character("pp_mara0001", { name: "Mara Voss" }), character("pp_cafe0001", { name: "Caf\u00e9 Owner" }));
  const variants = [
    ["two spaces", "Mara  Voss"], ["no-break space", "Mara\u00a0Voss"], ["tab", "Mara\tVoss"], ["zero-width space", "Ma\u200bra Voss"], ["zero-width joiner and BOM", "\ufeffMara\u200d Voss"],
    ["trailing dot", "Mara Voss."], ["fullwidth letters", "\uff2d\uff21\uff32\uff21 Voss"], ["NFD accent", "Cafe\u0301 Owner"], ["case and edge spaces", "  MARA voss  "],
  ];
  for (const [label, name] of variants) {
    const p = only(build([{ op: "create", type: "character", name, age: "41" }], state));
    assert.equal(p.change.op, "update", label);
    assert.ok(["pp_mara0001", "pp_cafe0001"].includes(p.change.target), label);
  }
  // a stored name with a zero-width character is compared in the same form
  state.plotpoints.push(character("pp_zero0001", { name: "Tom\u200b Reed" }));
  assert.equal(only(build([{ op: "create", type: "character", name: "Tom Reed", age: "9" }], state)).change.target, "pp_zero0001");
  assert.equal(only(build([{ op: "create", type: "character", name: "Mara Vossen" }], state)).change.op, "create"); // a different name is still new
  // the same form is used for list items and quest names
  const dup = build([{ op: "update", id: "pp_mira0001", skills: ["Archery.", "ARCHERY", "tracking\u200b"] }]);
  assert.deepEqual(only(dup).change.value.skills, ["archery", "tracking"]);
  assert.equal(only(build([{ op: "create_quest", name: "Find  the key.", objectives: ["Check the well"] }])).change.op, "update");
});

test("N4: every free text field of the extraction schema has a length limit that the validator also accepts; lists are capped", () => {
  const props = extractionSchema.properties.ops.items.properties;
  for (const [name, def] of Object.entries(props)) {
    if (def.enum) continue;
    if (def.type === "array") { assert.equal(def.maxItems, 8, name); assert.ok(def.items.maxLength <= PlotPointLimits.listItemMax, name); continue; }
    assert.ok(Number.isInteger(def.maxLength) && def.maxLength <= PlotPointLimits.textMax, name);
  }
  assert.equal(props.name.maxLength, PlotPointLimits.nameMax);
  assert.equal(props.goal.maxLength, PlotPointLimits.textMax);
  assert.equal(props.text.maxLength, 200);
});

test("N6: a declined member of a linked group blocks the whole group when it is proposed again", () => {
  const ops = [{ op: "create", type: "location", ref: "new1", name: "Cellar" }, { op: "set_location", locationId: "new1" }];
  const first = build(ops).proposals;
  const declined = first.filter((p) => p.change.op === "create").map((p) => ({ ...p, turnId: "t_turn0001", status: "declined" })); // only the create was declined
  assert.equal(declined.length, 1);
  const again = build(ops).proposals;
  assert.equal(again.length, 2);
  const m = mergeProposals(declined, again, TURN, ["t_turn0001", TURN]);
  assert.equal(m.kept.length, 0); // the move goes with its create
  assert.equal(m.dropped.length, 2);
  // an unrelated change of the same turn is kept
  const other = build([...ops, { op: "set_game_state", timeOfDay: "Night" }]).proposals;
  assert.equal(mergeProposals(declined, other, TURN, ["t_turn0001", TURN]).kept.length, 1);
});

test("N6: a card is mentioned by whole words only (Mar is not in Marble), and at most 12 cards go into the prompt", () => {
  const state = base();
  state.plotpoints = [character("pp_mar00001", { name: "Mar" }), character("pp_bram0001", { name: "Bram" }), ...state.plotpoints.filter((p) => p.id === "pp_mill0001")];
  const prompt = (text) => buildExtractionMessages(state, { playerText: "", replyText: text })[1].content;
  assert.doesNotMatch(prompt("A marble statue stands here. Brambles grow."), /pp_mar00001|pp_bram0001/);
  assert.match(prompt("Mar nods. Then Bram, laughing."), /pp_mar00001/);
  assert.match(prompt("Mar nods. Then Bram, laughing."), /pp_bram0001/);
  const many = base();
  many.plotpoints = Array.from({ length: 20 }, (_, i) => character(`pp_card${String(i).padStart(4, "0")}`, { name: `Person${String.fromCharCode(97 + i)}` }));
  many.gamestate = gameState({ currentLocationId: "", presentCharacterIds: [] });
  const text = many.plotpoints.map((c) => c.name).join(", ");
  const lines = buildExtractionMessages(many, { playerText: "", replyText: text })[1].content.split("\n").filter((l) => /\(character, id /.test(l));
  assert.equal(lines.length, WorldLimits.cardsMax);
});

test("N1: quest proposals of one quest are scored as one unit by the scoring kit", () => {
  const r = build([{ op: "add_objective", questId: "q_quest001", text: "Tell Mira" }, { op: "set_objective_state", questId: "q_quest001", objectiveId: "o_obj00001", state: "done" }, { op: "set_quest_state", questId: "q_quest001", state: "Completed" }]);
  assert.equal(r.proposals.length, 3);
  const units = proposedUnits(r.proposals, base());
  assert.equal(units.length, 1);
  assert.equal(units[0].state, "Completed");
  assert.deepEqual(units[0].objectives.map((o) => [o.text, o.state]), [["Look in the mill", "done"], ["Ask Mira", "done"], ["Tell Mira", "pending"]]);
});
