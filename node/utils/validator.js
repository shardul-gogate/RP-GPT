import { validatePlotPoints } from "./plotPointValidator.js";
import { validateGameState, validateQuests } from "./worldValidator.js";
import { ContextLimits, WorldLimits, SummaryLimits, PromptLimits, ThemeLimits } from "./constants.js";
import { validateChangeLog } from "./changeLogValidator.js";
import { validateProgress, validateSummary } from "./turnValidator.js";
import { validateProposals } from "./proposalValidator.js";

// replyLength and the context settings (V2-S5) are optional: an absent one means its default (the seed has them; an older file may not).
export const ReplyLengths = PromptLimits.replyLengths;
// genre (V2-S15): one line of text, no control, format, lone surrogate or space-like characters other than a plain space (new line, tab, zero-width, direction marks, U+2028, U+2029, no-break space). Length is checked after trimming.
const BadGenreChars = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]|(?! )\p{Zs}/u;
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
// V2-S16: the two free-text instruction fields are gone. The settings POST refuses a body that still holds one (removedSettingsError);
// Load Game still accepts an old save that holds them (validateSettings does not check for them), and the data script removes them from old files.
const RemovedSettings = ["systemInstructions", "summaryInstructions"];
export const removedSettingsError = (body) => {
    const k = RemovedSettings.find((name) => body !== null && typeof body === "object" && Object.hasOwn(body, name));
    return k ? `Invalid settings: '${k}' was removed in V2-S16 and must be deleted from the settings.` : null;
};
// houseRules (V2-S16): like genre, but line feeds (\n) are allowed. At most houseRulesMax characters after trimming.
const validHouseRules = (v) => typeof v === "string" && !BadGenreChars.test(v.replaceAll("\n", "")) && [...v.trim()].length <= PromptLimits.houseRulesMax;
const validateSettings = (body) => {
    if (body.persona !== undefined && !PromptLimits.personas.includes(body.persona)) return `Invalid settings: 'persona' must be one of ${PromptLimits.personas.join(", ")}.`;
    if (body.houseRules !== undefined && !validHouseRules(body.houseRules)) return `Invalid settings: 'houseRules' must be plain text of at most ${PromptLimits.houseRulesMax} characters, with no tabs, control or invisible characters (new lines are fine).`;
    // theme (V2-S13) is optional: absent means the default theme, so an older file stays valid and is never rewritten.
    if (body.theme !== undefined && !ThemeLimits.themes.includes(body.theme)) return `Invalid settings: 'theme' must be one of ${ThemeLimits.themes.join(", ")}.`;
    const L = ContextLimits;
    if (body.replyLength !== undefined && !ReplyLengths.includes(body.replyLength)) return `Invalid settings: 'replyLength' must be one of ${ReplyLengths.join(", ")}.`;
    if (body.genre !== undefined && !(typeof body.genre === "string" && !BadGenreChars.test(body.genre) && [...body.genre.trim()].length <= PromptLimits.genreMax)) return `Invalid settings: 'genre' must be one line of text of at most ${PromptLimits.genreMax} characters, with no control or invisible characters.`;
    if (body.perspective !== undefined && !PromptLimits.perspectives.includes(body.perspective)) return `Invalid settings: 'perspective' must be one of "", ${PromptLimits.perspectives.filter(Boolean).join(", ")}.`;
    if (body.contextBudgetWords !== undefined && !isInt(body.contextBudgetWords, L.budgetWordsMin, L.budgetWordsMax)) return `Invalid settings: 'contextBudgetWords' must be a whole number from ${L.budgetWordsMin} to ${L.budgetWordsMax}.`;
    if (body.minRecentTurns !== undefined && !isInt(body.minRecentTurns, L.minRecentTurnsMin, L.minRecentTurnsMax)) return `Invalid settings: 'minRecentTurns' must be a whole number from ${L.minRecentTurnsMin} to ${L.minRecentTurnsMax}.`;
    if (body.mentionTurns !== undefined && !isInt(body.mentionTurns, 0, L.mentionTurnsMax)) return `Invalid settings: 'mentionTurns' must be a whole number from 0 to ${L.mentionTurnsMax}.`;
    if (body.cutOrder !== undefined && !(Array.isArray(body.cutOrder) && body.cutOrder.length === L.layers.length && L.layers.every((l) => body.cutOrder.includes(l)))) return `Invalid settings: 'cutOrder' must list each of ${L.layers.join(", ")} once.`;
    // The world settings (V2-S7) are optional too: worldUpdates absent means manual; a blank or absent worldModel or summaryModel means the story model.
    if (body.worldUpdates !== undefined && !WorldLimits.worldUpdates.includes(body.worldUpdates)) return `Invalid settings: 'worldUpdates' must be one of ${WorldLimits.worldUpdates.join(", ")}.`;
    for (const k of ["worldModel", "summaryModel"]) {
        const v = body[k];
        if (v !== undefined && !(typeof v === "string" && v.length <= WorldLimits.modelMax && !/[\x00-\x1f\x7f]/.test(v))) return `Invalid settings: '${k}' must be text of at most ${WorldLimits.modelMax} characters (blank means the story model).`;
    }
    // recentShare and summaryShare (V2-S9) are optional: absent means 0.6 and 0.2.
    const S = SummaryLimits;
    const share = (v, min, max) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
    if (body.recentShare !== undefined && !share(body.recentShare, S.recentShareMin, S.recentShareMax)) return `Invalid settings: 'recentShare' must be a number from ${S.recentShareMin} to ${S.recentShareMax}.`;
    if (body.summaryShare !== undefined && !share(body.summaryShare, S.summaryShareMin, S.summaryShareMax)) return `Invalid settings: 'summaryShare' must be a number from ${S.summaryShareMin} to ${S.summaryShareMax}.`;
    return null;
};

