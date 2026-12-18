import { ThemeLimits } from "./constants";

// Visual themes (V2-S13). A theme is the data-theme attribute on <html>; the token values are in src/themes.css and :root of App.css.
export const ThemeLabels = { tavern: "Tavern", hud: "HUD", storybook: "Storybook", terminal: "Terminal" };

// A stored value that is not one of the four (a hand-edited file) means the default.
export const resolveTheme = (value) => (ThemeLimits.themes.includes(value) ? value : ThemeLimits.default);

// No attribute means Storybook (the :root tokens), so the default is applied by removing it.
export const applyTheme = (value, root = document.documentElement) => {
  const theme = resolveTheme(value);
  if (theme === ThemeLimits.default) root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
};

// The theme saved in settings. The settings screen previews another one and puts this one back on Cancel, Close or a failed save.
let saved = ThemeLimits.default;
export const setSavedTheme = (value) => { saved = resolveTheme(value); applyTheme(saved); };
export const restoreSavedTheme = () => applyTheme(saved);
