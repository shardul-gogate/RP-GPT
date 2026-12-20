import { useState } from "react";
import { render, screen, fireEvent } from "@testing-library/react";

import { Button, IconButton } from "./Button";
import { TextField, TextArea, Select, Checkbox } from "./Fields";
import { Chip, Badge } from "./Chip";
import { Card } from "./Card";
import { Tabs } from "./Tabs";
import { Popover } from "./Popover";
import { Toast } from "./Toast";
import { EmptyState, LoadingState, ErrorState } from "./States";
import { List, ListRow } from "./List";
import { ReviewRow } from "./ReviewRow";
import { SceneHeader } from "./SceneHeader";
import { TopBar } from "./TopBar";
import { Modal, Dialog, ConfirmDialog } from "./Modal";

test("Button: a real button with a variant class; busy sets aria-busy and shows a spinner; click and disabled work", () => {
  const onClick = jest.fn();
  const { rerender } = render(<Button variant="primary" onClick={onClick}>Go</Button>);
  const b = screen.getByRole("button", { name: "Go" });
  expect(b.className).toContain("ui-btn--primary");
  expect(b.getAttribute("aria-busy")).toBeNull();
  fireEvent.click(b);
  expect(onClick).toHaveBeenCalledTimes(1);
  rerender(<Button busy disabled onClick={onClick}>Go</Button>);
  expect(screen.getByRole("button").getAttribute("aria-busy")).toBe("true");
  expect(screen.getByRole("button").querySelector(".ui-spinner")).not.toBeNull();
  expect(screen.getByRole("button").disabled).toBe(true);
});

test("IconButton: the label is the accessible name and the tooltip", () => {
  render(<IconButton icon="set" label="Settings" onClick={() => {}} />);
  const b = screen.getByRole("button", { name: "Settings" });
  expect(b.getAttribute("title")).toBe("Settings");
});

test("TextField: label, hint and error are linked; an error sets aria-invalid and role alert", () => {
  const { rerender } = render(<TextField label="Name" hint="Up to 40 letters" value="" onChange={() => {}} />);
  const input = screen.getByLabelText("Name");
  expect(input.getAttribute("aria-invalid")).toBeNull();
  expect(input.getAttribute("aria-describedby")).toBeTruthy();
  rerender(<TextField label="Name" hint="Up to 40 letters" error="Name is required" value="" onChange={() => {}} />);
  const again = screen.getByLabelText("Name");
  expect(again.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("alert").textContent).toBe("Name is required");
  expect(again.getAttribute("aria-describedby")).toContain(screen.getByRole("alert").id);
});

test("TextField, TextArea, Select and Checkbox stand alone when no label is given", () => {
  render(<><TextField aria-label="a" /><TextArea aria-label="b" /><Select aria-label="c"><option>x</option></Select><Checkbox aria-label="d" /></>);
  for (const name of ["a", "b", "c", "d"]) expect(screen.getByLabelText(name)).toBeTruthy();
  expect(screen.getByLabelText("d").type).toBe("checkbox");
});

test("Checkbox with a label is one row: clicking the text toggles the box", () => {
  const onChange = jest.fn();
  render(<Checkbox label="Pinned" checked={false} onChange={onChange} />);
  fireEvent.click(screen.getByText("Pinned"));
  expect(onChange).toHaveBeenCalled();
});

