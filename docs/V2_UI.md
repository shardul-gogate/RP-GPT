# RP-GPT: Version 2.0 UI design

Where each V2 screen sits, how it behaves, and which states it must show. **Status: draft.** V2-S3 to V2-S9 build plain, working screens in the existing modal system and only need the behaviour described here (what each screen must do, its states and its keyboard and screen-reader basics); styling, the shared components, Storybook stories and screenshots come last, in V2-S11 ([STORIES.md](STORIES.md) §3), which refines this file against the built screens and removes this draft mark. Data and rules come from [V2_PLAN.md](V2_PLAN.md); section numbers below point there. Nothing here has been built or tried in a browser yet. If a story finds a layout that does not work, change this file in the same PR.

## 1. Principles

- **The story is the main thing.** The transcript and the input stay on screen at all times. Everything else is a chip, a strip, or a panel that opens on request.
- **Reuse the two modal kinds.** No third kind. Small = short confirm or list. Large = full-screen editor. New large modals follow the recipe in AGENTS.md (enum value, branch in `GameMaster.jsx`, component).
- **The owner decides.** Nothing the AI proposes is shown as already done. Pending, accepted, declined and out-of-date look different (§5).
- **Every screen has four states:** loading, empty, error, and filled. Stories before V2-S11 make each state work, with plain markup; V2-S11 adds the Storybook story and the screenshot baseline for each state (§11).
- **Plain components.** A screen component takes data and callbacks as props and uses no hooks that call the backend. `GameMaster.jsx` wires them. This keeps V2-S11's Storybook stories possible with static data, so earlier stories keep screens presentational where it costs nothing.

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
| [chip: 3 pending changes]  [chip: Location . Evening]  [summary banner]  |
| Input  [ Describe your action . . . ]  Send  Retry  Continue  Erase      |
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

There is no responsive CSS today. The rule is one breakpoint at **700 px**. V2-S11 applies it to every screen and its phone-width screenshots prove it; until then the earlier stories keep their plain screens usable and need not apply it. Existing screens are not restyled unless a story touches them.

| Surface | At 700 px or less |
|---|---|
| Top bar | Icons only, labels hidden; Save, Load and Quick save move into an overflow menu |
| World panel | Hidden. A one-line chip above the input shows Location and Time; tapping it opens the game state editor |
| Chips (pending, location and time, summary) | One row, wrap to two; the pending chip is first |
| Large modals | Full screen, single column; list above form; a back button replaces the side-by-side layout |
| Small modal | Full width with 16 px margin |
| Proposal cards | Full width; before and after stacked, not side by side; Accept and Decline at least 44 px high |
| Input | Send stays visible; Retry, Continue and Erase move into one "More" button |

No horizontal scrolling at 375 px. Text never smaller than 14 px.

## 4. How the modals fit

- Opening a modal is the same call as today (`openSmallModal`, `openLargeModal`). Only one modal is open at a time. The Review inbox can be opened from the pending chip or the top bar.
- A large modal has a title, a body, and a close button (`IconButtonEnum.CLOSE`). The body scrolls; the title does not.
- Editing happens in place inside the modal. Nothing is saved until the owner confirms the form (existing behaviour), and in V2 every confirmed edit is a change in the log (V2-S6).
- A confirm for a risky action (archive the current location, erase a turn that has a summary, load over unsaved changes) uses a confirm (the one inside `SavedGamesModal`, or a plain one with the same behaviour) until V2-S11 builds the shared `ConfirmDialog` (`role="alertdialog"`).

## 5. Pending changes and the review inbox

**Proposal card** (one change, V2-S8). Content: what it changes (type and name), before and after, an "AI" badge, and the turn it came from. Buttons: Accept, Decline.

| State | Look | Buttons |
|---|---|---|
| Pending | Normal card | Accept, Decline |
| Linked group | Cards joined by one frame and one label "These go together" | One Accept and one Decline for the group |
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

