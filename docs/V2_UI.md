# RP-GPT: Version 2.0 UI design

Where each V2 screen sits, how it behaves, and which states it shows. **Status: final** (V2-S11, checked against the built screens, the Storybook stories and the screenshots). Data and rules come from [V2_PLAN.md](V2_PLAN.md); section numbers below point there. Every state below has a story under `src/components/*.stories.jsx` and a screenshot at desktop (1280 x 800) and phone (375 x 667) width (§11). If a later story changes a screen, it changes this file and the story in the same PR.

## 1. Principles

- **The story is the main thing.** The transcript and the input stay on screen at all times. Everything else is a chip, a strip, or a panel that opens on request.
- **Reuse the two modal kinds.** No third kind. Small = short confirm or list. Large = full-screen editor. New large modals follow the recipe in AGENTS.md (enum value, branch in `GameMaster.jsx`, component).
- **The owner decides.** Nothing the AI proposes is shown as already done. Pending, accepted, declined and out-of-date look different (§5).
- **Every screen has four states:** loading, empty, error, and filled. Each state has a Storybook story and a screenshot (§11). States the code does not have (Settings loading, Plot points and Quests loading) are not drawn: those screens read data that is already in memory.
- **Plain components.** A screen component takes data and callbacks as props and uses no hooks that call the backend. `GameMaster.jsx` wires them. This is what makes the Storybook stories possible with static data.

## 2. Layout (desktop, 1280 wide)

```
+--------------------------------------------------------------------------+
| [Ollama banner: role=alert, only while unreachable]                      |
| TopAppBar:  Plot points | Quests | Changes | Prompt | Summary | Settings  |
|             Save | Load | Quick save                                     |
+----------------------------------------------+---------------------------+
| Story (Canvas)                               | World panel (collapsible) |
|   turn (user)                                |  Time  Day  Year          |
|   turn (assistant)                           |  Location                 |
|     [proposal list for this turn]            |  Present characters       |
|     [chip: skipped, Update world]            |  Active quests            |
|   ...                                        |                           |
+----------------------------------------------+---------------------------+
| [chip: 3 pending changes]  [chip: Location . Evening]  [summary banner]  |   (one strip, wraps)
| Input  [ Describe your action or dialogue ]  Reply length v  Send  Retry  Continue  Erase |
+--------------------------------------------------------------------------+
```

| Surface | Where it sits | Kind |
|---|---|---|
| Story view | Centre, scrolls | Page |
| World panel (V2-S4) | Right column, 280 px, can be collapsed; shows Time, Day, Year, current Location, present Characters (at most 6), active Quests (at most 5). Read-only here; "Edit" opens the game state editor | Page |
| Location and time chip (V2-S4) | Strip above the input | Chip |
| Proposal list and Update world button (V2-S8) | Under the assistant turn it belongs to | Inline |
| "N pending changes" chip (V2-S8) | Strip above the input, left. Opens the Review inbox | Chip |
| Review inbox (V2-S8) | Large modal `REVIEW`. All pending proposals, newest turn first, with Accept, Decline, Accept all | Large |
| Changes panel: log and Undo (V2-S6) | Large modal `CHANGES`. Newest first, filter by source and file | Large |
| Prompt preview (V2-S5) | Large modal `PROMPT_PREVIEW`. Read-only | Large |
| Settings form (V2-S8) | The existing `SETTINGS` large modal, grouped into sections | Large |
| Summary editor (V2-S9) | The existing `SUMMARIZE` large modal. Drafts and chapters are editable | Large |
| Summary-pending banner (V2-S9) | Strip above the input | Banner |
| Character, Location, Story Byte editors (V2-S3) | Inside the existing `PLOT_POINTS` large modal: a type filter, a list, and one form per type | Large |
| Game state editor (V2-S4) | Large modal `GAME_STATE`: pickers for location and present characters, fields for time, day, year | Large |
| Quests (V2-S4) | The existing `QUESTS` large modal with states and objective states | Large |
| Save and Load | The existing small modal (`SavedGamesModal`), unchanged | Small |

