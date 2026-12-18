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

// V2-S13: the four themes.
const themes = read("themes.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("themes.css holds custom properties only (a block of --name: value lines, nothing else)", () => {
  const blocks = [...themes.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  expect(blocks.map((b) => b[1].trim())).toEqual([
    ':root[data-theme="tavern"]', ':root[data-theme="tavern"] .canvas', ':root[data-theme="hud"]', ':root[data-theme="terminal"]',
  ]);
  for (const [, , body] of blocks) {
    const lines = body.split(";").map((l) => l.trim()).filter(Boolean);
    expect(lines.length).toBeGreaterThan(5);
    for (const line of lines) expect(line).toMatch(/^--[a-z0-9-]+\s*:/);
  }
  expect(themes.replace(/([^{}]+)\{([^{}]*)\}/g, "").trim()).toBe("");
});

test("there is no fifth theme: only the three blocks exist (Storybook is :root), and the picker offers four ids", () => {
  expect([...new Set([...themes.matchAll(/data-theme="([a-z]+)"/g)].map((m) => m[1]))].sort()).toEqual(["hud", "tavern", "terminal"]);
  expect(read("utils", "constants.js")).toMatch(/ThemeLimits = \{ "themes": \["tavern", "hud", "storybook", "terminal"\], "default": "storybook" \}/);
});

test("ui.css skin rules for a theme sit under a [data-theme] selector and use tokens only (no hex, no rgb)", () => {
  const css = read("components", "ui", "ui.css").replace(/\/\*[\s\S]*?\*\//g, "");
  expect(css).not.toMatch(/rgba?\(/);
  expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
});

test("the only animation that is not a spinner is the HUD pulse, it sits under [data-theme=\"hud\"], and reduced motion stops it (the * rule)", () => {
  const css = read("components", "ui", "ui.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const uses = [...css.matchAll(/([^{}]+)\{[^{}]*animation:\s*ui-pulse/g)].map((m) => m[1].trim());
  expect(uses).toEqual(['[data-theme="hud"] .ui-chip--pending']);
  const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
  expect(block).toMatch(/\*, \*::before, \*::after\s*\{[^}]*animation:\s*none\s*!important/);
});

test("every theme rule is under one of the three theme selectors", () => {
  const css = read("components", "ui", "ui.css");
  for (const m of css.matchAll(/^(\[data-theme="[a-z]+"\][^{]*)\{/gm)) expect(m[1]).toMatch(/^\[data-theme="(tavern|hud|terminal)"\]/);
});

test("a phone control in every theme keeps the touch size: the skin sets no min-height or height smaller than --touch on buttons", () => {
  const css = read("components", "ui", "ui.css").replace(/\/\*[\s\S]*?\*\//g, "");
  const skin = css.slice(css.indexOf("body {\n    background-image"));
  expect(skin.length).toBeGreaterThan(1000);
  for (const m of skin.matchAll(/\.ui-(btn|chip|input|select|check-row)[^{]*\{([^}]*)\}/g)) expect(m[2]).not.toMatch(/(min-)?height:\s*\d/);
});

test("the phone font override names html:root[data-theme], so it beats every theme block (review r1 N3)", () => {
  expect(phoneBlocks(read("App.css"))).toMatch(/:root,\s*html:root\[data-theme\]\s*\{[^}]*--fs-story:/);
});

test("the world panel scrolls and its cards keep their height, so every card and Edit are reachable in every theme (review r1 N2)", () => {
  const css = read("App.css");
  expect(bodyOf(css, ".world-panel")).toMatch(/overflow-y:\s*auto/);
  expect(bodyOf(css, ".world-panel > \\*")).toMatch(/flex-shrink:\s*0/);
  expect(bodyOf(css, ".story-row")).toMatch(/min-height:\s*0/);
});

test("the Reply length label takes the theme's label tokens like every other label (review r1 N5)", () => {
  const body = bodyOf(read("components", "ui", "ui.css"), ".game-state .ui-field__label");
  expect(body).toMatch(/text-transform:\s*var\(--label-case\)/);
  expect(body).toMatch(/letter-spacing:\s*var\(--label-ls\)/);
  expect(body).toMatch(/font-variant:\s*var\(--label-variant\)/);
  expect(bodyOf(read("themes.css"), ':root[data-theme="tavern"]')).toMatch(/--label-variant:\s*small-caps/);
});
