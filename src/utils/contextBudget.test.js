import { estimateTokens, countWords, CARD_DROP_ORDER } from "./context";
import { ContextLimits } from "./constants";
import { char, loc, byte, words, T, tid, chapter, gs, build, sec, sys, labels } from "./contextFixtures";

describe("Memory", () => {
  test("linked bytes come first (location, present, mentioned), then the newest", () => {
    const mill = loc("Mill");
    const mira = char("Mira");
    const tom = char("Tom");
    const zed = char("Zed");
    const day = (n) => `2026-12-${String(n).padStart(2, "0")}T10:00:00.000Z`;
    const bytes = [
      byte("newest-unlinked", { createdAt: day(20) }),
      byte("old-location", { createdAt: day(1), locationId: mill.id }),
      byte("mid-present", { createdAt: day(2), characterIds: [mira.id] }),
      byte("mid-mentioned", { createdAt: day(3), characterIds: [tom.id] }),
      byte("not-linked-zed", { createdAt: day(10), characterIds: [zed.id] }),
      byte("older-unlinked", { createdAt: day(5) }),
    ];
    const r = build({ turns: T(["Tom"]), plotPoints: [mill, mira, tom, zed, ...bytes], gameState: gs({ currentLocationId: mill.id, presentCharacterIds: [mira.id] }) });
    const inc = sec(r, "memory").included;
    expect(inc.slice(0, 3).map((i) => [i.label, i.reason]).sort()).toEqual([
      ["mid-mentioned", "linked to Tom (mentioned)"],
      ["mid-present", "linked to Mira (present)"],
      ["old-location", "linked to the current location (Mill)"],
    ]);
    expect(inc.slice(3)).toEqual([
      { label: "newest-unlinked", reason: "newest" },
      { label: "not-linked-zed", reason: "newest" },
      { label: "older-unlinked", reason: "newest" },
    ]);
  });
  test("among linked bytes the newest is first", () => {
    const mill = loc("Mill");
    const a = byte("A", { locationId: mill.id, createdAt: "2026-12-01T00:00:00.000Z" });
    const b = byte("B", { locationId: mill.id, createdAt: "2026-12-02T00:00:00.000Z" });
    expect(labels(build({ turns: T(["go"]), plotPoints: [mill, a, b], gameState: gs({ currentLocationId: mill.id }) }), "memory")).toEqual(["B", "A"]);
  });
  test("hand-made bytes are always eligible; a byte whose turn is inside a summarised range is skipped", () => {
    const turns = T(["a", "b", "c", "d", "e", "go"]);
    const inside = byte("inside", { turnId: tid(1) });
    const outside = byte("outside", { turnId: tid(4) });
    const hand = byte("hand");
    const erased = byte("erased", { turnId: "t_gone0000" });
    const r = build({ turns, summary: [chapter("s", 0, 2)], plotPoints: [inside, outside, hand, erased] });
    expect(labels(r, "memory").sort()).toEqual(["erased", "hand", "outside"]);
    expect(sec(r, "memory").cut).toEqual([{ label: "inside", reason: "its turn is inside a summarised range" }]);
    expect(labels(build({ turns, plotPoints: [inside] }), "memory")).toEqual(["inside"]);
  });
  test("archived and sample bytes are not used", () => {
    const r = build({ turns: T(["go"]), plotPoints: [byte("gone", { archived: true }), byte("samp", { sample: true })] });
    expect(sec(r, "memory").text).toBe("");
  });
  test("an archived character in characterIds does not link a byte", () => {
    const old = char("Old", { archived: true });
    const r = build({ turns: T(["Old"]), plotPoints: [old, byte("b", { characterIds: [old.id] })] });
    expect(sec(r, "memory").included[0].reason).toBe("newest");
  });
});

