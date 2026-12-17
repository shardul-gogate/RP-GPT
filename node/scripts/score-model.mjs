#!/usr/bin/env node
// Scoring kit for the world-update model (V2_PLAN §1.4, V2-S7). Runs ten sample turns (score-samples.mjs) through the real extraction pipeline
// (prompt, structured output, retry, validator) on the model you name, and prints how well its proposals match the expected changes.
//
//   node node/scripts/score-model.mjs <model> [--json]        (OLLAMA_URL picks the Ollama; default http://localhost:11434)
//
// Prints: valid-JSON rate (first try), failures after the retry, drop rate (ops the validator dropped), latency, and a score per kind of change
// (time, location, quests, new characters) with precision, recall and F1, then a total. Nothing is written to node/data or anywhere else.
// Exit codes: 0 scored; 1 unexpected error; 2 usage (no model, or an unknown option); 3 Ollama not reachable, or a call to it failed;
//             4 Ollama too old for structured output (needs 0.5) or it refused the format; 5 the model is not installed.
// No model name is stored in the code: the model is whatever you pass. The kit has no model list.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { buildExtractionMessages, runExtraction, ExtractionError } from "../utils/worldExtract.js";
import { buildProposals } from "../utils/worldProposals.js";
import { samples as defaultSamples } from "./score-samples.mjs";
import client, { publicUrl, clientConfig } from "../utils/ollamaClient.js";
import { Ollama_Host_URL } from "../utils/constants.js";

export const Kinds = ["time", "location", "quests", "characters"];
export const KindLabels = { time: "time", location: "location", quests: "quests", characters: "new characters" };

const ci = (s) => String(s ?? "").trim().toLowerCase();
const close = (a, b) => ci(a) !== "" && ci(b) !== "" && (ci(a).includes(ci(b)) || ci(b).includes(ci(a)));

// What the model proposed, as comparable units. Only these four kinds are scored; everything else the validator kept (enters, Story Bytes, updates) is left out.
export const proposedUnits = (proposals, state) => {
    const created = new Map(proposals.filter((p) => p.change.op === "create").map((p) => [p.change.target, p.change.value]));
    const nameOf = (id) => [...state.plotpoints, ...created.values()].find((x) => x.id === id)?.name ?? "";
    const units = [];
    const quests = new Map();
    for (const { change, kinds } of proposals) {
        if (change.file === "gamestate") {
            for (const k of ["timeOfDay", "day", "year"]) if (Object.hasOwn(change.value, k)) units.push({ kind: "time", field: k, value: change.value[k] });
            if (Object.hasOwn(change.value, "currentLocationId")) units.push({ kind: "location", name: nameOf(change.value.currentLocationId) });
        } else if (change.file === "quests") {
            // Quest changes of one quest are separate proposals; they are scored as one unit per quest (state of the state change, objectives of all).
            const have = quests.get(change.target);
            const unit = have ?? { kind: "quests", name: change.value.name, state: change.value.state, objectives: [] };
            if (have && kinds.includes("set_quest_state")) unit.state = change.value.state;
            for (const o of change.value.objectives) {
                const i = unit.objectives.findIndex((x) => x.id === o.id);
                if (i < 0) unit.objectives.push(o); else if (o.state !== "pending") unit.objectives[i] = o;
            }
            if (!have) { quests.set(change.target, unit); units.push(unit); }
        } else if (change.file === "plotpoints" && change.op === "create" && change.value.type === "character") {
            units.push({ kind: "characters", name: change.value.name });
        }
    }
    return units;
};

// Expected units: a "time" entry with several fields counts once per field.
export const expectedUnits = (expected) => expected.flatMap((e) => {
    if (e.kind !== "time") return [e];
    return ["timeOfDay", "day", "year"].filter((k) => e[k] !== undefined).map((k) => ({ kind: "time", field: k, value: e[k] }));
});

