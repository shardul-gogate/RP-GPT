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