describe("character cards under pressure", () => {
  const full = char("Mira", { age: "AGEWORD", skills: ["SKILLWORD"], traits: ["TRAITWORD"], appearance: "APPEARWORD", goal: "GOALWORD", description: "DESCWORD" });
  const fieldOrder = ["APPEARWORD", "SKILLWORD", "AGEWORD", "TRAITWORD", "GOALWORD", "DESCWORD"];
  const pad = { systemInstructions: words(300) };
  const turns = T(["Mira"]);
  // Shrinks the budget one word at a time and lists the fields in the order they first disappear from the section.
  const vanishOrder = (key, state) => {
    const top = build({ settings: pad, turns, plotPoints: [full], gameState: state }).budget.totalWords;
    const vanished = [];
    for (let budget = top; budget >= 200; budget--) {
      const r = build({ settings: { ...pad, contextBudgetWords: budget }, turns, plotPoints: [full], gameState: state });
      for (const f of fieldOrder) if (!sec(r, key).text.includes(f) && !vanished.includes(f)) vanished.push(f);
      if (r.refused) break;
    }
    return vanished;
  };

  test("the drop order is the plan's: Appearance, Skills, Age, Personality Traits, Goal, then Description", () => {
    expect(CARD_DROP_ORDER).toEqual(["appearance", "skills", "age", "traits", "goal", "description"]);
  });
  test("Mentions: fields vanish in that order as the budget shrinks", () => {
    expect(vanishOrder("mentions", gs())).toEqual(fieldOrder);
  });
  test("Scene: a present character's card loses the same fields in the same order, and Description stays until sending is refused", () => {
    expect(vanishOrder("scene", gs({ presentCharacterIds: [full.id] }))).toEqual(fieldOrder.slice(0, 5));
  });
});

describe("the allocator", () => {
  const mill = loc("Mill", { ambience: "AMB" });
  const tom = char("Tom");
  const kay = char("Kay");
  const bytes = [byte("alpha ".repeat(12).trim(), { createdAt: "2026-12-03T00:00:00.000Z" }), byte("beta ".repeat(12).trim(), { createdAt: "2026-12-02T00:00:00.000Z" })];
  const turnTexts = ["Tom met Kay", "t1 " + words(9), "t2 " + words(9), "t3 " + words(9), "t4 " + words(9), "t5 " + words(9), "go Tom Kay"];
  const world = (budget, extra = {}, rules = 250) => ({
    settings: { systemInstructions: words(rules, "rule"), contextBudgetWords: budget, ...extra },
    summary: [chapter(words(11, "sone"), 0, 0), chapter(words(11, "stwo"), 1, 1)],
    turns: T(turnTexts),
    plotPoints: [mill, tom, kay, ...bytes],
    gameState: gs({ day: "D" }),
  });
  const full = build(world(undefined)); // no valid budget: the default for num_ctx 4096 (1576 words) leaves room for everything
  const W = (key) => sec(full, key).words;
  const total = full.budget.totalWords;
  const cutCount = (r, key) => sec(r, key).cut.filter((c) => c.reason.startsWith("over budget")).length;

  test("with room for everything nothing is cut", () => {
    expect(full.refused).toBeNull();
    expect(full.sections.flatMap((s) => s.cut).filter((c) => c.reason !== "covered by the summary")).toEqual([]);
    expect(sec(full, "memory").included).toHaveLength(2);
    expect(sec(full, "summary").included).toHaveLength(2);
    expect(sec(full, "mentions").included).toHaveLength(2);
  });
  test.each([
    ["one word over: the last Memory byte goes first", () => total - 1, { memory: 1 }],
    ["all of Memory", () => total - W("memory"), { memory: 2 }],
    ["then the oldest chapter of the Summary", () => total - W("memory") - 1, { memory: 2, summary: 1 }],
    ["all of the Summary", () => total - W("memory") - W("summary"), { memory: 2, summary: 2 }],
    ["then the least recent Mentions card", () => total - W("memory") - W("summary") - 1, { memory: 2, summary: 2, mentions: 1 }],
    ["all of Mentions", () => total - W("memory") - W("summary") - W("mentions"), { memory: 2, summary: 2, mentions: 2 }],
    ["then the oldest recent turn", () => total - W("memory") - W("summary") - W("mentions") - 1, { memory: 2, summary: 2, mentions: 2, recent: 1 }],
  ])("%s", (_, budget, expected) => {
    const r = build(world(budget()));
    expect(r.refused).toBeNull();
    for (const key of ["memory", "summary", "mentions", "recent"]) expect(cutCount(r, key)).toBe(expected[key] ?? 0);
    expect(r.budget.totalWords).toBeLessThanOrEqual(budget());
    expect(sec(r, "rules").text).toBe(sec(full, "rules").text);
    expect(sec(r, "input").text).toBe("go Tom Kay");
  });
  test("the lowest-ranked Memory byte, the oldest chapter and the least recent card are the ones cut", () => {
    expect(sec(build(world(total - 1)), "memory").cut).toEqual([{ label: bytes[1].plot.slice(0, 40), reason: "over budget" }]);
    expect(sec(build(world(total - W("memory") - 1)), "summary").cut).toEqual([{ label: "Chapter 1", reason: "over budget" }]);
    expect(labels(build(world(total - W("memory") - W("summary") - 1)), "mentions")).toEqual(["Kay"]);
  });
  test("recent turns go oldest first and whole, and the last minRecentTurns stay", () => {
    // 160 rule words + three 10-word turns + the input + the scene leave no room for t2 (and the scene is only a Day line).
    const r = build(world(200, {}, 160));
    expect(r.refused).toBeNull();
    const kept = r.messages.slice(1, -1).map((m) => m.content);
    expect(kept.map((c) => c.split(" ")[0])).toEqual(["t3", "t4", "t5"]);
    for (const c of kept) expect(countWords(c)).toBe(10);
    expect(sec(r, "memory").text + sec(r, "summary").text + sec(r, "mentions").text).toBe("");
  });
  test("a custom cutOrder is followed", () => {
    const r = build(world(total - 1, { cutOrder: ["mentions", "summary", "memory"] }));
    expect(cutCount(r, "mentions")).toBe(1);
    expect(cutCount(r, "memory")).toBe(0);
    const s = build(world(total - 1, { cutOrder: ["summary", "mentions", "memory"] }));
    expect(cutCount(s, "summary")).toBe(1);
    expect(cutCount(s, "memory")).toBe(0);
  });
  test("shrinking the budget never changes Rules, the Scene or the input, and the floor stays whole until sending is refused", () => {
    const state = gs({ day: "D", currentLocationId: mill.id, presentCharacterIds: [kay.id] });
    const ref = build({ ...world(undefined), gameState: state });
    for (let budget = ref.budget.totalWords; budget >= 200; budget -= 13) {
      const r = build({ ...world(budget), gameState: state });
      for (const key of ["rules", "input", "scene"]) expect(sec(r, key).text).toBe(sec(ref, key).text);
      expect(r.messages.slice(1, -1).slice(-3).map((m) => m.content)).toEqual(ref.messages.slice(1, -1).slice(-3).map((m) => m.content));
    }
  });
});

