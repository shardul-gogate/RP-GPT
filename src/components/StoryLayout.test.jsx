import { render, screen } from "@testing-library/react";
import StoryLayout from "./StoryLayout";

// V2-S12 review S6: on a phone the top bar is under the input, in the page as well as on the screen, so Tab and screen readers follow the eye.
const layout = () => (
  <StoryLayout
    banner={<p>banner</p>}
    topBar={<nav aria-label="tools">tools</nav>}
    scene={<h2>scene</h2>}
    story={<p>story</p>}
    side={<aside>side</aside>}
    strip={<span>strip</span>}
    input={<textarea aria-label="input" />}
  />
);
const order = () => [...document.querySelector(".game-master").querySelectorAll("p, nav, h2, aside, textarea, span")].map((n) => n.textContent || n.getAttribute("aria-label"));

afterEach(() => { delete window.matchMedia; });

const phone = (matches) => {
  window.matchMedia = jest.fn().mockImplementation(() => ({ matches, addEventListener: jest.fn(), removeEventListener: jest.fn() }));
};

test("wide screen: the tools come right after the banner", () => {
  phone(false);
  render(layout());
  expect(order().slice(0, 2)).toEqual(["banner", "tools"]);
});

test("phone: the tools come after the input, in the page order", () => {
  phone(true);
  render(layout());
  const o = order();
  expect(o[o.length - 1]).toBe("tools");
  expect(o.indexOf("input")).toBeLessThan(o.indexOf("tools"));
});

test("without matchMedia (old browsers, tests) the wide layout is used", () => {
  render(layout());
  expect(order()[1]).toBe("tools");
});
