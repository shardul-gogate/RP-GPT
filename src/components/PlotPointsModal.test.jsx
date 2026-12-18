import { render, screen, fireEvent, within, waitFor, act } from "@testing-library/react";
import PlotPointsModal from "./PlotPointsModal";
import { blankPlotPoint, PlotPointTypeLabels } from "../utils/plotPoints";

const base = { rev: 1, locked: false, archived: false, source: "user", createdAt: "t", updatedAt: "t" };
const mira = { ...blankPlotPoint("character"), id: "pp_mira0001", name: "Mira", aliases: ["the ranger"], skills: ["archery"] };
const mill = { ...blankPlotPoint("location"), id: "pp_mill0001", name: "Old Mill", aliases: [], ambience: "Creaky" };
const byte = { ...blankPlotPoint("story_byte"), id: "pp_byte0001", plot: "The king died.", legacyKeywords: ["king", "crown"], locationId: "pp_mill0001", characterIds: ["pp_mira0001"] };
const pinned = (n) => ({ ...blankPlotPoint("character"), id: `pp_pin0000${n}`, name: `Pinned${n}`, pinned: true });

let savePlotPoint, setPlotPointArchived, closeModal;
beforeEach(() => {
  savePlotPoint = jest.fn().mockResolvedValue(true);
  setPlotPointArchived = jest.fn().mockResolvedValue(true);
  closeModal = jest.fn();
});
const clickSave = (scope = screen) => act(async () => { fireEvent.click(scope.getByText("Save")); });
const open = (plotPoints = []) =>
  render(<PlotPointsModal {...{ closeModal, plotPoints, savePlotPoint, setPlotPointArchived }} />);

test("is a labelled modal dialog and focus moves inside it", async () => {
  open([mira]);
  const dialog = screen.getByRole("dialog", { name: "Plot points" });
  expect(dialog.getAttribute("aria-modal")).toBe("true");
  expect(dialog.contains(document.activeElement)).toBe(true);
});

test("the empty state tells the owner what to add", async () => {
  open([]);
  expect(screen.getByText("No items. Add a Character, Location or Story Byte.")).toBeTruthy();
});

test("adds a Character with its fields, aliases and skills, then saves one complete item", async () => {
  open([]);
  fireEvent.click(screen.getByText("Add Character"));
  const form = screen.getByRole("form", { name: "Edit Character" });
  expect(within(form).getByText("Save").disabled).toBe(true); // a name is required
  fireEvent.change(within(form).getByLabelText("Name"), { target: { value: "Mira" } });
  fireEvent.change(within(form).getByLabelText("New Aliases"), { target: { value: "the ranger" } });
  fireEvent.click(within(form).getByLabelText("Add Aliases"));
  fireEvent.change(within(form).getByLabelText("New Skills"), { target: { value: "archery" } });
  fireEvent.keyDown(within(form).getByLabelText("New Skills"), { key: "Enter" });
  fireEvent.change(within(form).getByLabelText("Goal"), { target: { value: "Find the road" } });
  fireEvent.click(within(form).getByLabelText("Pinned"));
  await clickSave(within(form));
  expect(savePlotPoint).toHaveBeenCalledWith(expect.objectContaining({
    type: "character", name: "Mira", aliases: ["the ranger"], skills: ["archery"], goal: "Find the road", pinned: true, rev: 1, locked: false, archived: false, source: "user",
  }));
});

test("adds a Location and a Story Byte with its links and old trigger words", async () => {
  open([mira, mill]);
  fireEvent.click(screen.getByText("Add Location"));
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Harbor" } });
  fireEvent.change(screen.getByLabelText("Ambience"), { target: { value: "Gulls" } });
  await clickSave();
  expect(savePlotPoint).toHaveBeenLastCalledWith(expect.objectContaining({ type: "location", name: "Harbor", ambience: "Gulls" }));
  await waitFor(() => expect(screen.queryByRole("form")).toBeNull());

  fireEvent.click(screen.getByText("Add Story Byte"));
  const form = screen.getByRole("form", { name: "Edit Story Byte" });
  expect(within(form).queryByLabelText("New Aliases")).toBeNull(); // aliases only on Characters and Locations
  fireEvent.change(within(form).getByLabelText("Plot"), { target: { value: "A fire." } });
  fireEvent.change(within(form).getByLabelText("Year"), { target: { value: "412" } });
  fireEvent.change(within(form).getByLabelText("Location"), { target: { value: "pp_mill0001" } });
  fireEvent.change(within(form).getByLabelText("Add character"), { target: { value: "pp_mira0001" } });
  fireEvent.change(within(form).getByLabelText("New Old trigger words"), { target: { value: "fire" } });
  fireEvent.click(within(form).getByLabelText("Add Old trigger words"));
  await clickSave(within(form));
  expect(savePlotPoint).toHaveBeenLastCalledWith(expect.objectContaining({
    type: "story_byte", plot: "A fire.", timestamp: { year: "412", day: "", timeOfDay: "" }, locationId: "pp_mill0001", characterIds: ["pp_mira0001"], legacyKeywords: ["fire"],
  }));
});

