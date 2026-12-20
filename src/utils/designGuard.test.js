import fs from "fs";
import path from "path";

// The design rules of V2_UI §12.4, as a test (V2-S12):
//  1. A native button, input, select or textarea outside src/components/ui/ fails. Screens use the shared components.
//  2. A hex colour in a stylesheet outside the token block of App.css fails.
//  3. Reduced motion turns every transition and animation off.
const src = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(src, ...p), "utf8");
const native = /<(button|input|select|textarea)[\s>/]/;

const jsxFiles = (dir) => fs.readdirSync(path.join(src, dir), { withFileTypes: true })
  .filter((e) => e.isFile() && /\.jsx$/.test(e.name) && !/\.(test|stories)\.jsx$/.test(e.name))
  .map((e) => path.join(dir, e.name));
const screens = [...jsxFiles("."), ...jsxFiles("components"), ...jsxFiles("stories")];

test("the checker itself: it finds a native control and a hex outside :root", () => {
  expect(native.test("<div><button onClick={x}>Go</button></div>")).toBe(true);
  expect(native.test("<Button onClick={x}>Go</Button><TextField />")).toBe(false);
  expect(/#[0-9a-fA-F]{3,8}\b/.test("a { color: #fff; }")).toBe(true);
});

test("there are screens to check", () => {
  expect(screens.length).toBeGreaterThan(20);
});

test.each(screens)("%s uses no native button, input, select or textarea", (file) => {
  expect(native.test(read(file))).toBe(false);
});

const withoutRoot = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:root\s*\{[^}]*\}/g, "");

test("App.css and ui.css hold no hex colour outside the token block", () => {
  for (const css of [read("App.css"), read("components", "ui", "ui.css")]) {
    expect(withoutRoot(css).match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).toEqual([]);
  }
});

test("under prefers-reduced-motion no transition or animation runs and the durations are zero", () => {
  const css = read("components", "ui", "ui.css");
  const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  expect(block).toMatch(/--dur-fast:\s*0ms/);
  expect(block).toMatch(/--dur:\s*0ms/);
  expect(block).toMatch(/animation:\s*none\s*!important/);
  expect(block).toMatch(/transition:\s*none\s*!important/);
});

test("every transition uses the duration tokens", () => {
  for (const css of [read("App.css"), read("components", "ui", "ui.css")]) {
    for (const m of css.matchAll(/transition:\s*([^;]+);/g)) {
      if (m[1].trim() === "none !important") continue;
      expect(m[1]).toMatch(/var\(--dur/);
    }
  }
});

// V2-S12 review S3: App.css lays the screens out and holds the tokens; the look (colour, background, font, border, shadow) is in ui.css.
const lookProps = /^(color|background(-.*)?|font(-.*)?|box-shadow|text-decoration(-.*)?|border(-.*)?|outline.*|opacity|cursor|accent-color)$/;
const declarations = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/:root\s*\{[^}]*\}/g, "")
  .match(/[a-z-]+\s*:[^;{}]+(?=;|\})/g) ?? [];

test("the checker itself: it finds a look property", () => {
  expect(declarations("a { color: red; margin: 0 }").filter((d) => lookProps.test(d.split(":")[0].trim()))).toEqual(["color: red"]);
});

test("App.css holds layout only: no colour, background, font, border, shadow or outline declaration outside the token block", () => {
  const bad = declarations(read("App.css")).filter((d) => lookProps.test(d.split(":")[0].trim()));
  expect(bad).toEqual([]);
});

