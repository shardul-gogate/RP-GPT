// Storybook for the Create React App setup (V2-S11). Stories are static: no story calls the backend.
const config = {
  stories: ["../src/**/*.stories.jsx"],
  addons: ["@storybook/preset-create-react-app"],
  framework: { name: "@storybook/react-webpack5", options: {} },
  core: { disableTelemetry: true },
  // V2-S13: no webpack file cache. With it, a build after a CSS edit could keep the old CSS (seen with a token change in
  // src/App.css), so `npm run test:visual` passed on stale styles. shortcut: costs build time; turn it back on if the cache is fixed upstream.
  webpackFinal: async (config) => ({ ...config, cache: false }),
};
export default config;