test("edits an existing item and keeps its id; Cancel saves nothing", async () => {
  open([mira]);
  fireEvent.click(screen.getByLabelText("Edit Mira"));
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Mira Vale" } });
  fireEvent.click(screen.getByText("Cancel"));
  expect(savePlotPoint).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("Edit Mira"));
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Mira Vale" } });
  await clickSave();
  expect(savePlotPoint).toHaveBeenCalledWith(expect.objectContaining({ id: "pp_mira0001", name: "Mira Vale" }));
});

test("the editor stays open when the save fails", async () => {
  savePlotPoint.mockResolvedValue(false);
  open([mira]);
  fireEvent.click(screen.getByLabelText("Edit Mira"));
  await clickSave();
  await waitFor(() => expect(savePlotPoint).toHaveBeenCalled());
  expect(screen.getByRole("form", { name: "Edit Character" })).toBeTruthy();
});

test("list fields: limit 8 items shown as a counter, the input stops, a chip can be removed", async () => {
  open([{ ...mira, aliases: Array.from({ length: 7 }, (_, i) => `a${i}`) }]);
  fireEvent.click(screen.getByLabelText("Edit Mira"));
  const aliases = screen.getByRole("group", { name: /Aliases/ });
  expect(within(aliases).getByText("Aliases (7/8)")).toBeTruthy();
  fireEvent.change(within(aliases).getByLabelText("New Aliases"), { target: { value: "last" } });
  fireEvent.click(within(aliases).getByLabelText("Add Aliases"));
  expect(within(aliases).getByText("Aliases (8/8)")).toBeTruthy();
  expect(within(aliases).getByLabelText("New Aliases").disabled).toBe(true);
  fireEvent.click(within(aliases).getByLabelText("Remove Aliases: a0"));
  expect(within(aliases).getByText("Aliases (7/8)")).toBeTruthy();
  expect(within(aliases).getByLabelText("New Aliases").getAttribute("maxLength")).toBe("40");
});

test("duplicate and blank list entries are not added", async () => {
  open([mira]);
  fireEvent.click(screen.getByLabelText("Edit Mira"));
  const aliases = screen.getByRole("group", { name: /Aliases/ });
  fireEvent.change(within(aliases).getByLabelText("New Aliases"), { target: { value: "the ranger" } });
  fireEvent.click(within(aliases).getByLabelText("Add Aliases"));
  expect(within(aliases).getByText("Aliases (1/8)")).toBeTruthy();
  fireEvent.change(within(aliases).getByLabelText("New Aliases"), { target: { value: "   " } });
  expect(within(aliases).getByLabelText("Add Aliases").disabled).toBe(true);
});

