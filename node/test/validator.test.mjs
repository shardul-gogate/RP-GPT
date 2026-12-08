import test from "node:test";
import assert from "node:assert/strict";
import { validGameName } from "../utils/validator.js";

test("validGameName accepts plain names", () => {
  for (const n of ["save1", "my game", "a.b", "Ünï"]) assert.equal(validGameName(n), true, n);
});

test("validGameName rejects traversal and separators", () => {
  for (const n of ["..", "../x", "a/b", "a\\b", "a..b", "/abs", "x/..", "."]) assert.equal(validGameName(n), false, n);
});

test("validGameName rejects empty and non-strings", () => {
  for (const n of ["", undefined, null, 5, {}, ["a"]]) assert.equal(validGameName(n), false, String(n));
});

test("validGameName rejects over-long names, control characters and blank names", () => {
  assert.equal(validGameName("a".repeat(100)), true);
  for (const n of ["a".repeat(101), "a\u0000b", "a\nb", "a\u007fb", " ", "   "]) assert.equal(validGameName(n), false, JSON.stringify(n));
});
