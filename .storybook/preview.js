import "../src/index.css";
import "../src/components/ui/ui.css";
import "../src/App.css";
import "../src/themes.css";
import "./preview.css";
import { ThemeLimits } from "../src/utils/constants";
import { ThemeLabels, applyTheme } from "../src/utils/theme";

// A toolbar switch sets the theme of every story (V2-S13). The default is Storybook, as in the app; the screenshot suite picks another with &globals=theme:hud.
const withTheme = (Story, context) => {
  applyTheme(context.globals.theme);
  return Story();
};

// Layout "fullscreen": the app's own CSS decides the size, as in the real page.
const preview = {
  parameters: { layout: "fullscreen", controls: { disable: true }, actions: { disable: true } },
  initialGlobals: { theme: ThemeLimits.default },
  globalTypes: {
    theme: {
      description: "Theme",
      toolbar: { title: "Theme", icon: "paintbrush", dynamicTitle: true, items: ThemeLimits.themes.map((t) => ({ value: t, title: ThemeLabels[t] })) },
    },
  },
  decorators: [withTheme],
};
export default preview;
