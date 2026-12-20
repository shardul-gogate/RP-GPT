import fs from "fs";
import path from "path";
import { render, screen } from "@testing-library/react";
import UserInput from "./UserInput";
import { PendingChip } from "./WorldChips";
import { LocationChip } from "./WorldPanel";
import { TopBar } from "./ui/TopBar";
import { Dialog } from "./ui/Modal";
import { Popover } from "./ui/Popover";
import ProposalCard from "./ProposalCard";
import { groupProposals } from "../utils/proposals";
import { proposalCtx, pTime, pEnter } from "../stories/fixtures";

// V2-S17 review r1: the parts of the Tavern mockup that a test can pin (names, order, classes, and the rules that make the layout).
const src = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(src, ...p), "utf8");
const rule = (css, selector) => {
  const at = css.indexOf(`${selector} {`);
  expect(at).toBeGreaterThanOrEqual(0);
  return css.slice(at, css.indexOf("}", at));
};

function input() {
  return render(<UserInput value="" onChange={() => {}} onSend={() => {}} eraseLastMessage={() => {}} retry={() => {}} continueChat={() => {}} />);
}

// S8 (WCAG 2.5.3 Label in Name): each accessible name starts with the visible word. B09: the names are pinned exactly.
test("the four input actions: exact accessible names that contain the visible word, in the order Send, Retry, Continue, Erase", () => {
  input();
  const buttons = screen.getAllByRole("button");
  expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["Send: send prompt", "Retry: regenerate last message", "Continue: continue generation", "Erase: delete last message"]);
  // S-C: the visible text is the word only, no icon (mockup)
  expect(buttons.map((b) => b.textContent)).toEqual(["Send", "Retry", "Continue", "Erase"]);
  for (const b of buttons) {
    expect(b.querySelector("svg")).toBeNull();
    expect(b.getAttribute("aria-label").startsWith(b.textContent)).toBe(true);
  }
  expect(screen.getByRole("button", { name: "Send: send prompt" })).toBeTruthy();
});

// B10: the variants are the mockup's: Send primary, Retry and Continue secondary, Erase danger.
test("the four input actions have the mockup's variants (Erase is danger)", () => {
  input();
  const cls = (name) => screen.getByRole("button", { name }).className;
  expect(cls("Send: send prompt")).toContain("ui-btn--primary");
  expect(cls("Retry: regenerate last message")).toContain("ui-btn--secondary");
  expect(cls("Continue: continue generation")).toContain("ui-btn--secondary");
  expect(cls("Erase: delete last message")).toContain("ui-btn--danger");
});

