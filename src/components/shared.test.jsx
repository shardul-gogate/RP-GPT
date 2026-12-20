import { render, screen, fireEvent, act } from "@testing-library/react";
import ModalShell from "./ModalShell";
import ConfirmDialog from "./ConfirmDialog";
import PinnedAliasFields from "./PinnedAliasFields";
import Canvas from "./Canvas";
import { WorldUpdateChip } from "./WorldChips";

test("the shell is a labelled modal dialog, moves focus in, closes on Escape and the close button", () => {
  const onClose = jest.fn();
  render(<ModalShell label="Example" title="Example modal" onClose={onClose}><input aria-label="field" /></ModalShell>);
  const dialog = screen.getByRole("dialog", { name: "Example" });
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  expect(screen.getByRole("heading", { name: "Example modal" })).toBeTruthy();
  expect(dialog.contains(document.activeElement)).toBe(true);
  fireEvent.keyDown(dialog, { key: "Escape" });
  fireEvent.click(screen.getByTitle("Close"));
  expect(onClose).toHaveBeenCalledTimes(2);
});

test("the shell hands Escape to onEscape when given, and keeps Tab inside", () => {
  const onClose = jest.fn();
  const onEscape = jest.fn();
  render(<ModalShell label="Example" onClose={onClose} onEscape={onEscape}><button>Last</button></ModalShell>);
  const dialog = screen.getByRole("dialog");
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(onEscape).toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  screen.getByText("Last").focus();
  fireEvent.keyDown(dialog, { key: "Tab" });
  expect(document.activeElement).toBe(screen.getByTitle("Close"));
});

test("the confirm dialog is an alertdialog that takes focus, Escape cancels, and busy turns both buttons off", () => {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  const { rerender } = render(<ConfirmDialog message="Delete it?" confirmLabel="Delete" onConfirm={onConfirm} onCancel={onCancel} />);
  const dialog = screen.getByRole("alertdialog");
  expect(document.activeElement).toBe(dialog);
  expect(screen.getByText("Delete it?")).toBeTruthy();
  fireEvent.keyDown(dialog, { key: "Escape" });
  expect(onCancel).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Delete"));
  expect(onConfirm).toHaveBeenCalledTimes(1);
  rerender(<ConfirmDialog message="Delete it?" confirmLabel="Delete" busy onConfirm={onConfirm} onCancel={onCancel} />);
  for (const b of screen.getAllByRole("button")) expect(b.disabled).toBe(true);
});

test("aliases show a counter and a limit line at 8; Pinned is off with '3 of 3 pinned' when the limit is reached", () => {
  const eight = ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"];
  const { rerender } = render(<PinnedAliasFields aliases={eight} onAliasesChange={() => {}} showPinned pinned={false} onPinnedChange={() => {}} pinLimitReached pinnedCount={3} />);
  expect(screen.getByText("Aliases (8/8)")).toBeTruthy();
  expect(screen.getByText("Limit of 8 reached.")).toBeTruthy();
  expect(screen.getByLabelText("New Aliases").disabled).toBe(true);
  expect(screen.getByLabelText("Pinned").disabled).toBe(true);
  expect(screen.getByText("3 of 3 pinned")).toBeTruthy();
  rerender(<PinnedAliasFields aliases={[]} onAliasesChange={() => {}} showPinned onPinnedChange={() => {}} />);
  expect(screen.queryByText("Limit of 8 reached.")).toBeNull();
  expect(screen.getByLabelText("Pinned").disabled).toBe(false);
});

beforeAll(() => { window.HTMLElement.prototype.scrollIntoView = jest.fn(); }); // jsdom lacks it; Canvas calls it

test("the story view says what to do first when empty, and a turn can be opened for editing with the keyboard", () => {
  const { rerender } = render(<Canvas turns={[]} onEditTurn={() => {}} />);
  expect(screen.getByText("Describe your first action below.")).toBeTruthy();
  rerender(<Canvas turns={[{ id: "t_00000001", role: "user", text: "Hello there", createdAt: "", updatedAt: "" }]} onEditTurn={() => {}} />);
  expect(screen.queryByText("Describe your first action below.")).toBeNull();
  const turn = screen.getByText("Hello there");
  expect(turn.getAttribute("tabindex")).toBe("0");
  fireEvent.keyDown(turn, { key: "Enter" });
  expect(screen.getByDisplayValue("Hello there")).toBeTruthy();
});

