import "../src/index.css";
import "../src/components/ui/ui.css";
import "../src/App.css";
import "./preview.css";

// Layout "fullscreen": the app's own CSS decides the size, as in the real page. There is one look (V2-S17), so there is no toolbar switch.
const preview = {
  parameters: { layout: "fullscreen", controls: { disable: true }, actions: { disable: true } },
};
export default preview;