test("Chip: plain text, an action button with pressed state, and a removable chip", () => {
  const onClick = jest.fn();
  const onRemove = jest.fn();
  render(<><Chip tone="pending">3 pending</Chip><Chip onClick={onClick} pressed>Filter</Chip><Chip onRemove={onRemove} removeLabel="Remove tag: a">a</Chip><Badge tone="ai">AI</Badge></>);
  expect(screen.getByText("3 pending").className).toContain("ui-chip--pending");
  const f = screen.getByRole("button", { name: "Filter" });
  expect(f.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(f);
  expect(onClick).toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Remove tag: a" }));
  expect(onRemove).toHaveBeenCalled();
  expect(screen.getByText("AI").className).toContain("ui-badge--ai");
});

test("Card: a labelled card without onOpen is a group (an aria-label on a plain div is ignored); an unlabelled one has no role", () => {
  const { rerender } = render(<Card kind="quest" label="Quest: Ledger">Find it</Card>);
  expect(screen.getByRole("group", { name: "Quest: Ledger" })).toBeTruthy();
  rerender(<Card kind="quest">Find it</Card>);
  expect(screen.queryByRole("group")).toBeNull();
});

test("Chip: the remove button has a name and an icon, no letter x", () => {
  render(<Chip onRemove={() => {}} removeLabel="Remove Mira">Mira</Chip>);
  const b = screen.getByRole("button", { name: "Remove Mira" });
  expect(b.textContent).toBe("");
  expect(b.querySelector("svg[aria-hidden='true']")).not.toBeNull();
});

test("SceneHeader: an error says so and shows no time or quest", () => {
  render(<SceneHeader state="error" location="Inn" time="Dusk" quest="Q" />);
  expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Could not load the scene");
  expect(screen.queryByText("Dusk")).toBeNull();
});

test("Card: with onOpen the whole card is one tab stop that opens on Enter and Space; its icon is hidden from readers", () => {
  const onOpen = jest.fn();
  render(<Card kind="quest" label="Quest: Ledger" onOpen={onOpen}>Find it</Card>);
  const card = screen.getByRole("button", { name: "Quest: Ledger" });
  expect(card.tabIndex).toBe(0);
  fireEvent.keyDown(card, { key: "Enter" });
  fireEvent.keyDown(card, { key: " " });
  fireEvent.click(card);
  expect(onOpen).toHaveBeenCalledTimes(3);
  expect(card.querySelector("svg").getAttribute("aria-hidden")).toBe("true");
});

function TabsHarness({ disabled = false }) {
  const [v, setV] = useState("a");
  return <Tabs label="Views" idPrefix="t" value={v} onChange={setV} tabs={[{ id: "a", label: "Alpha" }, { id: "b", label: "Beta", disabled }, { id: "c", label: "Gamma" }]} />;
}

test("Tabs: tablist role, one tab stop, arrows wrap, Home and End jump, disabled tabs are skipped", () => {
  render(<TabsHarness />);
  expect(screen.getByRole("tablist", { name: "Views" })).toBeTruthy();
  const [a, b, c] = screen.getAllByRole("tab");
  expect(a.getAttribute("aria-selected")).toBe("true");
  expect([a.tabIndex, b.tabIndex, c.tabIndex]).toEqual([0, -1, -1]);
  fireEvent.keyDown(a, { key: "ArrowRight" });
  expect(b.getAttribute("aria-selected")).toBe("true");
  expect(document.activeElement).toBe(b);
  fireEvent.keyDown(b, { key: "End" });
  expect(c.getAttribute("aria-selected")).toBe("true");
  fireEvent.keyDown(c, { key: "ArrowRight" });
  expect(a.getAttribute("aria-selected")).toBe("true");
  fireEvent.keyDown(a, { key: "ArrowLeft" });
  expect(c.getAttribute("aria-selected")).toBe("true");
  fireEvent.keyDown(c, { key: "Home" });
  expect(a.getAttribute("aria-selected")).toBe("true");
});

test("Tabs: a disabled tab is skipped by the arrows", () => {
  render(<TabsHarness disabled />);
  const [a, , c] = screen.getAllByRole("tab");
  fireEvent.keyDown(a, { key: "ArrowRight" });
  expect(c.getAttribute("aria-selected")).toBe("true");
});

test("Popover: opens on click, Escape closes and returns focus to the trigger, a click outside closes, empty text shows", () => {
  render(
    <div>
      <Popover label="Quick" trigger={(p) => <button {...p}>Open</button>}>Panel text</Popover>
      <button>Outside</button>
    </div>
  );
  const trigger = screen.getByRole("button", { name: "Open" });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(trigger);
  expect(trigger.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByRole("dialog", { name: "Quick" })).toBeTruthy();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.mouseDown(screen.getByText("Outside"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Popover: opening moves focus into the panel, Tab out of it closes it, a null relatedTarget (Safari button click) does not", () => {
  render(
    <div>
      <Popover label="Quick" trigger={(p) => <button {...p}>Open</button>}><button>Inside</button></Popover>
      <button>Outside</button>
    </div>
  );
  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  const panel = screen.getByRole("dialog");
  expect(document.activeElement).toBe(panel);
  fireEvent.blur(panel, { relatedTarget: null });
  expect(screen.queryByRole("dialog")).not.toBeNull();
  fireEvent.blur(panel, { relatedTarget: screen.getByText("Inside") });
  expect(screen.queryByRole("dialog")).not.toBeNull();
  fireEvent.blur(panel, { relatedTarget: screen.getByText("Outside") });
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Popover: an empty popover shows its empty line", () => {
  render(<Popover label="Quick" empty="Nothing here." trigger={(p) => <button {...p}>Open</button>}>x</Popover>);
  fireEvent.click(screen.getByText("Open"));
  expect(screen.getByText("Nothing here.")).toBeTruthy();
  expect(screen.queryByText("x")).toBeNull();
});

test("Toast: info and success are status, an error is an alert", () => {
  render(<><Toast kind="success">Saved</Toast><Toast kind="error">Failed</Toast></>);
  expect(screen.getByRole("status").textContent).toBe("Saved");
  expect(screen.getByRole("alert").textContent).toBe("Failed");
});

test("States: empty text, loading is polite, an error is an alert with Retry", () => {
  const onRetry = jest.fn();
  render(<><EmptyState>Nothing yet.</EmptyState><LoadingState>Loading…</LoadingState><ErrorState message="Could not load" onRetry={onRetry} /></>);
  expect(screen.getByText("Nothing yet.")).toBeTruthy();
  expect(screen.getByText("Loading…").getAttribute("aria-live")).toBe("polite");
  expect(screen.getByRole("alert").textContent).toBe("Could not load");
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(onRetry).toHaveBeenCalled();
});

test("List and ListRow: rows carry their state and their own actions", () => {
  render(<List label="Saves"><ListRow state="selected" actions={<Button>Load</Button>}>One</ListRow><ListRow>Two</ListRow></List>);
  expect(screen.getByRole("list", { name: "Saves" })).toBeTruthy();
  expect(screen.getByText("One").closest("li").className).toContain("ui-list-row--selected");
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

test("ReviewRow: a list item with its state in a data attribute, its own class kept as given, labels and actions around the body", () => {
  render(<ul><ReviewRow state="stale" className="proposal" labels={<Badge>out of date</Badge>} actions={<Button>Decline</Button>}>Body</ReviewRow></ul>);
  const li = screen.getByRole("listitem");
  expect(li.className).toBe("proposal");
  expect(li.getAttribute("data-review-row")).toBe("stale");
  expect(li.textContent).toBe("out of dateBodyDecline");
});

test("SceneHeader: one level 2 title line 'place · time · day' (S2); empty and loading say so", () => {
  const { rerender } = render(<SceneHeader location="Harbor Inn" time="Evening · Day 3" quest="Find the ledger" />);
  const h = screen.getByRole("heading", { level: 2, name: "Harbor Inn · Evening · Day 3" });
  expect(h.textContent).toBe("Harbor Inn · Evening · Day 3");
  expect(document.querySelector(".ui-scene__time")).toBeNull();
  expect(screen.getByText("Quest: Find the ledger")).toBeTruthy();
  rerender(<SceneHeader state="empty" />);
  expect(screen.getByRole("heading", { level: 2, name: "No location yet" })).toBeTruthy();
  rerender(<SceneHeader state="loading" />);
  expect(screen.getByRole("heading", { level: 2, name: "Loading the scene…" })).toBeTruthy();
});

test("TopBar: one toolbar with labelled groups; the arrow keys move between buttons across groups", () => {
  const groups = [
    { label: "Story", items: [{ id: "a", icon: "set", label: "One", onClick: () => {} }, { id: "b", icon: "set", label: "Two", onClick: () => {} }] },
    { label: "World", items: [{ id: "c", icon: "set", label: "Three", onClick: () => {} }] },
  ];
  render(<TopBar groups={groups} />);
  expect(screen.getByRole("toolbar", { name: "Tools" })).toBeTruthy();
  expect(screen.getByRole("group", { name: "Story" })).toBeTruthy();
  expect(screen.getByRole("group", { name: "World" })).toBeTruthy();
  const [one, two, three] = screen.getAllByRole("button");
  one.focus();
  fireEvent.keyDown(one, { key: "ArrowRight" });
  expect(document.activeElement).toBe(two);
  fireEvent.keyDown(two, { key: "ArrowRight" });
  expect(document.activeElement).toBe(three);
  fireEvent.keyDown(three, { key: "ArrowRight" });
  expect(document.activeElement).toBe(one);
  fireEvent.keyDown(one, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(three);
});

test("Modal, Dialog and ConfirmDialog: roles, labels and Escape", () => {
  const onClose = jest.fn();
  const onCancel = jest.fn();
  const onEscape = jest.fn();
  render(<><Modal label="Big" onClose={onClose}>x</Modal><Dialog title="Small" onEscape={onEscape}>y</Dialog><ConfirmDialog message="Sure?" onConfirm={() => {}} onCancel={onCancel} /></>);
  expect(screen.getByRole("dialog", { name: "Big" }).getAttribute("aria-modal")).toBe("true");
  expect(screen.getByRole("dialog", { name: "Small" }).getAttribute("aria-modal")).toBe("true");
  expect(screen.getByRole("alertdialog").getAttribute("aria-modal")).toBe("true");
  fireEvent.keyDown(screen.getByRole("dialog", { name: "Small" }), { key: "Escape" });
  expect(onEscape).toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
  expect(onCancel).toHaveBeenCalled();
});