describe("pinned cards and the cut", () => {
  test("a pinned card is cut together with the Mentions layer, after Memory and Summary", () => {
    const pin = char("Pippa", { pinned: true });
    const o = { settings: { systemInstructions: words(250) }, turns: T(["go"]), plotPoints: [pin, byte(words(30, "mem"))], summary: [] };
    const full = build(o);
    const mem = sec(full, "memory").words;
    const m1 = build({ ...o, settings: { ...o.settings, contextBudgetWords: full.budget.totalWords - 1 } });
    expect(sec(m1, "memory").included).toHaveLength(0);
    expect(labels(m1, "mentions")).toEqual(["Pippa"]);
    const m2 = build({ ...o, settings: { ...o.settings, contextBudgetWords: full.budget.totalWords - mem - 1 } });
    expect(labels(m2, "mentions")).toEqual([]);
    expect(sec(m2, "mentions").cut.at(-1)).toEqual({ label: "Pippa", reason: "over budget" });
  });
});

describe("never-cut overflow", () => {
  test("when Rules, Scene, the floor and the input alone exceed the budget, sending is refused with a message", () => {
    const r = build({ settings: { systemInstructions: words(300), contextBudgetWords: 250 }, turns: T(["a", "b", "go"]) });
    expect(r.refused).toMatch(/^Cannot send: the rules, the scene, the last 3 turns and your message use \d+ words, more than the budget of 250 words\./);
    expect(r.budget.neverCutWords).toBeGreaterThan(250);
    expect(sec(r, "rules").words).toBe(300);
    expect(sec(r, "input").text).toBe("go");
  });
  test("exactly at the budget is allowed; one word less is refused", () => {
    const settings = { systemInstructions: words(250) };
    expect(build({ settings, turns: T(["go"]) }).budget.totalWords).toBe(251);
    expect(build({ settings: { ...settings, contextBudgetWords: 251 }, turns: T(["go"]) }).refused).toBeNull();
    expect(build({ settings: { ...settings, contextBudgetWords: 250 }, turns: T(["go"]) }).refused).not.toBeNull();
  });
  test("a huge player's input alone is refused and is not trimmed", () => {
    const r = build({ settings: { systemInstructions: "R", contextBudgetWords: 300 }, turns: T([words(400)]) });
    expect(r.refused).not.toBeNull();
    expect(sec(r, "input").words).toBe(400);
  });
  test("a long floor turn makes sending refused instead of cutting inside a turn", () => {
    const r = build({ settings: { systemInstructions: "R", contextBudgetWords: 300 }, turns: T([words(200), words(200), "go"]) });
    expect(r.refused).not.toBeNull();
    expect(r.messages.slice(1, -1).map((m) => countWords(m.content))).toEqual([200, 200]);
  });
  test("Scene cards are compacted before sending is refused", () => {
    const mira = char("Mira", { appearance: words(100, "look") });
    const state = gs({ presentCharacterIds: [mira.id] });
    const settings = { systemInstructions: words(150) };
    const need = build({ settings, turns: T(["go"]), plotPoints: [mira], gameState: state }).budget.totalWords;
    const r = build({ settings: { ...settings, contextBudgetWords: need - 50 }, turns: T(["go"]), plotPoints: [mira], gameState: state });
    expect(r.refused).toBeNull();
    expect(sec(r, "scene").text).not.toContain("look");
    expect(sec(r, "scene").cut).toEqual([{ label: "appearance from character cards", reason: "over budget" }]);
  });
});

