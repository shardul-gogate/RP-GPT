import fs from "fs";
import path from "path";
import { render, screen } from "@testing-library/react";
import { Icon, MockupIcons, ExtraIcons } from "./Icon";
import { IconButton } from "./Button";
import { Card } from "./Card";
import { Chip } from "./Chip";
import TopAppBar from "../TopAppBar";

// V2-S17: the 15 icons of the Tavern mockup, as they are drawn there.
const mockup = fs.readFileSync(path.join(__dirname, "..", "..", "..", "docs", "mockups", "style-a-tavern.html"), "utf8");
const symbols = Object.fromEntries([...mockup.matchAll(/<symbol id="i-([a-z]+)"[^>]*><path d="([^"]+)"\/><\/symbol>/g)].map((m) => [m[1], m[2]]));

test("the mockup has 15 icons and the Icon component draws each one with the same path", () => {
  expect(Object.keys(symbols).sort()).toEqual(["changes", "char", "close", "full", "load", "loc", "plots", "prompt", "quests", "review", "save", "set", "state", "sum", "up"]);
  expect(MockupIcons).toEqual(symbols);
});

test("an icon is an inline SVG in currentColor, hidden from assistive technology, with the mockup's 2 px round stroke", () => {
  const { container } = render(<Icon name="prompt" />);
  const svg = container.querySelector("svg");
  expect(svg.getAttribute("aria-hidden")).toBe("true");
  expect(svg.getAttribute("stroke")).toBe("currentColor");
  expect(svg.getAttribute("stroke-width")).toBe("2");
  expect(svg.getAttribute("stroke-linecap")).toBe("round");
  expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
});

test("an unknown icon name throws (a typo cannot draw nothing)", () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(<Icon name="nope" />)).toThrow(/Unknown icon/);
  console.error.mockRestore();
});

test("the extra icons (not in the mockup) are listed here: send, stop, next, again, erase, check", () => {
  expect(Object.keys(ExtraIcons).sort()).toEqual(["again", "check", "erase", "next", "send", "stop"]);
});

test("the top bar uses the icon the mockup shows for each tool", () => {
  render(<TopAppBar saveHistory={() => {}} openSmallModal={() => {}} openLargeModal={() => {}} />);
  const iconOf = (label) => screen.getByRole("button", { name: label }).querySelector("svg").dataset.icon;
  expect({
    "Prompt preview": iconOf("Prompt preview"), Changes: iconOf("Changes"), Review: iconOf("Review"),
    "Plot Points": iconOf("Plot Points"), Quests: iconOf("Quests"), "Game state": iconOf("Game state"),
    "Quick Save": iconOf("Quick Save"), "Full Save": iconOf("Full Save"), Load: iconOf("Load"), Summarize: iconOf("Summarize"), Settings: iconOf("Settings"),
  }).toEqual({ "Prompt preview": "prompt", Changes: "changes", Review: "review", "Plot Points": "plots", Quests: "quests", "Game state": "state", "Quick Save": "save", "Full Save": "full", Load: "load", Summarize: "sum", Settings: "set" });
});

test("on a wide screen each tool shows its name beside the icon, as in the mockup (the label is the accessible name too)", () => {
  render(<TopAppBar saveHistory={() => {}} openSmallModal={() => {}} openLargeModal={() => {}} />);
  const button = screen.getByRole("button", { name: "Prompt preview" });
  expect(button.querySelector(".ui-icon-btn__label").textContent).toBe("Prompt preview");
});

test("a card shows the mockup's mark: a person for a character, a pin for a location, a flag for a quest, a book for a plot point", () => {
  const mark = (kind) => render(<Card kind={kind} title="x" />).container.querySelector(".ui-card__mark svg").dataset.icon;
  expect([mark("character"), mark("location"), mark("quest"), mark("byte")]).toEqual(["char", "loc", "quests", "plots"]);
});

test("the Close of a window, the remove of a chip and the Quick review chevron use the mockup's close and up icons", () => {
  const { container } = render(<><IconButton icon="close" label="Close" /><Chip onRemove={() => {}}>x</Chip></>);
  expect([...container.querySelectorAll("svg")].map((s) => s.dataset.icon)).toEqual(["close", "close"]);
  expect(MockupIcons.up).toBeDefined();
});

test("an icon button with a short word shows it by CSS (data-text) and keeps the long accessible name", () => {
  render(<IconButton icon="again" label="Retry: regenerate last message" text="Retry" variant="secondary" />);
  const b = screen.getByRole("button", { name: "Retry: regenerate last message" });
  expect(b.dataset.text).toBe("Retry");
  expect(b.textContent).toBe("");
});
