// The context builder (V2_PLAN §4): builds the chat messages of a story turn from the settings, summary chapters, turns, plot points,
// game state and quests, and says what went in and what was cut. Pure: same input, same output; no clock, no network, no storage.
// Layers in prompt order: Rules, Summary, Memory, Mentions, Scene (one system message), then the recent turns as real user and
// assistant messages, then the player's input. Words are counted by whitespace; tokens are an estimate (words / wordsPerToken).
import { ContextLimits as L, GameStateLimits } from "./constants";
import { QuestStateEnum } from "./enums";
import { lastCoveredIndex, chapterTurns } from "./turns";
import { buildRules, buildReplyLengthLine, SHORT_REPLY_RULE } from "./rules";
import { Headings, PLAYER_LABEL } from "./instructions.mjs";

// The hidden user line Continue sends when the player wrote nothing. It is never stored as a turn.
export const CONTINUE_LINE = "Continue the story from where it left off.";
// The Rules text is built by buildRules (rules.js, V2-S15); the short rule text lives there.
export { SHORT_REPLY_RULE, Headings, PLAYER_LABEL };
export const BACKGROUND_LABEL = "background, not in the scene";
// A character card loses fields in this order under space pressure (V2_PLAN §4.2); Description goes last.
export const CARD_DROP_ORDER = ["appearance", "skills", "age", "traits", "goal", "description"];
// Scene cards may lose these (not Description) before sending is refused.
const SCENE_DROP_LEVELS = CARD_DROP_ORDER.length - 1;

export const countWords = (text) => {
  const t = (text ?? "").trim();
  return t ? t.split(/\s+/).length : 0;
};
export const estimateTokens = (words) => Math.ceil(words / L.wordsPerToken);
export const defaultBudgetWords = (numCtx) => Math.floor(numCtx * L.budgetShare * L.wordsPerToken);

const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

// The settings the builder uses, with defaults for anything absent or invalid (a hand-edited file may hold either).
export const resolveContextSettings = (settings = {}) => {
  const n = settings.options?.num_ctx;
  const numCtx = Number.isInteger(n) && n > 0 ? n : L.defaultNumCtx;
  const given = settings.contextBudgetWords;
  const budgetIsDefault = !isInt(given, L.budgetWordsMin, L.budgetWordsMax);
  const order = settings.cutOrder;
  const orderOk = Array.isArray(order) && order.length === L.layers.length && L.layers.every((l) => order.includes(l));
  return {
    numCtx,
    budgetWords: budgetIsDefault ? defaultBudgetWords(numCtx) : given,
    budgetIsDefault,
    minRecentTurns: isInt(settings.minRecentTurns, L.minRecentTurnsMin, L.minRecentTurnsMax) ? settings.minRecentTurns : L.defaultMinRecentTurns,
    mentionTurns: isInt(settings.mentionTurns, 0, L.mentionTurnsMax) ? settings.mentionTurns : L.defaultMentionTurns,
    cutOrder: orderOk ? order : L.layers,
  };
};

// ---- Mentions: whole-word matching of names and aliases ----

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A name that starts with a capital letter matches case-sensitively; one that starts lowercase matches in any case.
const startsCapital = (name) => name[0] !== name[0].toLowerCase();
// Whole words only: no letter, digit or underscore directly before or after. A possessive (Mira's) ends at the apostrophe, so it matches.
const nameRegex = (name) =>
  new RegExp(`(?<![\\p{L}\\p{N}_])${name.split(/\s+/).map(escapeRegex).join("\\s+")}(?![\\p{L}\\p{N}_])`, startsCapital(name) ? "gu" : "giu");

// Names and aliases an item can be matched by. Names with fewer than 3 letters or digits are skipped (punctuation and spaces do not count).
const namesOf = (p) => [p.name, ...(p.aliases ?? [])].map((s) => (s ?? "").trim()).filter((s) => (s.match(/[\p{L}\p{N}]/gu) ?? []).length >= L.nameMinLetters);

// Where (offset in the text) and by which name an item was last mentioned, or null.
const lastMention = (p, text) => {
  let best = null;
  for (const name of namesOf(p)) {
    for (const m of text.matchAll(nameRegex(name))) {
      if (!best || m.index > best.at) best = { at: m.index, name };
    }
  }
  return best;
};

