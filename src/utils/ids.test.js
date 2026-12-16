import { newId, newPlotPointId, newQuestId, newObjectiveId, newTurnId, newChapterId } from "./ids";

test("ids are non-empty strings and differ", () => {
  const ids = new Set(Array.from({ length: 200 }, newId));
  expect(ids.size).toBe(200);
  expect([...ids].every((id) => typeof id === "string" && id.length > 8)).toBe(true);
});

test("falls back when crypto.randomUUID is missing", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", { value: {}, configurable: true });
  try {
    expect(newId()).toEqual(expect.any(String));
    expect(newId()).not.toBe(newId());
  } finally {
    if (original) Object.defineProperty(globalThis, "crypto", original); else delete globalThis.crypto;
  }
});

test("plot point ids are pp_ plus 8 letters or digits and differ", () => {
  const ids = new Set(Array.from({ length: 200 }, newPlotPointId));
  expect(ids.size).toBe(200);
  expect([...ids].every((id) => /^pp_[a-z0-9]{8}$/.test(id))).toBe(true);
});

test("quest ids are q_ and objective ids are o_ plus 8 letters or digits", () => {
  const quests = new Set(Array.from({ length: 200 }, newQuestId));
  const objectives = new Set(Array.from({ length: 200 }, newObjectiveId));
  expect(quests.size).toBe(200);
  expect(objectives.size).toBe(200);
  expect([...quests].every((id) => /^q_[a-z0-9]{8}$/.test(id))).toBe(true);
  expect([...objectives].every((id) => /^o_[a-z0-9]{8}$/.test(id))).toBe(true);
});

test("turn and chapter ids are t_ / c_ plus 8 letters or digits and differ", () => {
  for (const [make, prefix] of [[newTurnId, "t_"], [newChapterId, "c_"]]) {
    const ids = Array.from({ length: 200 }, make);
    expect(ids.every((id) => new RegExp(`^${prefix}[a-z0-9]{8}$`).test(id))).toBe(true);
    expect(new Set(ids).size).toBe(200);
  }
});
