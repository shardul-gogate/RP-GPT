import crypto from "crypto";
import { createWorldClient } from "../utils/ollamaClient.js";
import { readFile, readFileNow, writeFileNow, withWriteLock } from "../utils/fileHelpers.js";
import { commitFiles } from "../utils/commitFiles.js";
import { planChanges } from "../utils/changeEngine.js";
import { buildAcceptRequest } from "../utils/proposalAccept.js";
import { FilePaths, ApiPaths, LiveDir, WorldLimits as W, SummaryLimits } from "../utils/constants.js";
import { validateResourceBody } from "../utils/validator.js";
import { buildProposals } from "../utils/worldProposals.js";
import { buildExtractionMessages, runExtraction, ExtractionError } from "../utils/worldExtract.js";
import { startRun, endRun, isStale, cancelRuns, cancel, anyRunning, cancelKind, whenKindEnded } from "../utils/worldRuns.js";
import { isSummaryProposal } from "../utils/summaryDraft.js";

// V2-S7 backend of the AI proposal engine (V2_PLAN §5). The AI only proposes: extraction writes proposals.json and nothing else.
//   POST /api/world/extract  { runId, turnId, playerText?, replyText }  one extraction call, validated into proposals
//   POST /api/world/cancel   { runId? }                                 cancel one run (or every run); a new story message calls it
//   GET  /api/proposals                                                  all stored proposals
//   POST /api/proposals/status { ids, status: declined|stale }          decline, or mark out of date (a linked group changes as a whole)
//   POST /api/proposals/remove { ids }                                   remove (a group goes whole)
//   POST /api/proposals/accept { id }                                    accept one proposal, or its whole linked group, through the change engine (utils/proposalAccept.js)
const Chars = "abcdefghijklmnopqrstuvwxyz0123456789";
const newId = (prefix) => prefix + Array.from(crypto.randomBytes(8), (b) => Chars[b % Chars.length]).join("");
const TurnIdPattern = /^t_[A-Za-z0-9]{8}$/;
const TurnIdsMax = 1000;
// Accept of a summary needs the whole transcript's ids (V2-S9).
const AcceptTurnIdsMax = 20000;
// One world update may take this long in all (prompt reading, model load, answer) before it is stopped with a 502 "timeout".
export const RunTimeoutMs = 180000;
const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const validRunId = (id) => typeof id === "string" && id.length > 0 && id.length <= 100;
const makeChangeId = () => "c_" + Array.from(crypto.randomBytes(8), (b) => Chars[b % Chars.length]).join("");
const fail = (res, status, message, code) => res.status(status).json({ ok: false, message, code });

// Same options as the story call where it matters: num_ctx is copied so the model is not reloaded. The rest is set for a short, steady JSON answer.
const worldOptions = (settings) => {
    const n = settings?.options?.num_ctx;
    return { ...(Number.isInteger(n) ? { num_ctx: n } : {}), temperature: 0.2, num_predict: 1024 };
};