// ---- Cards ----

const list = (a) => (a ?? []).join(", ");
const characterLines = (c, level) => {
  const dropped = new Set(CARD_DROP_ORDER.slice(0, level));
  const has = (k, v) => v && !dropped.has(k);
  return [
    has("age", c.age) && `Age: ${c.age}`,
    has("skills", list(c.skills)) && `Skills: ${list(c.skills)}`,
    has("traits", list(c.traits)) && `Personality: ${list(c.traits)}`,
    has("appearance", c.appearance) && `Appearance: ${c.appearance}`,
    has("goal", c.goal) && `Goal: ${c.goal}`,
    has("description", c.description) && `Description: ${c.description}`,
  ].filter(Boolean);
};
const locationLines = (l) => (l.ambience ? [`Ambience: ${l.ambience}`] : []);
const card = (p, heading, level) => [heading, ...(p.type === "character" ? characterLines(p, level) : locationLines(p))].join("\n");

// ---- Layer text ----

const summaryText = (items) => (items.length ? Headings.summary + "\n" + items.map((i) => i.text).join("\n\n") : "");
const memoryText = (items) => (items.length ? Headings.memory + "\n" + items.map((i) => `- ${i.text}`).join("\n") : "");
const mentionsText = (items, level) =>
  items.length ? Headings.mentions + "\n" + items.map((i) => card(i.pp, `${i.pp.name} (${BACKGROUND_LABEL})`, level)).join("\n\n") : "";

const questText = (q) => {
  const objectives = (q.objectives ?? []).map((o) => `${o.text} - [${o.state}]`).join(", ");
  return [`Quest: ${q.name}`, q.description && `Description: ${q.description}`, objectives && `Objectives: ${objectives}`].filter(Boolean).join("\n");
};

const sceneText = (scene, level, playerLevel = 0) => {
  const { gameState: gs, location, player, present, quests } = scene;
  const lines = [
    gs.timeOfDay && `Time: ${gs.timeOfDay}`,
    gs.day && `Day: ${gs.day}`,
    gs.year && `Year: ${gs.year}`,
    location && card(location, `Location: ${location.name}`, 0),
    player && `${PLAYER_LABEL}:\n` + card(player, player.name, playerLevel),
    present.length > 0 && Headings.present + "\n" + present.map((c) => card(c, c.name, level)).join("\n\n"),
    quests.length > 0 && Headings.quests + "\n" + quests.map(questText).join("\n\n"),
  ].filter(Boolean);
  return lines.length ? Headings.scene + "\n" + lines.join("\n") : "";
};

// ---- The builder ----

const nonBlank = (t) => t.text.trim() !== "";

// Orders Story Bytes for Memory: linked ones first, then the newest. Equal times keep the later one first.
const rankMemory = (bytes, link) => {
  const ranked = bytes.map((b, i) => ({ b, i, link: link(b) }));
  ranked.sort((x, y) => (y.link ? 1 : 0) - (x.link ? 1 : 0) || (y.b.createdAt ?? "").localeCompare(x.b.createdAt ?? "") || y.i - x.i);
  return ranked;
};

