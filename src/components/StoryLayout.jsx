import { useEffect, useState } from "react";

// The page of the story (V2_UI §2): banner, top bar, the scene header, the story and the world panel side by side, a strip of chips, then the input.
// On a phone (700px, the one breakpoint) the top bar moves under the input. It is rendered there, not moved with CSS, so the Tab and screen reader
// order is the order on the screen (WCAG 2.4.3).
// Presentational: each part is passed in, so GameMaster and the Storybook stories draw the same page.
const PHONE = "(max-width: 700px)";

export function useIsPhone() {
  const query = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(PHONE);
  const [phone, setPhone] = useState(() => !!query()?.matches);
  useEffect(() => {
    const mq = query();
    if (!mq) return undefined;
    const onChange = () => setPhone(mq.matches);
    onChange();
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return phone;
}

export default function StoryLayout({ banner, topBar, scene, story, side, strip, input }) {
  const phone = useIsPhone();
  return (
    <div className="game-master">
      {banner}
      {!phone && topBar}
      {scene}
      <div className="story-row">
        {story}
        {side}
      </div>
      <div className="chip-strip">{strip}</div>
      {input}
      {phone && topBar}
    </div>
  );
}
