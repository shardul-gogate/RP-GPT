// Static data for the Storybook stories (V2-S11). Nothing here calls the backend. Fixed ids and times, so a screenshot never changes by itself.
import { buildContext } from "../utils/context";

export const T0 = "2026-12-16T10:00:00.000Z";
export const noop = () => {};
export const resolved = () => Promise.resolve(true);

const base = (o) => ({ rev: 1, locked: false, archived: false, sample: false, source: "user", createdAt: T0, updatedAt: T0, ...o });
export const mira = base({ id: "pp_mira0001", type: "character", name: "Mira Vale", aliases: ["Mira", "the ranger"], age: "29", skills: ["tracking", "archery"], traits: ["wary", "loyal"], appearance: "Tall, with a green cloak", goal: "Find her brother", description: "A ranger of the north road.", pinned: true });
export const bram = base({ id: "pp_bram0001", type: "character", name: "Bram", aliases: [], age: "55", skills: ["brewing"], traits: ["jovial"], appearance: "Round and red-faced", goal: "Keep the inn open", description: "Owns the Gilded Boar.", pinned: false, source: "ai" });
export const sample = base({ id: "pp_samp0001", type: "character", name: "Sample Hero", aliases: [], age: "", skills: [], traits: [], appearance: "", goal: "", description: "Shows the format.", pinned: false, sample: true });
export const tavern = base({ id: "pp_tave0001", type: "location", name: "The Gilded Boar", aliases: ["the inn"], ambience: "Smoke, low voices and a warm fire." });
export const mill = base({ id: "pp_mill0001", type: "location", name: "Old Mill", aliases: [], ambience: "Creaking wood and cold water.", locked: true });
export const byteOne = base({ id: "pp_byte0001", type: "story_byte", plot: "Mira's brother was last seen at the Old Mill on the night of the storm.", timestamp: { year: "812", day: "Third day", timeOfDay: "Night" }, locationId: "pp_mill0001", characterIds: ["pp_mira0001"], turnId: "", legacyKeywords: ["brother", "storm"] });
export const archivedOne = base({ id: "pp_arch0001", type: "location", name: "Burnt Chapel", aliases: [], ambience: "Ash.", archived: true });
export const plotPoints = [mira, bram, sample, tavern, mill, byteOne, archivedOne];

export const gameState = { schemaVersion: 2, timeOfDay: "Evening", day: "Third day", year: "812", currentLocationId: "pp_tave0001", presentCharacterIds: ["pp_mira0001", "pp_bram0001"], revision: 4 };
export const emptyGameState = { schemaVersion: 2, timeOfDay: "", day: "", year: "", currentLocationId: "", presentCharacterIds: [], revision: 1 };

const quest = (o) => ({ rev: 1, locked: false, source: "user", sample: false, description: "", objectives: [], ...o });
export const quests = [
  quest({ id: "q_brother01", name: "Find the brother", description: "Mira's brother vanished near the Old Mill.", state: "Active", objectives: [{ id: "o_a0000001", text: "Search the mill", state: "done" }, { id: "o_a0000002", text: "Question the miller", state: "pending" }] }),
  quest({ id: "q_ledger001", name: "The innkeeper's ledger", description: "Bram wants a stolen ledger back.", state: "Completed", source: "ai" }),
  quest({ id: "q_heist0001", name: "Burn the warehouse", description: "A plan that went wrong.", state: "Failed", objectives: [{ id: "o_b0000001", text: "Bribe the guard", state: "failed" }] }),
  quest({ id: "q_idle00001", name: "Visit the coast", description: "Some day.", state: "Inactive" }),
  quest({ id: "q_sample001", name: "Sample quest", description: "Shows the format.", state: "Active", sample: true }),
];