describe("Recent story and summary ranges", () => {
  test("turns inside the last chapter are not in the prompt; the chapter text is", () => {
    const turns = T(["m0", "m1", "m2", "m3", "m4", "m5", "m6", "m7", "latest"]);
    const r = build({ turns, summary: [chapter("Hero begins", 0, 3)], settings: { systemInstructions: "R", minRecentTurns: 2 } });
    expect(sys(r)).toContain("Previous story summary:\nChapter 1 - Hero begins");
    expect(r.messages.slice(1).map((m) => m.content)).toEqual(["m4", "m5", "m6", "m7", "latest"]);
    expect(sec(r, "recent").cut).toEqual([{ label: "4 older turns", reason: "covered by the summary" }]);
  });
  test("the range follows the turn id, not the position", () => {
    const turns = T(["a", "b", "c", "d", "e", "f", "go"]).filter((t) => t.id !== tid(0));
    const r = build({ turns, summary: [chapter("S", 0, 2)], settings: { systemInstructions: "R", minRecentTurns: 1 } });
    expect(r.messages.slice(1).map((m) => m.content)).toEqual(["d", "e", "f", "go"]);
  });
  test("when a chapter covers nearly everything, the last minRecentTurns turns are still sent", () => {
    const r = build({ turns: T(["a", "b", "c", "d", "go"]), summary: [chapter("S", 0, 3)] });
    expect(r.messages.slice(1).map((m) => m.content)).toEqual(["b", "c", "d", "go"]);
    expect(sec(r, "recent").included[0].reason).toMatch(/kept although summarised/);
  });
  test("a chapter whose last turn is gone is ignored for the range", () => {
    const r = build({ turns: T(["a", "b", "go"]), summary: [{ ...chapter("S", 0, 1), toTurnId: "t_missing0" }] });
    expect(r.messages.slice(1).map((m) => m.content)).toEqual(["a", "b", "go"]);
  });
});

