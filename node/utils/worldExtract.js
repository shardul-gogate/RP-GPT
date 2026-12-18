// The extraction call (V2_PLAN §1.2): the JSON schema Ollama is held to, the compact prompt, and the call with its one retry.
// No file access. routes/world.js reads the files and stores the proposals; the scoring kit (scripts/score-model.mjs) uses the same three functions.
import { WorldLimits as W } from "./constants.js";
import { redact } from "./ollamaClient.js";

// Length limits match what the validator accepts (PlotPointLimits, QuestLimits), so Ollama's grammar keeps the model inside them and fewer ops are dropped.
const text = (maxLength) => ({ type: "string", maxLength });
const str = text(600); // long text fields: goal, appearance, description, plot ...
const short = text(80); // names, ids, refs and time words
const strs = { type: "array", items: text(40), maxItems: 8 };
// One flat op shape, not a oneOf: small models follow it better. Fields that do not apply to an op are left blank or left out; buildProposals ignores them.
export const extractionSchema = {
    type: "object",
    properties: {
        ops: {
            type: "array",
            maxItems: W.opsMax,
            items: {
                type: "object",
                properties: {
                    op: { type: "string", enum: W.ops },
                    id: short, ref: short, type: { type: "string", enum: ["character", "location", "story_byte"] },
                    name: short, aliases: strs, age: short, skills: strs, traits: strs, appearance: str, goal: str, description: str, ambience: str, plot: str,
                    locationId: short, characterId: short, characterIds: strs,
                    timeOfDay: short, day: short, year: short,
                    questId: short, objectiveId: short, text: text(200), objectives: strs,
                    state: { type: "string", enum: ["Inactive", "Active", "Completed", "Failed", "pending", "done", "failed"] },
                },
                required: ["op"],
            },
        },
    },
    required: ["ops"],
};

const Rules = `You keep the record of a text adventure. You are given the current scene and one story turn (what the player wrote and the story's reply).
Report only what the turn clearly states has changed. If nothing changed, return {"ops": []}. Return JSON: {"ops": [ ... ]}, at most ${W.opsMax} ops, at most ${W.createsMax} creates.
Ops (set "op" to one of these, and fill only the fields it needs):
- set_game_state: timeOfDay, day, year (only those that changed)
- set_location: locationId (the story moved to another place)
- character_enters / character_leaves: characterId (one character per op)
- create: type (character, location or story_byte), ref (a short batch id like "new1" so other ops can point at it), name, and for a character aliases, age, skills, traits, appearance, goal, description; for a location aliases, ambience; for a story_byte plot (one sentence about what happened), optional locationId and characterIds
- update: id and the fields that gained new facts (lists get new items added, never replaced)
- create_quest: ref, name, description, objectives (list of short texts)
- set_quest_state: questId, state (Active, Completed or Failed); never go backwards
- add_objective: questId, text
- set_objective_state: questId, objectiveId, state (done or failed)
Use the ids shown in the scene. For a thing you create in this reply, use its ref where an id is needed. Do not delete anything. Do not repeat what the scene already says.`;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const letters = (s) => s.replace(/[^\p{L}\p{N}]/gu, "").length;
const mentioned = (text, item) => [item.name, ...(item.aliases ?? [])].some((n) => typeof n === "string" && letters(n) >= 3
    && new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(n.trim())}(?=$|[^\\p{L}\\p{N}])`, "iu").test(text));

// Compact on purpose: the scene, the cards of what the turn mentions (name and id only), and the turn itself.
// V2-S15: with a first or second person story, "I" or "you" in the story is the player's character. Other perspectives add nothing.
// The character is named when a non-archived Character has isPlayer true (V2-S14; read only, absent means no name). shortcut: the first such Character wins.
const perspectiveLine = (perspective, alive) => {
    const who = { first: '"I"', second: '"you"' }[Object.hasOwn({ first: 1, second: 1 }, perspective) ? perspective : ""];
    if (!who) return null;
    const player = alive.find((p) => p.type === "character" && p.isPlayer === true && typeof p.name === "string");
    return `NOTE: The story is told in the ${perspective} person. ${who} in the story is the player's character${player ? `, ${player.name} (id ${player.id})` : ""}.`;
};
export const buildExtractionMessages = ({ plotpoints, gamestate, quests, settings }, { playerText = "", replyText = "" }) => {
    const alive = plotpoints.filter((p) => !p.archived);
    const byId = new Map(alive.map((p) => [p.id, p]));
    const loc = byId.get(gamestate.currentLocationId);
    const present = gamestate.presentCharacterIds.map((id) => byId.get(id)).filter(Boolean);
    const text = `${playerText}\n${replyText}`;
    const player = alive.find((p) => p.type === "character" && p.isPlayer === true); // a sample cannot be the Player Character (the validator refuses it)
    const inScene = new Set([loc?.id, player?.id, ...present.map((c) => c.id)]);
    const cards = alive.filter((p) => (p.type === "character" || p.type === "location") && !p.locked && !inScene.has(p.id) && mentioned(text, p)).slice(0, W.cardsMax);
    const live = quests.filter((q) => q.state === "Inactive" || q.state === "Active").slice(0, 5);
    const lines = [
        "SCENE",
        `Time: ${gamestate.timeOfDay || "unknown"}. Day: ${gamestate.day || "unknown"}. Year: ${gamestate.year || "unknown"}.`,
        `Location: ${loc ? `${loc.name} (id ${loc.id})` : "none"}`,
        ...(player ? [`Player character (the one the player controls): ${player.name} (id ${player.id})`] : []),
        `Present characters: ${present.length ? present.map((c) => `${c.name} (id ${c.id})`).join(", ") : "none"}`,
        "Quests:",
        ...(live.length ? live.map((q) => `- ${q.name} (id ${q.id}, ${q.state})${q.locked ? " [locked]" : ""}${q.objectives.length ? ": " + q.objectives.map((o) => `${o.text} (id ${o.id}, ${o.state})`).join("; ") : ""}`) : ["- none"]),
        "Other known people and places mentioned in the turn:",
        ...(cards.length ? cards.map((c) => `- ${c.name} (${c.type}, id ${c.id})`) : ["- none"]),
        "",
        ...(perspectiveLine(settings?.perspective, alive) ? [perspectiveLine(settings.perspective, alive), ""] : []),
        "TURN",
        `Player: ${playerText.trim() || "(continue)"}`,
        `Story: ${replyText.trim()}`,
    ];
    return [{ role: "system", content: Rules }, { role: "user", content: lines.join("\n") }];
};