const turn = (n, role, text) => ({ id: `t_${String(n).padStart(8, "0")}`, role, text, createdAt: T0, updatedAt: T0 });
export const turns = [
  turn(0, "user", "I push open the door of the Gilded Boar and look for Bram."),
  turn(1, "assistant", "Warm air and the smell of roasting meat meet you. Bram wipes a mug behind the bar and nods. \"Mira. Rough road?\" he says, and slides a cup of cider across the wood."),
  turn(2, "user", "I ask him if he has seen my brother."),
  turn(3, "assistant", "Bram's hands go still. \"Not for three days,\" he says at last. \"He went toward the Old Mill and did not come back.\""),
];
export const longTurns = Array.from({ length: 14 }, (_, i) => turn(i, i % 2 ? "assistant" : "user", i % 2 ? "The road bends and the trees close in around the lantern light while something moves in the dark ahead. ".repeat(3).trim() : "I keep walking and listen for any sound that does not belong in the forest at night."));

// proposals (the AI's suggestions, V2_PLAN §5)
const prop = (id, o) => ({ id, turnId: "t_00000003", createdAt: T0, groupId: "", baseRev: 1, status: "pending", kinds: [], change: { file: "gamestate", op: "set", target: "gamestate", value: {} }, ...o });
export const pTime = prop("pr_time0001", { kinds: ["time"], delta: { kind: "time", from: { timeOfDay: "Evening" }, to: { timeOfDay: "Night" } }, change: { file: "gamestate", op: "set", target: "gamestate", value: { timeOfDay: "Night" } } });
export const pEnter = prop("pr_ente0001", { kinds: ["scene"], delta: { kind: "enter", id: "pp_bram0001" }, change: { file: "gamestate", op: "set", target: "gamestate", value: {} } });
export const pQuest = prop("pr_ques0001", { kinds: ["quest"], delta: { kind: "quest_state", from: "Active", to: "Completed" }, change: { file: "quests", op: "update", target: "q_brother01", value: {} } });
export const pCreate = prop("pr_crea0001", { groupId: "g_group0001", kinds: ["new item"], change: { file: "plotpoints", op: "create", target: "pp_mill9999", value: { id: "pp_mill9999", type: "location", name: "Miller's Cottage", ambience: "Flour dust and a cold hearth.", aliases: [] } } });
export const pMove = prop("pr_move0001", { groupId: "g_group0001", kinds: ["location"], delta: { kind: "location", from: "pp_tave0001", to: "pp_mill9999" }, change: { file: "gamestate", op: "set", target: "gamestate", value: {} } });
export const stale = (p) => ({ ...p, status: "stale" });
export const declined = (p) => ({ ...p, status: "declined" });
export const proposalCtx = { plotPoints, quests, proposals: [pCreate, pMove] };

// change log entries (V2_PLAN §5)
const entry = (id, file, op, target, before, after, extra = {}) => ({ id, turnId: "", groupId: "", at: "2026-12-16T10:30:00.000Z", source: "user", file, target, op, before, after, status: "applied", ...extra });
export const changeEntries = [
  entry("c_aaaaaaaa", "plotpoints", "update", "pp_mira0001", { id: "pp_mira0001", name: "Mira", rev: 1 }, { id: "pp_mira0001", name: "Mira Vale", rev: 2 }),
  entry("c_bbbbbbbb", "plotpoints", "update", "pp_mira0001", { id: "pp_mira0001", name: "Mira Vale", rev: 2 }, { id: "pp_mira0001", name: "Mira Vale", rev: 3, goal: "Find her brother" }),
  entry("c_cccccccc", "gamestate", "set", "gamestate", { timeOfDay: "Evening", revision: 3 }, { timeOfDay: "Night", revision: 4 }, { source: "ai", turnId: "t_gone0001" }),
  entry("c_dddddddd", "plotpoints", "create", "pp_mill9999", null, { id: "pp_mill9999", name: "Miller's Cottage", rev: 1 }, { groupId: "g_group0001", source: "ai", turnId: "t_00000003" }),
  entry("c_eeeeeeee", "gamestate", "set", "gamestate", { currentLocationId: "pp_tave0001", revision: 4 }, { currentLocationId: "pp_mill9999", revision: 5 }, { groupId: "g_group0001", source: "ai", turnId: "t_00000003" }),
  entry("c_ffffffff", "quests", "update", "q_brother01", { id: "q_brother01", name: "Find the brother", state: "Active", rev: 1 }, { id: "q_brother01", name: "Find the brother", state: "Completed", rev: 2 }, { status: "undone" }),
];
export const manyEntries = Array.from({ length: 24 }, (_, i) => entry(`c_${String(i).padStart(8, "0")}`, "plotpoints", "update", `pp_item${i}`, { id: `pp_item${i}`, name: `Item ${i}`, rev: 1 }, { id: `pp_item${i}`, name: `Item ${i}`, rev: 2, goal: "changed" }));
export const turnIds = new Set(turns.map((t) => t.id));

