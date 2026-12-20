import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import SavedGamesModal from "./SavedGamesModal";
import { SmallModalTypEnum } from "../utils/enums";

const saves = [
  { name: "alpha", modified: "2024-02-01T00:00:00.000Z" },
  { name: "beta", modified: "2024-01-01T00:00:00.000Z" },
];

let listGames, renameGame, deleteGame, onConfirm, onCancel;
beforeEach(() => {
  listGames = jest.fn().mockResolvedValue(saves);
  renameGame = jest.fn().mockResolvedValue(true);
  deleteGame = jest.fn().mockResolvedValue(true);
  onConfirm = jest.fn();
  onCancel = jest.fn();
});

const open = (type = SmallModalTypEnum.LOAD) =>
  render(<SavedGamesModal smallModalTypeEnum={type} {...{ listGames, renameGame, deleteGame, onConfirm, onCancel }} />);

test("lists the saves in the order given", async () => {
  open();
  await screen.findByText("alpha");
  const names = screen.getAllByText(/^(alpha|beta)/).map((e) => e.textContent.trim().slice(0, 5).trim());
  expect(names).toEqual(["alpha", "beta"]);
});

test("shows an empty state, and a distinct message when listing fails", async () => {
  listGames.mockResolvedValue([]);
  const { unmount } = open();
  await screen.findByText("No saved games yet.");
  unmount();
  listGames.mockRejectedValue("boom");
  open();
  await screen.findByText("Could not load saves.");
  expect(screen.queryByText("No saved games yet.")).toBeNull();
});

test("Load calls onConfirm with the save name", async () => {
  open();
  fireEvent.click(await screen.findByLabelText("Load beta"));
  expect(onConfirm).toHaveBeenCalledWith("beta");
});

test("Save mode has no Load buttons; a new name saves directly", async () => {
  open(SmallModalTypEnum.SAVE);
  await screen.findByText("alpha");
  expect(screen.queryByLabelText("Load alpha")).toBeNull();
  fireEvent.change(screen.getByPlaceholderText("Enter the game name"), { target: { value: " fresh " } });
  fireEvent.click(screen.getByText("Save", { selector: "button" }));
  expect(onConfirm).toHaveBeenCalledWith("fresh");
});

test("Save is disabled for a blank name", async () => {
  open(SmallModalTypEnum.SAVE);
  await screen.findByText("alpha");
  expect(screen.getByText("Save", { selector: "button" }).disabled).toBe(true);
});

test("saving over an existing name asks first, and Cancel does not save", async () => {
  open(SmallModalTypEnum.SAVE);
  await screen.findByText("alpha");
  fireEvent.change(screen.getByPlaceholderText("Enter the game name"), { target: { value: "alpha" } });
  fireEvent.click(screen.getByText("Save", { selector: "button" }));
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Cancel"));
  expect(onConfirm).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Save", { selector: "button" }));
  fireEvent.click(screen.getByText("Overwrite"));
  expect(onConfirm).toHaveBeenCalledWith("alpha");
});

test("Delete needs a confirm step, then deletes and re-lists", async () => {
  open();
  fireEvent.click(await screen.findByLabelText("Delete alpha"));
  expect(deleteGame).not.toHaveBeenCalled();
  // S5: the confirm is its own small window (alertdialog) over the dialog, with the question as its title and Cancel and Delete
  const confirm = screen.getByRole("alertdialog");
  expect(within(confirm).getByRole("heading", { name: "Delete 'alpha'?" })).toBeTruthy();
  expect(within(confirm).getByText("This cannot be undone.")).toBeTruthy();
  expect(confirm.closest(".modal-overlay--confirm")).toBeTruthy();
  expect(screen.getByRole("dialog", { name: "Load Game" }).contains(confirm)).toBe(false);
  listGames.mockResolvedValue([saves[1]]);
  fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(deleteGame).toHaveBeenCalledWith("alpha"));
  await waitFor(() => expect(screen.queryByText("alpha")).toBeNull());
  expect(screen.getByText("beta")).toBeTruthy();
});