const MaxGameNameLength = 100;

// shortcut: Windows reserved names (CON, NUL) are not rejected; the app targets macOS/Linux. Add if Windows is supported.
export const validGameName = (gameName) => {
    if (!gameName || typeof gameName !== "string" || gameName.length > MaxGameNameLength || /[\x00-\x1f\x7f]/.test(gameName)
        || gameName.trim() === "" || gameName === "." || gameName.includes("..") || gameName.includes("/") || gameName.includes("\\")) {
        return false
    }
    return true
}


// Body checks for the resource files. Returns an error message, or null when the body is fine.
// shortcut: plot points are checked field by field (plotPointValidator.js); game state and quests in worldValidator.js; turns and summary chapters in turnValidator.js; the other resources only for top-level shape, ids and size. Tighten per resource as the later stories change them.
export const MaxResourceBytes = 5 * 1024 * 1024;
const MaxIdLength = 100;
const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const resourceShapes = {
    plotpoints: { array: true, ids: true, deep: validatePlotPoints },
    quests: { array: true, ids: true, deep: validateQuests },
    progress: { array: false, nonEmpty: true, deep: validateProgress, hint: " Old transcripts need the one-off exec/convert-turns-chapters.mjs." },
    summary: { array: true, objects: true, deep: validateSummary },
    changelog: { array: true, ids: true, deep: validateChangeLog },
    proposals: { array: true, ids: true, deep: validateProposals },
    gamestate: { array: false, nonEmpty: true, deep: validateGameState },
    settings: { array: false, nonEmpty: true, required: ["ollamaModel"], deep: validateSettings },
};

export const validateResourceBody = (resource, body) => {
    const shape = resourceShapes[resource];
    if (!shape) throw new Error(`Unknown resource '${resource}'`);
    if (shape.array ? !Array.isArray(body) : !isPlainObject(body)) {
        return `Invalid ${resource}: expected ${shape.array ? "an array" : "an object"}.${shape.hint ?? ""}`;
    }
    // An empty object is what the body parser gives for a request with no body at all.
    if (shape.nonEmpty && Object.keys(body).length === 0) return `Invalid ${resource}: empty.`;
    const missing = (shape.required ?? []).find((k) => typeof body[k] !== "string" || body[k].trim() === "");
    if (missing) return `Invalid ${resource}: '${missing}' is required.`;
    if (Buffer.byteLength(JSON.stringify(body)) > MaxResourceBytes) return `Invalid ${resource}: too large.`;
    if (shape.strings && !body.every((m) => typeof m === "string")) return `Invalid ${resource}: every entry must be text.`;
    if (shape.objects && !body.every(isPlainObject)) return `Invalid ${resource}: every entry must be an object.`;
    if (shape.ids) {
        const seen = new Set();
        for (const item of body) {
            if (!isPlainObject(item)) return `Invalid ${resource}: every entry must be an object.`;
            if (typeof item.id !== "string" || item.id.trim() === "" || item.id.length > MaxIdLength) return `Invalid ${resource}: every entry needs an id.`;
            if (seen.has(item.id)) return `Invalid ${resource}: duplicate id '${item.id}'.`;
            seen.add(item.id);
        }
    }
    if (shape.deep) return shape.deep(body);
    return null;
};

export const resourceForFile = {
    "plotpoints.json": "plotpoints",
    "quests.json": "quests",
    "gamestate.json": "gamestate",
    "progress.json": "progress",
    "ollamasettings.json": "settings",
    "summary.json": "summary",
    "changelog.json": "changelog",
    "proposals.json": "proposals",
};
