import fs from "fs";
import path from "path";

// V2-S17: the tokens in :root of App.css are the Tavern mockup's (docs/mockups/style-a-tavern.html), value for value.
const root = path.join(__dirname, "..", "..");
const mockup = fs.readFileSync(path.join(root, "docs", "mockups", "style-a-tavern.html"), "utf8");
const css = fs.readFileSync(path.join(__dirname, "..", "App.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const tokens = (block) => Object.fromEntries([...block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
// "rgba(0,0,0,.5)" and "rgba(0, 0, 0, 0.5)" are the same value
const same = (v) => v.replace(/\s*,\s*/g, ",").replace(/(?<![0-9])\.(\d)/g, "0.$1").replace(/\s+/g, " ");
const mockupRoot = tokens(mockup.slice(mockup.indexOf(":root {"), mockup.indexOf("}", mockup.indexOf(":root {"))));
const appRoot = tokens(css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {"))));

test("the mockup's :root block was found and has the token set", () => {
  expect(Object.keys(mockupRoot).length).toBeGreaterThan(40);
});

test.each(Object.entries(mockupRoot))("--%s is the mockup's value", (name, value) => {
  expect(same(appRoot[name] ?? "(missing)")).toBe(same(value));
});

test("no other stylesheet defines a colour token (App.css :root is the only token block with a literal colour)", () => {
  const ui = fs.readFileSync(path.join(__dirname, "..", "components", "ui", "ui.css"), "utf8");
  expect(ui).not.toMatch(/--[a-z0-9-]+\s*:\s*(#|rgb)/);
  expect(fs.existsSync(path.join(__dirname, "..", "themes.css"))).toBe(false);
  const rest = css.replace(/:root\s*\{[^}]*\}/, "");
  expect(rest).not.toMatch(/--[a-z0-9-]+\s*:\s*(#|rgb)/);
});

test("FontAwesome is gone: no @fortawesome package in package.json and no import in src", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  expect(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((n) => n.startsWith("@fortawesome"))).toEqual([]);
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const f of walk(path.join(root, "src")).filter((p) => /\.jsx?$/.test(p) && !p.endsWith("tokens.test.js"))) expect(fs.readFileSync(f, "utf8")).not.toMatch(/fortawesome/);
});

test("no web font and no network in the stylesheets: system font stacks only", () => {
  for (const file of [css, fs.readFileSync(path.join(__dirname, "..", "components", "ui", "ui.css"), "utf8")]) {
    expect(file).not.toMatch(/@font-face|@import|url\(\s*["']?https?:/);
  }
});