test("the focus ring is a visible 3px outline in the focus colour on every control", () => {
  const css = read("components", "ui", "ui.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const rule = css.match(/:focus-visible\s*\{([^}]*)\}/);
  expect(rule).not.toBeNull();
  expect(rule[1]).toMatch(/outline:\s*3px solid var\(--focus\)/);
  expect(rule[1]).not.toMatch(/outline:\s*none/);
});

test("on a phone buttons, chips, fields and checkbox rows are at least the touch size (44px)", () => {
  const css = read("components", "ui", "ui.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const phone = css.slice(css.indexOf("@media (max-width: 700px)"));
  for (const sel of [".ui-btn, .ui-chip--action", ".ui-input, .ui-select", ".ui-check-row"]) {
    const i = phone.indexOf(sel);
    expect(i).toBeGreaterThan(-1);
    expect(phone.slice(i, phone.indexOf("}", i))).toMatch(/min-height:\s*var\(--touch\)/);
  }
  expect(read("App.css")).toMatch(/--touch:\s*44px/);
});

// V2-S12 review r2: layout rules that only the screenshots caught. The text of all phone (max-width: 700px) blocks of a stylesheet, comments removed.
const phoneBlocks = (css) => {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let out = "";
  for (let start = clean.indexOf("@media (max-width: 700px)"); start !== -1; start = clean.indexOf("@media (max-width: 700px)", start + 1)) {
    let depth = 0;
    for (let i = clean.indexOf("{", start); i < clean.length; i++) {
      if (clean[i] === "{") depth++;
      if (clean[i] === "}" && --depth === 0) { out += clean.slice(start, i); break; }
    }
  }
  return out;
};
const bodyOf = (css, selector) => css.match(new RegExp(`(?:^|[}\\s])${selector.replace(/[.>\[\]]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";

test("on a phone the story area can shrink: .canvas has min-height 0 (a larger value pushed the story off the screen)", () => {
  expect(bodyOf(phoneBlocks(read("App.css")), ".canvas")).toMatch(/min-height:\s*0\b/);
});

test("on a desktop the saved-games list scrolls inside max-height 320px (the third row was clipped at 260px)", () => {
  expect(bodyOf(read("App.css"), ".saved-games-list")).toMatch(/max-height:\s*320px/);
});

test("on a phone a saved-game row wraps, and its name or rename field takes a full row (not one letter per line)", () => {
  const css = phoneBlocks(read("App.css"));
  expect(bodyOf(css, ".saved-game")).toMatch(/flex-wrap:\s*wrap/);
  expect(bodyOf(css, ".saved-game > .ui-list-row__body")).toMatch(/flex:\s*1 1 100%/);
});

test("on a phone the chip strip fades at its right edge (a sticky ::after, not a mask) and tabs wrap instead of clipping", () => {
  const css = phoneBlocks(read("components", "ui", "ui.css"));
  expect(bodyOf(css, ".chip-strip::after")).toMatch(/linear-gradient/);
  expect(bodyOf(css, ".chip-strip::after")).toMatch(/position:\s*sticky/);
  expect(bodyOf(css, ".chip-strip")).not.toMatch(/mask/); // a mask would clip the popover sheet, which is fixed inside the strip
  expect(bodyOf(css, ".ui-tabs")).toMatch(/flex-wrap:\s*wrap/);
});

test("no comment in ui.css claims the story keeps a third of the screen (the rule is gone)", () => {
  expect(read("components", "ui", "ui.css")).not.toMatch(/keeps a third/);
});

// V2-S15 review B1: at 360px the Reply length select sat in the same row as the four icons and pushed Continue off the screen.
test("on a phone the Reply length field takes its own full row above the icons, and on a desktop it has a fixed width", () => {
  const css = read("App.css");
  expect(bodyOf(css, ".game-state")).toMatch(/flex-wrap:\s*wrap/);
  expect(bodyOf(css, ".game-state > .ui-field")).toMatch(/flex:\s*0 1 16rem/);
  expect(bodyOf(phoneBlocks(css), ".game-state > .ui-field")).toMatch(/flex:\s*1 1 100%/);
  expect(bodyOf(css, ".game-state .ui-field__hint")).toMatch(/overflow-wrap:\s*anywhere/);
  expect(bodyOf(phoneBlocks(css), ".user-input-icons")).toMatch(/width:\s*100%/);
});

test("the input row's Reply length label is not larger than body text (V2-S15 review N2)", () => {
  expect(bodyOf(read("components", "ui", "ui.css"), ".game-state .ui-field__label")).toMatch(/font-size:\s*var\(--fs-body\)/);
});

// V2-S17: one look, Tavern Parchment. The rules of the skin are in ui.css; the tokens are in :root of App.css.
const uiCss = read("components", "ui", "ui.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("ui.css uses tokens only: no hex, no rgb or rgba (a colour is written in :root of App.css and nowhere else)", () => {
  expect(uiCss).not.toMatch(/rgba?\(/);
  expect(uiCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  expect(read("App.css").replace(/\/\*[\s\S]*?\*\//g, "").replace(/:root\s*\{[^}]*\}/g, "")).not.toMatch(/rgba?\(/);
});

test("the checker itself: it finds an rgba and an inline colour", () => {
  expect(/rgba?\(/.test("a { box-shadow: 0 0 2px rgba(0,0,0,.5) }")).toBe(true);
  expect(inlineColour.test('<div style={{ color: "#fff" }} />')).toBe(true);
  expect(inlineColour.test('<div style={{ backgroundColor: "var(--surface-1)" }} />')).toBe(false);
});

// A component or a screen sets no colour inline: a literal colour in a style prop is a one-off style. A token (var(--x)) is fine.
const inlineColour = /style=\{\{[^}]*\b(?:color|background|backgroundColor|borderColor|border|outline|boxShadow|fill|stroke)\s*:\s*["'`](?:[^"'`]*?)(?:#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\b(?:white|black|red|green|blue|gray|grey|yellow|orange)\b)/;
test.each([...screens, ...jsxFiles("components/ui")])("%s has no inline colour", (file) => {
  expect(inlineColour.test(read(file))).toBe(false);
});

test("the old themes are gone: no data-theme, ThemeLimits, applyTheme, themes.css or ThemePicker in the source", () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const files = [...walk(src), ...walk(path.join(src, "..", ".storybook")), ...walk(path.join(src, "..", "e2e")), ...walk(path.join(src, "..", "public"))].filter((f) => /\.(js|jsx|css|html|json|mjs)$/.test(f) && !/designGuard\.test\.js$/.test(f));
  for (const f of files) expect([f, fs.readFileSync(f, "utf8")].join(": ").slice(0, 400)).not.toMatch(/data-theme|ThemePicker|themes\.css|ThemeLimits|applyTheme|globals=theme/);
  for (const gone of ["themes.css", "utils/theme.js", "components/ThemePicker.jsx"]) expect([gone, fs.existsSync(path.join(src, gone))]).toEqual([gone, false]);
});

test("the only animations are the spinners and the loading ring, and reduced motion stops all of them (the * rule)", () => {
  const names = [...new Set([...uiCss.matchAll(/animation:\s*([a-z-]+)/g)].map((m) => m[1]))].filter((n) => n !== "none").sort();
  expect(names).toEqual(["loading-indicator", "ui-spin"]);
  const block = uiCss.slice(uiCss.indexOf("@media (prefers-reduced-motion: reduce)"));
  expect(block).toMatch(/\*, \*::before, \*::after\s*\{[^}]*animation:\s*none\s*!important/);
  expect(block).toMatch(/\*, \*::before, \*::after\s*\{[^}]*transition:\s*none\s*!important/);
});

test("the skin sets no min-height or height on buttons, chips and fields (a phone control keeps the touch size)", () => {
  const raw = read("components", "ui", "ui.css");
  expect(raw).toContain("---- Tavern Parchment: the skin");
  const skin = raw.slice(raw.indexOf("---- Tavern Parchment: the skin")).replace(/\/\*[\s\S]*?\*\//g, "");
  expect(skin.length).toBeGreaterThan(1000);
  for (const m of skin.matchAll(/\.ui-(btn|chip|input|select|check-row)[^{]*\{([^}]*)\}/g)) expect(m[2]).not.toMatch(/(min-)?height:\s*\d/);
});

test("your own turn has the label \"You\" (CSS content, so the turn's text is unchanged) and the first reply has a drop cap", () => {
  expect(bodyOf(uiCss, '.canvas-message[data-role="user"]::before')).toMatch(/content:\s*"You"/);
  expect(bodyOf(uiCss, ".canvas-message--first-reply::first-letter")).toMatch(/float:\s*left/);
  expect(bodyOf(uiCss, ".canvas-message--first-reply")).toMatch(/display:\s*block/); // ::first-letter does not apply to an inline element
});

test("the world panel scrolls and its cards keep their height, so every card and Edit are reachable (review r1 N2)", () => {
  const css = read("App.css");
  expect(bodyOf(css, ".world-panel")).toMatch(/overflow-y:\s*auto/);
  expect(bodyOf(css, ".world-panel > \\*")).toMatch(/flex-shrink:\s*0/);
  expect(bodyOf(css, ".story-row")).toMatch(/min-height:\s*0/);
});

test("the Reply length label takes the label tokens like every other label", () => {
  const body = bodyOf(read("components", "ui", "ui.css"), ".game-state .ui-field__label");
  expect(body).toMatch(/text-transform:\s*var\(--label-case\)/);
  expect(body).toMatch(/letter-spacing:\s*var\(--label-ls\)/);
  expect(body).toMatch(/font-variant:\s*var\(--label-variant\)/);
});
