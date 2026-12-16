import { newId } from "./ids";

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
