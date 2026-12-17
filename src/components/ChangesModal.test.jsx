import { render, screen, fireEvent, act, within } from "@testing-library/react";
import ChangesModal from "./ChangesModal";

const at = "2026-12-17T10:00:00.000Z";
const entry = (id, file, op, target, before, after, extra = {}) => ({ id, turnId: "", groupId: "", at, source: "user", file, target, op, before, after, status: "applied", ...extra });
const mira = { id: "pp_mira0001", name: "Mira", rev: 1 };
const entries = [
  entry("c_aaaaaaaa", "plotpoints", "update", "pp_mira0001", mira, { ...mira, name: "Mira2", rev: 2 }),
  entry("c_bbbbbbbb", "plotpoints", "update", "pp_mira0001", { ...mira, name: "Mira2", rev: 2 }, { ...mira, name: "Mira3", rev: 3 }),
  entry("c_cccccccc", "gamestate", "set", "gamestate", { day: "a", revision: 1 }, { day: "b", revision: 2 }, { source: "ai", turnId: "t_gone0001" }),
  entry("c_dddddddd", "plotpoints", "create", "pp_new00001", null, { id: "pp_new00001", name: "Tavern", rev: 1 }, { groupId: "g_group001" }),
  entry("c_eeeeeeee", "gamestate", "set", "gamestate", { day: "b", revision: 2 }, { day: "c", revision: 3 }, { groupId: "g_group001", status: "undone" }),
];
let undo, refetch, closeModal;
beforeEach(() => {
  undo = jest.fn().mockResolvedValue(true);
  refetch = jest.fn();
  closeModal = jest.fn();
  jest.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());
const open = (props = {}) => render(<ChangesModal {...{ closeModal, entries, status: "ready", refetch, undo, turnIds: new Set(["t_here0001"]), ...props }} />);

test("loads the log when it opens and is a labelled dialog", () => {
  open();
  expect(refetch).toHaveBeenCalled();
  expect(screen.getByRole("dialog", { name: "Changes" })).toBeTruthy();
});

test("lists newest first, one row per group, with source, file, summary and badges", () => {
  open();
  const rows = screen.getAllByRole("listitem").filter((li) => li.className === "change-row");
  expect(rows).toHaveLength(4);
  expect(within(rows[0]).getByText("group")).toBeTruthy();
  expect(within(rows[0]).getByText("create Tavern")).toBeTruthy();
  expect(within(rows[0]).getByText("set Game state: day")).toBeTruthy();
  expect(within(rows[1]).getByText("AI")).toBeTruthy();
  expect(within(rows[3]).getByText("update Mira2: name")).toBeTruthy();
});

test("an entry whose turn was erased shows 'turn removed'; one whose turn exists does not", () => {
  open();
  expect(screen.getAllByText("turn removed")).toHaveLength(1);
  open({ turnIds: new Set(["t_gone0001"]) });
  expect(screen.getAllByText("turn removed")).toHaveLength(1); // only the first render's row
});

test("the Undo button is 'Undo newer first' on an older entry of a target, and 'Undo' on the newest", () => {
  open();
  expect(screen.getByLabelText("Undo newer first: update Mira2: name")).toHaveProperty("textContent", "Undo newer first");
  expect(screen.getByLabelText("Undo: update Mira3: name")).toHaveProperty("textContent", "Undo");
});

test("every button's accessible name starts with its visible text, and rows have no label that hides their content", () => {
  open();
  for (const button of screen.getAllByRole("button", { name: /^Undo/ })) {
    expect(button.getAttribute("aria-label").startsWith(button.textContent)).toBe(true);
  }
  for (const row of screen.getAllByRole("listitem").filter((li) => li.className === "change-row")) {
    expect(row.getAttribute("aria-label")).toBeNull();
  }
});

test("undoing an older entry names the creates the 'newer first' cascade will also hide", async () => {
  const older = entry("c_ffffffff", "gamestate", "set", "gamestate", { day: "a", revision: 1 }, { day: "b", revision: 2 });
  const newerSet = entry("c_gggggggg", "gamestate", "set", "gamestate", { day: "b", revision: 2 }, { day: "c", revision: 3 }, { groupId: "g_group002" });
  const newerCreate = entry("c_hhhhhhhh", "plotpoints", "create", "pp_inn00001", null, { id: "pp_inn00001", name: "Inn", rev: 1 }, { groupId: "g_group002" });
  open({ entries: [older, newerSet, newerCreate] });
  window.confirm.mockReturnValueOnce(false);
  await act(async () => { fireEvent.click(screen.getByLabelText(/^Undo newer first: set/)); });
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('"Inn"'));
  expect(undo).not.toHaveBeenCalled();
});

