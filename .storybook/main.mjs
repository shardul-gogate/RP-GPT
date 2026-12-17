// Storybook for the Create React App setup (V2-S11). Stories are static: no story calls the backend.
const config = {
  stories: ["../src/**/*.stories.jsx"],
  addons: ["@storybook/preset-create-react-app"],
  framework: { name: "@storybook/react-webpack5", options: {} },
  core: { disableTelemetry: true },
};
export default config;
