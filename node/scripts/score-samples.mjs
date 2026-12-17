// Ten synthetic story turns for the scoring kit (score-model.mjs). Each has a world snapshot, the turn text, the changes a careful reader would expect,
// and a `reference` answer (what a perfect model would return), which the tests and `--check` use to prove the samples and the scorer agree.
// Expected units (one per change, scored by kind):
//   { kind: "time", timeOfDay?, day?, year? }          one unit per field named
//   { kind: "location", locationName }                 the game state moves to a location with this name (existing or created in the same answer)
//   { kind: "quests", questName, state?, objectiveText?, objectiveState? }   a quest change: new quest, a state change, or an objective change
//   { kind: "characters", name }                       a new Character is created with this name
// A sample with no expected units checks that the model does not invent changes.
const T = "2026-12-16T00:00:00.000Z";
const meta = { rev: 1, locked: false, archived: false, sample: false, source: "user", createdAt: T, updatedAt: T };
const character = (id, name, extra = {}) => ({ id, type: "character", ...meta, name, aliases: [], age: "", skills: [], traits: [], appearance: "", goal: "", description: "", pinned: false, ...extra });
const location = (id, name, extra = {}) => ({ id, type: "location", ...meta, name, aliases: [], ambience: "", ...extra });
const quest = (id, name, objectives = [], extra = {}) => ({ id, rev: 1, name, description: "", state: "Active", objectives, locked: false, sample: false, source: "user", ...extra });
const gs = (extra = {}) => ({ schemaVersion: 2, timeOfDay: "Afternoon", day: "Third day", year: "412", currentLocationId: "pp_mill0001", presentCharacterIds: ["pp_mira0001"], revision: 5, ...extra });
const world = () => ({
    plotpoints: [character("pp_mira0001", "Mira", { aliases: ["the ranger"] }), character("pp_bram0001", "Bram"), location("pp_mill0001", "Old Mill"), location("pp_harb0001", "Harbor", { aliases: ["the docks"] })],
    gamestate: gs(),
    quests: [quest("q_key00001", "Find the key", [{ id: "o_look0001", text: "Look in the mill", state: "pending" }, { id: "o_ask00001", text: "Ask Bram about the lock", state: "pending" }])],
});
const sample = (name, playerText, replyText, expected, ops, state = world()) => ({ name, state, playerText, replyText, expected, reference: { ops } });

export const samples = [
    sample("time passes", "I wait by the fire.", "Hours slip by. Mira stokes the embers until the last light fades and night settles over the mill.",
        [{ kind: "time", timeOfDay: "Night" }], [{ op: "set_game_state", timeOfDay: "Night" }]),
    sample("move to a known place", "We head for the docks.", "You and Mira leave the mill behind and walk down to the Harbor. Gulls cry over the water.",
        [{ kind: "location", locationName: "Harbor" }], [{ op: "set_location", locationId: "pp_harb0001" }]),
    sample("move to a new place", "Let's find somewhere to sleep.", "Mira leads you to a crooked building called The Salty Anchor, an inn with a roaring hearth. You step inside.",
        [{ kind: "location", locationName: "The Salty Anchor" }], [{ op: "create", type: "location", ref: "new1", name: "The Salty Anchor", ambience: "A roaring hearth." }, { op: "set_location", locationId: "new1" }]),
    sample("a new character", "Who is that?", "A tall woman in a grey coat steps out of the fog. \"I am Selene,\" she says, resting a hand on her sword.",
        [{ kind: "characters", name: "Selene" }], [{ op: "create", type: "character", name: "Selene", appearance: "Tall, in a grey coat.", skills: ["swordplay"] }]),
    sample("a quest is completed", "I turn the key in the lock.", "The lock clicks open. The long search for the key is over, and the chest is yours.",
        [{ kind: "quests", questName: "Find the key", state: "Completed" }], [{ op: "set_quest_state", questId: "q_key00001", state: "Completed" }]),
    sample("a new quest", "I take the letter.", "The captain presses a sealed letter into your hand. \"Deliver this to the lighthouse keeper before the storm,\" he says.",
        [{ kind: "quests", questName: "Deliver the letter" }], [{ op: "create_quest", name: "Deliver the letter", description: "Take the captain's letter to the lighthouse keeper.", objectives: ["Reach the lighthouse"] }]),
    sample("an objective is done", "I search the loft.", "In the loft you find a rusty hinge, and nothing else. The mill is now fully searched.",
        [{ kind: "quests", questName: "Find the key", objectiveText: "Look in the mill", objectiveState: "done" }], [{ op: "set_objective_state", questId: "q_key00001", objectiveId: "o_look0001", state: "done" }]),
    sample("nothing changes", "What do you think of the weather?", "Mira squints at the sky. \"Grey, but dry,\" she says with a shrug. You walk on in silence.",
        [], []),
    sample("time, place and a new character", "We sail at dawn.", "At dawn the ship leaves the Harbor. By midmorning you reach the island of Karth, where a fisherman named Odo waves from the pier.",
        [{ kind: "time", timeOfDay: "Morning" }, { kind: "location", locationName: "Karth" }, { kind: "characters", name: "Odo" }],
        [{ op: "set_game_state", timeOfDay: "Morning" }, { op: "create", type: "location", ref: "new1", name: "Karth" }, { op: "set_location", locationId: "new1" }, { op: "create", type: "character", name: "Odo", skills: ["fishing"] }]),
    sample("a new day", "I sleep until morning.", "You sleep deeply. The fourth day dawns bright and cold, and Mira already has the horses saddled.",
        [{ kind: "time", timeOfDay: "Morning", day: "Fourth day" }], [{ op: "set_game_state", timeOfDay: "Morning", day: "Fourth day" }]),
];
