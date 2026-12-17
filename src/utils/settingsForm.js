import { ContextLimits as L, WorldLimits as W } from "./constants";
import { resolveContextSettings } from "./context";

// The Settings form's story, context and world fields (V2_PLAN §3.4). Pure: the modal holds the strings, this checks them and builds the saved fields.
export const ReplyLengths = ["normal", "short"];
export const WorldUpdateLabels = { off: "Off", manual: "Manual (Update world button)", review: "Review (after every reply)" };
export const LayerLabels = { memory: "Memory", summary: "Summary", mentions: "Mentions" };

// The form's starting values (strings for the number fields), from the stored settings and their defaults.
export const initialFields = (settings) => {
  const r = resolveContextSettings(settings);
  return {
    replyLength: ReplyLengths.includes(settings.replyLength) ? settings.replyLength : "normal",
    // Blank means "the default" (a share of num_ctx); a stored value is shown as it is.
    contextBudgetWords: r.budgetIsDefault ? "" : String(r.budgetWords),
    minRecentTurns: String(r.minRecentTurns),
    mentionTurns: String(r.mentionTurns),
    cutOrder: r.cutOrder,
    worldUpdates: W.worldUpdates.includes(settings.worldUpdates) ? settings.worldUpdates : "manual",
    worldModel: typeof settings.worldModel === "string" ? settings.worldModel : "",
  };
};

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
  if (f.worldModel.length > W.modelMax) errors.worldModel = `At most ${W.modelMax} characters.`;
  return errors;
};

// The settings fields to save. A blank budget is left out (the default applies); a blank worldModel is saved as "" (the story model).
export const toSettingsFields = (f) => {
  const out = {
    replyLength: f.replyLength,
    minRecentTurns: Number(f.minRecentTurns),
    mentionTurns: Number(f.mentionTurns),
    cutOrder: f.cutOrder,
    worldUpdates: f.worldUpdates,
    worldModel: f.worldModel,
  };
  if (f.contextBudgetWords.trim() !== "") out.contextBudgetWords = Number(f.contextBudgetWords);
  return out;
};

// worldModel blank = the story model. A different model may have to be loaded next to the story model and slow both.
export const worldModelDiffers = (worldModel, storyModel) => worldModel.trim() !== "" && worldModel !== storyModel;