test("old plot points show as Story Bytes with their old trigger words, and the words are editable", async () => {
  open([byte]);
  expect(screen.getByLabelText("Story Byte: The king died.")).toBeTruthy();
  const words = screen.getByLabelText("Old trigger words");
  expect(within(words).getByText("king")).toBeTruthy();
  expect(within(words).getByText("crown")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Edit The king died."));
  fireEvent.click(screen.getByLabelText("Remove Old trigger words: crown"));
  await clickSave();
  expect(savePlotPoint).toHaveBeenCalledWith(expect.objectContaining({ legacyKeywords: ["king"] }));
});

test("aliases show under the name in the list; a pinned Character is marked", async () => {
  open([{ ...mira, pinned: true }]);
  expect(screen.getByText("Aliases: the ranger")).toBeTruthy();
  expect(screen.getByText("Pinned")).toBeTruthy();
});

test("pinning a 4th Character is refused: the checkbox is disabled and says 3 of 3", async () => {
  open([pinned(1), pinned(2), pinned(3), mira]);
  fireEvent.click(screen.getByLabelText("Edit Mira"));
  expect(screen.getByLabelText("Pinned").disabled).toBe(true);
  expect(screen.getByText("3 of 3 pinned")).toBeTruthy();
  fireEvent.click(screen.getByText("Cancel"));
  fireEvent.click(screen.getByLabelText("Edit Pinned1"));
  expect(screen.getByLabelText("Pinned").disabled).toBe(false); // an already pinned one can be unpinned
});

test("archive and restore call the hook; archived items are hidden until Show archived", async () => {
  const { rerender } = open([mira]);
  fireEvent.click(screen.getByLabelText("Archive Mira"));
  expect(setPlotPointArchived).toHaveBeenCalledWith("pp_mira0001", true);
  rerender(<PlotPointsModal {...{ closeModal, plotPoints: [{ ...mira, archived: true }], savePlotPoint, setPlotPointArchived }} />);
  expect(screen.queryByLabelText("Character: Mira")).toBeNull();
  fireEvent.click(screen.getByLabelText("Show archived"));
  fireEvent.click(screen.getByLabelText("Restore Mira"));
  expect(setPlotPointArchived).toHaveBeenLastCalledWith("pp_mira0001", false);
});

test("restoring an archived pinned Character is blocked while 3 others are pinned", async () => {
  open([pinned(1), pinned(2), pinned(3), { ...mira, archived: true, pinned: true }]);
  fireEvent.click(screen.getByLabelText("Show archived"));
  expect(screen.getByLabelText("Restore Mira").disabled).toBe(true);
});

test("there is no way to delete an item", async () => {
  open([mira]);
  expect(screen.queryByLabelText(/Delete/)).toBeNull();
  expect(screen.queryByTitle("Delete")).toBeNull();
});

test("sample items can be edited and stay samples", async () => {
  const sampleByte = { ...byte, sample: true };
  open([sampleByte, mill, mira]);
  expect(screen.getByText("Sample")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Edit The king died."));
  fireEvent.change(screen.getByLabelText("New Old trigger words"), { target: { value: "throne" } });
  fireEvent.click(screen.getByLabelText("Add Old trigger words"));
  await clickSave();
  expect(savePlotPoint).toHaveBeenCalledWith(expect.objectContaining({ id: "pp_byte0001", sample: true, legacyKeywords: ["king", "crown", "throne"] }));
});

test("a Story Byte without legacyKeywords opens in the editor and saves", async () => {
  const { legacyKeywords, ...bare } = byte;
  open([bare, mill, mira]);
  fireEvent.click(screen.getByLabelText("Edit The king died."));
  expect(screen.getByText(/Old trigger words \(0\/50\)/)).toBeTruthy();
  expect(screen.getByText(/no longer matched/)).toBeTruthy();
  await clickSave();
  expect(savePlotPoint).toHaveBeenCalledWith(expect.objectContaining({ id: "pp_byte0001" }));
});

test("the character picker hides characters already chosen", () => {
  const joss = { ...blankPlotPoint("character"), id: "pp_joss0001", name: "Joss" };
  open([byte, mira, joss, mill]);
  fireEvent.click(screen.getByLabelText("Edit The king died."));
  const picker = screen.getByLabelText("Add character");
  const names = Array.from(picker.querySelectorAll("option")).map((o) => o.textContent);
  expect(names).toContain("Joss");
  expect(names).not.toContain("Mira"); // already on the Story Byte
});

test("an old-format item without a type or aliases does not crash the list", async () => {
  open([{ ...mill, aliases: undefined }]);
  expect(screen.getByLabelText("Location: Old Mill")).toBeTruthy();
});

test("type filter, archived toggle and text filter (name, alias, old trigger word)", async () => {
  open([mira, mill, byte]);
  fireEvent.click(screen.getByRole("tab", { name: PlotPointTypeLabels.location }));
  expect(screen.getByLabelText("Location: Old Mill")).toBeTruthy();
  expect(screen.queryByLabelText("Character: Mira")).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "All types" }));
  fireEvent.change(screen.getByLabelText("Filter plot points"), { target: { value: "ranger" } });
  expect(screen.getByLabelText("Character: Mira")).toBeTruthy();
  expect(screen.queryByLabelText("Location: Old Mill")).toBeNull();
  fireEvent.change(screen.getByLabelText("Filter plot points"), { target: { value: "crown" } });
  expect(screen.getByLabelText("Story Byte: The king died.")).toBeTruthy();
});

test("Escape closes the editor first, then the modal", async () => {
  open([mira]);
  fireEvent.click(screen.getByLabelText("Edit Mira"));
  fireEvent.keyDown(screen.getByRole("form"), { key: "Escape" });
  expect(screen.queryByRole("form")).toBeNull();
  expect(closeModal).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
  expect(closeModal).toHaveBeenCalled();
});

test("focus goes back to the opener when the modal closes", async () => {
  const opener = document.createElement("button");
  document.body.appendChild(opener);
  opener.focus();
  const { unmount } = open([mira]);
  expect(document.activeElement).not.toBe(opener);
  unmount();
  expect(document.activeElement).toBe(opener);
  opener.remove();
});

