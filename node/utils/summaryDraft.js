// Pure helpers of the auto summary (V2_PLAN §6, V2-S9): which turns and chapters a draft may cover, the prompts, the answer check and the proposals.
// No file access and no clock: routes/summary.js reads the files, calls these and stores the result. Accept (utils/proposalAccept.js) uses checkRange again.
import { SummaryLimits as S, ContextLimits as C } from "./constants.js";

export const countWords = (text) => {
    const t = (text ?? "").trim();
    return t ? t.split(/\s+/).length : 0;
};

export const minRecentOf = (settings) => (Number.isInteger(settings?.minRecentTurns) && settings.minRecentTurns >= C.minRecentTurnsMin && settings.minRecentTurns <= C.minRecentTurnsMax ? settings.minRecentTurns : C.defaultMinRecentTurns);

// Does a chapter from fromTurnId to toTurnId fit the story? turnIds: the ids of the story's turns, oldest first (the client's list: progress.json lags behind).
// chapters: the stored chapters. A draft starts right after the last chapter that still resolves, ends before the last minRecent turns and covers at least one turn.
// Returns null when it fits, or { code, message }.
export const checkRange = ({ turnIds, fromTurnId, toTurnId, chapters, minRecent }) => {
    const pos = new Map(turnIds.map((id, i) => [id, i]));
    const from = pos.get(fromTurnId);
    const to = pos.get(toTurnId);
    if (from === undefined || to === undefined) return { code: "unknown_turn", message: "A turn of this summary is no longer in the story." };
    if (to < from) return { code: "order", message: "The summary ends before it starts." };
    if (to > turnIds.length - 1 - minRecent) return { code: "recent", message: `A summary never covers the last ${minRecent} turns.` };
    let covered = -1;
    for (const c of chapters) {
        const end = pos.get(c.toTurnId);
        if (end !== undefined && end > covered) covered = end;
    }
    if (from !== covered + 1) return { code: "gap", message: "The summary does not follow the last chapter." };
    return null;
};

// The oldest contiguous run of chapters a merge covers: it leaves the newest keepApart apart and reads at most mergeWordsMax words.
// Returns the chapters of the run (at least mergeMinChapters), or null when there is nothing to merge.
export const pickMergeRun = (chapters) => {
    const candidates = chapters.slice(0, Math.max(0, chapters.length - S.keepApart));
    const run = [];
    let words = 0;
    for (const c of candidates) {
        const w = countWords(c.text);
        if (words + w > S.mergeWordsMax) break;
        words += w;
        run.push(c);
    }
    return run.length >= S.mergeMinChapters ? run : null;
};

const DefaultInstructions = "You summarize a story. Write one or two short paragraphs. Keep the names, places and facts that matter. Do not add anything that is not in the text.";
const instructionsOf = (settings) => (typeof settings?.summaryInstructions === "string" && settings.summaryInstructions.trim() ? settings.summaryInstructions : DefaultInstructions);

// turns: the turns the chapter covers { role, text }. chapters: the chapters so far (the last one is given as background so the new chapter follows on).
export const buildDraftMessages = (settings, chapters, turns) => {
    const last = chapters[chapters.length - 1];
    const lines = [
        ...(last ? ["The story so far (the last chapter):", last.text, ""] : []),
        "Write the next chapter. It covers only the turns below.",
        "",
        ...turns.map((t) => `${t.role === "user" ? "Player" : "Story"}: ${t.text.trim()}`),
    ];
    return [{ role: "system", content: instructionsOf(settings) }, { role: "user", content: lines.join("\n") }];
};

// run: the chapters to merge, oldest first. A chapter the owner edited is marked: the prompt asks to keep its facts.
export const buildMergeMessages = (settings, run) => {
    const lines = [
        "Merge these chapters of a story into one chapter. Keep every fact that matters. Keep the facts of chapters the owner edited.",
        "",
        ...run.flatMap((c, i) => [`Chapter ${i + 1}${c.edited ? " (edited by the owner)" : ""}:`, c.text.trim(), ""]),
    ];
    return [{ role: "system", content: instructionsOf(settings) }, { role: "user", content: lines.join("\n") }];
};

// The model's answer as chapter text, or null (empty, or longer than a chapter may be: the caller retries once).
export const parseDraftText = (text) => {
    if (typeof text !== "string") return null;
    const t = text.trim();
    return t !== "" && t.length <= S.textMax ? t : null;
};

// A merge answer must also be shorter than the chapters it replaces: a model that expands them only adds noise (the caller retries once).
export const parseMergeText = (run) => {
    const parse = (text) => {
        const t = parseDraftText(text);
        return t !== null && t.length <= run.reduce((n, c) => n + c.text.trim().length, 0) ? t : null;
    };
    parse.failMessage = "The merged text was longer than the chapters it replaces, even after one retry. Try again, or edit the chapters yourself.";
    return parse;
};

// One pending proposal that adds a chapter. The owner may edit the text before Accept (Accept takes the text).
export const buildDraftProposal = ({ fromTurnId, toTurnId, text }, { now, newId }) => {
    const id = newId("c_");
    return {
        id: newId("pr_"), turnId: toTurnId, createdAt: now, groupId: "", baseRev: null, status: "pending", kinds: ["summary"],
        change: { file: "summary", op: "create", target: id, value: { id, fromTurnId, toTurnId, text, source: "ai", edited: false } },
    };
};

// A linked group: the first chapter of the run becomes the merged chapter (its id stays), the others are deleted. Undo restores them all.
export const buildMergeProposals = (run, text, { now, newId }) => {
    const first = run[0];
    const last = run[run.length - 1];
    const groupId = newId("g_");
    const base = { turnId: last.toTurnId, createdAt: now, groupId, status: "pending", kinds: ["summary_merge"] };
    const { rev: _rev, updatedAt: _updated, ...firstFields } = first;
    return [
        { ...base, id: newId("pr_"), baseRev: first.rev, change: { file: "summary", op: "update", target: first.id, baseRev: first.rev, value: { ...firstFields, toTurnId: last.toTurnId, text, source: "merge", edited: false } } },
        ...run.slice(1).map((c) => ({ ...base, id: newId("pr_"), baseRev: c.rev, change: { file: "summary", op: "delete", target: c.id, baseRev: c.rev } })),
    ];
};

export const isSummaryProposal = (p) => p?.change?.file === "summary";
