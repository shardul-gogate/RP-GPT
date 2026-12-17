import crypto from "crypto";
import { readFile, readFileNow, writeFileNow, withWriteLock } from "../utils/fileHelpers.js";
import { FilePaths, ApiPaths, SummaryLimits as S } from "../utils/constants.js";
import { createWorldClient } from "../utils/ollamaClient.js";
import { validateResourceBody } from "../utils/validator.js";
import { runExtraction, ExtractionError } from "../utils/worldExtract.js";
import { startRun, endRun, isStale, cancel, cancelRuns, anyRunning } from "../utils/worldRuns.js";
import { RunTimeoutMs } from "./world.js";
import {
    countWords, minRecentOf, checkRange, pickMergeRun, buildDraftMessages, buildMergeMessages, parseDraftText,
    buildDraftProposal, buildMergeProposals, isSummaryProposal, parseMergeText,
} from "../utils/summaryDraft.js";

// V2-S9 backend of the auto summary (V2_PLAN §6). The model only proposes: a draft or a merge becomes a pending proposal in proposals.json, and
// nothing else is written. Accept (POST /api/proposals/accept, routes/world.js) writes the chapter through /api/changes' engine.
//   GET  /api/summary          the chapters
//   POST /api/summary/draft    { runId, kind: "draft", turnIds, fromTurnId, toTurnId, turns }  summarize those turns (the client picks them)
//                              { runId, kind: "merge" }                                       merge the oldest run of chapters (the server picks it)
//   POST /api/summary/cancel   { runId }  cancel one draft
// The call runs on summaryModel, never while a world update is running, and one at a time. It has the cancel path, the load epoch and the
// timeout of a world update (utils/worldRuns.js).
const Chars = "abcdefghijklmnopqrstuvwxyz0123456789";
const newId = (prefix) => prefix + Array.from(crypto.randomBytes(8), (b) => Chars[b % Chars.length]).join("");
const TurnIdPattern = /^t_[A-Za-z0-9]{8}$/;
// The whole transcript's ids (the range check needs every turn before the draft); 20000 turns is far beyond a real story.
const TurnIdsMax = 20000;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const validRunId = (id) => typeof id === "string" && id.length > 0 && id.length <= 100;
const fail = (res, status, message, code) => res.status(status).json({ ok: false, message, code });
const cancelled = (res) => res.json({ ok: true, data: { status: "cancelled" } });

const summaryOptions = (settings) => {
    const n = settings?.options?.num_ctx;
    return { ...(Number.isInteger(n) ? { num_ctx: n } : {}), temperature: 0.3, num_predict: 800 };
};

// Checks the draft request's body. Returns an error message or null.
const checkDraftBody = ({ turnIds, fromTurnId, toTurnId, turns }) => {
    if (!(Array.isArray(turnIds) && turnIds.length <= TurnIdsMax && turnIds.every((x) => typeof x === "string" && TurnIdPattern.test(x)))) return `'turnIds' must be a list of at most ${TurnIdsMax} turn ids.`;
    if (!TurnIdPattern.test(fromTurnId ?? "") || !TurnIdPattern.test(toTurnId ?? "")) return "'fromTurnId' and 'toTurnId' must be turn ids.";
    if (!(Array.isArray(turns) && turns.length >= 1 && turns.length <= S.turnsMax)) return `'turns' must list 1 to ${S.turnsMax} turns.`;
    for (const t of turns) {
        if (!isObject(t) || !TurnIdPattern.test(t.id ?? "") || !["user", "assistant"].includes(t.role) || typeof t.text !== "string") return "'turns' must hold { id, role, text }.";
    }
    // One long turn may pass alone; a longer range than the cap is a client bug (it picks the turns).
    if (turns.length > 1 && turns.reduce((n, t) => n + countWords(t.text), 0) > S.draftWordsMax) return `A draft covers at most about ${S.draftWordsMax} words.`;
    const from = turnIds.indexOf(fromTurnId);
    const same = from !== -1 && turns.every((t, i) => turnIds[from + i] === t.id) && turnIds[from + turns.length - 1] === toTurnId;
    if (!same) return "'turns' must be exactly the turns from 'fromTurnId' to 'toTurnId'.";
    return null;
};

