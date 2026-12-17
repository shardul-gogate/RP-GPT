// Visual tests (V2-S11). `npm run test:visual` builds Storybook, then this config serves the static build and
// e2e/visual.spec.js takes one screenshot of every story at two widths. Chromium only.
const { defineConfig } = require("@playwright/test");

const PORT = 6007;

module.exports = defineConfig({
  testDir: "./e2e",
  // One name per story and viewport, no platform suffix: {arg} is the name given to toHaveScreenshot, without its extension.
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  fullyParallel: true,
  retries: 0,
  reporter: [["list"]],
  expect: { toHaveScreenshot: { animations: "disabled", caret: "hide", maxDiffPixelRatio: 0 } },
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    browserName: "chromium",
    // Dates in the stories are formatted in the browser: fix the zone, language and scale.
    timezoneId: "UTC",
    locale: "en-US",
    deviceScaleFactor: 1,
    colorScheme: "dark",
    reducedMotion: "reduce",
  },
  webServer: {
    // The pinned http-server from node_modules, never npx: nothing is downloaded at run time.
    command: "npm run serve-storybook",
    url: `http://127.0.0.1:${PORT}/index.json`,
    reuseExistingServer: false,
    timeout: 60000,
  },
});