test("an undone group shows struck through with an 'undone' label and no Undo button", () => {
  open({ entries: entries.map((e) => (e.groupId ? { ...e, status: "undone" } : e)) });
  const row = screen.getAllByRole("listitem").find((li) => li.className === "change-row" && li.textContent.includes("Tavern"));
  expect(row.style.textDecoration).toBe("line-through");
  expect(within(row).getByText("undone")).toBeTruthy();
  expect(within(row).queryByRole("button")).toBeNull();
});

test("Undo on a group row undoes by its first entry (the server reverts the whole group); undoing a create asks first", async () => {
  open({ entries: entries.map((e) => (e.id === "c_eeeeeeee" ? { ...e, status: "applied" } : e)) });
  window.confirm.mockReturnValueOnce(false);
  await act(async () => { fireEvent.click(screen.getByLabelText("Undo: create Tavern (whole group)")); });
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("Tavern"));
  expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining("clears links"));
  expect(undo).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(screen.getByLabelText("Undo: create Tavern (whole group)")); });
  expect(undo).toHaveBeenCalledWith("c_dddddddd");
});

test("Undo of a plain update does not ask first", async () => {
  open();
  await act(async () => { fireEvent.click(screen.getByLabelText("Undo: update Mira3: name")); });
  expect(window.confirm).not.toHaveBeenCalled();
  expect(undo).toHaveBeenCalledWith("c_bbbbbbbb");
});

test("filters by source and by file", () => {
  open();
  fireEvent.change(screen.getByLabelText("Filter by source"), { target: { value: "ai" } });
  expect(screen.getAllByRole("listitem").filter((li) => li.className === "change-row")).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("Filter by source"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Filter by file"), { target: { value: "gamestate" } });
  expect(screen.getAllByRole("listitem").filter((li) => li.className === "change-row")).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Filter by file"), { target: { value: "quests" } });
  expect(screen.getByText("No changes yet.")).toBeTruthy();
});

test("empty, loading and error states", () => {
  const { unmount } = open({ entries: [] });
  expect(screen.getByText("No changes yet.")).toBeTruthy();
  unmount();
  const loading = open({ status: "loading" });
  expect(screen.getByText("Loading changes…")).toBeTruthy();
  expect(screen.queryByText("No changes yet.")).toBeNull();
  loading.unmount();
  open({ status: "error" });
  expect(screen.getByRole("alert").textContent).toBe("Could not load the changes");
  const calls = refetch.mock.calls.length;
  fireEvent.click(screen.getByText("Retry"));
  expect(refetch).toHaveBeenCalledTimes(calls + 1);
});

test("Escape closes the modal", () => {
  open();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(closeModal).toHaveBeenCalled();
});

describe("a moved chapter end (V2-S9)", () => {
  const chapter = { id: "c_chap0001", fromTurnId: "t_aaaaaaa1", toTurnId: "t_here0001", text: "x", rev: 2 };
  const moved = [entry("c_ffffffff", "summary", "update", "c_chap0001", { ...chapter, toTurnId: "t_gone0002", rev: 1 }, chapter)];
  test("Undo is disabled with a line when the end it would restore was erased", () => {
    open({ entries: moved });
    expect(screen.getByText("The turn this chapter ended on was erased, so this cannot be undone.")).toBeTruthy();
    expect(screen.getByLabelText(/^Undo: update/).disabled).toBe(true);
  });
  test("Undo works while the turn it would restore is still in the story", () => {
    open({ entries: moved, turnIds: new Set(["t_here0001", "t_gone0002"]) });
    expect(screen.queryByText(/was erased, so this cannot be undone/)).toBeNull();
    expect(screen.getByLabelText(/^Undo: update/).disabled).toBe(false);
  });
});