// A proposal's identity for "declined before": what it would change, without the ids and times that are new on every run.
const stable = (v) => JSON.stringify(v, (_k, x) => (isObject(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));
const signature = ({ change, delta }) => {
    if (delta) return stable(["delta", change.target, delta.kind, delta.to ?? delta.id ?? delta.text ?? "", delta.objectiveId && delta.kind !== "add_objective" ? delta.objectiveId : ""]);
    const { id: _i, createdAt: _c, updatedAt: _u, rev: _r, turnId: _t, ...value } = change.value ?? {};
    return stable([change.file, change.op, change.op === "create" ? "" : change.target, value]);
};

// existing: stored proposals. fresh: new ones for turnId. turnIds: the ids of the story's turns, oldest first (may be empty).
// known: true when turnIds is the client's list of the story's current turns (a declined proposal of a turn that is not in it is forgotten);
// false when it was read from progress.json, which lags behind the story (a turn it does not list is kept: it may just not be saved yet).
// Returns { next, kept, dropped }: the new file content, the fresh proposals that were kept, and the ones left out because the owner declined them.
export const mergeProposals = (existing, fresh, turnId, turnIds, known = false) => {
    // Summary proposals (V2-S9) belong to routes/summary.js: a world run neither replaces them nor forgets a declined one (its pause is counted in turns by the client).
    const summaries = existing.filter(isSummaryProposal);
    existing = existing.filter((p) => !isSummaryProposal(p));
    const pos = new Map(turnIds.map((id, i) => [id, i]));
    const oldest = turnIds.length - W.declinedKeepTurns; // declined proposals of turns before this index are forgotten
    const inWindow = (p) => (pos.has(p.turnId) ? pos.get(p.turnId) >= oldest : !known);
    // A new run for a turn replaces that turn's pending and out-of-date proposals; declined ones stay.
    let next = existing.filter((p) => !(p.turnId === turnId && p.status !== "declined"));
    next = next.filter((p) => p.status !== "declined" || inWindow(p));
    const declined = new Set(next.filter((p) => p.status === "declined").map(signature));
    const blocked = new Set(fresh.filter((p) => declined.has(signature(p)) && p.groupId !== "").map((p) => p.groupId));
    const dropped = [];
    const kept = fresh.filter((p) => {
        const out = declined.has(signature(p)) || (p.groupId !== "" && blocked.has(p.groupId));
        if (out) dropped.push({ index: -1, op: p.kinds.join("+"), reason: "declined_before", detail: "The owner declined this change recently." });
        return !out;
    });
    next = [...summaries, ...next, ...kept];
    // Over the cap: forget the oldest declined first.
    while (next.length > W.proposalsMax) {
        const i = next.findIndex((p) => p.status === "declined");
        if (i < 0) break;
        next.splice(i, 1);
    }
    return { next, kept, dropped };
};

// Ids plus every member of their groups.
const withGroups = (list, ids) => {
    const hit = list.filter((p) => ids.includes(p.id));
    const groups = new Set(hit.map((p) => p.groupId).filter((g) => g !== ""));
    return list.filter((p) => ids.includes(p.id) || (p.groupId !== "" && groups.has(p.groupId)));
};
// A request the files already show as applied (every change has a log entry of its group with the same file, op and target, or every change is a create whose id exists): Accept only removes the proposal.
const alreadyApplied = (body, state) => {
    const inLog = (c) => state.changelog.some((e) => e.groupId === body.groupId && e.file === c.file && e.op === c.op && e.target === c.target);
    if (body.groupId && body.changes.every(inLog)) return true;
    const exists = (c) => ({ quests: state.quests, summary: state.summary ?? [], plotpoints: state.plotpoints })[c.file].some((x) => x.id === c.value?.id);
    return body.changes.every((c) => c.op === "create") && body.changes.every(exists);
};
const validIds = (ids) => Array.isArray(ids) && ids.length > 0 && ids.length <= W.proposalsMax && ids.every((x) => typeof x === "string" && x.length <= 100);

// client: tests give a fake. Without one, every run gets an Ollama client of its own, so cancelling a run aborts that call and nothing else.
export default function register(app, { client, timeoutMs = RunTimeoutMs, ollamaUrl } = {}) {
    app.post(ApiPaths.Api_World_Extract, async (req, res) => {
        const body = req.body;
        if (!isObject(body)) return fail(res, 400, "Expected a JSON object.");
        const { runId, turnId, playerText = "", replyText, turnIds } = body;
        if (!validRunId(runId)) return fail(res, 400, "A runId is required.");
        if (typeof turnId !== "string" || !TurnIdPattern.test(turnId)) return fail(res, 400, "'turnId' must be a turn id.");
        if (typeof playerText !== "string" || playerText.length > W.playerMax) return fail(res, 400, `'playerText' must be text of at most ${W.playerMax} characters.`);
        if (typeof replyText !== "string" || replyText.trim() === "" || replyText.length > W.replyMax) return fail(res, 400, `'replyText' must be the story reply, at most ${W.replyMax} characters.`);

        if (turnIds !== undefined && !(Array.isArray(turnIds) && turnIds.length <= TurnIdsMax && turnIds.every((x) => typeof x === "string" && TurnIdPattern.test(x)))) {
            return fail(res, 400, `'turnIds' must be a list of at most ${TurnIdsMax} turn ids.`);
        }

        let handle = null;
        let timer = null;
        try {
            // Registered first, so a Load Game that lands while the files are read still cancels this run.
            handle = startRun(runId);
            if (!handle) return fail(res, 409, "That runId is already running.", "running");
            // A world update wins over a summary draft: the draft is stopped (the auto trigger starts it again later) and its call is over before this one starts,
            // so Ollama never has two calls from us at once. A summary request that arrives meanwhile sees this run and is refused (routes/summary.js).
            if (anyRunning("summary")) {
                cancelKind("summary");
                await whenKindEnded("summary");
            }
            const loaded = await withWriteLock(async () => ({
                settings: await readFileNow(FilePaths.FilePath_OllamaSettings),
                plotpoints: await readFileNow(FilePaths.FilePath_PlotPoints),
                gamestate: await readFileNow(FilePaths.FilePath_GameState),
                quests: await readFileNow(FilePaths.FilePath_Quests),
            }));
            const { settings } = loaded;
            // The setting is enforced here too, so `off` can never cost a model call.
            if ((settings.worldUpdates ?? "manual") === "off") return fail(res, 409, "World updates are off in Settings.", "off");
            // A client that leaves (closed tab, aborted fetch) ends its run; a finished response is left alone.
            res.on("close", () => { if (!res.writableFinished) cancel(handle); });
            handle.timeoutMs = timeoutMs;
            timer = setTimeout(() => { handle.timedOut = true; cancel(handle); }, timeoutMs);

            const model = (typeof settings.worldModel === "string" && settings.worldModel.trim()) || settings.ollamaModel;
            const messages = buildExtractionMessages(loaded, { playerText, replyText });
            const { output, attempts } = await runExtraction({ client: client ?? createWorldClient(handle.controller.signal, ollamaUrl), model, messages, options: worldOptions(settings), handle });

            const result = await withWriteLock(async () => {
                // Dropped when the run was cancelled, or when a Load Game happened since it started (the world it read is gone).
                if (isStale(handle)) return null;
                const state = {
                    plotpoints: await readFileNow(FilePaths.FilePath_PlotPoints),
                    gamestate: await readFileNow(FilePaths.FilePath_GameState),
                    quests: await readFileNow(FilePaths.FilePath_Quests),
                };
                const built = buildProposals(state, output, { turnId, now: new Date().toISOString(), newId });
                const existing = await readFileNow(FilePaths.FilePath_Proposals);
                // The client's own list of turns wins: progress.json is only written on save, so it lags behind the story.
                let ids = turnIds;
                if (ids === undefined) {
                    const progress = await readFileNow(FilePaths.FilePath_Progress);
                    ids = Array.isArray(progress?.turns) ? progress.turns.map((t) => t?.id).filter((x) => typeof x === "string") : [];
                }
                const merged = mergeProposals(existing, built.proposals, turnId, ids, turnIds !== undefined);
                if (merged.next.length > W.proposalsMax) return { full: true };
                const invalid = validateResourceBody("proposals", merged.next);
                if (invalid) throw new Error(invalid);
                await writeFileNow(FilePaths.FilePath_Proposals, merged.next);
                return { proposals: merged.kept, dropped: [...built.dropped, ...merged.dropped], droppedTotal: built.droppedTotal + merged.dropped.length };
            });
            if (result?.full) return fail(res, 409, `There are ${W.proposalsMax} proposals waiting. Accept or decline some, then try again.`, "proposals_full");
            if (!result) return res.json({ ok: true, data: { status: "cancelled", turnId, proposals: [], dropped: [], droppedTotal: 0 } });
            res.json({ ok: true, data: { status: "ok", turnId, attempts, ...result } });
        } catch (err) {
            if (res.headersSent) return;
            if (err instanceof ExtractionError) {
                if (err.code === "cancelled") return res.json({ ok: true, data: { status: "cancelled", turnId, proposals: [], dropped: [], droppedTotal: 0 } });
                return fail(res, 502, err.message, err.code);
            }
            console.error("world extract failed:", err);
            fail(res, 500, "Failed to run the world update.");
        } finally {
            clearTimeout(timer);
            if (handle) endRun(handle);
        }
    });

    app.post(ApiPaths.Api_World_Cancel, (req, res) => {
        const runId = isObject(req.body) ? req.body.runId : undefined;
        if (runId !== undefined && !validRunId(runId)) return fail(res, 400, "'runId' must be a run id.");
        // An unknown id is fine: the run may have just ended.
        res.json({ ok: true, data: { cancelled: cancelRuns(runId) } });
    });

    app.get(ApiPaths.Api_Proposals, async (_req, res) => {
        try {
            res.json({ ok: true, message: "Proposals retrieved successfully", data: await readFile(FilePaths.FilePath_Proposals) });
        } catch (err) {
            res.status(500).json({ ok: false, message: "Failed to retrieve proposals", error: err.message });
        }
    });

    app.post(ApiPaths.Api_Proposals_Status, async (req, res) => {
        const { ids, status } = isObject(req.body) ? req.body : {};
        if (!validIds(ids)) return fail(res, 400, "'ids' must be a list of proposal ids.");
        if (status !== "declined" && status !== "stale") return fail(res, 400, "'status' must be declined or stale.");
        try {
            const out = await withWriteLock(async () => {
                const list = await readFileNow(FilePaths.FilePath_Proposals);
                if (!ids.every((id) => list.some((p) => p.id === id))) return { code: 404, message: "Unknown proposal id." };
                const targets = new Set(withGroups(list, ids).map((p) => p.id));
                // pending -> stale or declined, stale -> declined. A declined proposal stays declined.
                const blocked = list.some((p) => targets.has(p.id) && p.status === "declined" && status !== "declined");
                if (blocked) return { code: 409, message: "A declined proposal cannot change again." };
                const now = new Date().toISOString();
                const next = list.map((p) => (targets.has(p.id) && p.status !== status ? { ...p, status, decidedAt: now } : p));
                await writeFileNow(FilePaths.FilePath_Proposals, next);
                return { code: 200, changed: [...targets] };
            });
            if (out.code !== 200) return fail(res, out.code, out.message);
            res.json({ ok: true, message: "Updated", data: { ids: out.changed, status } });
        } catch (err) {
            console.error("proposal status failed:", err);
            fail(res, 500, "Failed to update proposals.");
        }
    });

    app.post(ApiPaths.Api_Proposals_Remove, async (req, res) => {
        const { ids } = isObject(req.body) ? req.body : {};
        if (!validIds(ids)) return fail(res, 400, "'ids' must be a list of proposal ids.");
        try {
            const removed = await withWriteLock(async () => {
                const list = await readFileNow(FilePaths.FilePath_Proposals);
                const gone = new Set(withGroups(list, ids).map((p) => p.id));
                if (gone.size > 0) await writeFileNow(FilePaths.FilePath_Proposals, list.filter((p) => !gone.has(p.id)));
                return [...gone];
            });
            res.json({ ok: true, message: "Removed", data: { ids: removed } });
        } catch (err) {
            console.error("proposal remove failed:", err);
            fail(res, 500, "Failed to remove proposals.");
        }
    });

    app.post(ApiPaths.Api_Proposals_Accept, async (req, res) => {
        const { id, text, turnIds } = isObject(req.body) ? req.body : {};
        if (typeof id !== "string" || id.length === 0 || id.length > 100) return fail(res, 400, "'id' must be a proposal id.");
        // text: the owner's edit of a summary draft. turnIds: the ids of the story's turns (a summary must still fit them).
        if (text !== undefined && !(typeof text === "string" && text.trim() !== "" && text.length <= SummaryLimits.textMax)) return fail(res, 400, `'text' must be text of 1 to ${SummaryLimits.textMax} characters.`);
        if (turnIds !== undefined && !(Array.isArray(turnIds) && turnIds.length <= AcceptTurnIdsMax && turnIds.every((x) => typeof x === "string" && TurnIdPattern.test(x)))) return fail(res, 400, `'turnIds' must be a list of at most ${AcceptTurnIdsMax} turn ids.`);
        try {
            const out = await withWriteLock(async () => {
                const list = await readFileNow(FilePaths.FilePath_Proposals);
                const state = {
                    plotpoints: await readFileNow(FilePaths.FilePath_PlotPoints),
                    gamestate: await readFileNow(FilePaths.FilePath_GameState),
                    quests: await readFileNow(FilePaths.FilePath_Quests),
                    summary: await readFileNow(FilePaths.FilePath_Summary),
                    settings: await readFileNow(FilePaths.FilePath_OllamaSettings),
                    changelog: await readFileNow(FilePaths.FilePath_ChangeLog),
                };
                const built = buildAcceptRequest(list, id, state, { text, turnIds });
                const markStale = async () => {
                    const now = new Date().toISOString();
                    const gone = new Set(built.members);
                    await writeFileNow(FilePaths.FilePath_Proposals, list.map((p) => (gone.has(p.id) && p.status === "pending" ? { ...p, status: "stale", decidedAt: now } : p)));
                };
                if (built.status !== 200) {
                    if (built.code === "stale") await markStale();
                    return built;
                }
                let entries = [];
                const gone = new Set(built.members);
                const remaining = list.filter((p) => !gone.has(p.id));
                if (built.body && !alreadyApplied(built.body, state)) {
                    const planned = planChanges(state, built.body, { now: new Date().toISOString(), newId: makeChangeId });
                    // A change that is out of date in the engine's own check (an item changed, or the owner archived its target) makes the proposal stale; the engine wrote nothing for it.
                    const archived = planned.status === 400 && /^Invalid gamestate: .*archived/.test(planned.message ?? "");
                    if (planned.status !== 200) {
                        if ((planned.status === 409 && !planned.files) || archived) await markStale();
                        return { ...planned, status: archived ? 409 : planned.status, code: planned.status === 409 || archived ? "stale" : planned.code };
                    }
                    // The proposals file goes in the same batch, last: the journal then rolls the removal forward with the changes, or neither happens.
                    await commitFiles(LiveDir, { ...planned.files, "proposals.json": remaining });
                    entries = planned.entries;
                } else {
                    await writeFileNow(FilePaths.FilePath_Proposals, remaining);
                }
                return { status: 200, entries, ids: built.members };
            });
            if (out.status !== 200) return res.status(out.status).json({ ok: false, message: out.message, code: out.code, results: out.results });
            res.json({ ok: true, message: "Accepted", data: { ids: out.ids, entries: out.entries } });
        } catch (err) {
            console.error("proposal accept failed:", err);
            fail(res, 500, "Failed to accept the proposal.");
        }
    });
}
