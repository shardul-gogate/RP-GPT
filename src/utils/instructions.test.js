import fs from "fs";
import path from "path";
import * as I from "./instructions.mjs";
import * as ctx from "./context";
import { buildRules } from "./rules";
import { char, loc, byte, quest, T, chapter, gs, build, sys } from "./contextFixtures";

const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");
const fixedTexts = () => [I.COMMON_RULES, ...Object.values(I.PersonaRules), ...Object.values(I.PerspectiveRules), I.SUMMARY_RULES, I.MERGE_RULES, ...Object.values(I.ReplyLengthRules)];

describe("headings", () => {
  test("context.js exports the same heading constants as the instructions file", () => {
    expect(ctx.Headings).toBe(I.Headings);
    expect(ctx.PLAYER_LABEL).toBe(I.PLAYER_LABEL);
  });

  test("every heading the Common text names is a real section heading of a built prompt, exactly", () => {
    const mira = char("Mira", { isPlayer: true, description: "d" });
    const tom = char("Tom", { description: "t" });
    const kay = char("Kay", { description: "k" });
    const mill = loc("Mill", { ambience: "a" });
    const r = build({
      summary: [chapter("Hero begins", 0, 0)],
      turns: T(["go", "Tom waits", "I see Kay", "ok", "next"]),
      plotPoints: [mira, tom, kay, mill, byte("Old secret")],
      gameState: gs({ day: "Monday", currentLocationId: mill.id, presentCharacterIds: [tom.id] }),
      quests: [quest("Find it")],
    });
    const prompt = sys(r);
    const named = [...I.COMMON_RULES.matchAll(/(?<![a-z])'([^']+)'(?![a-z])/g)].map((m) => m[1]);
    expect(named).toEqual(["Previous story summary", "Earlier events", "Mentioned characters and places", "Scene", "Present characters", "Active quests", I.PLAYER_LABEL]);
    for (const name of named) expect(prompt.split("\n")).toContain(`${name}:`);
    // The Common text is built from the constants: every constant heading is named.
    for (const h of Object.values(I.Headings)) expect(I.COMMON_RULES).toContain(`'${h.replace(/:$/, "")}'`);
    expect(I.COMMON_RULES).toContain(I.PLAYER_LABEL);
    expect(prompt.startsWith(buildRules({}).text)).toBe(true);
  });
});

describe("the rule texts", () => {
  test("they are framed positively: no never, don't, do not, avoid or must not", () => {
    for (const t of fixedTexts()) expect(t).not.toMatch(/\b(never|don't|do not|avoid|must not)\b/i);
  });

  test("the story texts fix no tense", () => {
    for (const t of [I.COMMON_RULES, ...Object.values(I.PersonaRules), ...Object.values(I.PerspectiveRules)]) expect(t).not.toMatch(/\btense\b/i);
  });

  test("rules.js and summaryDraft.js define no rule text of their own", () => {
    const rules = read("rules.js");
    expect(rules).toContain('from "./instructions.mjs"');
    expect(rules).not.toMatch(/You are|Write the story|Keep the reply|Run the world/);
    const draft = fs.readFileSync(path.join(__dirname, "../../node/utils/summaryDraft.js"), "utf8");
    expect(draft).toContain('from "../../src/utils/instructions.mjs"');
    expect(draft).not.toMatch(/You are|You summarize|Merge these chapters of a story/);
  });

  test("the instructions file has no imports", () => {
    expect(read("instructions.mjs")).not.toMatch(/^\s*import\s/m);
  });

  test("the persona list is the constant list, and each persona has a text", () => {
    expect(Object.keys(I.PersonaRules).sort()).toEqual([...require("./constants").PromptLimits.personas].sort());
  });
});
