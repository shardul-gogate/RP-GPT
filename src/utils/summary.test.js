import { planDraft, pickMergeRun, mergeDue, autoPaused, nextAutoSummary, pendingSummary, worldProposalsOnly, recentWords, summaryWords, resolveSummarySettings } from "./summary";
import { SummaryLimits } from "./constants";

const T0 = "2026-12-16T10:00:00.000Z";
const word = (n) => Array.from({ length: n }, () => "w").join(" ");
const mk = (n, words = 100, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: `t_turn${String(i + 1).padStart(4, "0")}`, role: i % 2 ? "assistant" : "user", text: word(words), createdAt: T0, updatedAt: T0, ...extra }));
const id = (i) => `t_turn${String(i).padStart(4, "0")}`;
const chapter = (i, from, to, text = "summary text", extra = {}) => ({ id: `c_chap${String(i).padStart(4, "0")}`, fromTurnId: id(from), toTurnId: id(to), text, updatedAt: T0, source: "ai", edited: false, rev: 1, ...extra });
// A budget of 1000 words: recentShare 0.6 means a draft is due above 600 words, and it aims at 300.
const settings = (extra = {}) => ({ contextBudgetWords: 1000, minRecentTurns: 3, ...extra });
const decline = (decidedAt, extra = {}) => ({ id: "pr_dec00001", turnId: id(1), createdAt: T0, groupId: "", baseRev: null, status: "declined", kinds: ["summary"], decidedAt, change: { file: "summary", op: "create", target: "c_x", value: {} }, ...extra });

