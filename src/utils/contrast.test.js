import fs from "fs";
import path from "path";

// WCAG AA (V2-S11): every text colour of App.css on the background it is drawn on has a contrast of at least 4.5:1
// (3:1 for the focus ring, a non-text mark). The colours come from the tokens in :root, so a changed token is checked at once.
const css = fs.readFileSync(path.join(__dirname, "..", "App.css"), "utf8");
const token = (name) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6}|white)\\s*;`));
  if (!m) throw new Error(`token --${name} not found in :root`);
  return m[1] === "white" ? "#ffffff" : m[1];
};
const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (hex) => [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16))).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

// [text token, background token, where it is used]
const textPairs = [
  ["text-color", "background-color", "page text"],
  ["text-color", "surface-color", "panels, cards, banners"],
  ["text-color", "hover-background-color", "plot point and quest cards, buttons"],
  ["text-color", "disabled-text-color", "button hover"],
  ["text-color", "warning-background-color", "Ollama banner"],
  ["muted-text-color", "background-color", "notes, empty states"],
  ["muted-text-color", "surface-color", "stale proposals, change log head"],
  ["on-primary-color", "primary-accent-color", "main buttons"],
  ["primary-accent-color", "background-color", "accent text"],
  ["secondary-accent-color", "background-color", "your turns, loading mark"],
  ["secondary-accent-color", "surface-color", "chips"],
  ["error-text-color", "background-color", "errors"],
  ["error-text-color", "surface-color", "failed summary banner"],
  ["error-text-color", "hover-background-color", "inactive and failed quests"],
  ["error-text-color", "error-background-color", "refused notice"],
  ["warning-text-color", "warning-background-color", "warning notice"],
  ["warning-text-color", "surface-color", "undo note"],
  ["success-text-color", "hover-background-color", "completed quests"],
  ["background-color", "text-color", "trigger and alias chips"],
  ["white", "success-color", "success toast"],
  ["white", "error-color", "error toast"],
];

test.each(textPairs)("%s on %s has a contrast of at least 4.5:1 (%s)", (fg, bg) => {
  expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
});

test("the focus ring has a contrast of at least 3:1 on the page, the panels and the cards", () => {
  for (const bg of ["background-color", "surface-color", "hover-background-color"]) {
    expect(ratio(token("focus-color"), token(bg))).toBeGreaterThanOrEqual(3);
  }
});

test("the checker itself: black on white is 21:1 and grey on grey fails", () => {
  expect(Math.round(ratio("#000000", "#ffffff"))).toBe(21);
  expect(ratio("#777777", "#808080")).toBeLessThan(4.5);
});
