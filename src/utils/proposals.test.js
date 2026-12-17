import { pendingCount, groupProposals, acceptableGroups, appliedEntriesOfTurn, describeProposal, turnPreview } from "./proposals";

const p = (id, extra = {}) => ({ id, turnId: "t_aaaaaaa1", groupId: "", status: "pending", kinds: [], change: { file: "gamestate", op: "set", target: "gamestate", value: {} }, ...extra });

test("pendingCount counts pending proposals only; stale, declined and members of a group with a stale member are not counted", () => {
  expect(pendingCount([p("a"), p("b", { status: "stale" }), p("c", { status: "declined" })])).toBe(1);
  expect(pendingCount([p("a", { groupId: "g_1" }), p("b", { groupId: "g_1", status: "stale" })])).toBe(0);
  expect(pendingCount([])).toBe(0);
});

test("groupProposals joins linked proposals; a stale member makes the group stale, all declined makes it declined", () => {
  const groups = groupProposals([p("a", { groupId: "g_1" }), p("x"), p("b", { groupId: "g_1", status: "stale" }), p("d", { groupId: "g_2", status: "declined" })]);
  expect(groups.map((g) => [g.members.map((m) => m.id), g.status])).toEqual([[["a", "b"], "stale"], [["x"], "pending"], [["d"], "declined"]]);
});

test("acceptableGroups is what Accept all applies: pending groups only", () => {
  const list = [p("a"), p("b", { status: "stale" }), p("c", { groupId: "g_1" }), p("d", { groupId: "g_1", status: "stale" })];
  expect(acceptableGroups(list).map((g) => g.key)).toEqual(["a"]);
});

test("appliedEntriesOfTurn lists applied entries of that turn, newest first", () => {
  const e = (id, turnId, status = "applied") => ({ id, turnId, status });
  expect(appliedEntriesOfTurn([e("1", "t1"), e("2", "t2"), e("3", "t1", "undone"), e("4", "t1")], "t1").map((x) => x.id)).toEqual(["4", "1"]);
  expect(appliedEntriesOfTurn(null, "t1")).toEqual([]);
});

describe("describeProposal", () => {
  const ctx = {
    plotPoints: [{ id: "pp_1", name: "Tavern", type: "location" }, { id: "pp_2", name: "Market", type: "location" }, { id: "pp_c", name: "Mira", type: "character", goal: "old goal", aliases: ["M"] }],
    quests: [{ id: "q_1", name: "Find the key", objectives: [{ id: "o_1", text: "Ask the smith", state: "pending" }] }],
    proposals: [],
  };
  const d = (delta, change = {}) => describeProposal(p("x", { kinds: ["k"], delta, change: { file: "gamestate", op: "set", target: "gamestate", value: {}, ...change } }), ctx);

  test("time shows each field before and after", () => {
    expect(d({ kind: "time", from: { timeOfDay: "Day" }, to: { timeOfDay: "Night" } }).rows).toEqual([{ label: "Time", before: "Day", after: "Night" }]);
  });
  test("location, enter and leave use the names", () => {
    expect(d({ kind: "location", from: "pp_1", to: "pp_2" }).rows[0]).toMatchObject({ before: "Tavern", after: "Market" });
    expect(d({ kind: "enter", id: "pp_c" }).title).toBe("Mira enters the scene");
    expect(d({ kind: "leave", id: "pp_c" }).title).toBe("Mira leaves the scene");
  });
  test("a location that a proposal of the list creates is named", () => {
    const create = p("n", { change: { file: "plotpoints", op: "create", target: "pp_new", value: { id: "pp_new", name: "Cellar", type: "location" } } });
    const move = p("m", { delta: { kind: "location", from: "pp_1", to: "pp_new" }, change: { file: "gamestate", op: "set", target: "gamestate", value: {} } });
    expect(describeProposal(move, { ...ctx, proposals: [create, move] }).rows[0].after).toBe("Cellar");
  });
  test("quest changes name the quest and objective", () => {
    const q = (delta) => d(delta, { file: "quests", op: "update", target: "q_1" });
    expect(q({ kind: "quest_state", from: "Active", to: "Completed" })).toMatchObject({ title: "Quest: Find the key", rows: [{ before: "Active", after: "Completed" }] });
    expect(q({ kind: "add_objective", text: "Open it", objectiveId: "o_2" }).rows[0]).toEqual({ label: "New objective", before: "", after: "Open it" });
    expect(q({ kind: "objective_state", objectiveId: "o_1", from: "pending", to: "done" }).rows[0].label).toBe('Objective "Ask the smith"');
  });
  test("a create lists its filled fields; an update lists changed fields only", () => {
    const create = describeProposal(p("c", { kinds: ["create"], change: { file: "plotpoints", op: "create", target: "pp_n", value: { id: "pp_n", rev: 1, type: "character", name: "Bo", aliases: [], goal: "win" } } }), ctx);
    expect(create.title).toBe("New character: Bo");
    expect(create.rows.map((r) => r.label)).toEqual(["name", "aliases", "goal"]);
    const update = describeProposal(p("u", { kinds: ["update"], change: { file: "plotpoints", op: "update", target: "pp_c", baseRev: 1, value: { ...ctx.plotPoints[2], goal: "new goal", rev: 2 } } }), ctx);
    expect(update.rows).toEqual([{ label: "goal", before: "old goal", after: "new goal" }]);
  });
  test("it shows the kinds", () => {
    expect(d({ kind: "enter", id: "pp_c" }).kinds).toEqual(["k"]);
  });
});

test("turnPreview names the turn, or says it was removed", () => {
  expect(turnPreview([{ id: "t1", text: "Hello there" }], "t1")).toBe("Hello there");
  expect(turnPreview([], "t1")).toBe("turn removed");
});