New enum values: `LargeModalTypeEnum.REVIEW`, `CHANGES`, `PROMPT_PREVIEW`, `GAME_STATE`. `SmallModalTypEnum` gets none. Each story adds only the values for its own screens. The top bar buttons use `IconButtonEnum` as today and get one new value per new modal.

## 3. Narrow screens (phone, 375 wide)

One breakpoint at **700 px** (`@media (max-width: 700px)` in `src/App.css`). The page is full width with 16 px side margins (V2-S17). Between 700 and 1100 px card grids use two columns. The phone screenshots prove each row below, and the visual test fails if any story scrolls sideways at 375 px.

| Surface | At 700 px or less (as built) |
|---|---|
| Top bar | There is no title in the bar (V2-S17). The icons form a grid of 6 per row (two rows), each at least 44 px. Labels are tooltips and accessible names. **Deviation from the draft:** there is no overflow menu for Save, Load and Quick save: 11 icons fit in two rows, and a menu would add a control and a click for no gain |
| World panel | Hidden, except for its one-line note and Retry: "Loading the world…", "Could not load the world" (with Retry) and "Could not refresh the world" show just above the chips. The location and time chip above the input shows Location and Time on a wide screen only (on a phone the scene header already says it, and the Game state tool in the top bar opens the editor); tapping the chip opens the game state editor |
| Chips (pending, location and time, summary) | One strip; the pending chip is first. On a phone the strip is one row that scrolls sideways with a faded right edge, and it has no location chip |
| Large modals | Full screen (no border, no radius), single column; cards, settings rows and forms stack. **Deviation:** there is no back button, because lists and forms already share one column and Escape or Cancel closes a form |
| Small modal and confirm dialog | Full width with 16 px margin on each side |
| Proposal cards | Full width, rows stacked; Accept and Decline share the row, each at least 44 px high |
| Input | Send, Erase, Retry and Continue stay in one row (four 44 px targets fit). **Deviation:** no "More" button |

No horizontal scrolling at 375 px. Body text is never smaller than 14 px; the story text is 20 px.

## 4. How the modals fit

- Opening a modal is the same call as today (`openSmallModal`, `openLargeModal`). Only one modal is open at a time. The Review inbox can be opened from the pending chip or the top bar.
- A large modal has a title, a body, and a close button (`IconButtonEnum.CLOSE`). The body scrolls; the title does not.
- Editing happens in place inside the modal. Nothing is saved until the owner confirms the form (existing behaviour), and in V2 every confirmed edit is a change in the log (V2-S6).
- A confirm for a risky action (archive the current location, erase a turn that has a summary, load over unsaved changes) uses a confirm (the one inside `SavedGamesModal`, or a plain one with the same behaviour) until a story moves a confirm onto the shared `ConfirmDialog` (`role="alertdialog"`, built and in Storybook; the existing `window.confirm` calls were left alone because their tests and behaviour depend on them).

## 5. Pending changes and the review inbox

**Proposal card** (one change, V2-S8). Content: what it changes (type and name), before and after, an "AI" badge, and the turn it came from. Buttons: Accept, Decline.

