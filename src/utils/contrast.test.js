import fs from "fs";
import path from "path";

// WCAG AA (V2-S11): every text colour of App.css on the background it is drawn on has a contrast of at least 4.5:1
// (3:1 for the focus ring, a non-text mark). The colours come from the tokens in :root, so a changed token is checked at once.
const css = fs.readFileSync(path.join(__dirname, "..", "App.css"), "utf8");
const uiCss = fs.readFileSync(path.join(__dirname, "..", "components", "ui", "ui.css"), "utf8");

// V2-S17: one look. The values come from :root of App.css, and the story page (.canvas) maps the same names on to its page values.
const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//g, "");
const declarations = (block) => Object.fromEntries([...block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const blockAfter = (text, selector) => {
  const clean = stripComments(text);
  const i = clean.indexOf(`${selector} {`);
  if (i === -1) throw new Error(`no block ${selector}`);
  return declarations(clean.slice(i, clean.indexOf("}", i)));
};
// "tavern" is the dark wood the app is drawn on; "tavern-page" is the parchment page of the story.
const THEMES = {
  tavern: () => blockAfter(css, ":root"),
  "tavern-page": () => ({ ...blockAfter(css, ":root"), ...blockAfter(css, ".canvas") }),
};
const themeNames = Object.keys(THEMES);
let currentTheme = "tavern";
const tokenIn = (name, theme) => {
  const values = THEMES[theme]();
  let v = values[name];
  for (let n = 0; v !== undefined && /^var\(--[a-z0-9-]+\)$/.test(v) && n < 10; n++) v = values[v.slice(6, -1)];
  if (v === undefined) throw new Error(`token --${name} not found for ${theme}`);
  if (v === "white") return "#ffffff";
  if (!/^#[0-9a-fA-F]{6}$/.test(v)) throw new Error(`token --${name} of ${theme} is not a plain colour: ${v}`);
  return v;
};
const token = (name) => tokenIn(name, currentTheme);
const channel = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (hex) => [1, 3, 5].map((i) => channel(parseInt(hex.slice(i, i + 2), 16))).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

// [text token, background token, where it is used]
const textPairs = [
  ["text", "surface-0", "page text"],
  ["text", "surface-1", "panels, cards, banners"],
  ["text", "surface-2", "plot point and quest cards, buttons"],
  ["text", "surface-3", "button hover"],
  ["text", "state-warning-bg", "Ollama banner"],
  ["text-muted", "surface-0", "notes, empty states"],
  ["text-muted", "surface-1", "stale proposals, change log head"],
  ["text-on-accent", "accent", "main buttons"],
  ["accent", "surface-0", "accent text"],
  ["state-pending", "surface-0", "your turns, loading mark"],
  ["state-pending", "surface-1", "chips"],
  ["state-error", "surface-0", "errors"],
  ["state-error", "surface-1", "failed summary banner"],
  ["state-error", "surface-2", "inactive and failed quests"],
  ["state-error", "state-error-bg", "refused notice"],
  ["state-warning", "state-warning-bg", "warning notice"],
  ["state-warning", "surface-1", "undo note"],
  ["state-accepted", "surface-2", "completed quests"],
  ["surface-0", "text", "trigger and alias chips"],
  ["white", "success-color", "success toast"],
  ["white", "error-color", "error toast"],
  // V2-S12: the surfaces, text and every state colour of the design system on every surface they can be drawn on
  ["text", "state-error-bg", "error rows"],
  ["text", "accent-quiet", "selected rows and pressed filter chips"],
  ...["surface-0", "surface-1", "surface-2", "surface-3"].flatMap((bg) => [
    ["text", bg, "body text"],
    ["text-muted", bg, "notes and hints"],
    ["accent", bg, "your move, the scene quest"],
    ["state-pending", bg, "pending chips and rows"],
    ["state-accepted", bg, "accepted and completed"],
    ["state-stale", bg, "out of date"],
    ["state-error", bg, "errors"],
    ["state-warning", bg, "warnings and groups"],
  ]),
];

describe.each(themeNames)("%s", (theme) => {
  beforeEach(() => { currentTheme = theme; });

  test.each(textPairs)("%s on %s has a contrast of at least 4.5:1 (%s)", (fg, bg) => {
    expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  // WCAG 1.4.3 exempts the text of a disabled control; the mockup's value is final, and it is still held to 3:1 on the page, the panels and the cards.
  test("disabled text has a contrast of at least 3:1 on the page, the panels and the cards", () => {
    for (const bg of ["surface-0", "surface-1", "surface-2"]) expect(ratio(token("text-disabled"), token(bg))).toBeGreaterThanOrEqual(3);
  });

  test("the focus ring has a contrast of at least 3:1 on the page, the panels and the cards", () => {
    for (const bg of ["surface-0", "surface-1", "surface-2", "surface-3"]) {
      expect(ratio(token("focus"), token(bg))).toBeGreaterThanOrEqual(3);
    }
  });

  // borders that mark a control (the field border is the accent) are not text: 3:1 (WCAG 1.4.11)
  test("the field border (accent) has a contrast of at least 3:1 on every surface", () => {
    for (const bg of ["surface-0", "surface-1", "surface-2", "surface-3"]) {
      expect(ratio(token("accent"), token(bg))).toBeGreaterThanOrEqual(3);
    }
  });
});

// The parts of the Tavern look that are not a plain text-on-surface pair (the gradient of the main button, your turn, the drop cap, the scene header, a button on the page).
test("the main button's text is readable on both ends of its gradient", () => {
  currentTheme = "tavern";
  for (const end of ["accent-hi", "accent-lo"]) expect(ratio(token("text-on-accent"), token(end))).toBeGreaterThanOrEqual(4.5);
});

test("the page: ink on paper, the speaker label, the drop cap, the skipped chip and a button on the page", () => {
  currentTheme = "tavern";
  expect(ratio(token("ink"), token("paper"))).toBeGreaterThanOrEqual(4.5);
  expect(ratio(token("paper-muted"), token("paper"))).toBeGreaterThanOrEqual(4.5);
  expect(ratio(token("paper-accent"), token("paper"))).toBeGreaterThanOrEqual(4.5);
  expect(ratio(token("paper-warn-ink"), token("paper-warn-bg"))).toBeGreaterThanOrEqual(4.5);
  expect(ratio(token("ink"), token("paper-btn"))).toBeGreaterThanOrEqual(4.5);
});

test("the scene header and the page controls: text and the gold ornament on the scene gradient", () => {
  currentTheme = "tavern";
  for (const bg of ["surface-1", "surface-2"]) for (const fg of ["text", "text-muted", "accent"]) expect(ratio(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
});

test("the story page has its own values for every token the dark page has (so a control inside it is never left on a dark value)", () => {
  const root = THEMES.tavern(), page = blockAfter(css, ".canvas");
  for (const name of ["surface-0", "surface-1", "surface-2", "surface-3", "border", "text", "text-muted", "text-disabled", "text-on-accent", "accent", "accent-quiet", "focus", "state-pending", "state-accepted", "state-stale", "state-error", "state-warning", "state-error-bg", "state-warning-bg"]) {
    expect(page[name]).toBeDefined();
    expect(page[name]).not.toBe(root[name]);
  }
});

test("the checker itself: black on white is 21:1 and grey on grey fails", () => {
  expect(Math.round(ratio("#000000", "#ffffff"))).toBe(21);
  expect(ratio("#777777", "#808080")).toBeLessThan(4.5);
});

// N9: a colour written straight into a rule is not covered by the pairs above, so every colour in a rule must be a var(--token) from :root.
// The exceptions are listed here, each with its reason. Anything else fails, so a new colour is a token (and a pair above) or a new line here.
const allowedLiterals = [
  // none: the overlay and the shadows are tokens (--overlay, --elev-1..3) in :root, where the checks above do not look
];
// every CSS named colour: a name is a literal colour like a hex
const namedColours = new Set("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(" "));
const keywords = new Set(["transparent", "none", "inherit", "currentColor", "initial", "unset"]);
const colourProps = /^(color|background|background-image|background-color|border|border-color|border-top|border-right|border-bottom|border-left|border-top-color|border-right-color|border-bottom-color|border-left-color|outline|outline-color|box-shadow|text-shadow|fill|stroke|accent-color|caret-color)$/;

test("every colour in a rule is a var(--token), apart from the listed exceptions", () => {
  const rules = (css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:root\s*\{[^}]*\}/, "") + uiCss).replace(/\/\*[\s\S]*?\*\//g, "");
  const found = [];
  for (const m of rules.matchAll(/([a-z-]+)\s*:\s*([^;{}]+?)\s*(?:;|(?=\}))/g)) {
    const [, prop, value] = m;
    if (!colourProps.test(prop)) continue;
    // drop var(...) calls and keywords, then look for what is left: a hex, a colour function or a named colour
    const rest = value.replace(/var\([^)]*\)/g, "").split(/\s+/).filter((w) => w && !keywords.has(w)).join(" ");
    // gradient(...) is checked through the colours inside it, so a gradient of tokens is fine and one with a literal is not
    const hasName = rest.toLowerCase().split(/[^a-z]+/).some((w) => namedColours.has(w));
    if (/#[0-9a-fA-F]{3,8}\b|\b(rgb|rgba|hsl|hsla|hwb|lab|lch|oklab|oklch|color)\(/.test(rest) || hasName) found.push([prop, value]);
  }
  const unexpected = found.filter(([prop, value]) => !allowedLiterals.some(([p, v]) => p === prop && v === value));
  expect(unexpected).toEqual([]);
  // the exceptions are still in use: a stale line would hide a future literal
  for (const [p, v] of allowedLiterals) expect(found.some(([fp, fv]) => fp === p && fv === v)).toBe(true);
});
