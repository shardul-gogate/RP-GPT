# V2-S13 style mockups (stage 1)

> **Chosen look (V2-S17, 2026-12-20): Tavern Parchment (style A) is the one UI.** The app has no theme switch. Styles B (HUD), C (Storybook) and D (Terminal) are **not built**; their files stay here as design reference only. The Tavern pictures are in [tavern/](tavern/) (`style-a-tavern-*.png`; `style-a-tavern-kit.png` is the components sheet). The text below is the stage 1 record.

Four static looks for the V2-S12 screens. Stage 1 only: **nothing is applied to the app.** Stage 2 starts after the owner picks (see `docs/STORIES.md` V2-S13).

## How to open

Open [index.html](index.html) in a browser (double-click, no server). Each `style-*.html` is one self-contained file: inline CSS, inline SVG icons, system fonts, no scripts, no network. Frames are real size: desktop 1280 x 800 and phone 375 x 667. Each page has a Style sheet (tokens, type, controls) and seven screens, each at both sizes: story view, world panel, review inbox, pending chip quick review, change log, Settings, saved games dialog (with the delete confirm).

| File | Style | How it differs |
|---|---|---|
| `style-a-tavern.html` | Tavern and parchment | Dark warm wood, gold accent, a light parchment page with dark ink for the story, serif for everything, small corners (3/6/10 px), double-line frames, small-caps buttons, normal density |
| `style-b-hud.html` | Game HUD | Navy glass, cyan accent with glow, sans type, uppercase micro-labels, rounded (8/14/22 px), glow shadows, airy spacing |
| `style-c-storybook.html` | Bright storybook | Light cream and white, yellow scene banner, red-coral move button, 3 px ink outlines with hard offset shadows, pill buttons, speech-bubble turns, large type (19 px body), roomy |
| `style-d-terminal.html` | Sci-fi terminal | Black, phosphor green, amber accent, monospace for UI and story, 0 px corners, no shadows, `[ ]` buttons and `( )` chips, scanlines, dense (2 px base space) |

## Token mapping

Each file has one `:root` block at the top with the same names as `src/App.css` (`--surface-0..3`, `--border`, `--text`, `--text-muted`, `--text-disabled`, `--text-on-accent`, `--accent`, `--accent-quiet`, `--focus`, `--state-*`, `--font-ui`, `--font-story`, `--fs-*`, `--space-1..6`, `--radius-s/m/l`, `--elev-1..3`, `--overlay`, `--dur-fast`, `--dur`, `--ease`, `--touch`). Stage 2 for a pick: copy that block into `src/App.css` and restyle `src/components/ui/ui.css`.

Not every difference is a token. Named here so stage 2 sizing is honest:

- **New tokens the mockups use** (stage 2 would add them): `--border-w` (line width), `--label-case` and `--label-ls` (uppercase and letter spacing of labels), `--fs-story-phone` (the app sets `--fs-story` in a media query today), and per style `--paper`, `--ink`, `--paper-edge` (A), `--glow` (B), `--pop` (C), `--glow-text` (D).
- **Skin rules** (the block after `/* ---- skin ... ---- */` in each file) are component styles that belong in `ui.css`: A's parchment canvas, drop cap and double borders; B's glows and gradients; C's outlines, hard shadows and bubble shapes; D's `[ ]` and `( )` brackets and the `gm>` / `you>` prefixes. Brackets, prefixes and the drop cap are CSS `content`, so they need no JSX change. Whether the real story turns can take C's bubbles and A's parchment from their existing classes is not checked; stage 2 must look.
- Surface rule: the real app says a higher surface number is lighter. That holds for A, B and D. In C (a light theme) `surface-0` is the cream page and `surface-1` and `surface-3` are white.
- Mockup class names (`ui-btn`, `ui-chip`, `ui-rrow` ...) follow `ui.css` where the real class exists and are made up where it does not. They are not a spec.

## Checks done

- **Contrast:** computed from the token values by script (WCAG relative luminance). Every number is in the comment at the top of each file: text and muted text on all four surfaces, text on accent, accent as text, every state colour on surface-1 and 2 and on its tint, the selected row, plus the extra pairs each style adds (parchment ink, light chips, hover states). All pass 4.5:1. The focus ring and the accent input border pass 3:1 on all surfaces. Lowest pass: A 6.27, B 7.00, C 5.02, D 6.55. Disabled text is exempt from AA. Values are checked on flat token colours; gradients and glows in A and B are not sampled pixel by pixel.
- **Offline:** headless Chromium loaded all four files with no request outside `file:` and no console or page error. The only `http://` in the files is the SVG `xmlns`.
- **Phone targets:** every button in the phone frames measures at least 44 x 44 px (measured in the browser).
- **Reduced motion:** a `prefers-reduced-motion: reduce` rule sets durations to 0 and removes the animations (the caret blink in all four, the chip pulse in B). Not tested by toggling the OS setting.

## How to pick

Open the four files side by side. Compare the story view and the review inbox first: they are the screens used most. Say "Style X", or "X with Y's <part>" (for example "B's colours with D's type"). Mixes are fine because the look is tokens plus a few skin rules. Record the pick in the V2-S13 ticket in `docs/TICKETS.md`.

Known limits: the desktop top bar fits one row in A, B and C at 1280 and wraps to two rows in D (monospace brackets). Phone frames show only a few lines of story because the frame is 667 px high.