test("only the first reply of the story gets the drop cap class, and your own turn is not it (V2-S17)", () => {
  const turns = [
    { id: "t_1", role: "user", text: "I knock." },
    { id: "t_2", role: "assistant", text: "The door opens." },
    { id: "t_3", role: "assistant", text: "A second reply." },
  ];
  render(<Canvas turns={turns} onEditTurn={() => {}} />);
  expect(screen.getByText("The door opens.").classList.contains("canvas-message--first-reply")).toBe(true);
  expect(screen.getByText("A second reply.").classList.contains("canvas-message--first-reply")).toBe(false);
  expect(screen.getByText("I knock.").classList.contains("canvas-message--first-reply")).toBe(false);
  expect(screen.getByText("I knock.").dataset.role).toBe("user"); // the label "You" is CSS content on this role
});

test("a story with no reply yet has no drop cap", () => {
  render(<Canvas turns={[{ id: "t_1", role: "user", text: "Hello" }]} onEditTurn={() => {}} />);
  expect(document.querySelector(".canvas-message--first-reply")).toBeNull();
});

const sixTurns = () => Array.from({ length: 6 }, (_, i) => ({ id: `t_${i}`, role: "user", text: `turn ${i}` }));

test("the story is ONE tab stop (roving tabindex): the last turn holds it, every turn is a button", () => {
  render(<Canvas turns={sixTurns()} onEditTurn={() => {}} />);
  const buttons = screen.getAllByRole("button");
  expect(buttons.map((b) => b.textContent.trim())).toEqual(["turn 0", "turn 1", "turn 2", "turn 3", "turn 4", "turn 5"]);
  expect(buttons.filter((b) => b.getAttribute("tabindex") === "0").map((b) => b.textContent.trim())).toEqual(["turn 5"]);
});

test("the arrow keys, Home and End move the tab stop and the focus between turns", () => {
  render(<Canvas turns={sixTurns()} onEditTurn={() => {}} />);
  const turn = (n) => screen.getByText(`turn ${n}`);
  act(() => turn(5).focus());
  fireEvent.keyDown(turn(5), { key: "ArrowUp" });
  expect(document.activeElement).toBe(turn(4));
  expect(turn(4).getAttribute("tabindex")).toBe("0");
  expect(turn(5).getAttribute("tabindex")).toBe("-1");
  fireEvent.keyDown(turn(4), { key: "Home" });
  expect(document.activeElement).toBe(turn(0));
  fireEvent.keyDown(turn(0), { key: "ArrowDown" });
  expect(document.activeElement).toBe(turn(1));
  fireEvent.keyDown(turn(1), { key: "End" });
  expect(document.activeElement).toBe(turn(5));
  fireEvent.keyDown(turn(5), { key: "ArrowDown" }); // past the end: stays
  expect(document.activeElement).toBe(turn(5));
});

test("focusing a turn (a click or Shift+Tab) moves the tab stop to it", () => {
  render(<Canvas turns={sixTurns()} onEditTurn={() => {}} />);
  act(() => screen.getByText("turn 2").focus());
  expect(screen.getByText("turn 2").getAttribute("tabindex")).toBe("0");
  expect(screen.getByText("turn 5").getAttribute("tabindex")).toBe("-1");
});

test("Enter and Space edit any turn, including an old one", () => {
  const { unmount } = render(<Canvas turns={sixTurns()} onEditTurn={() => {}} />);
  fireEvent.keyDown(screen.getByText("turn 5"), { key: "Enter" });
  expect(screen.getByDisplayValue("turn 5")).toBeTruthy();
  unmount();
  render(<Canvas turns={sixTurns()} onEditTurn={() => {}} />);
  fireEvent.keyDown(screen.getByText("turn 1"), { key: " " });
  expect(screen.getByDisplayValue("turn 1")).toBeTruthy();
});

test("an older turn opens its editor on a click", () => {
  const turns = Array.from({ length: 6 }, (_, i) => ({ id: `t_${i}`, role: "user", text: `turn ${i}` }));
  render(<Canvas turns={turns} onEditTurn={() => {}} />);
  fireEvent.click(screen.getByText("turn 0"));
  expect(screen.getByDisplayValue("turn 0")).toBeTruthy();
});

test("a failed world update chip carries the error class and a Retry; a running one does not", () => {
  const run = { turnId: "t_1", status: "failed", message: "model down" };
  const { rerender } = render(<WorldUpdateChip mode="manual" run={run} turnId="t_1" onRun={() => {}} onStop={() => {}} />);
  const chip = screen.getByRole("status");
  expect(chip.className).toContain("state-error");
  expect(chip.textContent).toContain("world update failed (model down)");
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  rerender(<WorldUpdateChip mode="manual" run={{ ...run, status: "running" }} turnId="t_1" onRun={() => {}} onStop={() => {}} />);
  expect(screen.getByRole("status").className).not.toContain("state-error");
});
