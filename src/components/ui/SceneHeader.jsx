import { cx } from "./cx";

// Place, time and day as one title line above the story, "Harbor Inn · Evening · Day 3", in one font (V2_UI §12.3, the Tavern mockup). Heading level 2. state: filled | empty (no location yet, nothing else shown) | loading | error (the world could not be loaded).
export function SceneHeader({ location, time, quest, state = "filled", className }) {
  const title = state === "loading" ? "Loading the scene…" : state === "error" ? "Could not load the scene" : state === "empty" || !location ? "No location yet" : location;
  const parts = state === "filled" && location && time ? [location, ...time.split(" · ")] : [title];
  return (
    <header className={cx("ui-scene", `ui-scene--${state}`, className)} aria-label="Scene">
      <h2 className="ui-scene__title">
        {parts.map((part, i) => (i === 0 ? part : <span key={i}>{" "}<span className="ui-scene__sep">·</span>{" "}{part}</span>))}
      </h2>
      {state === "filled" && quest && <span className="ui-scene__quest">Quest: {quest}</span>}
    </header>
  );
}
