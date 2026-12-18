// The page of the story (V2_UI §2): banner, top bar, the scene header, the story and the world panel side by side, a strip of chips, then the input.
// Presentational: each part is passed in, so GameMaster and the Storybook stories draw the same page.
export default function StoryLayout({ banner, topBar, scene, story, side, strip, input }) {
  return (
    <div className="game-master">
      {banner}
      {topBar}
      {scene}
      <div className="story-row">
        {story}
        {side}
      </div>
      <div className="chip-strip">{strip}</div>
      {input}
    </div>
  );
}
