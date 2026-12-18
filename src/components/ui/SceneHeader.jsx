import { cx } from "./cx";

// Location and time as a title above the story (V2_UI §12.3). Heading level 2. state: filled | empty (no location yet, nothing else shown) | loading | error (the world could not be loaded).
export function SceneHeader({ location, time, quest, state = "filled", className }) {
  const title = state === "loading" ? "Loading the scene…" : state === "error" ? "Could not load the scene" : state === "empty" || !location ? "No location yet" : location;
  return (
    <header className={cx("ui-scene", `ui-scene--${state}`, className)} aria-label="Scene">
      <h2 className="ui-scene__title">{title}</h2>
      {state === "filled" && time && <span className="ui-scene__time">{time}</span>}
      {state === "filled" && quest && <span className="ui-scene__quest">Quest: {quest}</span>}
    </header>
  );
}
