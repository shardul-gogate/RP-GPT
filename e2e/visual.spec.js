// One screenshot per story and viewport. Generic: a new story is covered with no new test code.
// Needs `npm run build-storybook` first (`npm run test:visual` does it) and a Chromium from `npx playwright install chromium`.
const fs = require("fs");
const path = require("path");
const { test, expect, chromium } = require("@playwright/test");

const indexPath = path.join(__dirname, "..", "storybook-static", "index.json");
const VIEWPORTS = { desktop: { width: 1280, height: 800 }, phone: { width: 375, height: 667 } };
// The story page also at the smallest phone (V2-S12 review S1): chips, banners and the popover must not cover the story or each other.
const SMALL = { narrow: { width: 320, height: 568 } };

const browserMissing = !fs.existsSync(chromium.executablePath());
const stories = fs.existsSync(indexPath)
  ? Object.values(JSON.parse(fs.readFileSync(indexPath, "utf8")).entries).filter((e) => e.type === "story")
  : [];

if (stories.length === 0) {
  test("storybook-static/index.json exists", () => {
    throw new Error("No storybook-static/index.json. Run `npm run build-storybook` first, or use `npm run test:visual`.");
  });
}

test.describe("stories", () => {
  test.skip(browserMissing, "Chromium is not installed. Run `npx playwright install chromium`, then `npm run test:visual:update` to make the baselines.");

  for (const story of stories) {
    for (const [name, viewport] of Object.entries({ ...VIEWPORTS, ...(story.id.startsWith("screens-story-view--") ? SMALL : {}) })) {
      test(`${story.id} @ ${name}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        // Nothing leaves the machine: every request that is not the local Storybook is refused (Google Fonts, for one).
        await page.route("**/*", (route) => (/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(route.request().url()) ? route.continue() : route.abort()));
        await page.goto(`/iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story`);
        // A modal is position: fixed, so the root has no size: wait for Storybook's own "story is shown" (or "story failed") mark.
        await page.waitForFunction(() => document.body.classList.contains("sb-show-main") || document.body.classList.contains("sb-show-errordisplay"));
        expect(await page.evaluate(() => document.body.classList.contains("sb-show-errordisplay")), "the story threw an error").toBe(false);
        await page.evaluate(() => document.fonts.ready);
        // No horizontal scrolling at phone width (V2_UI §3).
        if (name !== "desktop") expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "the page scrolls sideways").toBe(true);
        // A saved game's name has room (V2-S12 review r2 S1): on a phone it was one letter per line when its row did not wrap.
        if (name === "phone" && story.id.startsWith("screens-saved-games--")) {
          for (const width of await page.$$eval(".saved-game-name", (els) => els.map((e) => e.getBoundingClientRect().width))) expect(width, "the save name is squeezed").toBeGreaterThan(150);
        }
        await expect(page).toHaveScreenshot(`${story.id}--${name}.png`);
      });
    }
  }
});

// V2-S13: the other three themes get a reduced set (the default, Storybook, has every story above). The toolbar global is set in the URL.
const THEME_STORIES = ["screens-story-view--filled", "screens-story-view--with-proposals-and-chips", "screens-story-view--player-character-and-reply-length", "screens-review-inbox--pending", "screens-settings--valid", "screens-plot-points--filled", "screens-plot-points--edit-character"];
const OTHER_THEMES = ["tavern", "hud", "terminal"];
test.describe("themes", () => {
  test.skip(browserMissing, "Chromium is not installed. Run `npx playwright install chromium`, then `npm run test:visual:update` to make the baselines.");
  for (const theme of OTHER_THEMES) {
    for (const id of THEME_STORIES.filter((s) => stories.some((e) => e.id === s))) {
      for (const [name, viewport] of Object.entries(VIEWPORTS)) {
        test(`${id} @ ${name} in ${theme}`, async ({ page }) => {
          await page.setViewportSize(viewport);
          await page.route("**/*", (route) => (/^(http:\/\/127\.0\.0\.1:|data:|blob:)/.test(route.request().url()) ? route.continue() : route.abort()));
          await page.goto(`/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:${theme}`);
          await page.waitForFunction(() => document.body.classList.contains("sb-show-main") || document.body.classList.contains("sb-show-errordisplay"));
          expect(await page.evaluate(() => document.body.classList.contains("sb-show-errordisplay")), "the story threw an error").toBe(false);
          // Storybook reads the URL globals after the first render, so the theme lands a moment later: wait for it, then for a paint.
          await page.waitForFunction((t) => document.documentElement.getAttribute("data-theme") === t, theme, { timeout: 5000 });
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
          await page.evaluate(() => document.fonts.ready);
          if (name !== "desktop") expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), "the page scrolls sideways").toBe(true);
          await expect(page).toHaveScreenshot(`${id}--${name}--${theme}.png`);
        });
      }
    }
  }
});