| State | Look | Buttons |
|---|---|---|
| Pending | Normal card | Accept, Decline |
| Linked group | A dashed frame (info colour) titled "These go together", one plain row per change, then "Accept group" and "Decline group" | One Accept and one Decline for the group (one call, the first member's id) |
| Out of date (409) | Muted card, label "out of date" | Decline only |
| Linked group, one member out of date | The whole group is muted, label "out of date" | Decline only (for the group) |
| Declined | Collapsed to one line, label "declined" | none |
| Accepted | Removed from the inbox; appears in the Changes panel | none |
| Accepting | Buttons disabled, spinner | none |

**Inbox** (large modal): header with the count and "Accept all" (disabled when nothing is pending; skips out-of-date cards). Empty: "Nothing to review." Error loading proposals: message with Retry.

**"N pending changes" chip.** Counts pending proposals only; out-of-date and declined are not counted. Hidden at 0. Its label reads "1 pending change" for one.

**State chips** under an assistant turn: "skipped, Update world" (a button that runs the update), "updating world" (spinner, Stop), "world update failed, Retry" (a button; error colour, never blocks the input).

## 6. Change log and undo (V2-S6)

One row per entry: time, source badge (`user` or `AI`), file and target name, a one-line summary of the change, status. Newest first. Filters: source, file. The Undo button is enabled only on the newest applied entry of a target; on an older entry it shows "Undo newer first" and offers to undo the newer ones too (V2_PLAN §5). Undone rows are struck through. Entries that were made together (a group) show as one row with a "group" label and one Undo that reverts the whole group. An entry whose turn was erased shows "turn removed". Empty: "No changes yet." Error: message with Retry.

## 7. Prompt preview (V2-S5)

Read-only. Sections in the order of V2_PLAN §4 (Rules, which from V2-S16 lists its parts with their labels: Persona, Common, Genre, Point of view, House rules; then Summary, Memory, Mentions, Scene, Recent story, Player's input). Each section shows its words, whether it was cut (and why), and each included card shows why it was included. Footer: estimated tokens against `num_ctx`. Refused-send state shows a red notice at the top. Empty: "Type a message to see the prompt." Loading is not needed (pure, instant).

## 8. Forms and editors

- **Settings form** (V2-S8; V2-S15 and V2-S16 add to it; V2-S13 added an Appearance section with a Theme select, removed again by V2-S17): sections Story (model, `num_ctx`; from V2-S15 Genre (one line, 100 characters) and Player perspective; from V2-S16 a Persona select (Game master, Storyteller; the first is the default and either can be chosen at any time) above Genre, and a House rules text area (optional, 1000 characters, newlines allowed, with a character counter) in place of the Amendments text area, a note that any change slows the next reply once, and a read-only "Rules text sent to the model" box that updates as the fields change and shows each part with its label (Persona, Common, Genre, Point of view, House rules). V2-S16 removes the Amendments and the Summary instructions text areas), Context (`contextBudgetWords`, `minRecentTurns`, `mentionTurns`, `cutOrder`), World updates (`worldUpdates`, `worldModel`), Summary (`summaryModel`, `recentShare`, `summaryShare`; V2-S9). A warning line appears when `worldModel` differs from the story model. A field with an invalid value shows its message under the field and disables Save. Reply length is not in Settings: it is a labelled select beside the player's input (Very short, Short, Normal, Long, Very long; shared Select, 44px on a phone) that saves at once, with a hint under it when `long` or `very long` is chosen with a low `num_predict`.
- **Summary editor** (V2-S9): a list of chapters (turn range, text, "edited after summary" mark) and, above them, the pending draft with an editable text area, Accept and Decline. The pending banner names the turns that await a summary.
- **Character, Location, Story Byte editors** (V2-S3): one form per type with the fields and limits of V2_PLAN §3.1. Lists (aliases, skills, traits) are an input plus chips with a remove button; the limit (8 items, 40 characters) is shown as a counter. Archived items are hidden unless the filter says otherwise.
- **Player Character** (V2-S14): a checkbox "Player Character (the one you play)" on the Character form, above Pinned. Choosing it while another Character holds it asks "Mira is the Player Character. Make Tomas the Player Character instead?" and switches both in one undoable change. The Pinned checkbox is disabled on the Player Character with the text "Always in the prompt". A "Player" badge (text) shows on the list row and on every card of that Character. The prompt preview lists its Scene card with the reason "Player character".
- **Pinned and alias fields:** "Pinned" is a checkbox on Characters; when 3 are already pinned the checkbox is disabled with the text "3 of 3 pinned". Aliases show under the name in the list.
- **Locked and AI badges:** a lock icon for `locked`, an "AI" badge for `source: "ai"`, "sample" for seed items.

## 9. Keyboard and screen readers

- Every control is a real `button`, `input`, `select` or `textarea` with a visible label or an `aria-label` that names its target ("Accept change: Mira, add alias", like `Load ${save.name}` today).
- Every new large modal has `role="dialog"`, `aria-modal="true"` and a label. On open, focus moves into it; on close, it returns to the control that opened it. Tab stays inside while it is open. All large modals use one shared shell, `ModalShell`, that does this.
- **Escape** closes the top-most layer first (a confirm, then the modal), as in `SavedGamesModal`. **Enter** confirms a single-line field (name, rename), as there.
- Status that changes without a user action is announced: the Ollama banner uses `role="alert"`; the pending chip, the state chips and the summary banner use `role="status"` (polite).
- Colour is never the only signal: out-of-date, declined, failed and AI each have a text label.
- Focus is always visible. Touch targets are at least 44 px on phone width (the alias chip remove buttons too). The story is one tab stop (roving tabindex): the arrow keys, Home and End move between turns, Enter or Space edits the focused turn, and every turn also edits on a click.

## 10. Empty, loading and error states

| Screen | Empty | Loading | Error |
|---|---|---|---|
| Story view | "Describe your first action below." | Existing loading indicator with Stop | The error text appears in the story (as today); Ollama banner when unreachable |
| World panel | "No location yet" and no characters | One loading line with a spinner | "Could not load the world", Retry |
| Review inbox | "Nothing to review." | Spinner | Message and Retry |
| Changes panel | "No changes yet." | Spinner | Message and Retry |
| Prompt preview | "Type a message to see the prompt." | none | Refused-send notice |
| Plot points list | "No items. Add a Character, Location or Story Byte." | Not needed (data is in memory) | Message and Retry |
| Quests | "No quests." | Not needed (data is in memory) | Message and Retry |
| Settings | none | Spinner | Message and Retry |
| Summary editor | "No chapters yet." | Spinner (draft being written: "Writing a summary") | Message and Retry |

## 11. Storybook and screenshots

- **Stories** live next to their component as `src/components/<Name>.stories.jsx`. Static data is in `src/stories/fixtures.js` (fixed ids and times). `src/stories/StoryPage.jsx` draws the page of the story from the same `StoryLayout` and parts that `GameMaster` uses. A story name is the state: `Empty`, `Loading`, `ErrorState`, `Filled`, `Pending`, `OutOfDate`, and so on. No story calls the backend. A form that is open in a story was opened by a click or a typed value in the story's own wrapper (as a person would), not by a different code path.
- **Shared components** (props in, callbacks out, no backend hooks): `ModalShell` (every large modal), `ConfirmDialog`, `ProposalCard`, `PendingChip` and `WorldUpdateChip` (the "state chip": skipped, updating, failed), `ChangeLogRow`, `ListField` and `PinnedAliasFields`, `StoryLayout`.
- **Screenshots:** `npm run test:visual` builds Storybook, serves `storybook-static` with the pinned `http-server`, and Playwright opens every story from the build's `index.json` at desktop 1280 x 800 and phone 375 x 667 and calls `toHaveScreenshot()`. Chromium only. Animations off, reduced motion on, time zone UTC, locale en-US. Every request that is not the local server is aborted (so Google Fonts never load) and the Storybook preview (`.storybook/preview.css`) sets a fixed fallback font stack. The phone run also fails if the page scrolls sideways.
- **Baselines** are PNG files in `e2e/__screenshots__/`, one per story and viewport, with no platform suffix. The folder is about 6 MB, over the 3 MB rule, so it is **git-ignored** and made on the machine by `npm run test:visual:update` (about 15 seconds). Run `npx playwright install chromium` once first. The screenshots are the demo material: open the folder to see every state. A baseline is only valid on the machine that made it (fonts and rendering differ between operating systems).
- Colour tokens, spacing and sizes are CSS variables in `:root` of `src/App.css`. `src/utils/contrast.test.js` checks every text and background pair of the tokens against WCAG AA (4.5:1; 3:1 for the focus ring). Every control shows a 3 px focus ring on keyboard focus.

## 12. Design system (built, V2-S12)

**Status: built** on `feature/v2-s12-ui-refresh`, in review. Sections 1 to 11 describe the app as V2-S11 built it; where they name a plain element or a one-row top bar, section 12 wins. The wireframes are in [V2_WIREFRAMES.html](V2_WIREFRAMES.html); differences from them are in 12.6.

### 12.1 Goals

- **Intuitive:** the common jobs take fewer steps (accept a change from the chip, edit from the world panel, one place for Undo), and the top bar is grouped by purpose.
- **Gaming friendly:** a scene header (location and time as a title), cards with a type mark for characters, locations, quests and story bytes, an accent colour for "your move", calm surfaces with depth. Atmosphere comes from tokens and small SVG icons, not from images or web fonts.
- **Modern and consistent:** one component library, one set of tokens, no one-off styles on any page.

### 12.2 Tokens

All are CSS variables in `:root` of `src/App.css`. Names below are the built names; V2-S12 kept the V2-S11 names that already exist and adds the rest. The values in this table are V2-S12's. From V2-S17 every value is Tavern Parchment's (12.2a), plain in `:root` of `src/App.css`; there is no theme switch.

| Group | Tokens | Rule |
|---|---|---|
| Surface | `--surface-0` (page), `--surface-1` (panels), `--surface-2` (cards), `--surface-3` (popovers, modals) | Higher number sits closer to the viewer and is lighter |
| Text | `--text`, `--text-muted`, `--text-on-accent` | Every text and surface pair passes AA (4.5:1) in `contrast.test.js` |
| Accent | `--accent` (your move, primary button), `--accent-quiet` (hover, selected row), `--focus` | The focus ring is 3 px and passes 3:1 |
| State | `--state-pending`, `--state-accepted`, `--state-declined`, `--state-stale` (out of date), `--state-error`, `--state-warning` | Each state also has a text label and an icon: colour is never the only signal |
| Type | `--font-ui`, `--font-story` (serif stack, system fonts only), sizes `--fs-small` 14, `--fs-body` 18, `--fs-large` 21, `--fs-story` 24, `--fs-title` 28; `--lh` 1.4 | Body text is never under 14 px; the story text is the largest body size |
| Space | `--space-1` 4, `--space-2` 8, `--space-3` 12, `--space-4` 16, `--space-5` 24, `--space-6` 32 | Layout uses only these |
| Radius and elevation | `--radius-s` 6, `--radius-m` 12, `--radius-l` 20; `--elev-1`, `--elev-2`, `--elev-3` (shadows) | Cards use m, modals l, chips pill |
| Motion | `--dur-fast` 120 ms, `--dur` 200 ms, `--ease` | Only opacity, transform and colour move. Under `prefers-reduced-motion: reduce` all durations are 0 and no animation runs |
| Size | `--touch` 44 | Minimum target on the phone |

### 12.2a The one look: Tavern Parchment (V2-S17, built)

**Status: built** (V2-S17, owner request 2026-12-20, final). V2-S13 built four switchable themes; V2-S17 removes the switch and keeps one look, **Tavern Parchment**, the style A mockup of V2-S13 stage 1: [docs/mockups/style-a-tavern.html](mockups/style-a-tavern.html), its pictures [docs/mockups/tavern/](mockups/tavern/) (`style-a-tavern-*.png`, 1.5 MB, copied here by V2-S17 so the reference lasts) and its components sheet (`style-a-tavern-kit.png`) (the "Style sheet" block at the top of that file). The other mockups (B HUD, C Storybook, D Terminal) stay in `docs/mockups/` as design reference and are not built.

- **No themes in the app:** no `theme` setting, no Theme picker, no `data-theme` attribute, no runtime switch, no `src/themes.css`, no Storybook toolbar switch. Every token is a plain value in `:root` of `src/App.css`, taken from Tavern's `:root` block in the mockup. A grep for `data-theme`, `ThemePicker`, `themes.css` and `ThemeLimits` finds nothing in `src`, `node`, `e2e` and `.storybook`.
- **Tavern values** (from the components sheet): `--surface-0` #1a120c, `--surface-1` #251a12, `--surface-2` #31241a, `--surface-3` #40301f, `--border` #7a5a37, `--text` #f4e9cf, `--text-muted` #d1bf9a, `--text-disabled` #8f7f63, `--text-on-accent` #1a120c, `--accent` #e0a93f, `--accent-quiet` #4d3a17, `--focus` #ffe08a, `--state-pending` #8fc9ef, `--state-accepted` #a9d97d, `--state-stale` #cdb0ee, `--state-error` #ff9f8c, `--state-warning` #ffd37a, `--state-error-bg` #4a2019, `--state-warning-bg` #463818. The mockup file is the source if a value differs.
- **Type:** system serif stacks only, for the UI and the story (as in the mockup). No web fonts, no network. Small muted text is 14 px at least.
- **Shape:** small corners (3 / 6 / 10 px), double-line frames on cards and modals, small-caps buttons, three elevations, the 3 px focus ring.
- **Tokens added by V2-S13 that Tavern needs** stay (`--border-w`, `--label-case`, `--label-ls`, `--fs-story-phone`, `--paper`, `--ink`, `--paper-edge`, `--you-bg`, `--you-ink`, `--radius-btn`, `--radius-chip`, `--scene-bg`, `--scene-quest`). Tokens that only the other three looks used (`--glow*`, `--sheen`, `--page-glow`, `--scan`, `--pop`) are deleted. Skin rules in `ui.css` that sit under `[data-theme]` selectors are deleted or, for Tavern's, rewritten as plain rules; no `ui.css` rule has a one-off colour.
- **The story page:** a light parchment page with dark ink, the **drop cap** on the first letter of the first reply, and a **"You" block** (a small "You" label above the player's turn, on a tinted background), both built now. They were listed as not built in V2-S13; V2-S17 builds them, and a markup change is allowed where they need an element (listed in the ticket).
- **Iconography:** the 15 icons of the mockup (`i-prompt`, `i-changes`, `i-review`, `i-plots`, `i-quests`, `i-state`, `i-save`, `i-full`, `i-load`, `i-sum`, `i-set`, `i-loc`, `i-char`, `i-close`, `i-up`) are the icon set. Each is one inline SVG in one shared `Icon` component in `src/components/ui` (built as one inline `<svg>` per use, paths in `MockupIcons`); no icon font, no image. **Beyond the mockup:** a few icons the app needs that the mockup does not show (the busy spinner, confirm, cancel, regenerate, delete) are drawn in the same style (same stroke, same grid) and listed in the ticket, so no FontAwesome icon is left and its three packages leave `package.json`. Each screen uses the icon the mockup shows (top bar tools, card marks, Quick review, close). Icon-only buttons on the phone keep an `aria-label` and a tooltip.
- **Components sheet:** every item on it exists as a shared component or style in `src/components/ui` and has a Storybook story: the colour tokens, the type scale (title, story text, UI text, small muted text), buttons (Primary, Secondary, Quiet, Danger, Disabled, Focus ring), chips and badges (pending, out of date, skipped, AI, pinned), radius s / m / l, elevation 1 / 2 / 3, and the contrast table. A Storybook story "Foundations / Style sheet" shows the sheet from the real tokens, so a drift shows in the screenshots.
- **Screens in the mockup** (each gets a Storybook story and a baseline at 1280 x 800 and 375 x 667): story view, world panel, review inbox, pending chip quick review, change log, Settings, saved games (with the delete confirm). Screens the mockup does not draw (Plot points editors, Quests and game state, Prompt preview, Summary, Ollama banner, Reply length select) follow the same sheet and the same components; the mockup shows no separate picture for them, and that is a recorded gap, not a new design.
- **Layout as built (review r1):** the page is full width with 16 px margins and one top row of three groups, no title. The scene header is one line "place · time · day". The input is a label "Describe your action", the box, then Send, Retry, Continue and Erase with a gap (the word only, no icon; the accessible name still starts with the word). The pending chip has a dot and "Quick review" has its words; the location chip is neutral. The saved games window has the title, a boxed close and Load and Save tabs in its head and no footer. The Quick review panel has its title and a boxed close in its head, a rule between items and "Open the inbox" at the right. A window is centred, `--surface-3`, with a rule under the head, a boxed close and a footer with the buttons on the right; a delete confirm is a small window over the dimmed dialog (second dimming `--scrim`). A review row is full width: status word on a header line, the buttons on the right. Settings fields are the shared labelled field in an auto-fit grid. The accessible name of an action starts with its visible word.
- **Checks:** `contrast.test.js` runs every text pair (4.5:1), the focus ring and the field border (3:1) once, for the one look and the parchment page. `designGuard.test.js` allows a hex colour only in `:root` of `src/App.css`, forbids one-off colours and sizes in `ui.css` and components, and checks that reduced motion stops every animation and transition. Phone targets stay `--touch` (44 px).
- **Storybook:** no toolbar switch; every story shows Tavern.

### 12.3 Components

All live in `src/components/ui/`, take props and callbacks, and call no backend hook. Every one has a story for each state and a phone and desktop screenshot.

| Component | Purpose | States and variants | Keyboard and roles |
|---|---|---|---|
| `Button` | Any action | primary, secondary, quiet, danger; default, hover, focus, pressed, disabled, busy (spinner, `aria-busy`) | Real `button`; Enter and Space |
| `IconButton` | Icon-only action (top bar, close) | same as Button; needs an `aria-label` and a tooltip | Real `button` |
| `TextField`, `TextArea`, `Select`, `Checkbox` | Form input with label, hint and error line | default, focus, filled, invalid (message under the field, `aria-invalid`, `aria-describedby`), disabled | Native controls with a visible label |
| `Chip` | Short status or filter | state (pending, location and time, summary), filter (on, off), removable (with a remove button of 44 px on the phone) | `button` when it acts; `role="status"` when it announces |
| `Badge` | Small label on a row or card | AI, locked, sample, group, out of date, declined | Text, not colour alone |
| `Card` | One world item or quest | character, location, quest, story byte, generic; normal, selected, archived, pending, out of date | Whole card is one tab stop when it opens something |
| `Tabs` | Switch between a few views inside a window (built into the plot point type filter and the Changes source filter) | selected, unselected, disabled | `role="tablist"`; arrows, Home, End; Tab leaves the list |
| `Modal` | Large window and small dialog on `ModalShell` and `ConfirmDialog` | large (full screen on phone), small, confirm (`alertdialog`), busy | `role="dialog"`, `aria-modal`, label, focus in and back, Tab trapped, Escape closes the top layer |
| `Popover` | The pending chip's quick Accept and Decline | closed, open, empty | Opens on Enter or click and moves focus into the panel; Escape or Close returns focus to the trigger; Tab or a click outside closes. A bottom sheet on a phone |
| `Toast` | Short result message | info, success, error | `role="status"`; errors `role="alert"`; never the only place an error shows |
| `EmptyState`, `LoadingState`, `ErrorState` | The three non-filled states of every screen (section 10) | `ErrorState` has Retry | `role="status"`; error `role="alert"` |
| `List`, `ListRow` | Any list (plot points, quests, saved games) | default, selected, archived; with trailing actions | One tab stop per row action; arrows move between rows |
| `ReviewRow` | A proposal or a change-log entry (builds on `ProposalCard` and `ChangeLogRow`) | pending, linked group, out of date, declined, accepting; applied by user or AI, undone, undo newer first, grouped, turn removed | Names its target in the label, as in section 9 |
| `SceneHeader` | Location and time above the story | filled, no location yet, loading | Heading level 2 |
| `TopBar` | Grouped actions: Story (Prompt, Changes), World (Plot points, Quests, Game state), Game (Save, Load, Settings, Summary) | desktop row with group labels; phone bottom bar of two rows of icons (no labels, no More sheet) | `role="toolbar"`, arrow keys inside a group |

### 12.4 Rules

1. A screen uses these components and tokens only. It adds layout (grid, gap, size by token), nothing else.
2. A native `button`, `input`, `select` or `textarea` outside `src/components/ui/` fails the design guard test; so does a hex colour in `src/App.css` outside the token block.
3. A new look for a control is a change to its component, in one place, with its stories updated.
4. Colour never carries meaning alone: every state has a label (section 9).
5. Reduced motion turns movement off; the app reads the same without it.
6. Phone and desktop use the same components. Only layout changes at 700 px (section 3).

### 12.5 Screen to component map

| Screen | Built from |
|---|---|
| Story view | `SceneHeader`, story turns, `Chip`, `Button`, `TextArea`, `ReviewRow` (inline proposals) |
| World panel | `Card`, `Chip`, `Button`, `LoadingState`, `ErrorState` |
| Review inbox, pending chip | `Modal`, `ReviewRow`, `Popover`, `Chip`, `Button` |
| Changes log | `Modal`, `Tabs` (source), `ReviewRow`, `Select` (file), `EmptyState` |
| Prompt preview | `Modal`, `Card`, `Badge`, `ErrorState` |
| Settings | `Modal`, `TextField`, `TextArea`, `Select`, `Button` (sections stay fieldsets, no Tabs); V2-S15 adds the prompt builder fields (there is no Theme select: V2-S17 removed it) |
| Plot point, character, location, story byte editors | `Modal`, `Tabs` (type), `Card`, `TextField`, `TextArea`, `Checkbox`, `Chip`, `Badge` |
| Quests | `Modal`, `Card`, `Select`, `TextField` |
| Game state | `Modal`, `TextField`, `Select`, `Chip` |
| Summary draft and merge | `Modal`, `Card`, `TextArea`, `Button`, `Chip` |
| Saved games dialog | `Modal`, `List`, `TextField`, `Button`, confirm dialog |

### 12.6 As built: differences from the plan and the wireframes

- **Token names:** the plan's names are the built names (`--surface-0..3`, `--text`, `--text-muted`, `--accent`, `--accent-quiet`, `--focus`, `--state-pending/accepted/stale/error/warning`, `--fs-*`, `--space-1..6`, `--radius-s/m/l`, `--elev-1..3`, `--dur-fast`, `--dur`, `--ease`, `--touch`). `--state-declined` is `--text-muted` (a dashed border and the word "declined" carry it). Extra tokens: `--border`, `--text-disabled`, `--text-on-accent`, `--overlay`, `--font-ui`, `--font-story`, `--state-error-bg`, `--state-warning-bg`, `--white`, `--success-color`, `--error-color` (solid toasts).
- **Where the look lives:** `src/components/ui/ui.css` (components) and `src/App.css` (tokens and layout). `designGuard.test.js` fails a native control outside `ui/` and a hex outside `:root`. `contrast.test.js` covers every text, state and focus pair on every surface.
- **Top bar:** one `role="toolbar"` with three labelled groups (Story: Prompt preview, Changes, Review; World: Plot Points, Quests, Game state; Game: Quick Save, Full Save, Load, Summarize, Settings). Left and Right arrows move between buttons across groups. At 700 px the bar sits at the bottom, the labels hide and the buttons wrap onto two rows of 44 px targets. The wireframe's Story / World / Game / More buttons with a More sheet were not built.
- **Pending chip:** the chip still opens the inbox; a small "Quick review" button beside it opens the popover (Accept and Decline per pending change, "Open the inbox"). Out-of-date changes are not offered there. Undo stays only in Changes.
- **Where Tabs, List and Toast are used (review r1, S4):** `Tabs` filter the plot point types and the Changes source (the file filter stays a `Select`). `ListRow` and `List` draw the saved games list. `ToastHost` gives every `react-hot-toast` toast the `Toast` look and makes errors `role="alert"` (the library default is `status`, so the host re-renders error toasts with alert props). Not on a screen: the static `Toast` component (the host is its screen use) and `List` for plot points and quests (those are cards in a grid, not rows). Settings keeps its fieldsets, because every field must stay visible for validation errors.
- **World panel Edit (review r1, N8):** the Edit button opens the Game state editor, not the editor of one item. Editing an item from its card needs a per-item entry point in the plot point and quest editors and is not built.
- **Phone order and sizes (review r1):** on a phone the top bar is rendered after the input (not moved with CSS), so Tab order follows the screen. Fields and checkbox rows are 44 px; the chip strip is one row that scrolls inside its own box; the quick review popover is a bottom sheet with a Close button.
- **Card:** the type mark is an icon (aria-hidden); the card text or a Badge says the kind in words.
- **Icons:** the inline SVG set of the Tavern mockup (12.2a), since V2-S17; FontAwesome and its packages are gone.
- **Fonts:** system UI stack and a serif stack for the story and the scene title; the Google Fonts imports were removed.
- **Reduced motion:** `prefers-reduced-motion: reduce` sets `--dur-fast` and `--dur` to 0 and `animation: none`, `transition: none` on everything.