const matches = (e, u) => {
    if (e.kind !== u.kind) return false;
    if (e.kind === "time") return e.field === u.field && close(e.value, u.value);
    if (e.kind === "location") return close(e.locationName, u.name);
    if (e.kind === "characters") return close(e.name, u.name);
    if (!close(e.questName, u.name)) return false;
    if (e.state !== undefined && e.state !== u.state) return false;
    if (e.objectiveText !== undefined && !u.objectives.some((o) => close(o.text, e.objectiveText) && o.state === (e.objectiveState ?? "pending"))) return false;
    return true;
};

// One-to-one greedy matching per sample. Returns { tp, expected, proposed } per kind.
export const scoreSample = (expected, proposals, state) => {
    const result = Object.fromEntries(Kinds.map((k) => [k, { tp: 0, expected: 0, proposed: 0 }]));
    const exp = expectedUnits(expected);
    const got = proposedUnits(proposals, state);
    for (const e of exp) result[e.kind].expected++;
    for (const u of got) result[u.kind].proposed++;
    const free = [...got];
    for (const e of exp) {
        const i = free.findIndex((u) => matches(e, u));
        if (i >= 0) { result[e.kind].tp++; free.splice(i, 1); }
    }
    return result;
};

const ratio = (a, b) => (b === 0 ? null : a / b);
const finish = ({ tp, expected, proposed }) => ({ tp, expected, proposed, precision: ratio(tp, proposed), recall: ratio(tp, expected), f1: ratio(2 * tp, proposed + expected) });
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length === 0 ? 0 : s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

// client: an Ollama client (chat). Returns the report; throws ExtractionError for a failure that is not about the model's output (Ollama down, format refused).
export const runScore = async ({ client, model, samples = defaultSamples, options = {}, now = () => Date.now() }) => {
    const sums = Object.fromEntries(Kinds.map((k) => [k, { tp: 0, expected: 0, proposed: 0 }]));
    const per = [];
    const latencies = [];
    let firstTry = 0, failed = 0, opsTotal = 0, droppedTotal = 0;
    let n = 0;
    for (const s of samples) {
        const handle = { cancelled: false, stream: null };
        const t0 = now();
        let output = null, attempts = 2;
        try {
            ({ output, attempts } = await runExtraction({ client, model, messages: buildExtractionMessages(s.state, s), options, handle }));
        } catch (err) {
            if (!(err instanceof ExtractionError) || err.code !== "invalid_output") throw err;
        }
        latencies.push(now() - t0);
        let proposals = [];
        if (output) {
            if (attempts === 1) firstTry++;
            const ops = Array.isArray(output.ops) ? output.ops.length : 0;
            const built = buildProposals(s.state, output, { turnId: "t_score001", now: new Date(0).toISOString(), newId: (p) => p + String(++n).padStart(8, "0") });
            proposals = built.proposals;
            opsTotal += ops;
            droppedTotal += built.droppedTotal;
        } else failed++;
        const r = scoreSample(s.expected, proposals, s.state);
        for (const k of Kinds) for (const f of ["tp", "expected", "proposed"]) sums[k][f] += r[k][f];
        per.push({ name: s.name, valid: !!output, attempts: output ? attempts : null, ...Object.fromEntries(Kinds.map((k) => [k, r[k]])) });
    }
    const kinds = Object.fromEntries(Kinds.map((k) => [k, finish(sums[k])]));
    const total = finish(Kinds.reduce((acc, k) => ({ tp: acc.tp + sums[k].tp, expected: acc.expected + sums[k].expected, proposed: acc.proposed + sums[k].proposed }), { tp: 0, expected: 0, proposed: 0 }));
    return {
        model, samples: samples.length, validFirstTry: firstTry, failedAfterRetry: failed, opsTotal, droppedTotal,
        dropRate: ratio(droppedTotal, opsTotal), kinds, total, samplesDetail: per,
        latencyMs: { avg: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0, median: Math.round(median(latencies)), max: Math.max(0, ...latencies) },
    };
};

