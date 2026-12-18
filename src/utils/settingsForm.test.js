import { initialFields, validateFields, toSettingsFields, worldModelDiffers } from "./settingsForm";

const stored = { recentShare: 0.7, summaryShare: 0.3, options: { num_ctx: 8192 }, replyLength: "short", worldUpdates: "review", worldModel: "w", minRecentTurns: 4, mentionTurns: 2, cutOrder: ["summary", "memory", "mentions"], contextBudgetWords: 3000 };

test("the form starts from the stored settings, with defaults for what is absent", () => {
  expect(initialFields(stored)).toEqual({ persona: "game_master", houseRules: "", genre: "", perspective: "", contextBudgetWords: "3000", minRecentTurns: "4", mentionTurns: "2", cutOrder: ["summary", "memory", "mentions"], worldUpdates: "review", worldModel: "w", recentShare: "0.7", summaryShare: "0.3" });
  expect(initialFields({ options: {} })).toMatchObject({ contextBudgetWords: "", minRecentTurns: "3", mentionTurns: "3", cutOrder: ["memory", "summary", "mentions"], worldUpdates: "manual", worldModel: "", recentShare: "0.6", summaryShare: "0.2" });
});

test("the genre limit counts characters, not UTF-16 units (60 emoji pass, 101 fail)", () => {
  const f = initialFields(stored);
  expect(validateFields({ ...f, genre: "😀".repeat(60) }).genre).toBeUndefined();
  expect(validateFields({ ...f, genre: "😀".repeat(101) }).genre).toBeDefined();
});

test("validateFields checks each number against the backend's limits and the cut order", () => {
  const f = initialFields(stored);
  expect(validateFields(f)).toEqual({});
  expect(validateFields({ ...f, contextBudgetWords: "" })).toEqual({});
  expect(Object.keys(validateFields({ ...f, contextBudgetWords: "199" }))).toEqual(["contextBudgetWords"]);
  expect(Object.keys(validateFields({ ...f, contextBudgetWords: "12.5" }))).toEqual(["contextBudgetWords"]);
  expect(Object.keys(validateFields({ ...f, minRecentTurns: "0" }))).toEqual(["minRecentTurns"]);
  expect(Object.keys(validateFields({ ...f, minRecentTurns: "21" }))).toEqual(["minRecentTurns"]);
  expect(validateFields({ ...f, mentionTurns: "0" })).toEqual({});
  expect(Object.keys(validateFields({ ...f, mentionTurns: "-1" }))).toEqual(["mentionTurns"]);
  expect(Object.keys(validateFields({ ...f, cutOrder: ["memory", "memory", "mentions"] }))).toEqual(["cutOrder"]);
});

test("validateFields checks recentShare and summaryShare against the backend's bounds", () => {
  const f = initialFields(stored);
  for (const [k, ok, bad] of [["recentShare", ["0.2", "0.9", ".5", "0.65"], ["0.19", "0.91", "", "abc", "1e-1", "-0.5", "0.5.5"]], ["summaryShare", ["0.05", "0.5"], ["0.04", "0.51", "", "x"]]]) {
    for (const v of ok) expect(validateFields({ ...f, [k]: v })).toEqual({});
    for (const v of bad) expect(Object.keys(validateFields({ ...f, [k]: v }))).toEqual([k]);
  }
});

test("toSettingsFields builds numbers, and leaves a blank budget out", () => {
  expect(toSettingsFields(initialFields(stored))).toEqual({ persona: "game_master", perspective: "", minRecentTurns: 4, mentionTurns: 2, cutOrder: ["summary", "memory", "mentions"], worldUpdates: "review", worldModel: "w", contextBudgetWords: 3000, recentShare: 0.7, summaryShare: 0.3 });
  expect(toSettingsFields({ ...initialFields(stored), contextBudgetWords: " " })).not.toHaveProperty("contextBudgetWords");
});

test("worldModelDiffers: blank means the story model", () => {
  expect(worldModelDiffers("", "a")).toBe(false);
  expect(worldModelDiffers("a", "a")).toBe(false);
  expect(worldModelDiffers("b", "a")).toBe(true);
});