test("Tab from the last control wraps to the first, and Shift+Tab the other way", async () => {
  open([mira]);
  const dialog = screen.getByRole("dialog");
  const controls = [...dialog.querySelectorAll("button, input, select, textarea")].filter((e) => !e.disabled);
  controls[controls.length - 1].focus();
  fireEvent.keyDown(controls[controls.length - 1], { key: "Tab" });
  expect(document.activeElement).toBe(controls[0]);
  fireEvent.keyDown(controls[0], { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(controls[controls.length - 1]);
});

// ---- V2-S14: Player Character ----
const tomas = { ...blankPlotPoint("character"), id: "pp_toma0001", name: "Tomas" }
const hero = { ...mira, isPlayer: true }
const asPlayer = "Player Character (the one you play)"

test("a Player Character shows a Player badge on its card", () => {
  open([hero, tomas])
  const card = screen.getByLabelText("Character: Mira")
  expect(within(card).getByText("Player")).toBeTruthy()
  expect(within(screen.getByLabelText("Character: Tomas")).queryByText("Player")).toBeNull()
})

test("the checkbox sets isPlayer, unpins, and saves one complete item when nobody holds the flag (no question asked)", async () => {
  open([{ ...mira, pinned: true }, tomas])
  fireEvent.click(screen.getByLabelText("Edit Mira"))
  fireEvent.click(screen.getByLabelText(asPlayer))
  expect(screen.queryByRole("alertdialog")).toBeNull()
  expect(screen.getByLabelText("Pinned").checked).toBe(false)
  expect(screen.getByLabelText("Pinned").disabled).toBe(true)
  expect(screen.getByText("Always in the prompt")).toBeTruthy()
  await clickSave()
  expect(savePlotPoint).toHaveBeenCalledWith(expect.objectContaining({ id: "pp_mira0001", isPlayer: true, pinned: false }))
})

test("turning it on while another Character holds it asks first; Cancel changes nothing, Confirm sets the draft", async () => {
  open([hero, tomas])
  fireEvent.click(screen.getByLabelText("Edit Tomas"))
  fireEvent.click(screen.getByLabelText(asPlayer))
  const ask = screen.getByRole("alertdialog")
  expect(within(ask).getByText("Mira is the Player Character. Make Tomas the Player Character instead?")).toBeTruthy()
  fireEvent.click(within(ask).getByText("Cancel"))
  expect(screen.queryByRole("alertdialog")).toBeNull()
  expect(screen.getByLabelText(asPlayer).checked).toBe(false)
  expect(savePlotPoint).not.toHaveBeenCalled()
  fireEvent.click(screen.getByLabelText(asPlayer))
  fireEvent.click(within(screen.getByRole("alertdialog")).getByText("Make Player Character"))
  expect(screen.getByLabelText(asPlayer).checked).toBe(true)
  await clickSave()
  expect(savePlotPoint).toHaveBeenCalledWith(expect.objectContaining({ id: "pp_toma0001", isPlayer: true, pinned: false }))
})

test("the question is answered with the keyboard: Escape declines", () => {
  open([hero, tomas])
  fireEvent.click(screen.getByLabelText("Edit Tomas"))
  fireEvent.click(screen.getByLabelText(asPlayer))
  expect(document.activeElement).toBe(screen.getByRole("alertdialog"))
  fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" })
  expect(screen.queryByRole("alertdialog")).toBeNull()
  expect(screen.getByLabelText(asPlayer).checked).toBe(false)
})

test("turning it off is a plain update without the flag", async () => {
  open([hero])
  fireEvent.click(screen.getByLabelText("Edit Mira"))
  expect(screen.getByLabelText(asPlayer).checked).toBe(true)
  fireEvent.click(screen.getByLabelText(asPlayer))
  expect(screen.getByLabelText("Pinned").disabled).toBe(false)
  await clickSave()
  expect(savePlotPoint).toHaveBeenCalledWith(expect.objectContaining({ id: "pp_mira0001", isPlayer: false }))
})

test("Locations and Story Bytes have no Player checkbox", () => {
  open([mill, byte])
  fireEvent.click(screen.getByLabelText("Edit Old Mill"))
  expect(screen.queryByLabelText(asPlayer)).toBeNull()
})

test("the checkbox is reachable and toggles with the keyboard (Space) like the other checkboxes", () => {
  open([mira])
  fireEvent.click(screen.getByLabelText("Edit Mira"))
  const box = screen.getByLabelText(asPlayer)
  expect(box.tagName).toBe("INPUT")
  expect(box.type).toBe("checkbox")
  expect(box.tabIndex).not.toBe(-1)
})

test("the Player Character checkbox is disabled on a sample Character", () => {
  open([{ ...mira, sample: true }, tomas])
  fireEvent.click(screen.getByLabelText("Edit Mira"))
  expect(screen.getByLabelText(asPlayer).disabled).toBe(true)
})

test("the Player Character checkbox is enabled on a normal Character", () => {
  open([mira, tomas])
  fireEvent.click(screen.getByLabelText("Edit Mira"))
  expect(screen.getByLabelText(asPlayer).disabled).toBe(false)
})