const pct = (x) => (x === null ? "  n/a" : `${Math.round(x * 100)}%`.padStart(5));
export const formatReport = (r, url = "") => {
    const lines = [
        `Model: ${r.model}${url ? `   Ollama: ${url}` : ""}`,
        `Samples: ${r.samples}`,
        `Valid JSON on the first try: ${r.validFirstTry}/${r.samples}   failed even after the retry: ${r.failedAfterRetry}`,
        `Ops dropped by the validator: ${r.droppedTotal} of ${r.opsTotal}${r.dropRate === null ? "" : ` (${Math.round(r.dropRate * 100)}%)`}`,
        `Latency per sample (ms): average ${r.latencyMs.avg}, median ${r.latencyMs.median}, max ${r.latencyMs.max}`,
        "",
        `${"kind".padEnd(15)}${"expected".padStart(9)}${"proposed".padStart(9)}${"matched".padStart(9)}${"precision".padStart(11)}${"recall".padStart(8)}${"score".padStart(7)}`,
    ];
    const row = (label, k) => `${label.padEnd(15)}${String(k.expected).padStart(9)}${String(k.proposed).padStart(9)}${String(k.tp).padStart(9)}${pct(k.precision).padStart(11)}${pct(k.recall).padStart(8)}${pct(k.f1).padStart(7)}`;
    for (const k of Kinds) lines.push(row(KindLabels[k], r.kinds[k]));
    lines.push(row("TOTAL", r.total));
    lines.push("", "score = F1 of precision and recall (100% means every expected change was proposed and nothing else). n/a means nothing was expected or proposed.");
    return lines.join("\n");
};

// ---- command line ----

const ExitCodes = { usage: 2, unreachable: 3, tooOld: 4, noModel: 5 };
const fail = (code, message) => { console.error(message); process.exitCode = code; };

const versionOf = async (url, headers) => {
    try {
        const res = await fetch(`${url}/api/version`, { headers, signal: AbortSignal.timeout(5000) });
        return (await res.json()).version;
    } catch { return undefined; }
};

export const main = async (argv) => {
    const args = argv.filter((a) => !a.startsWith("--"));
    const flags = argv.filter((a) => a.startsWith("--"));
    if (flags.includes("--help") || flags.includes("-h")) { console.log("Usage: node node/scripts/score-model.mjs <model> [--json]\nSee the header of this file for exit codes."); return; }
    const unknown = flags.find((f) => f !== "--json");
    if (unknown || args.length !== 1 || args[0].trim() === "") return fail(ExitCodes.usage, `Usage: node node/scripts/score-model.mjs <model> [--json]${unknown ? `\nUnknown option ${unknown}.` : ""}`);
    const model = args[0];
    const url = publicUrl(Ollama_Host_URL);
    let installed;
    try {
        installed = (await Promise.race([client.list(), new Promise((_, rej) => setTimeout(() => rej(new Error("timed out after 5 s")), 5000).unref())])).models.map((m) => m.name);
    } catch (err) {
        return fail(ExitCodes.unreachable, `Ollama is not reachable at ${url} (${err.message}). Start it, or set OLLAMA_URL. Nothing was scored.`);
    }
    const version = await versionOf(url, clientConfig(Ollama_Host_URL).headers);
    const [major, minor] = String(version ?? "").split(".").map(Number);
    if (Number.isInteger(major) && Number.isInteger(minor) && (major === 0 && minor < 5)) return fail(ExitCodes.tooOld, `Ollama ${version} is too old: structured output needs 0.5 or later. Nothing was scored.`);
    if (!installed.some((m) => m === model || m === `${model}:latest`)) return fail(ExitCodes.noModel, `The model '${model}' is not installed at ${url}. Installed: ${installed.join(", ") || "none"}.`);
    try {
        const report = await runScore({ client, model, options: { temperature: 0.2, num_predict: 1024 } });
        console.log(flags.includes("--json") ? JSON.stringify(report, null, 2) : formatReport(report, url));
    } catch (err) {
        if (err instanceof ExtractionError && err.code === "format_unsupported") return fail(ExitCodes.tooOld, `${err.message} Nothing was scored.`);
        if (err instanceof ExtractionError) return fail(ExitCodes.unreachable, `${err.message} Nothing was scored.`);
        throw err;
    }
};

// realpath: import.meta.url is a real path, argv[1] is not when the script is run through a symlink (macOS /tmp is one).
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main(process.argv.slice(2)).catch((err) => { console.error(`Unexpected error: ${err?.message ?? err}`); process.exitCode = 1; });
}
