import { render, screen, fireEvent } from "@testing-library/react";
import { PendingChip } from "./WorldChips";
import TopAppBar from "./TopAppBar";
import { LargeModalTypeEnum, SmallModalTypEnum } from "../utils/enums";
import { blankPlotPoints } from "./testData";

// V2-S12 flows: Accept and Decline from the pending chip's popover, and the grouped top bar.
const { mill } = blankPlotPoints;
const proposal = (id, extra = {}) => ({ id, turnId: "t_aaaaaaaa", createdAt: "2026-12-18T00:00:00.000Z", groupId: "", baseRev: 1, status: "pending", kinds: ["update"], change: { file: "plotpoints", op: "update", target: mill.id, patch: { ambience: `new ${id}` } }, ...extra });
const ctx = { plotPoints: [mill], quests: [], proposals: [] };

function setup(proposals) {
  const handlers = { onAccept: jest.fn(), onDecline: jest.fn(), onClick: jest.fn() };
  render(<PendingChip count={proposals.length} onClick={handlers.onClick} quick={{ proposals, ctx, busy: false, onAccept: handlers.onAccept, onDecline: handlers.onDecline }} />);
  return handlers;
}

test("the quick review button opens a popover; Accept and Decline call the handlers with the proposal id", () => {
  const h = setup([proposal("p_aaaaaaaa"), proposal("p_bbbbbbbb")]);
  expect(screen.queryByRole("dialog")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Quick review" }));
  const panel = screen.getByRole("dialog", { name: "Quick review" });
  const accepts = screen.getAllByRole("button", { name: /^Accept change:/ });
  const declines = screen.getAllByRole("button", { name: /^Decline change:/ });
  expect(accepts).toHaveLength(2);
  expect(panel.contains(accepts[0])).toBe(true);
  fireEvent.click(accepts[0]);
  expect(h.onAccept).toHaveBeenCalledWith("p_aaaaaaaa");
  fireEvent.click(declines[1]);
  expect(h.onDecline).toHaveBeenCalledWith("p_bbbbbbbb");
  expect(h.onClick).not.toHaveBeenCalled();
});

test("the chip itself still opens the inbox, and 'Open the inbox' in the popover does too", () => {
  const h = setup([proposal("p_aaaaaaaa")]);
  fireEvent.click(screen.getByText("1 pending change"));
  expect(h.onClick).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Quick review" }));
  fireEvent.click(screen.getByRole("button", { name: "Open the inbox" }));
  expect(h.onClick).toHaveBeenCalledTimes(2);
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("an out-of-date change is not offered in the popover, and Escape closes it and returns focus", () => {
  setup([proposal("p_aaaaaaaa"), proposal("p_bbbbbbbb", { status: "stale" })]);
  const trigger = screen.getByRole("button", { name: "Quick review" });
  fireEvent.click(trigger);
  expect(screen.getAllByRole("button", { name: /^Accept change:/ })).toHaveLength(1);
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

test("without quick there is no popover button, and at 0 pending nothing shows", () => {
  const { container, rerender } = render(<PendingChip count={2} onClick={() => {}} />);
  expect(screen.queryByRole("button", { name: "Quick review" })).toBeNull();
  rerender(<PendingChip count={0} onClick={() => {}} quick={{ proposals: [], ctx, busy: false, onAccept() {}, onDecline() {} }} />);
  expect(container.innerHTML).toBe("");
});

test("the top bar groups its tools in Story, World and Game, and each button opens its window", () => {
  const openLargeModal = jest.fn();
  const openSmallModal = jest.fn();
  const saveHistory = jest.fn();
  render(<TopAppBar saveHistory={saveHistory} openSmallModal={openSmallModal} openLargeModal={openLargeModal} />);
  const names = (group) => [...screen.getByRole("group", { name: group }).querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
  expect(names("Story")).toEqual(["Prompt preview", "Changes", "Review"]);
  expect(names("World")).toEqual(["Plot Points", "Quests", "Game state"]);
  expect(names("Game")).toEqual(["Quick Save", "Full Save", "Load", "Summarize", "Settings"]);
  fireEvent.click(screen.getByRole("button", { name: "Changes" }));
  expect(openLargeModal).toHaveBeenCalledWith(LargeModalTypeEnum.CHANGES);
  fireEvent.click(screen.getByRole("button", { name: "Load" }));
  expect(openSmallModal).toHaveBeenCalledWith(SmallModalTypEnum.LOAD);
  fireEvent.click(screen.getByRole("button", { name: "Quick Save" }));
  expect(saveHistory).toHaveBeenCalled();
});

test("while busy, Accept and Decline in the popover are disabled and call nothing (no double click)", () => {
  const onAccept = jest.fn();
  const onDecline = jest.fn();
  render(<PendingChip count={1} onClick={() => {}} quick={{ proposals: [proposal("p_aaaaaaaa")], ctx, busy: true, onAccept, onDecline }} />);
  fireEvent.click(screen.getByRole("button", { name: "Quick review" }));
  const accept = screen.getByRole("button", { name: /^Accept change:/ });
  const decline = screen.getByRole("button", { name: /^Decline change:/ });
  expect(accept.disabled).toBe(true);
  expect(decline.disabled).toBe(true);
  fireEvent.click(accept);
  fireEvent.click(decline);
  expect(onAccept).not.toHaveBeenCalled();
  expect(onDecline).not.toHaveBeenCalled();
});

test("only the chip text is a live status; opening the popover is not announced as a change", () => {
  setup([proposal("p_aaaaaaaa")]);
  const status = screen.getByRole("status");
  expect(status.textContent).toBe("1 pending change");
  fireEvent.click(screen.getByRole("button", { name: "Quick review" }));
  expect(screen.getByRole("status").textContent).toBe("1 pending change");
  expect(status.contains(screen.getByRole("dialog"))).toBe(false);
});

test("the popover has a Close button that closes it and returns focus to the trigger; Open the inbox is a secondary button", () => {
  setup([proposal("p_aaaaaaaa")]);
  const trigger = screen.getByRole("button", { name: "Quick review" });
  fireEvent.click(trigger);
  expect(screen.getByRole("button", { name: "Open the inbox" }).className).toContain("ui-btn--secondary");
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});
