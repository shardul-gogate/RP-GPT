// V2-S14: the Player Character's card in the Scene layer.
import { CARD_DROP_ORDER, PLAYER_LABEL } from "./context";
import { char, loc, byte, quest, T, gs, build, sec, sys, labels } from "./contextFixtures";

const full = (name, o = {}) => char(name, { age: "30", skills: ["archery"], traits: ["brave"], appearance: "tall", goal: "find the road", description: "a ranger", ...o });
const player = (o = {}) => full("Hero", { isPlayer: true, ...o });
const sceneOf = (r) => sec(r, "scene").text;
const turns = T(["I look around."]);

test("the Player Character's full card is in Scene under its label even when it is not in presentCharacterIds", () => {
  const hero = player();
  const r = build({ turns, plotPoints: [hero], gameState: gs() });
  const scene = sceneOf(r);
  expect(scene).toContain(`${PLAYER_LABEL}:\nHero\nAge: 30\nSkills: archery\nPersonality: brave\nAppearance: tall\nGoal: find the road\nDescription: a ranger`);
  expect(labels(r, "scene")).toEqual(["Hero"]);
  expect(sec(r, "scene").included[0].reason).toBe("Player character");
});

test("the label text is the one the spec fixes", () => {
  expect(PLAYER_LABEL).toBe("Player character (the character the player controls)");
  expect(sceneOf(build({ turns, plotPoints: [player()], gameState: gs() }))).toContain("Player character (the character the player controls):\nHero");
});

test("the card sits after the location and before the present characters", () => {
  const mill = loc("Mill", { ambience: "creaky" });
  const mira = full("Mira");
  const r = build({ turns, plotPoints: [mill, mira, player()], gameState: gs({ currentLocationId: mill.id, presentCharacterIds: [mira.id] }) });
  const s = sceneOf(r);
  expect(s.indexOf("Location: Mill")).toBeLessThan(s.indexOf(PLAYER_LABEL));
  expect(s.indexOf(PLAYER_LABEL)).toBeLessThan(s.indexOf("Present characters:"));
  expect(labels(r, "scene")).toEqual(["Mill", "Hero", "Mira"]);
});

test("when the Player Character is also present, its card appears once, under its own label", () => {
  const hero = player();
  const mira = full("Mira");
  const r = build({ turns, plotPoints: [hero, mira], gameState: gs({ presentCharacterIds: [hero.id, mira.id] }) });
  expect(sceneOf(r).match(/Hero/g)).toHaveLength(1);
  expect(sceneOf(r)).toContain("Present characters:\nMira");
  expect(labels(r, "scene")).toEqual(["Hero", "Mira"]);
});

test("it does not count toward the 6 present characters", () => {
  const hero = player();
  const six = Array.from({ length: 6 }, (_, i) => full(`Npc${i}`));
  const r = build({ turns, plotPoints: [hero, ...six], gameState: gs({ presentCharacterIds: [hero.id, ...six.map((c) => c.id)] }) });
  expect(labels(r, "scene")).toEqual(["Hero", ...six.map((c) => c.name)]);
  expect(sec(r, "scene").cut).toEqual([]);
});

test("it is never a Mention, even when the player's text names it, and a pinned flag from a hand-edited file does not repeat it", () => {
  const hero = player({ pinned: true });
  const r = build({ turns: T(["Hero looks at the door."]), plotPoints: [hero], gameState: gs() });
  expect(sec(r, "mentions").text).toBe("");
  expect(sys(r).match(/Hero\n/g)).toHaveLength(1);
});

test("an archived or sample Player Character is not shown", () => {
  expect(sceneOf(build({ turns, plotPoints: [player({ archived: true })], gameState: gs() }))).toBe("");
  expect(sceneOf(build({ turns, plotPoints: [player({ sample: true })], gameState: gs() }))).toBe("");
});

const w = (n, x) => Array(n).fill(x).join(" ");

test("under a small budget the present characters lose fields first and the Player Character last, in the plan's order", () => {
  const hero = player({ appearance: w(250, "happ"), skills: ["hskill"] });
  const mira = full("Mira", { appearance: w(250, "mapp"), skills: ["mskill"] });
  const base = { turns, plotPoints: [hero, mira], gameState: gs({ presentCharacterIds: [mira.id] }) };
  const size = (plotPoints) => build({ ...base, plotPoints, settings: { systemInstructions: w(250, "r"), contextBudgetWords: 100000 } }).budget.totalWords;
  const at = (plotPoints, budget) => build({ ...base, plotPoints, settings: { systemInstructions: w(250, "r"), contextBudgetWords: budget } });
  // One word under the full size: Mira's Appearance goes first, the Player Character keeps everything.
  const r = at([hero, mira], size([hero, mira]) - 1);
  expect(sceneOf(r)).not.toContain("mapp");
  expect(sceneOf(r)).toContain("happ");
  // Mira already holds only Description: the next cut reaches the Player Character's Appearance (the first in the order), then Skills.
  const bare = { ...mira, appearance: "", skills: [], age: "", traits: [], goal: "" };
  const r2 = at([hero, bare], size([hero, bare]) - 1);
  expect(sceneOf(r2)).not.toContain("happ");
  expect(sceneOf(r2)).toContain("hskill");
  expect(sec(r2, "scene").cut.map((c) => c.label)).toContain(`${CARD_DROP_ORDER[0]} from the Player character card`);
  const trimmed = { ...hero, appearance: "" };
  const r3 = at([trimmed, bare], size([trimmed, bare]) - 1);
  expect(sceneOf(r3)).not.toContain("hskill");
  expect(sceneOf(r3)).toContain("Description: a ranger");
});

test("the never-cut floor includes the card, and a budget it alone exceeds refuses the send", () => {
  const hero = player({ description: w(300, "w") });
  const r = build({ turns, plotPoints: [hero], gameState: gs(), settings: { systemInstructions: "R", contextBudgetWords: 200 } });
  expect(r.refused).toMatch(/^Cannot send: /);
  expect(r.budget.neverCutWords).toBeGreaterThan(300);
  expect(build({ turns, plotPoints: [player()], gameState: gs(), settings: { systemInstructions: "R", contextBudgetWords: 200 } }).refused).toBeNull();
});

test("Memory selection does not change because of the flag", () => {
  const mira = full("Mira");
  const b = byte("They met.", { characterIds: [mira.id] });
  const run = (p) => build({ turns, plotPoints: [p, mira, b], gameState: gs() });
  expect(sec(run(player({ name: "Hero" })), "memory").text).toBe(sec(run(full("Hero")), "memory").text);
});

test("with no Player Character, a card for the same inputs is the plain present-character card (golden)", () => {
  const mira = char("Mira", { age: "30", goal: "g" });
  const mill = loc("Mill", { ambience: "creaky" });
  const r = build({ turns: T(["Hi", "Hello", "Look"]), plotPoints: [mill, mira], gameState: gs({ timeOfDay: "Dusk", currentLocationId: mill.id, presentCharacterIds: [mira.id] }), quests: [quest("Q1")] });
  expect(r.messages).toEqual([
    { role: "system", content: "RULES\n\nScene:\nTime: Dusk\nLocation: Mill\nAmbience: creaky\nPresent characters:\nMira\nAge: 30\nGoal: g\nActive quests:\nQuest: Q1" },
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello" },
    { role: "user", content: "Look" },
  ]);
});
