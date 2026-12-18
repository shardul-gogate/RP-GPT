import { ContextLimits as L, WorldLimits as W, SummaryLimits as S, PromptLimits as P } from "./constants";
import { BadGenreChars, houseRulesError, resolvePersona } from "./rules";
import { resolveContextSettings } from "./context";
import { resolveSummarySettings } from "./summary";

// The Settings form's story, context and world fields (V2_PLAN §3.4). Pure: the modal holds the strings, this checks them and builds the saved fields.
export const ReplyLengths = P.replyLengths;
export const ReplyLengthLabels = { very_short: "Very short", short: "Short", normal: "Normal (adds no rule)", long: "Long", very_long: "Very long" };
export const PerspectiveLabels = { "": "Not set (adds no rule)", first: "First person", second: "Second person", third: "Third person" };
export const PersonaLabels = { game_master: "Game master", storyteller: "Storyteller" };
export const WorldUpdateLabels = { off: "Off", manual: "Manual (Update world button)", review: "Review (after every reply)" };
export const LayerLabels = { memory: "Memory", summary: "Summary", mentions: "Mentions" };

// The form's starting values (strings for the number fields), from the stored settings and their defaults.
export const initialFields = (settings) => {
  const r = resolveContextSettings(settings);
  const shares = resolveSummarySettings(settings);
  return {
    persona: resolvePersona(settings.persona),
    houseRules: typeof settings.houseRules === "string" ? settings.houseRules : "",
    genre: typeof settings.genre === "string" ? settings.genre : "",
    perspective: P.perspectives.includes(settings.perspective) ? settings.perspective : "",
    // Blank means "the default" (a share of num_ctx); a stored value is shown as it is.
    contextBudgetWords: r.budgetIsDefault ? "" : String(r.budgetWords),
    minRecentTurns: String(r.minRecentTurns),
    mentionTurns: String(r.mentionTurns),
    cutOrder: r.cutOrder,
    worldUpdates: W.worldUpdates.includes(settings.worldUpdates) ? settings.worldUpdates : "manual",
    worldModel: typeof settings.worldModel === "string" ? settings.worldModel : "",
    // The shares are shown as stored (a fraction of the context budget), with the default when none is stored.
    recentShare: String(shares.recentShare),
    summaryShare: String(shares.summaryShare),
  };
};

// A fraction such as 0.6 (digits with at most one point), in [min, max].
const fraction = (text, min, max) => (/^\d*\.?\d+$/.test(text.trim()) && Number(text) >= min && Number(text) <= max ? Number(text) : null);
const wholeNumber = (text, min, max) => (/^\d+$/.test(text.trim()) && Number(text) >= min && Number(text) <= max ? Number(text) : null);

// Error messages by field name; an empty object means the form can be saved.
export const validateFields = (f) => {
  const errors = {};
  if (f.contextBudgetWords.trim() !== "" && wholeNumber(f.contextBudgetWords, L.budgetWordsMin, L.budgetWordsMax) === null) {
    errors.contextBudgetWords = `Use a whole number from ${L.budgetWordsMin} to ${L.budgetWordsMax}, or leave it blank for the default.`;
  }
  if (wholeNumber(f.minRecentTurns, L.minRecentTurnsMin, L.minRecentTurnsMax) === null) errors.minRecentTurns = `Use a whole number from ${L.minRecentTurnsMin} to ${L.minRecentTurnsMax}.`;
  if (wholeNumber(f.mentionTurns, 0, L.mentionTurnsMax) === null) errors.mentionTurns = `Use a whole number from 0 to ${L.mentionTurnsMax}.`;
  if (!L.layers.every((l) => f.cutOrder.includes(l))) errors.cutOrder = "Each of Memory, Summary and Mentions must appear once.";
  if (fraction(f.recentShare, S.recentShareMin, S.recentShareMax) === null) errors.recentShare = `Use a number from ${S.recentShareMin} to ${S.recentShareMax}.`;
  if (fraction(f.summaryShare, S.summaryShareMin, S.summaryShareMax) === null) errors.summaryShare = `Use a number from ${S.summaryShareMin} to ${S.summaryShareMax}.`;
  if (BadGenreChars.test(f.genre)) errors.genre = "Use one line of plain text, with no tabs, new lines or invisible characters.";
  else if ([...f.genre.trim()].length > P.genreMax) errors.genre = `At most ${P.genreMax} characters.`;
  if (houseRulesError(f.houseRules)) errors.houseRules = houseRulesError(f.houseRules);
  if (f.worldModel.length > W.modelMax) errors.worldModel = `At most ${W.modelMax} characters.`;
  return errors;
};

// The settings fields to save. A blank budget is left out (the default applies); a blank worldModel is saved as "" (the story model).
export const toSettingsFields = (f) => {
  const out = {
    persona: f.persona,
    perspective: f.perspective,
    minRecentTurns: Number(f.minRecentTurns),
    mentionTurns: Number(f.mentionTurns),
    cutOrder: f.cutOrder,
    worldUpdates: f.worldUpdates,
    worldModel: f.worldModel,
    recentShare: Number(f.recentShare),
    summaryShare: Number(f.summaryShare),
  };
  // A blank genre or blank house rules are left out (unset); the modal removes a stored one.
  if (f.genre.trim() !== "") out.genre = f.genre.trim();
  if (f.houseRules.trim() !== "") out.houseRules = f.houseRules.trim();
  if (f.contextBudgetWords.trim() !== "") out.contextBudgetWords = Number(f.contextBudgetWords);
  return out;
};

// worldModel blank = the story model. A different model may have to be loaded next to the story model and slow both.
export const worldModelDiffers = (worldModel, storyModel) => worldModel.trim() !== "" && worldModel !== storyModel;

// A hint (not an error) when a long reply is chosen with a num_predict too small for it: Ollama stops at num_predict, even mid-sentence.
export const numPredictHint = (replyLength, numPredict) => {
  const need = { long: P.hintNumPredictLong, very_long: P.hintNumPredictVeryLong }[replyLength];
  return need && numPredict < need ? `A ${replyLength === "long" ? "long" : "very long"} reply can be cut off in the middle of a sentence: num_predict is ${numPredict}, and Ollama stops there. Raise it to at least ${need}.` : "";
};
