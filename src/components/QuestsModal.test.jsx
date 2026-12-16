import { render, screen, fireEvent, act, within } from "@testing-library/react";
import QuestsModal from "./QuestsModal";

const quest = (id, extra = {}) => ({ id, rev: 1, name: id, description: "", state: "Active", objectives: [], locked: false, source: "user", ...extra });
let saveQuest, deleteQuest, closeModal;
beforeEach(() => {
  saveQuest = jest.fn().mockResolvedValue(true);
  deleteQuest = jest.fn();
  closeModal = jest.fn();
});
const open = (quests = []) => render(<QuestsModal {...{ closeModal, quests, saveQuest, deleteQuest }} />);
const clickSave = () => act(async () => { fireEvent.click(screen.getByText("Save")); });

test("the empty state offers to add a quest", () => {
  open([]);
  expect(screen.getByText("No quests. Add one.")).toBeTruthy();
});

test("a card shows the quest state and the state of each objective", () => {
  open([quest("q_aaaaaaaa", { state: "Failed", objectives: [{ id: "o_aaaaaaaa", text: "Find it", state: "failed" }, { id: "o_bbbbbbbb", text: "Tell Mira", state: "done" }] })]);
  const card = screen.getByLabelText("Quest: q_aaaaaaaa");
  expect(within(card).getByText("Failed")).toBeTruthy();
  expect(within(card).getByText("[failed] Find it")).toBeTruthy();
  expect(within(card).getByText("[done] Tell Mira")).toBeTruthy();
});

test("the state menus offer every quest state and every objective state", () => {
  open([quest("q_aaaaaaaa", { objectives: [{ id: "o_aaaaaaaa", text: "x", state: "pending" }] })]);
  fireEvent.click(screen.getByLabelText("Edit q_aaaaaaaa"));
  const options = (label) => within(screen.getByLabelText(label)).getAllByRole("option").map((o) => o.value);
  expect(options("Quest state")).toEqual(["Inactive", "Active", "Completed", "Failed"]);
  expect(options("Objective 1 state")).toEqual(["pending", "done", "failed"]);
});

test("a new quest is saved with a q_ id, rev 1, the chosen state and objectives with o_ ids", async () => {
  open([]);
  fireEvent.click(screen.getByText("Add quest"));
  expect(screen.getByText("Save").disabled).toBe(true); // a name is required
  fireEvent.change(screen.getByLabelText("Quest name"), { target: { value: "  Find the key  " } });
  fireEvent.change(screen.getByLabelText("Quest state"), { target: { value: "Inactive" } });
  fireEvent.click(screen.getByText("Add objective"));
  expect(screen.getByText("Save").disabled).toBe(true); // an objective needs text
  fireEvent.change(screen.getByLabelText("Objective 1 text"), { target: { value: "Search the mill" } });
  fireEvent.change(screen.getByLabelText("Objective 1 state"), { target: { value: "done" } });
  await clickSave();
  const saved = saveQuest.mock.calls[0][0];
  expect(saved).toMatchObject({ rev: 1, name: "Find the key", state: "Inactive", locked: false, source: "user" });
  expect(saved.id).toMatch(/^q_[a-z0-9]{8}$/);
  expect(saved.objectives).toHaveLength(1);
  expect(saved.objectives[0]).toMatchObject({ text: "Search the mill", state: "done" });
  expect(saved.objectives[0].id).toMatch(/^o_[a-z0-9]{8}$/);
});

test("editing a quest keeps its id and objective ids; a failed save keeps the form open", async () => {
  saveQuest.mockResolvedValue(false);
  open([quest("q_aaaaaaaa", { objectives: [{ id: "o_aaaaaaaa", text: "one", state: "pending" }] })]);
  fireEvent.click(screen.getByLabelText("Edit q_aaaaaaaa"));
  fireEvent.change(screen.getByLabelText("Quest state"), { target: { value: "Completed" } });
  fireEvent.change(screen.getByLabelText("Objective 1 state"), { target: { value: "failed" } });
  await clickSave();
  expect(saveQuest.mock.calls[0][0]).toMatchObject({ id: "q_aaaaaaaa", state: "Completed", objectives: [{ id: "o_aaaaaaaa", text: "one", state: "failed" }] });
  expect(screen.getByText("Save")).toBeTruthy();
});

test("an objective can be removed, and no more than 10 can be added", () => {
  open([quest("q_aaaaaaaa", { objectives: Array.from({ length: 10 }, (_, i) => ({ id: `o_aaaaaaa${i}`, text: `t${i}`, state: "pending" })) })]);
  fireEvent.click(screen.getByLabelText("Edit q_aaaaaaaa"));
  expect(screen.getByText("Add objective").disabled).toBe(true);
  fireEvent.click(screen.getByLabelText("Remove objective 1"));
  expect(screen.getByText("Add objective").disabled).toBe(false);
  expect(screen.queryByLabelText("Objective 10 text")).toBeNull();
});

test("a sample quest has no Edit or Delete, and Delete calls deleteQuest by id", () => {
  open([quest("q_sample01", { sample: true }), quest("q_bbbbbbbb")]);
  expect(screen.queryByLabelText("Edit q_sample01")).toBeNull();
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  fireEvent.click(screen.getByLabelText("Delete q_bbbbbbbb"));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("q_bbbbbbbb"));
  expect(deleteQuest).toHaveBeenCalledWith("q_bbbbbbbb");
  confirm.mockRestore();
});

test("Delete does nothing when the user cancels the confirm", () => {
  open([quest("q_bbbbbbbb")]);
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  fireEvent.click(screen.getByLabelText("Delete q_bbbbbbbb"));
  expect(confirm).toHaveBeenCalled();
  expect(deleteQuest).not.toHaveBeenCalled();
  confirm.mockRestore();
});