// S3: a visible label above the box, no placeholder, the buttons below the box (and not inside a frame round the box).
test("the label is above the box and the action buttons are below it", () => {
  const { container } = input();
  const box = screen.getByLabelText("Describe your action");
  expect(box.getAttribute("placeholder")).toBeNull();
  const label = container.querySelector("label");
  expect(label.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const icons = container.querySelector(".user-input-icons");
  expect(box.compareDocumentPosition(icons) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(box.closest(".user-input-area")).toBe(icons.closest(".user-input-area"));
  const css = read("components", "ui", "ui.css");
  expect(css).not.toMatch(/\.user-input-area\s*[,{]/); // the frame is the box's own, not the area's
});

// S4: the dot, the words and the neutral location chip.
test("the pending chip has a dot, Quick review shows its words, the location chip is neutral", () => {
  const quick = { proposals: [], ctx: {}, busy: false, onAccept: () => {}, onDecline: () => {} };
  const { container } = render(<PendingChip count={3} onClick={() => {}} quick={quick} />);
  expect(container.querySelector(".ui-chip--pending .ui-chip__dot")).toBeTruthy();
  const q = screen.getByRole("button", { name: "Quick review" });
  expect(q.textContent).toBe("Quick review");
  const loc = render(<LocationChip gameState={{ currentLocationId: "", timeOfDay: "Evening" }} plotPoints={[]} onClick={() => {}} />).container.querySelector(".ui-chip");
  expect(loc.className).not.toMatch(/ui-chip--(pending|warning|error|stale)/);
  const css = read("components", "ui", "ui.css");
  expect(rule(css, ".ui-chip--action")).not.toMatch(/state-pending/);
});

// S1: the page is full width with 16px margins, one row of tools and no title in the bar.
test("the top bar has no title and the page has no side padding cap", () => {
  render(<TopBar groups={[{ label: "Story", items: [{ id: "a", icon: "set", label: "One", onClick: () => {} }] }]} />);
  expect(document.querySelector(".ui-topbar__title")).toBeNull();
  const css = read("App.css");
  expect(rule(css, ".game-master")).toMatch(/padding:\s*var\(--space-3\) var\(--space-4\)/);
  expect(css).not.toMatch(/180px/);
  expect(rule(css, ".game-master")).not.toMatch(/max-width/); // B16: no width cap, no centred column
});

// S6 and N7: the window chrome and the two dimmings.
test("the window is surface-3 with a rule under the head and over the foot; the confirm dims with --scrim", () => {
  const css = read("components", "ui", "ui.css");
  expect(rule(css, ".small-modal, .confirm-dialog, .large-modal")).toMatch(/background-color:\s*var\(--surface-3\)/);
  expect(rule(css, ".close-large-modal")).toMatch(/border-bottom:\s*var\(--border-w\) solid var\(--border\)/);
  expect(rule(css, ".ui-modal__foot")).toMatch(/border-top:\s*var\(--border-w\) solid var\(--border\)/);
  expect(rule(css, ".ui-modal__foot")).toMatch(/justify-content:\s*flex-end/);
  expect(rule(css, ".modal-overlay--confirm")).toMatch(/var\(--scrim\)/);
  expect(css).toMatch(/\.ui-review-row__actions \{ flex: none; justify-content: flex-end; \}/); // buttons on the right of the row
});

// S9: on a phone a tab is 44px high and a checkbox's row is the target.
test("on a phone tabs are 44px and a checkbox row is 44px", () => {
  const css = read("components", "ui", "ui.css");
  const phone = css.slice(css.indexOf("/* ---- phone: the touch targets"));
  expect(rule(phone, ".ui-tab")).toMatch(/min-height:\s*var\(--touch\)/);
  expect(rule(phone, "label:has(> .ui-check)")).toMatch(/min-height:\s*var\(--touch\)/);
});

// N2 and N5: the world card has its icon to the left of the line; the four buttons have a gap.
test("a world card is a row (icon left of the line) and the input buttons have a gap", () => {
  const css = read("App.css");
  expect(rule(css, ".world-card:not(.ui-card--generic)")).toMatch(/flex-direction:\s*row/);
  expect(rule(css, ".canvas-input-icons, .user-input-icons")).toMatch(/gap:\s*var\(--space-2\)/);
});

// B17 (S7): House rules and the other wide fields take the whole row of the settings grid.
test("the settings grid has a wide field rule that spans the row", () => {
  expect(rule(read("App.css"), ".settings-grid__wide")).toMatch(/grid-column:\s*1\s*\/\s*-1/);
});

// S-A: the saved games window has the mockup head: the title, a boxed Close, Load and Save tabs under it, no Close in the foot.
test("a dialog head has a boxed Close; its name can differ from the visible title", () => {
  const onClose = jest.fn();
  render(<Dialog title="Saved games" label="Load Game" onClose={onClose} tabs={<div>tabs</div>}>x</Dialog>);
  const dialog = screen.getByRole("dialog", { name: "Load Game" });
  expect(dialog.querySelector(".close-large-modal h2").textContent).toBe("Saved games");
  const close = dialog.querySelector(".close-large-modal button");
  expect(close.getAttribute("aria-label")).toBe("Close");
  expect(close.querySelector("svg")).toBeTruthy();
  close.click();
  expect(onClose).toHaveBeenCalled();
  expect(dialog.querySelector(".ui-modal__foot")).toBeNull();
});

// S-B: a linked group is a dashed frame in the info colour around separate rows, with Accept group and Decline group.
test("a linked group is a frame around one row per change, with Accept group and Decline group", () => {
  const group = groupProposals([{ ...pTime, groupId: "g_aaaaaaaa" }, { ...pEnter, groupId: "g_aaaaaaaa" }])[0];
  const onAccept = jest.fn();
  const { container } = render(<ul><ProposalCard group={group} ctx={proposalCtx} busy={false} onAccept={onAccept} onDecline={() => {}} /></ul>);
  const frame = container.querySelector('[data-review-row="group"]');
  expect(frame.textContent).toContain("These go together");
  expect(frame.querySelectorAll('.proposal-group-rows > [data-review-row="pending"]')).toHaveLength(2);
  expect(frame.querySelectorAll(".proposal-group-rows button")).toHaveLength(0);
  screen.getByRole("button", { name: /^Accept group/ }).click();
  expect(onAccept).toHaveBeenCalledWith(group.members[0].id);
  expect(screen.getByRole("button", { name: /^Decline group/ }).textContent).toBe("Decline group");
  expect(rule(read("components", "ui", "ui.css"), '[data-review-row="group"]')).toMatch(/1px dashed var\(--state-pending\)/);
});

// S-D: the Quick review sheet has a title and a boxed Close in its head, and a rule between items.
test("the popover panel has a head with the label as title and a boxed Close", () => {
  render(<Popover label="Quick review" defaultOpen trigger={(p) => <button {...p}>Open</button>}>body</Popover>);
  const panel = screen.getByRole("dialog", { name: "Quick review" });
  expect(panel.querySelector(".ui-popover__head h2").textContent).toBe("Quick review");
  expect(panel.querySelector(".ui-popover__head button").getAttribute("aria-label")).toBe("Close");
  const quick = render(<PendingChip count={1} onClick={() => {}} quick={{ proposals: [pTime], ctx: proposalCtx, busy: false, onAccept() {}, onDecline() {}, defaultOpen: true }} />);
  expect(quick.container.querySelector(".quick-review-foot button").textContent).toBe("Open the inbox"); // the inbox link sits alone in the foot
  expect(rule(read("App.css"), ".quick-review-foot")).toMatch(/justify-content:\s*flex-end/); // Open the inbox at the right
  expect(rule(read("App.css"), ".quick-review-row")).toMatch(/justify-content:\s*space-between/);
  expect(read("components", "ui", "ui.css")).toMatch(/\.quick-review-row \{ border-top: 1px solid var\(--border\)/);
});

// N-3: a checkbox is a dark field box, not the native white one.
test("a checkbox takes the field look", () => {
  expect(read("components", "ui", "ui.css")).toMatch(/\.ui-check \{ appearance: none;[^}]*background-color: var\(--surface-2\)/);
});

// N-B and N-C: the rules that keep Erase on a 320px screen and the alias editor from scrolling sideways.
test("phone: input buttons shrink (min-width 0, padding-inline); the list-field fieldset has min-width 0", () => {
  const css = read("App.css");
  const at = css.indexOf(".user-input-icons > .ui-btn {");
  expect(at).toBeGreaterThanOrEqual(0);
  const btn = css.slice(at, css.indexOf("}", at));
  expect(btn).toMatch(/min-width:\s*0/);
  expect(btn).toMatch(/padding-inline:\s*var\(--space-1\)/);
  expect(rule(css, "fieldset.plot-point-list-field")).toMatch(/min-width:\s*0/);
});
