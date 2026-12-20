import { cx } from "./cx";

// The one icon set (V2-S17, V2_UI §12.2a): inline SVG, 24 x 24, 2 px round strokes, drawn in currentColor, so the colour comes from the text.
// The first 15 are the icons of the Tavern mockup (docs/mockups/style-a-tavern.html), copied as they are. The rest are drawn in the same style
// for the places the mockup has no picture (send, stop, continue, regenerate, delete, confirm). No icon font and no network.
export const MockupIcons = {
  prompt: "M4 6l6 6-6 6M12 18h8",
  changes: "M12 7v5l3 2M3 12a9 9 0 1 0 3-6.7M3 4v5h5",
  review: "M4 6h10M4 12h6M4 18h10M15 14l2.5 2.5L22 11",
  plots: "M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM8 20",
  quests: "M6 21V4M6 4h11l-2 4 2 4H6",
  state: "M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6",
  save: "M5 4h12l3 3v13H5zM8 4v5h8M8 20v-6h8v6",
  full: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  load: "M12 4v11M7 10l5 5 5-5M4 20h16",
  sum: "M5 5h14M5 10h14M5 15h9M5 20h6",
  set: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  char: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  loc: "M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  up: "M6 15l6-6 6 6",
  close: "M6 6l12 12M18 6L6 18",
};
export const ExtraIcons = {
  send: "M4 12L20 4l-5 16-3-7zM12 13l8-9",
  stop: "M7 7h10v10H7z",
  next: "M5 6l6 6-6 6M13 6l6 6-6 6",
  again: "M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5",
  erase: "M9 5h11v14H9l-6-7zM13 10l4 4M17 10l-4 4",
  check: "M5 12.5l4.5 4.5L19 7",
};
const Paths = { ...MockupIcons, ...ExtraIcons };

// name: a key of MockupIcons or ExtraIcons. Decoration: aria-hidden, the button or text beside it carries the name.
export function Icon({ name, className, ...rest }) {
  const d = Paths[name];
  if (!d) throw new Error(`Unknown icon: ${name}`);
  return (
    <svg className={cx("ui-icon", className)} data-icon={name} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...rest}>
      <path d={d} />
    </svg>
  );
}