describe("planDraft", () => {
  test("a draft never has more turns than the server takes, however short the turns are", () => {
    const turns = mk(600, 1);
    for (const auto of [true, false]) {
      const plan = planDraft(turns, [], settings({ contextBudgetWords: 500 }), { auto });
      expect(plan.turns.length).toBeGreaterThan(0);
      expect(plan.turns.length).toBeLessThanOrEqual(SummaryLimits.turnsMax);
    }
  });
  test("nothing is due at or below recentShare of the budget", () => {
    expect(planDraft(mk(6, 100), [], settings(), { auto: true })).toBeNull(); // 600 words = 0.6 exactly
    expect(planDraft(mk(7, 100), [], settings(), { auto: true })).not.toBeNull();
  });
  test("a draft never covers the last minRecentTurns turns", () => {
    // 13 turns, the last 3 stay: turn 10 is the last that may be covered (a reply, so the exchange is whole)
    expect(planDraft(mk(13, 100), [], settings(), { auto: false }).toTurnId).toBe(id(10));
    expect(planDraft(mk(13, 100), [], settings({ minRecentTurns: 5 }), { auto: false }).toTurnId).toBe(id(8));
    // with fewer turns than the floor, nothing can be summarized, however long they are
    expect(planDraft(mk(3, 5000), [], settings(), { auto: true })).toBeNull();
    expect(planDraft(mk(3, 5000), [], settings(), { auto: false })).toBeNull();
  });
  test("it aims at half of recentShare: 1200 recent words go down to about 300", () => {
    const turns = mk(12, 100);
    const plan = planDraft(turns, [], settings(), { auto: true });
    const kept = 1200 - plan.turns.length * 100;
    expect(kept).toBeLessThanOrEqual(300 + 100);
    expect(kept).toBeGreaterThan(300 - 100 - 100);
    expect(plan.turns).toHaveLength(8); // reaching 300 would take 9 turns, but the draft would end on the player's turn, so it stops one turn earlier
  });
  test("it stops once the rest is at or under half of recentShare, not at the floor", () => {
    // 1000 words, 600 is the trigger, 300 the aim: 7 turns would do (700 words), and the range ends on a reply, so turn 6.
    expect(planDraft(mk(10, 100), [], settings({ minRecentTurns: 1 }), { auto: true }).toTurnId).toBe(id(6));
  });
  test("after the draft the next turn does not trigger another", () => {
    const turns = mk(12, 100);
    const plan = planDraft(turns, [], settings(), { auto: true });
    const covered = [chapter(1, 1, Number(plan.toTurnId.slice(-4)))];
    const more = [...turns, ...mk(1, 100).map(() => ({ ...turns[0], id: id(13), role: "user", text: word(100) }))];
    expect(planDraft(more, covered, settings(), { auto: true })).toBeNull();
  });
  test("a draft covers at most about 1500 words; a bigger gap gives several drafts, one after another", () => {
    let chapters = [];
    const turns = mk(40, 100); // 4000 words
    const ranges = [];
    for (let i = 0; i < 10; i++) {
      const plan = planDraft(turns, chapters, settings({ contextBudgetWords: 1200 }), { auto: true });
      if (!plan) break;
      expect(plan.turns.reduce((n, t) => n + t.text.split(" ").length, 0)).toBeLessThanOrEqual(SummaryLimits.draftWordsMax);
      ranges.push(plan.turns.length);
      chapters = [...chapters, chapter(i + 1, chapters.length ? Number(chapters.at(-1).toTurnId.slice(-4)) + 1 : 1, Number(plan.toTurnId.slice(-4)))];
    }
    expect(ranges.length).toBeGreaterThan(1);
    // contiguous and ordered, ending before the floor
    chapters.forEach((c, i) => { if (i > 0) expect(Number(c.fromTurnId.slice(-4))).toBe(Number(chapters[i - 1].toTurnId.slice(-4)) + 1); });
    expect(Number(chapters.at(-1).toTurnId.slice(-4))).toBeLessThanOrEqual(37);
  });
  test("one long turn alone may pass the cap (the range is never empty)", () => {
    const turns = mk(8, 100);
    turns[0].text = word(3000);
    const plan = planDraft(turns, [], settings(), { auto: false });
    expect(plan.turns).toHaveLength(1);
    expect(plan.turns[0].id).toBe(id(1));
  });
  test("Summarize now ignores the thresholds and takes the oldest turns up to the cap", () => {
    const turns = mk(8, 100); // 800 words: below a 1200-word share, so auto does nothing
    expect(planDraft(turns, [], settings({ contextBudgetWords: 2000 }), { auto: true })).toBeNull();
    const plan = planDraft(turns, [], settings({ contextBudgetWords: 2000 }), { auto: false });
    expect(plan.fromTurnId).toBe(id(1));
    expect(plan.toTurnId).toBe(id(4)); // turns 1 to 5 are allowed; turn 5 is the player's, so the draft ends on the reply
  });
  test("a range does not end on the player's own turn when its reply is part of it", () => {
    const turns = mk(10, 100);
    const plan = planDraft(turns, [], settings({ contextBudgetWords: 400 }), { auto: true });
    expect(turns.find((t) => t.id === plan.toTurnId).role).toBe("assistant");
  });
  test("it starts after the last chapter that still resolves", () => {
    const turns = mk(14, 100);
    const plan = planDraft(turns, [chapter(1, 1, 4)], settings({ contextBudgetWords: 400 }), { auto: true });
    expect(plan.fromTurnId).toBe(id(5));
  });
  test("share settings out of range fall back to the defaults", () => {
    expect(resolveSummarySettings({ recentShare: 5, summaryShare: "x" })).toMatchObject({ recentShare: 0.6, summaryShare: 0.2 });
    expect(resolveSummarySettings({ recentShare: 0.5, summaryShare: 0.1 })).toMatchObject({ recentShare: 0.5, summaryShare: 0.1 });
  });
  test("word counts", () => {
    expect(recentWords(mk(4, 10), [chapter(1, 1, 2)])).toBe(20);
    expect(summaryWords([chapter(1, 1, 2, word(7)), chapter(2, 3, 4, word(3))])).toBe(10);
  });
});

describe("merge", () => {
  const six = (words) => [1, 2, 3, 4, 5, 6].map((i) => chapter(i, i * 2 - 1, i * 2, word(words)));
  test("it covers the oldest run, leaves the newest 2 apart and reads at most 2000 words", () => {
    expect(pickMergeRun(six(10)).map((c) => c.id)).toEqual(["c_chap0001", "c_chap0002", "c_chap0003", "c_chap0004"]);
    expect(pickMergeRun(six(900)).map((c) => c.id)).toEqual(["c_chap0001", "c_chap0002"]);
    expect(pickMergeRun(six(1200))).toBeNull();
    expect(pickMergeRun(six(10).slice(0, 3))).toBeNull();
  });
  test("it is due when the summary passes summaryShare of the budget, and only with a run to merge", () => {
    expect(mergeDue(six(10), settings())).toBe(false); // 60 words of 1000
    expect(mergeDue(six(40), settings())).toBe(true); // 240 words > 200
    expect(mergeDue(six(40).slice(0, 3), settings())).toBe(false);
    expect(mergeDue(six(40), settings({ summaryShare: 0.3 }))).toBe(false); // 240 < 300
  });
});

