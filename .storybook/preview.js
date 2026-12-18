import "../src/index.css";
import "../src/components/ui/ui.css";
import "../src/App.css";
import "./preview.css";

// Layout "fullscreen": the app's own CSS decides the size, as in the real page.
const preview = {
  parameters: { layout: "fullscreen", controls: { disable: true }, actions: { disable: true } },
};
export default preview;