test("cancelling the delete confirm deletes nothing", async () => {
  open();
  fireEvent.click(await screen.findByLabelText("Delete alpha"));
  fireEvent.click(screen.getByText("Cancel"));
  expect(deleteGame).not.toHaveBeenCalled();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("Rename sends the new name and re-lists", async () => {
  open();
  fireEvent.click(await screen.findByLabelText("Rename alpha"));
  fireEvent.change(screen.getByLabelText("New name for alpha"), { target: { value: "gamma" } });
  listGames.mockResolvedValue([{ ...saves[0], name: "gamma" }, saves[1]]);
  fireEvent.click(screen.getByText("OK"));
  await waitFor(() => expect(renameGame).toHaveBeenCalledWith("alpha", "gamma"));
  await screen.findByText("gamma");
  expect(screen.queryByLabelText("New name for alpha")).toBeNull();
});

test("a failed rename keeps the rename field open", async () => {
  renameGame.mockResolvedValue(false);
  open();
  fireEvent.click(await screen.findByLabelText("Rename alpha"));
  fireEvent.change(screen.getByLabelText("New name for alpha"), { target: { value: "beta" } });
  fireEvent.click(screen.getByText("OK"));
  await waitFor(() => expect(renameGame).toHaveBeenCalled());
  await waitFor(() => expect(listGames).toHaveBeenCalledTimes(2));
  expect(screen.getByLabelText("New name for alpha")).toBeTruthy();
});

test("Close calls onCancel", async () => {
  open();
  await screen.findByText("alpha");
  fireEvent.click(screen.getByRole("button", { name: "Close" }));
  expect(onCancel).toHaveBeenCalled();
});

test("save field has a label and Enter submits it", async () => {
  open(SmallModalTypEnum.SAVE);
  await screen.findByText("alpha");
  const input = screen.getByLabelText("Game name");
  fireEvent.change(input, { target: { value: "fresh" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onConfirm).toHaveBeenCalledWith("fresh");
});

test("Enter in the rename field submits the rename", async () => {
  open();
  fireEvent.click(await screen.findByLabelText("Rename alpha"));
  const input = screen.getByLabelText("New name for alpha");
  fireEvent.change(input, { target: { value: "gamma" } });
  fireEvent.keyDown(input, { key: "Enter" });
  await waitFor(() => expect(renameGame).toHaveBeenCalledWith("alpha", "gamma"));
});

test("Escape closes the confirm first, then the modal", async () => {
  open();
  fireEvent.click(await screen.findByLabelText("Delete alpha"));
  await screen.findByRole("alertdialog");
  fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(onCancel).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("dialog", { name: "Load Game" }), { key: "Escape" });
  expect(onCancel).toHaveBeenCalledTimes(1);
});

test("the confirm dialog is modal, labelled and takes focus", async () => {
  open();
  fireEvent.click(await screen.findByLabelText("Delete alpha"));
  const dialog = await screen.findByRole("alertdialog");
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  expect(dialog.getAttribute("aria-label")).toBeTruthy();
  expect(document.activeElement).toBe(dialog);
});

test("the saves are one named list with a row per save, and no Load button is primary", async () => {
  open();
  const list = await screen.findByRole("list", { name: "Saved games" });
  expect(list.querySelectorAll("li")).toHaveLength(2);
  expect(screen.getByLabelText("Load alpha").className).not.toContain("ui-btn--primary");
});

test("Load and Save tabs switch the mode and the footer has no Close (S-A)", async () => {
  const onSwitch = jest.fn();
  render(<SavedGamesModal smallModalTypeEnum={SmallModalTypEnum.LOAD} {...{ listGames, renameGame, deleteGame, onConfirm, onCancel, onSwitch }} />);
  await screen.findByText("alpha");
  expect(screen.getByRole("tab", { name: "Load" }).getAttribute("aria-selected")).toBe("true");
  fireEvent.click(screen.getByRole("tab", { name: "Save" }));
  expect(onSwitch).toHaveBeenCalledWith(SmallModalTypEnum.SAVE);
  expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1);
});