// summary chapters (V2_PLAN §6)
export const chapters = [
  { id: "c_00000001", rev: 1, fromTurnId: "t_00000000", toTurnId: "t_00000001", text: "Mira reached the Gilded Boar and met Bram, who gave her a cup of cider.", source: "ai", edited: false, updatedAt: T0 },
  { id: "c_00000002", rev: 2, fromTurnId: "t_00000002", toTurnId: "t_00000003", text: "Bram told Mira that her brother went to the Old Mill three days ago and has not returned.", source: "user", edited: true, updatedAt: "2026-12-16T11:00:00.000Z" },
];
const sumProp = (o) => prop("pr_summ0001", { turnId: "", kinds: ["summary"], change: { file: "summary", op: "create", target: "c_00000003", value: { fromTurnId: "t_00000002", toTurnId: "t_00000003", text: "Mira asked Bram about her brother. Bram said he went to the Old Mill and did not come back.", source: "ai" } }, ...o });
export const summaryPending = { kind: "draft", status: "pending", members: [sumProp()], from: 3, to: 4, text: "Mira asked Bram about her brother. Bram said he went to the Old Mill and did not come back." };
export const summaryStale = { ...summaryPending, status: "stale" };
export const summaryMerge = { kind: "merge", status: "pending", members: [sumProp({ kinds: ["summary_merge"] })], from: 1, to: 2, text: "Mira reached the Gilded Boar, where Bram told her that her brother went to the Old Mill and has not returned." };

export const settings = {
  ollamaModel: "mistral-small3.2:latest", summaryModel: "llama3.1:latest", worldModel: "", worldUpdates: "manual", replyLength: "normal",
  minRecentTurns: 3, mentionTurns: 3, cutOrder: ["memory", "summary", "mentions"], recentShare: 0.6, summaryShare: 0.2,
  systemInstructions: "You are an AI that provides text-based roleplaying adventure game content.\n- Write a response that advances the plot.\n- Always write in third person present tense.",
  summaryInstructions: "You summarize long text into one small paragraph.",
  options: { temperature: 0.82, top_p: 0.92, num_predict: 512, repeat_penalty: 1.12, num_ctx: 12288, top_k: 39, repeat_last_n: 8192 },
};
export const models = [{ model: "mistral-small3.2:latest" }, { model: "llama3.1:latest" }, { model: "qwen2.5:7b" }];

// prompt previews: the real context builder on static data
const words = (n) => Array(n).fill("word").join(" ");
const history = [...turns, { id: "t_00000004", role: "user", text: "I thank Bram and head for the Old Mill.", createdAt: T0, updatedAt: T0 }];
export const contextIncluded = buildContext({ settings, summary: chapters.slice(0, 1), turns: history, plotPoints, gameState, quests });
export const contextCut = buildContext({ settings: { ...settings, contextBudgetWords: 200, options: { ...settings.options, num_ctx: 4096 } }, summary: chapters, turns: [...longTurns, turn(14, "user", "I draw my bow.")], plotPoints, gameState, quests });
export const contextRefused = buildContext({ settings: { ...settings, contextBudgetWords: 200, systemInstructions: words(400) }, turns: history, plotPoints, gameState, quests });
export const contextWarning = buildContext({ settings: { ...settings, contextBudgetWords: 600, options: { ...settings.options, num_ctx: 100 } }, turns: [...longTurns, turn(14, "user", "I draw my bow.")], plotPoints, gameState, quests });
export const contextEmpty = buildContext({ settings, turns: [], plotPoints, gameState, quests });

export const savedGames = [
  { name: "Mira at the inn", modified: "2026-12-16T10:30:00.000Z" },
  { name: "Before the mill", modified: "2026-12-15T18:05:00.000Z" },
  { name: "A save with a very long name that should wrap onto more than one line without breaking the layout", modified: "2026-12-10T09:00:00.000Z" },
];