describe("the pause after a decline", () => {
  test("no automatic draft for 5 turns, then it resumes", () => {
    const turns = mk(12, 100);
    const at = "2026-12-16T11:00:00.000Z";
    const later = (n) => mk(12, 100).concat(Array.from({ length: n }, (_, i) => ({ ...turns[0], id: `t_late${String(i).padStart(4, "0")}`, createdAt: "2026-12-16T11:30:00.000Z" })));
    expect(autoPaused([decline(at)], mk(12, 100))).toBe(true);
    expect(autoPaused([decline(at)], later(4))).toBe(true);
    expect(autoPaused([decline(at)], later(5))).toBe(false);
    expect(autoPaused([], turns)).toBe(false);
    expect(autoPaused([decline(at, { status: "pending" })], turns)).toBe(false);
    expect(autoPaused([decline(at, { change: { file: "gamestate", op: "set", target: "gamestate", value: {} } })], turns)).toBe(false);
  });
  test("nextAutoSummary starts nothing during the pause, and nothing while a proposal waits or is out of date", () => {
    const turns = mk(12, 100);
    const args = { turns, chapters: [], settings: settings() };
    expect(nextAutoSummary({ ...args, proposals: [] }).kind).toBe("draft");
    expect(nextAutoSummary({ ...args, proposals: [decline("2026-12-16T11:00:00.000Z")] })).toBeNull();
    for (const status of ["pending", "stale"]) {
      expect(nextAutoSummary({ ...args, proposals: [decline("2026-12-16T11:00:00.000Z", { status, decidedAt: undefined })].map(({ decidedAt, ...p }) => p) })).toBeNull();
    }
  });
  test("a draft comes before a merge; a merge when only the summary is too big", () => {
    const chapters = [1, 2, 3, 4, 5].map((i) => chapter(i, i * 2 - 1, i * 2, word(60)));
    const turns = mk(20, 5);
    expect(nextAutoSummary({ turns, chapters, settings: settings(), proposals: [] })).toEqual({ kind: "merge" });
    const long = mk(20, 100);
    expect(nextAutoSummary({ turns: long, chapters, settings: settings(), proposals: [] }).kind).toBe("draft");
  });
});

describe("pendingSummary and the world proposals", () => {
  const draftP = (extra = {}) => ({ id: "pr_a0000001", turnId: id(4), createdAt: T0, groupId: "", baseRev: null, status: "pending", kinds: ["summary"], change: { file: "summary", op: "create", target: "c_new00001", value: { id: "c_new00001", fromTurnId: id(1), toTurnId: id(4), text: "draft text", source: "ai", edited: false } }, ...extra });
  const world = { id: "pr_w0000001", turnId: id(4), createdAt: T0, groupId: "", baseRev: null, status: "pending", kinds: ["time"], change: { file: "gamestate", op: "set", target: "gamestate", value: {} }, delta: { kind: "time", to: {}, from: {} } };
  test("a draft names its turns by position", () => {
    expect(pendingSummary([draftP(), world], mk(8), [])).toMatchObject({ kind: "draft", status: "pending", from: 1, to: 4, text: "draft text" });
    expect(pendingSummary([world], mk(8), [])).toBeNull();
    expect(pendingSummary([draftP({ status: "declined" })], mk(8), [])).toBeNull();
    expect(pendingSummary([draftP({ status: "stale" })], mk(8), [])).toMatchObject({ status: "stale" });
  });
  test("a merge names its chapters and carries the merged text", () => {
    const chapters = [chapter(1, 1, 2), chapter(2, 3, 4), chapter(3, 5, 6)];
    const upd = { ...draftP({ id: "pr_m0000001", groupId: "g_merge001", kinds: ["summary_merge"] }), change: { file: "summary", op: "update", target: "c_chap0001", baseRev: 1, value: { ...chapters[0], text: "merged" } } };
    const del = { ...upd, id: "pr_m0000002", change: { file: "summary", op: "delete", target: "c_chap0002", baseRev: 1 } };
    expect(pendingSummary([upd, del], mk(8), chapters)).toMatchObject({ kind: "merge", from: 1, to: 2, text: "merged" });
  });
  test("worldProposalsOnly leaves the summary proposals out", () => {
    expect(worldProposalsOnly([draftP(), world]).map((p) => p.id)).toEqual(["pr_w0000001"]);
  });
});