// turns: the transcript. Its last turn is the player's input; when it is an assistant turn (Continue), CONTINUE_LINE is the input and every turn is history.
// Returns { empty, messages, refused, sections, budget }. refused is a message when the never-cut parts alone exceed the budget (sending must be refused).
export const buildContext = ({ settings = {}, summary = [], turns = [], plotPoints = [], gameState = {}, quests = [] }) => {
  const cfg = resolveContextSettings(settings);
  if (turns.length === 0) return { empty: true, messages: [], refused: null, sections: [], budget: budgetInfo(cfg, 0, 0) };

  const continuing = turns[turns.length - 1].role === "assistant";
  const history = continuing ? turns : turns.slice(0, -1);
  const input = continuing ? CONTINUE_LINE : turns[turns.length - 1].text.trim();
  const live = plotPoints.filter((p) => !p.archived);
  const byId = new Map(live.map((p) => [p.id, p]));
  const usable = live.filter((p) => !p.sample); // sample items show the owner the format; they never reach a prompt through Mentions or Memory

  // Rules
  const { text: rules, parts: rulesParts } = buildRules(settings);
  const lengthLine = buildReplyLengthLine(settings); // goes right before the player's input, not in Rules (V2-S15)

  // Scene (capped: 6 present characters, 5 active quests)
  const presentAll = (gameState.presentCharacterIds ?? []).map((id) => byId.get(id)).filter((p) => p?.type === "character");
  // V2-S14: the Player Character's card is always in Scene under its own label, once, and is not one of the present characters.
  const player = live.find((p) => p.type === "character" && p.isPlayer === true && !p.sample);
  const presentRest = presentAll.filter((p) => p !== player);
  const activeAll = quests.filter((q) => q.state === QuestStateEnum.ACTIVE && !q.sample);
  const location = gameState.currentLocationId ? byId.get(gameState.currentLocationId) : undefined;
  const scene = {
    gameState,
    location: location?.type === "location" ? location : undefined,
    player,
    present: presentRest.slice(0, GameStateLimits.presentMax),
    quests: activeAll.slice(0, L.sceneQuestsMax),
  };
  const inScene = new Set([...(scene.location ? [scene.location.id] : []), ...(player ? [player.id] : []), ...presentAll.map((p) => p.id)]);

  // Mentions
  const scanTurns = cfg.mentionTurns > 0 ? history.slice(-cfg.mentionTurns) : [];
  // Joined with NUL, which \s does not match, so a multi-word name cannot match across two turns.
  const scanText = [...scanTurns.map((t) => t.text), continuing ? "" : input].join("\u0000");
  const matches = [];
  for (const p of usable.filter((x) => x.type === "character" || x.type === "location")) {
    const m = lastMention(p, scanText);
    if (m) matches.push({ pp: p, ...m });
  }
  const mentionedIds = new Set(matches.map((m) => m.pp.id));
  const mentionCut = [];
  const pinned = usable.filter((p) => p.type === "character" && p.pinned).slice(0, 3);
  const mentionItems = [];
  for (const p of pinned) {
    if (inScene.has(p.id)) mentionCut.push({ label: p.name, reason: "pinned, but already in the scene" });
    else mentionItems.push({ pp: p, label: p.name, reason: "pinned" });
  }
  const pinnedIds = new Set(pinned.map((p) => p.id));
  const recentFirst = matches.filter((m) => !pinnedIds.has(m.pp.id)).sort((a, b) => b.at - a.at);
  let capped = 0;
  for (const m of recentFirst) {
    if (inScene.has(m.pp.id)) mentionCut.push({ label: m.pp.name, reason: "mentioned, but already in the scene" });
    else if (capped >= L.mentionCap) mentionCut.push({ label: m.pp.name, reason: `mention cap (${L.mentionCap})` });
    else { capped++; mentionItems.push({ pp: m.pp, label: m.pp.name, reason: `mentioned as "${m.name}"` }); }
  }

  // Memory
  const coveredIds = new Set(summary.flatMap((c) => chapterTurns(turns, c).map((t) => t.id)));
  const presentIds = new Set(presentAll.map((p) => p.id));
  const memoryCut = [];
  const linkReason = (b) => {
    if (b.locationId && b.locationId === gameState.currentLocationId && scene.location) return `linked to the current location (${scene.location.name})`;
    for (const id of b.characterIds ?? []) if (presentIds.has(id)) return `linked to ${byId.get(id).name} (present)`;
    for (const id of b.characterIds ?? []) if (mentionedIds.has(id)) return `linked to ${byId.get(id).name} (mentioned)`;
    return null;
  };
  const eligible = usable.filter((p) => p.type === "story_byte" && p.plot?.trim()).filter((b) => {
    if (b.turnId && coveredIds.has(b.turnId)) { memoryCut.push({ label: b.plot.slice(0, 40), reason: "its turn is inside a summarised range" }); return false; }
    return true; // hand-made bytes (no turnId) are always eligible
  });
  const memoryItems = rankMemory(eligible, linkReason).map(({ b, link }) => ({ pp: b, label: b.plot.slice(0, 40), text: b.plot.trim(), reason: link ? linkReason(b) : "newest" }));

  // Summary (oldest first; the number is the chapter's place in the list and stays when older ones are cut)
  const summaryItems = summary.map((c, i) => ({ label: `Chapter ${i + 1}`, text: `Chapter ${i + 1} - ${c.text}`, reason: "summarises earlier turns" }));

  // Recent story: turns after the last covered turn; extended back so at least minRecentTurns whole turns are kept
  const startAt = lastCoveredIndex(history, summary) + 1;
  let recent = history.slice(startAt).filter(nonBlank);
  let overlap = 0;
  if (recent.length < cfg.minRecentTurns) {
    const extra = history.slice(0, startAt).filter(nonBlank).slice(-(cfg.minRecentTurns - recent.length));
    overlap = extra.length;
    recent = [...extra, ...recent];
  }
  const floorStart = Math.max(0, recent.length - cfg.minRecentTurns);
  const recentWords = recent.map((t) => countWords(t.text));

  // Allocator
  let sceneLevel = 0;
  let playerLevel = 0;
  let mentionLevel = 0;
  let recentStart = 0;
  const cut = { summary: [], memory: memoryCut, mentions: [], recent: [], scene: [] };
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  // Summary, Memory and the recent turns can hold thousands of items, so their word counts are kept as running totals
  // and reduced on each cut (linear). Mentions and Scene are capped and small, so they are recounted.
  const sumHeader = countWords(summaryText([{ text: "x" }])) - 1;
  const memHeader = countWords(memoryText([{ text: "x" }])) - countWords("- x");
  const sumWords = summaryItems.map((i) => countWords(i.text));
  const memWords = memoryItems.map((i) => countWords(`- ${i.text}`));
  let sumTotal = sum(sumWords);
  let memTotal = sum(memWords);
  let recentTotal = sum(recentWords);
  const rulesWords = countWords(rules);
  const inputWords = countWords(input) + countWords(lengthLine);
  const words = () => rulesWords + (summaryItems.length ? sumHeader + sumTotal : 0) + (memoryItems.length ? memHeader + memTotal : 0)
    + countWords(mentionsText(mentionItems, mentionLevel)) + countWords(sceneText(scene, sceneLevel, playerLevel)) + recentTotal + inputWords;
  const over = () => words() > cfg.budgetWords;

  const steps = {
    memory: () => { const x = memoryItems.pop(); if (x) memTotal -= memWords.pop(); if (x) cut.memory.push({ label: x.label, reason: "over budget" }); return !!x; },
    summary: () => { const x = summaryItems.shift(); if (x) sumTotal -= sumWords.shift(); if (x) cut.summary.push({ label: x.label, reason: "over budget" }); return !!x; },
    mentions: () => {
      if (mentionLevel < CARD_DROP_ORDER.length) {
        const before = words();
        mentionLevel++;
        if (words() < before) cut.mentions.push({ label: `${CARD_DROP_ORDER[mentionLevel - 1]} from character cards`, reason: "over budget" });
        return true;
      }
      const x = mentionItems.pop();
      if (x) cut.mentions.push({ label: x.label, reason: "over budget" });
      return !!x;
    },
  };
  for (const layer of cfg.cutOrder) while (over() && steps[layer]());
  while (over() && recentStart < floorStart) {
    cut.recent.push({ label: `${recent[recentStart].role} turn ${recent[recentStart].id}`, reason: "over budget (oldest first)" });
    recentTotal -= recentWords[recentStart];
    recentStart++;
  }
  while (over() && sceneLevel < SCENE_DROP_LEVELS) {
    const before = words();
    sceneLevel++;
    if (words() < before) cut.scene.push({ label: `${CARD_DROP_ORDER[sceneLevel - 1]} from character cards`, reason: "over budget" });
  }
  // The Player Character's card is compacted last, after the present characters' cards.
  while (over() && player && playerLevel < SCENE_DROP_LEVELS) {
    const before = words();
    playerLevel++;
    if (words() < before) cut.scene.push({ label: `${CARD_DROP_ORDER[playerLevel - 1]} from the Player character card`, reason: "over budget" });
  }
  for (const p of presentRest.slice(scene.present.length)) cut.scene.push({ label: p.name, reason: `scene cap (${GameStateLimits.presentMax} characters)` });
  for (const q of activeAll.slice(scene.quests.length)) cut.scene.push({ label: q.name, reason: `scene cap (${L.sceneQuestsMax} quests)` });

  const sceneStr = sceneText(scene, sceneLevel, playerLevel);
  const recentKept = recent.slice(recentStart);
  const total = words();
  const neverCut = countWords(rules) + countWords(sceneStr) + sum(recentWords.slice(floorStart)) + countWords(input) + countWords(lengthLine);
  const refused = total > cfg.budgetWords
    ? `Cannot send: the rules, the scene, the last ${cfg.minRecentTurns} turns and your message use ${neverCut} words, more than the budget of ${cfg.budgetWords} words. ` +
      `Shorten the rules or the scene, lower minRecentTurns, or raise contextBudgetWords or num_ctx.`
    : null;

  const system = [rules, summaryText(summaryItems), memoryText(memoryItems), mentionsText(mentionItems, mentionLevel), sceneStr].filter(Boolean).join("\n\n");
  const messages = [
    ...(system ? [{ role: "system", content: system }] : []), // an empty system message is left out
    ...recentKept.map((t) => ({ role: t.role, content: t.text.trim() })),
    { role: "user", content: [lengthLine, input].filter(Boolean).join("\n\n") },
  ];

  const sec = (key, label, policy, text, included, cutList) => ({ key, label, policy, text, words: countWords(text), included, cut: cutList });
  const sceneIncluded = [
    ...(scene.gameState.timeOfDay || scene.gameState.day || scene.gameState.year ? [{ label: "Time, day, year", reason: "game state" }] : []),
    ...(scene.location ? [{ label: scene.location.name, reason: "current location" }] : []),
    ...(scene.player ? [{ label: scene.player.name, reason: "Player character" }] : []),
    ...scene.present.map((c) => ({ label: c.name, reason: "present" })),
    ...scene.quests.map((q) => ({ label: q.name, reason: "active quest" })),
  ];
  const sections = [
    sec("rules", "Rules", "never cut", rules, rulesParts.map((p) => ({ label: p.label, reason: "settings" })), []),
    sec("summary", "Summary", "cut 2nd by default", summaryText(summaryItems), summaryItems.map(({ label, reason }) => ({ label, reason })), cut.summary),
    sec("memory", "Memory", "cut 1st by default", memoryText(memoryItems), memoryItems.map(({ label, reason }) => ({ label, reason })), cut.memory),
    sec("mentions", "Mentions", "cut 3rd by default", mentionsText(mentionItems, mentionLevel), mentionItems.map(({ label, reason }) => ({ label, reason })), [...mentionCut, ...cut.mentions]),
    sec("scene", "Scene", "never cut", sceneStr, sceneIncluded, cut.scene),
    sec("recent", "Recent story", `last ${cfg.minRecentTurns} turns always kept`, recentKept.map((t) => t.text.trim()).join("\n\n"),
      recentKept.map((t, i) => ({ label: `${t.role} turn ${t.id}`, reason: recentStart + i < overlap ? "kept although summarised, to reach minRecentTurns" : recentStart + i >= floorStart ? "floor (minRecentTurns)" : "fits the budget" })),
      [...(startAt > 0 ? [{ label: `${startAt} older turns`, reason: "covered by the summary" }] : []), ...cut.recent]),
    sec("replyLength", "Reply length", "never cut, goes before the input", lengthLine, lengthLine ? [{ label: "Reply length rule", reason: `replyLength is ${settings.replyLength}` }] : [], []),
    sec("input", "Player's input", "never cut", input, [{ label: continuing ? "Continue line" : "Player's input", reason: continuing ? "no new input" : "latest turn" }], []),
  ];
  return { empty: false, messages, refused, sections, budget: budgetInfo(cfg, total, neverCut) };
};

function budgetInfo(cfg, totalWords, neverCutWords) {
  return {
    budgetWords: cfg.budgetWords,
    budgetIsDefault: cfg.budgetIsDefault,
    numCtx: cfg.numCtx,
    totalWords,
    neverCutWords,
    estimatedTokens: estimateTokens(totalWords),
    minRecentTurns: cfg.minRecentTurns,
    mentionTurns: cfg.mentionTurns,
    cutOrder: cfg.cutOrder,
  };
}