Read-only. Sections in the order of V2_PLAN §4 (Rules, Summary, Memory, Mentions, Scene, Recent story, Player's input). Each section shows its words, whether it was cut (and why), and each included card shows why it was included. Footer: estimated tokens against `num_ctx`. Refused-send state shows a red notice at the top. Empty: "Type a message to see the prompt." Loading is not needed (pure, instant).

## 8. Forms and editors

- **Settings form** (V2-S8): sections Story (model, `replyLength`, `num_ctx`), Context (`contextBudgetWords`, `minRecentTurns`, `mentionTurns`, `cutOrder`), World updates (`worldUpdates`, `worldModel`), Summary (`summaryModel`, `recentShare`, `summaryShare`; V2-S9). A warning line appears when `worldModel` differs from the story model. A field with an invalid value shows its message under the field and disables Save.
- **Summary editor** (V2-S9): a list of chapters (turn range, text, "edited after summary" mark) and, above them, the pending draft with an editable text area, Accept and Decline. The pending banner names the turns that await a summary.
- **Character, Location, Story Byte editors** (V2-S3): one form per type with the fields and limits of V2_PLAN §3.1. Lists (aliases, skills, traits) are an input plus chips with a remove button; the limit (8 items, 40 characters) is shown as a counter. Archived items are hidden unless the filter says otherwise.
- **Pinned and alias fields:** "Pinned" is a checkbox on Characters; when 3 are already pinned the checkbox is disabled with the text "3 of 3 pinned". Aliases show under the name in the list.
- **Locked and AI badges:** a lock icon for `locked`, an "AI" badge for `source: "ai"`, "sample" for seed items.

## 9. Keyboard and screen readers

- Every control is a real `button`, `input`, `select` or `textarea` with a visible label or an `aria-label` that names its target ("Accept change: Mira, add alias", like `Load ${save.name}` today).
- Every new large modal has `role="dialog"`, `aria-modal="true"` and a label. On open, focus moves into it; on close, it returns to the control that opened it. Tab stays inside while it is open. V2-S11 puts all large modals on one shared shell that does this; until then each story does it for its own modal.
- **Escape** closes the top-most layer first (a confirm, then the modal), as in `SavedGamesModal`. **Enter** confirms a single-line field (name, rename), as there.
- Status that changes without a user action is announced: the Ollama banner uses `role="alert"`; the pending chip, the state chips and the summary banner use `role="status"` (polite).
- Colour is never the only signal: out-of-date, declined, failed and AI each have a text label.
- Focus is always visible. Touch targets are at least 44 px on phone width.

## 10. Empty, loading and error states

| Screen | Empty | Loading | Error |
|---|---|---|---|
| Story view | "Describe your first action below." | Existing loading indicator with Stop | The error text appears in the story (as today); Ollama banner when unreachable |
| World panel | "No location yet" and no characters | Skeleton lines | "Could not load the world", Retry |
| Review inbox | "Nothing to review." | Spinner | Message and Retry |
| Changes panel | "No changes yet." | Spinner | Message and Retry |
| Prompt preview | "Type a message to see the prompt." | none | Refused-send notice |
| Plot points list | "No items. Add a Character, Location or Story Byte." | Skeleton rows | Message and Retry |
| Quests | "No quests." | Skeleton rows | Message and Retry |
| Settings | none | Spinner | Message and Retry |
| Summary editor | "No chapters yet." | Spinner (draft being written: "Writing a summary") | Message and Retry |

## 11. Storybook and screenshots (V2-S11)

- **Stories** live next to their component as `src/components/<Name>.stories.jsx` (and `src/screens/` only if a screen has no component file). Static data lives in `src/stories/fixtures.js`. A story name is the state: `Empty`, `Loading`, `Error`, `Filled`, `Pending`, `OutOfDate`, and so on.
- **Screenshots:** Playwright opens every story from Storybook's `index.json` at two viewports, desktop 1280 x 800 and phone 375 x 667, and calls `toHaveScreenshot()`. Chromium only. Animations off. External requests are blocked and the Storybook preview sets a fixed fallback font stack, so baselines do not depend on the network or on Google Fonts; they are proven stable twice in a row with the network off. `test:visual` runs against the static Storybook build.
- **Baselines** are PNG files in `e2e/__screenshots__/`, committed while the folder stays under 3 MB (V2-S11 records the real size). If it grows past 3 MB, V2-S11's rule applies: the folder moves to `.gitignore`, baselines are generated by `npm run test:visual:update`, and the story that moves it says so in its ticket. The baselines are the demo material: open them to see every state.
- Only V2-S11 adds stories and baselines (it is the last story). Earlier stories add none.
