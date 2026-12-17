// The extraction call (V2_PLAN §1.2): the JSON schema Ollama is held to, the compact prompt, and the call with its one retry.
// No file access. routes/world.js reads the files and stores the proposals; the scoring kit (scripts/score-model.mjs) uses the same three functions.
import { WorldLimits as W } from "./constants.js";
import { redact } from "./ollamaClient.js";

const str = { type: "string" };
const strs = { type: "array", items: str, maxItems: 8 };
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
                    id: str, ref: str, type: { type: "string", enum: ["character", "location", "story_byte"] },
                    name: str, aliases: strs, age: str, skills: strs, traits: strs, appearance: str, goal: str, description: str, ambience: str, plot: str,
                    locationId: str, characterId: str, characterIds: strs,
                    timeOfDay: str, day: str, year: str,
                    questId: str, objectiveId: str, text: str, objectives: strs,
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
export const buildExtractionMessages = ({ plotpoints, gamestate, quests }, { playerText = "", replyText = "" }) => {
    const alive = plotpoints.filter((p) => !p.archived);
    const byId = new Map(alive.map((p) => [p.id, p]));
    const loc = byId.get(gamestate.currentLocationId);
    const present = gamestate.presentCharacterIds.map((id) => byId.get(id)).filter(Boolean);
    const text = `${playerText}\n${replyText}`;
    const inScene = new Set([loc?.id, ...present.map((c) => c.id)]);
    const cards = alive.filter((p) => (p.type === "character" || p.type === "location") && !p.locked && !inScene.has(p.id) && mentioned(text, p)).slice(0, W.cardsMax);
    const live = quests.filter((q) => q.state === "Inactive" || q.state === "Active").slice(0, 5);
    const lines = [
        "SCENE",
        `Time: ${gamestate.timeOfDay || "unknown"}. Day: ${gamestate.day || "unknown"}. Year: ${gamestate.year || "unknown"}.`,
        `Location: ${loc ? `${loc.name} (id ${loc.id})` : "none"}`,
        `Present characters: ${present.length ? present.map((c) => `${c.name} (id ${c.id})`).join(", ") : "none"}`,
        "Quests:",
        ...(live.length ? live.map((q) => `- ${q.name} (id ${q.id}, ${q.state})${q.locked ? " [locked]" : ""}${q.objectives.length ? ": " + q.objectives.map((o) => `${o.text} (id ${o.id}, ${o.state})`).join("; ") : ""}`) : ["- none"]),
        "Other known people and places mentioned in the turn:",
        ...(cards.length ? cards.map((c) => `- ${c.name} (${c.type}, id ${c.id})`) : ["- none"]),
        "",
        "TURN",
        `Player: ${playerText.trim() || "(continue)"}`,
        `Story: ${replyText.trim()}`,
    ];
    return [{ role: "system", content: Rules }, { role: "user", content: lines.join("\n") }];
};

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
    return new ExtractionError("ollama_error", `Could not reach the model: ${message}`);
};

// handle: { cancelled, stream } owned by the caller; the caller sets cancelled and aborts the stream to cancel. Returns { output, attempts }.
// Invalid output (not JSON, or no ops list) is retried once with the same messages; a second failure throws ExtractionError("invalid_output").
// A connection or Ollama error is not retried. A cancelled run throws ExtractionError("cancelled").
export const runExtraction = async ({ client, model, messages, options, handle }) => {
    for (let attempt = 1; attempt <= 2; attempt++) {
        if (handle.cancelled) throw new ExtractionError("cancelled", "Cancelled.");
        let text = "";
        try {
            const stream = await client.chat({ model, messages, format: extractionSchema, stream: true, think: false, options });
            handle.stream = stream;
            if (handle.cancelled) stream.abort();
            for await (const chunk of stream) {
                text += chunk?.message?.content ?? "";
                if (text.length > W.outputMaxBytes) { stream.abort(); break; }
            }
        } catch (err) {
            if (handle.cancelled) throw new ExtractionError("cancelled", "Cancelled.");
            throw mapError(err);
        } finally {
            handle.stream = null;
        }
        if (handle.cancelled) throw new ExtractionError("cancelled", "Cancelled.");
        const output = parseOutput(text);
        if (output) return { output, attempts: attempt };
    }
    throw new ExtractionError("invalid_output", "The model did not return valid JSON, even after one retry.");
};
