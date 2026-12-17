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

// N9: a colour written straight into a rule is not covered by the pairs above, so every colour in a rule must be a var(--token) from :root.
// The exceptions are listed here, each with its reason. Anything else fails, so a new colour is a token (and a pair above) or a new line here.
const allowedLiterals = [
  // overlay and shadow: translucent black over whatever is behind, so there is no single background to check
  ["background-color", "rgba(0, 0, 0, 0.7)"], // .modal-overlay
  ["box-shadow", "0 4px 6px rgba(0,0,0,0.3)"], // .notification-toast, .small-modal
];
// every CSS named colour: a name is a literal colour like a hex
const namedColours = new Set("aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen".split(" "));
const keywords = new Set(["transparent", "none", "inherit", "currentColor", "initial", "unset"]);
const colourProps = /^(color|background|background-image|background-color|border|border-color|border-top|border-right|border-bottom|border-left|border-top-color|border-right-color|border-bottom-color|border-left-color|outline|outline-color|box-shadow|text-shadow|fill|stroke|accent-color|caret-color)$/;

test("every colour in a rule is a var(--token), apart from the listed exceptions", () => {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:root\s*\{[^}]*\}/, "");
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