describe("what the preview reads", () => {
  test("every section reports its words, what was included and why, and the budget against num_ctx", () => {
    const mira = char("Mira", { pinned: true });
    const r = build({ settings: { systemInstructions: "RULES", options: { num_ctx: 12288 } }, turns: T(["go"]), plotPoints: [mira] });
    for (const s of r.sections) expect(s).toEqual(expect.objectContaining({ key: expect.any(String), label: expect.any(String), words: expect.any(Number), included: expect.any(Array), cut: expect.any(Array) }));
    expect(sec(r, "mentions").included).toEqual([{ label: "Mira", reason: "pinned" }]);
    expect(r.budget).toMatchObject({ numCtx: 12288, budgetWords: 4730, budgetIsDefault: true, estimatedTokens: estimateTokens(r.budget.totalWords) });
  });
  test("the counted words are the words of the messages", () => {
    const r = build({ turns: T(["a b", "c d", "Mira e"]), plotPoints: [char("Mira")] });
    expect(r.budget.totalWords).toBe(r.messages.reduce((n, m) => n + countWords(m.content), 0));
  });
  test.each([60, 90, 130, 200, 400])("the running word count equals the words of the messages at budget %i, cuts included", (budgetWords) => {
    const turns = T(Array.from({ length: 12 }, (_, i) => `turn ${i} ${words(i + 3)} Mira`));
    const plotPoints = [char("Mira", { appearance: words(8), skills: ["a", "b"], goal: words(5) }), ...Array.from({ length: 9 }, (_, i) => byte(`byte ${i} ${words(i + 1)}`, { createdAt: `2026-12-1${i}T10:00:00.000Z` }))];
    const summary = [chapter(`first ${words(10)}`, 0, 1)];
    const r = build({ settings: { systemInstructions: "RULES", contextBudgetWords: Math.max(budgetWords, 200) }, turns, plotPoints, summary, gameState: gs() });
    const r2 = build({ settings: { systemInstructions: "RULES", contextBudgetWords: 200 }, turns, plotPoints, summary: [], gameState: gs() });
    for (const x of [r, r2]) expect(x.budget.totalWords).toBe(x.messages.reduce((n, m) => n + countWords(m.content), 0));
  });
  test("a big story at a small budget is cut in linear time (3000 Story Bytes, 3000 words)", () => {
    const bytes = Array.from({ length: 3000 }, (_, i) => byte(`event ${i} ${words(20)}`, { createdAt: `2026-12-16T10:${String(i % 60).padStart(2, "0")}:00.000Z` }));
    const t0 = Date.now();
    const r = build({ settings: { systemInstructions: "RULES", contextBudgetWords: 3000 }, turns: T(["go"]), plotPoints: bytes });
    expect(Date.now() - t0).toBeLessThan(750);
    expect(r.budget.totalWords).toBeLessThanOrEqual(3000);
    expect(sec(r, "memory").cut.length).toBeGreaterThan(0);
  });
  test("the cut layers are the shared ones", () => {
    expect(ContextLimits.layers).toEqual(["memory", "summary", "mentions"]);
  });
});

describe("the reply length line counts toward the budget (V2-S15 review S1)", () => {
  const settings = (replyLength, budget) => ({ systemInstructions: words(250, "rule"), replyLength, ...(budget ? { contextBudgetWords: budget } : {}) });
  const turns = T(["go"]);
  const mem = [byte(words(5, "memo"))];
  test("a budget that a normal reply just fits cuts Memory when a very long reply adds its line", () => {
    const fits = build({ settings: settings("normal"), turns, plotPoints: mem });
    expect(labels(fits, "memory")).toHaveLength(1);
    const exact = fits.budget.totalWords;
    expect(exact).toBeGreaterThanOrEqual(ContextLimits.budgetWordsMin);
    expect(labels(build({ settings: settings("normal", exact), turns, plotPoints: mem }), "memory")).toHaveLength(1);
    const tipped = build({ settings: settings("very_long", exact), turns, plotPoints: mem });
    expect(labels(tipped, "memory")).toEqual([]);
    expect(sec(tipped, "memory").cut).toHaveLength(1);
  });
  test("when only never-cut parts are left, the line can make the prompt refused", () => {
    const exact = build({ settings: settings("normal"), turns }).budget.totalWords;
    expect(build({ settings: settings("normal", exact), turns }).refused).toBeNull();
    expect(build({ settings: settings("very_long", exact), turns }).refused).toMatch(/Cannot send/);
  });
});