// deps: { client, timeoutMs, ollamaUrl } as for the world calls (tests give a fake client and a short timeout).
export default function register(app, { client, timeoutMs = RunTimeoutMs, ollamaUrl } = {}) {
    app.get(ApiPaths.Api_Summary, async (req, res) => {
        try {
            res.json({ ok: true, message: "Summary retrieved successfully", data: await readFile(FilePaths.FilePath_Summary) });
        } catch (err) {
            res.status(500).json({ ok: false, message: "Failed to retrieve summary", error: err.message });
        }
    });

    app.post(ApiPaths.Api_Summary_Cancel, (req, res) => {
        const runId = isObject(req.body) ? req.body.runId : undefined;
        if (!validRunId(runId)) return fail(res, 400, "'runId' must be a run id.");
        // Only the named run: cancelRuns() without an id would stop world updates too. An unknown id is fine (the run may have just ended).
        res.json({ ok: true, data: { cancelled: cancelRuns(runId) } });
    });

    app.post(ApiPaths.Api_Summary_Draft, async (req, res) => {
        const body = isObject(req.body) ? req.body : null;
        if (!body) return fail(res, 400, "Expected a JSON object.");
        const { runId, kind } = body;
        if (!validRunId(runId)) return fail(res, 400, "A runId is required.");
        if (kind !== "draft" && kind !== "merge") return fail(res, 400, "'kind' must be draft or merge.");
        if (kind === "draft") {
            const bad = checkDraftBody(body);
            if (bad) return fail(res, 400, bad);
        }
        // One draft at a time, and never beside a world update. These checks and startRun run before any await, so two requests cannot both pass.
        if (anyRunning("summary")) return fail(res, 409, "A summary is already being written.", "running");
        if (anyRunning("world")) return fail(res, 409, "A world update is running. The summary waits for it.", "world_running");
        const handle = startRun(runId, "summary");
        if (!handle) return fail(res, 409, "That runId is already running.", "running");
        let timer = null;
        try {
            const loaded = await withWriteLock(async () => ({
                settings: await readFileNow(FilePaths.FilePath_OllamaSettings),
                chapters: await readFileNow(FilePaths.FilePath_Summary),
                proposals: await readFileNow(FilePaths.FilePath_Proposals),
            }));
            const { settings, chapters, proposals } = loaded;
            if (proposals.some((p) => isSummaryProposal(p) && p.status === "pending")) return fail(res, 409, "A summary is waiting to be accepted or declined.", "pending");
            const minRecent = minRecentOf(settings);
            let messages;
            let run = null;
            let parse = parseDraftText;
            if (kind === "draft") {
                const bad = checkRange({ turnIds: body.turnIds, fromTurnId: body.fromTurnId, toTurnId: body.toTurnId, chapters, minRecent });
                if (bad) return fail(res, 409, bad.message, "stale");
                messages = buildDraftMessages(settings, chapters, body.turns);
            } else {
                run = pickMergeRun(chapters);
                if (!run) return fail(res, 409, "There are not enough old chapters to merge.", "nothing_to_merge");
                messages = buildMergeMessages(settings, run);
                parse = parseMergeText(run);
            }
            res.on("close", () => { if (!res.writableFinished) cancel(handle); });
            handle.timeoutMs = timeoutMs;
            timer = setTimeout(() => { handle.timedOut = true; cancel(handle); }, timeoutMs);
            const model = (typeof settings.summaryModel === "string" && settings.summaryModel.trim()) || settings.ollamaModel;
            const { output, attempts } = await runExtraction({
                client: client ?? createWorldClient(handle.controller.signal, ollamaUrl), model, messages, options: summaryOptions(settings), handle,
                format: null, parse,
            });

            const result = await withWriteLock(async () => {
                // Dropped when cancelled, or when a Load Game happened since the call started (the story it read is gone).
                if (isStale(handle)) return null;
                const now = new Date().toISOString();
                const nowChapters = await readFileNow(FilePaths.FilePath_Summary);
                const existing = await readFileNow(FilePaths.FilePath_Proposals);
                if (existing.some((p) => isSummaryProposal(p) && p.status === "pending")) return { code: "pending", message: "A summary is waiting to be accepted or declined." };
                let fresh;
                if (kind === "draft") {
                    // Chapters changed during the call (an undo, an edit that moved an end): the draft may no longer follow the last chapter.
                    const bad = checkRange({ turnIds: body.turnIds, fromTurnId: body.fromTurnId, toTurnId: body.toTurnId, chapters: nowChapters, minRecent });
                    if (bad) return { code: "stale", message: bad.message };
                    fresh = [buildDraftProposal({ fromTurnId: body.fromTurnId, toTurnId: body.toTurnId, text: output }, { now, newId })];
                } else {
                    const same = pickMergeRun(nowChapters);
                    if (!same || same.length !== run.length || same.some((c, i) => c.id !== run[i].id || c.rev !== run[i].rev)) return { code: "stale", message: "The chapters changed while the merge was written." };
                    fresh = buildMergeProposals(same, output, { now, newId });
                }
                // An older declined or out-of-date summary proposal makes way for the new one.
                const next = [...existing.filter((p) => !isSummaryProposal(p)), ...fresh];
                const invalid = validateResourceBody("proposals", next);
                if (invalid) throw new Error(invalid);
                await writeFileNow(FilePaths.FilePath_Proposals, next);
                return { proposals: fresh };
            });
            if (result === null) return cancelled(res);
            if (result.code) return fail(res, 409, result.message, result.code);
            res.json({ ok: true, data: { status: "ok", kind, attempts, proposals: result.proposals } });
        } catch (err) {
            if (res.headersSent) return;
            if (err instanceof ExtractionError) {
                if (err.code === "cancelled") return cancelled(res);
                return fail(res, 502, err.message, err.code);
            }
            console.error("summary draft failed:", err);
            fail(res, 500, "Failed to write the summary.");
        } finally {
            clearTimeout(timer);
            endRun(handle);
        }
    });
}