const span = (ms) => (ms >= 60000 ? `${+(ms / 60000).toFixed(1)} minutes` : `${+(ms / 1000).toFixed(1)} seconds`);

export class ExtractionError extends Error {
    constructor(code, message) { super(message); this.code = code; }
}

const parseOutput = (text) => {
    if (typeof text !== "string" || text.length === 0 || text.length > W.outputMaxBytes) return null;
    try {
        const out = JSON.parse(text); // a deeply nested document throws RangeError here: invalid, not a crash
        return out !== null && typeof out === "object" && !Array.isArray(out) && Array.isArray(out.ops) ? out : null;
    } catch {
        return null;
    }
};

const mapError = (err) => {
    const message = redact(err?.message ?? err);
    if (err?.status_code === 400 && /format/i.test(message)) return new ExtractionError("format_unsupported", "Ollama refused the structured output request. It needs Ollama 0.5 or later (and a model that supports it).");
    if (err?.status_code === 404) return new ExtractionError("model_missing", `The model is not installed on Ollama: ${message}`);
    return new ExtractionError("ollama_error", `The model call failed: ${message}`);
};

// handle: { cancelled, timedOut, signal, abort } owned by the caller (routes/world.js builds it with startRun). To cancel, the caller sets
// handle.cancelled and fires handle.signal; this function then stops waiting at once (even before Ollama has answered with its first byte)
// and handle.abort stops the call itself. A plain { cancelled: false } works for a caller that never cancels (the scoring kit).
// Returns { output, attempts }. Invalid output (not JSON, or no ops list) is retried once with the same messages; a second failure throws
// ExtractionError("invalid_output"). A connection or Ollama error is not retried. A cancelled run throws ExtractionError("cancelled"), a run
// that the caller timed out (handle.timedOut) throws ExtractionError("timeout").
// format and parse default to the extraction's JSON schema and parser; the summary draft passes its own (V2-S9): no format, and a text check.
export const runExtraction = async ({ client, model, messages, options, handle, format = extractionSchema, parse = parseOutput }) => {
    let stream = null;
    handle.abort = () => { stream?.abort(); client.abort?.(); };
    const stopped = () => (handle.timedOut ? new ExtractionError("timeout", `The model took too long to answer (over ${span(handle.timeoutMs)}).`) : new ExtractionError("cancelled", "Cancelled."));
    const gone = handle.signal ? handle.signal.then(() => { throw stopped(); }) : null;
    gone?.catch(() => {}); // only used inside a race; never an unhandled rejection
    const wait = (p) => (gone ? Promise.race([p, gone]) : p);
    for (let attempt = 1; attempt <= 2; attempt++) {
        if (handle.cancelled) throw stopped();
        let text = "";
        try {
            const pending = client.chat({ model, messages, ...(format ? { format } : {}), stream: true, think: false, options });
            pending.then((late) => { if (handle.cancelled) late?.abort?.(); }, () => {}); // a call we stopped waiting for may still answer or fail later
            stream = await wait(pending);
            if (handle.cancelled) stream.abort();
            await wait((async () => {
                for await (const chunk of stream) {
                    text += chunk?.message?.content ?? "";
                    if (text.length > W.outputMaxBytes) { stream.abort(); break; }
                }
            })());
        } catch (err) {
            if (handle.cancelled) throw stopped();
            if (err instanceof ExtractionError) throw err;
            throw mapError(err);
        } finally {
            stream = null;
        }
        if (handle.cancelled) throw stopped();
        const output = parse(text);
        if (output) return { output, attempts: attempt };
    }
    throw new ExtractionError("invalid_output", format ? "The model did not return valid JSON, even after one retry." : (parse.failMessage ?? "The model did not return a usable answer, even after one retry."));
};
