// The auto summary (V2_PLAN §6, V2-S9), as pure functions: when a draft or a merge is due, which turns a draft covers, the pause after a decline,
// and what the banner says. No fetch, no React, no clock (callers pass what they need). The server checks every range again (node/utils/summaryDraft.js).
import { SummaryLimits as S } from "./constants";
import { resolveContextSettings, countWords } from "./context";
import { lastCoveredIndex } from "./turns";

export const isSummaryProposal = (p) => p?.change?.file === "summary";
// The proposals the review screen, the pending chip and Accept all deal with: everything but the summary ones (the summary editor owns those).
export const worldProposalsOnly = (list) => list.filter((p) => !isSummaryProposal(p));

const share = (v, min, max, fallback) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : fallback);
export const resolveSummarySettings = (settings = {}) => ({
  ...resolveContextSettings(settings),
  recentShare: share(settings.recentShare, S.recentShareMin, S.recentShareMax, S.defaultRecentShare),
  summaryShare: share(settings.summaryShare, S.summaryShareMin, S.summaryShareMax, S.defaultSummaryShare),
});

// Words of the recent story: the turns after the last chapter.
export const recentWords = (turns, chapters) => turns.slice(lastCoveredIndex(turns, chapters) + 1).reduce((n, t) => n + countWords(t.text), 0);
export const summaryWords = (chapters) => chapters.reduce((n, c) => n + countWords(c.text), 0);

// The turns of the next draft, or null when there is nothing to summarize (or, for an automatic draft, nothing is due).
// auto: the recent story must be above recentShare of the budget, and the draft aims to bring it down to half of recentShare, so one draft is not retriggered by the next turn.
// Summarize now (auto false): the oldest turns above the floor, whatever the sizes. Both stop at about draftWordsMax words (at least one turn), never reach the last minRecentTurns turns,
// and do not end on the player's own turn when a reply of it is part of the range (the exchange stays whole).
// Returns { fromTurnId, toTurnId, turns: [{ id, role, text }] }.
export const planDraft = (turns, chapters, settings, { auto }) => {
  const r = resolveSummarySettings(settings);
  const start = lastCoveredIndex(turns, chapters) + 1;
  const last = turns.length - 1 - r.minRecentTurns;
  if (start > last) return null;
  const recent = recentWords(turns, chapters);
  if (auto && recent <= r.recentShare * r.budgetWords) return null;
  const stop = (r.recentShare / 2) * r.budgetWords;
  let end = start - 1;
  let taken = 0;
  for (let i = start; i <= last; i++) {
    const w = countWords(turns[i].text);
    if (taken > 0 && taken + w > S.draftWordsMax) break;
    if (i - start >= S.turnsMax) break; // the server takes at most turnsMax turns
    taken += w;
    end = i;
    if (auto && recent - taken <= stop) break;
  }
  if (end > start && turns[end].role === "user") end--;
  const range = turns.slice(start, end + 1);
  return { fromTurnId: range[0].id, toTurnId: range[range.length - 1].id, turns: range.map(({ id, role, text }) => ({ id, role, text })) };
};

// The oldest contiguous run of chapters a merge covers (the same rule as the server's pickMergeRun): the newest keepApart stay apart, at most mergeWordsMax words, at least 2 chapters.
export const pickMergeRun = (chapters) => {
  const run = [];
  let words = 0;
  for (const c of chapters.slice(0, Math.max(0, chapters.length - S.keepApart))) {
    const w = countWords(c.text);
    if (words + w > S.mergeWordsMax) break;
    words += w;
    run.push(c);
  }
  return run.length >= S.mergeMinChapters ? run : null;
};

// A merge is due when the summary is above summaryShare of the budget and there is a run to merge.
export const mergeDue = (chapters, settings) => {
  const r = resolveSummarySettings(settings);
  return summaryWords(chapters) > r.summaryShare * r.budgetWords && pickMergeRun(chapters) !== null;
};

// After a decline no automatic draft or merge starts until pauseTurns new turns exist. The decline time is the proposal's decidedAt (set by the server);
// a turn counts when it was created after it. The button still works.
export const autoPaused = (proposals, turns) => {
  const times = proposals.filter((p) => isSummaryProposal(p) && p.status === "declined" && p.decidedAt).map((p) => Date.parse(p.decidedAt));
  if (times.length === 0) return false;
  const at = Math.max(...times);
  return turns.filter((t) => Date.parse(t.createdAt) > at).length < S.pauseTurns;
};

// What should start now, or null: { kind: "draft", plan } | { kind: "merge" }. A draft comes before a merge. Nothing starts while a summary
// proposal is pending or out of date (the owner decides first), while one is being written, or during the pause after a decline.
export const nextAutoSummary = ({ turns, chapters, settings, proposals }) => {
  if (proposals.some((p) => isSummaryProposal(p) && (p.status === "pending" || p.status === "stale"))) return null;
  if (autoPaused(proposals, turns)) return null;
  const plan = planDraft(turns, chapters, settings, { auto: true });
  if (plan) return { kind: "draft", plan };
  if (mergeDue(chapters, settings)) return { kind: "merge" };
  return null;
};

// The pending (or out-of-date) summary proposals as one item: { kind, status, members, from, to } with the turn numbers (1-based) of a draft, or the chapter numbers of a merge.
export const pendingSummary = (proposals, turns, chapters) => {
  const mine = proposals.filter((p) => isSummaryProposal(p) && p.status !== "declined");
  if (mine.length === 0) return null;
  const status = mine.some((p) => p.status === "stale") ? "stale" : "pending";
  const first = mine[0];
  if (first.kinds?.includes("summary_merge")) {
    const ids = mine.map((p) => p.change.target);
    const numbers = ids.map((id) => chapters.findIndex((c) => c.id === id) + 1).filter((n) => n > 0);
    return { kind: "merge", status, members: mine, from: Math.min(...numbers), to: Math.max(...numbers), text: mine.find((p) => p.change.op === "update")?.change.value.text ?? "" };
  }
  const v = first.change.value;
  const at = (id) => turns.findIndex((t) => t.id === id) + 1;
  return { kind: "draft", status, members: mine, from: at(v.fromTurnId), to: at(v.toTurnId), text: v.text };
};
