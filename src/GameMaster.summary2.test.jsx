import { screen, waitFor, act, fireEvent, within } from "@testing-library/react";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import toast from "react-hot-toast";
import { kit, tid, story, chapter, word, baseSettings, raw, ok, refuse, send, click, settle, renderGame, openSummary, summaryDialog, setup, reset, rewire, defaultRaw } from "./summaryTestKit";

// V2-S9: Summarize now, merging, chapter edits and races, with a stub server. No real Ollama, no real backend.
jest.mock("./utils/api", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), postRaw: jest.fn(), postStream: jest.fn() },
}));

beforeEach(() => {
  setup();
  jest.spyOn(toast, "error").mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); });

const drafts = () => kit.drafts;
const sixChapters = () => [1, 2, 3, 4, 5, 6].map((i) => chapter(i, i * 2 - 1, i * 2));

describe("Summarize now and merging", () => {
  test("Summarize now drafts the oldest turns even under recentShare", async () => {
    reset(story(8, 20));
    rewire();
    await renderGame();
    await settle();
    expect(drafts()).toHaveLength(0);
    await click(within(await openSummary()).getByText("Summarize now"));
    await waitFor(() => expect(drafts()).toHaveLength(1));
    expect(drafts()[0]).toMatchObject({ fromTurnId: tid(1), toTurnId: tid(4) });
  });

  test("with fewer turns than the floor there is nothing to summarize", async () => {
    reset(story(3, 20));
    rewire();
    await renderGame();
    await click(within(await openSummary()).getByText("Summarize now"));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/nothing to summarize/));
    expect(drafts()).toHaveLength(0);
  });

  test("the buttons are off while a draft is being written, so two drafts cannot start", async () => {
    let finish;
    kit.handlers[ApiPaths.Api_Summary_Draft] = (body) => new Promise((resolve) => { drafts().push(body); finish = () => resolve(refuse(409, "pending")); });
    await renderGame();
    await waitFor(() => expect(drafts()).toHaveLength(1));
    const dialog = await openSummary();
    expect(within(dialog).getByText("Summarize now").disabled).toBe(true);
    expect(within(dialog).getByText("Merge older chapters").disabled).toBe(true);
    fireEvent.click(within(dialog).getByText("Summarize now"));
    expect(drafts()).toHaveLength(1);
    await act(async () => { finish(); });
  });

  test("a merge starts by itself when the summary passes summaryShare, and Accept replaces the run with one chapter", async () => {
    reset(story(14, 5), baseSettings, sixChapters().map((c) => ({ ...c, text: word(60) })));
    rewire();
    await renderGame();
    await waitFor(() => expect(drafts()).toHaveLength(1));
    expect(drafts()[0]).toEqual({ runId: expect.any(String), kind: "merge" });
    expect((await screen.findByText(/Chapters 1 to 4 can be merged/)).getAttribute("role")).toBe("status");
    const dialog = await openSummary();
    expect(within(dialog).getByLabelText("Draft text").value).toBe("Merged text.");
    expect(within(dialog).getByRole("heading", { name: /Merge: chapters 1 to 4 become one chapter/ })).toBeTruthy();
    await click(within(dialog).getByText("Accept"));
    await waitFor(() => expect(within(summaryDialog()).queryByLabelText("Chapter 4 text")).toBeNull());
    expect(kit.server[ApiPaths.Api_Summary].map((c) => c.id)).toEqual(["c_chap0001", "c_chap0005", "c_chap0006"]);
  });

  test("the merge button says so when there is nothing to merge (the newest 2 stay apart)", async () => {
    reset(story(8, 20), baseSettings, [chapter(1, 1, 2), chapter(2, 3, 4), chapter(3, 5, 5)]);
    rewire();
    await renderGame();
    await click(within(await openSummary()).getByText("Merge older chapters"));
    expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/not enough old chapters/));
    expect(drafts()).toHaveLength(0);
  });

  test("the merge button asks for a merge", async () => {
    reset(story(14, 5), baseSettings, sixChapters());
    rewire();
    await renderGame();
    await settle();
    expect(drafts()).toHaveLength(0);
    await click(within(await openSummary()).getByText("Merge older chapters"));
    await waitFor(() => expect(drafts()).toHaveLength(1));
    expect(drafts()[0].kind).toBe("merge");
  });
});

describe("chapters", () => {
  test("a chapter edit goes through /api/changes with its rev and marks it edited", async () => {
    reset(story(8, 5), baseSettings, [chapter(1, 1, 2), chapter(2, 3, 4)]);
    rewire();
    await renderGame();
    const dialog = await openSummary();
    fireEvent.change(within(dialog).getByLabelText("Chapter 2 text"), { target: { value: "Better text." } });
    await click(within(dialog).getByText("Save chapter 2"));
    const post = api.post.mock.calls.find(([u]) => u === ApiPaths.Api_Changes);
    expect(post[1].changes).toEqual([{ file: "summary", op: "update", target: "c_chap0002", baseRev: 1, value: { ...chapter(2, 3, 4), text: "Better text.", edited: true } }]);
    expect(post[1].source).toBe("user");
  });

  test("a turn edited after its chapter was written marks that chapter only", async () => {
    const turns = story(8, 5);
    turns[0].updatedAt = "2026-12-16T11:00:00.000Z";
    reset(turns, baseSettings, [chapter(1, 1, 2), chapter(2, 3, 4)]);
    rewire();
    await renderGame();
    const items = within(await openSummary()).getAllByRole("listitem");
    expect(within(items[0]).getByText(/Edited after summary/)).toBeTruthy();
    expect(within(items[1]).queryByText(/Edited after summary/)).toBeNull();
  });

  test("an empty summary says so", async () => {
    reset(story(3, 5));
    rewire();
    await renderGame();
    expect((await openSummary()).textContent).toMatch(/No chapters yet\./);
  });
});

describe("races", () => {
  test("a Send during a running draft cancels it (extra calls must not block play); its late answer is dropped, and the auto trigger starts it again after the reply", async () => {
    let finish;
    kit.handlers[ApiPaths.Api_Summary_Draft] = (body) => new Promise((resolve) => {
      drafts().push(body);
      finish = () => resolve(ok({ status: "cancelled" }));
    });
    await renderGame();
    await waitFor(() => expect(drafts()).toHaveLength(1));
    const runId = drafts()[0].runId;
    kit.handlers[ApiPaths.Api_Summary_Draft] = undefined;
    await send("keep playing");
    await screen.findByText(/Reply text/);
    expect(raw(ApiPaths.Api_Summary_Cancel)).toEqual([{ runId }]);
    await act(async () => { finish(); });
    await waitFor(() => expect(screen.getByText(/pending a summary/)).toBeTruthy());
  });

  test("a Load during a running draft cancels it, and its late answer is dropped", async () => {
    let finish;
    kit.handlers[ApiPaths.Api_Summary_Draft] = (body) => new Promise((resolve) => { drafts().push(body); finish = () => resolve(ok({ status: "ok", kind: "draft", proposals: [{}] })); });
    await renderGame();
    await waitFor(() => expect(drafts()).toHaveLength(1));
    const runId = drafts()[0].runId;
    reset(story(3, 5));
    rewire();
    await click(screen.getByTitle("Load"));
    await click(await screen.findByLabelText("Load save1"));
    expect(raw(ApiPaths.Api_Summary_Cancel)).toEqual([{ runId }]);
    await act(async () => { finish(); });
    await settle();
    expect(screen.queryByText(/Writing a summary/)).toBeNull();
    expect(screen.queryByText(/pending a summary/)).toBeNull();
    expect(drafts()).toHaveLength(0);
  });

  test("Erase during a running draft works on the transcript; the draft is not cancelled and a stale answer is silent", async () => {
    let finish;
    kit.handlers[ApiPaths.Api_Summary_Draft] = (body) => new Promise((resolve) => { drafts().push(body); finish = () => resolve(refuse(409, "stale", "The story changed.")); });
    await renderGame();
    await waitFor(() => expect(drafts()).toHaveLength(1));
    await click(screen.getByTitle("Erase: delete last message"));
    expect(screen.queryByText(/turn12 /)).toBeNull();
    expect(raw(ApiPaths.Api_Summary_Cancel)).toHaveLength(0);
    await act(async () => { finish(); });
    await settle();
    expect(screen.queryByText(/Summary failed/)).toBeNull();
  });

  test("a Send while an Accept is in flight neither doubles the Accept nor loses the chapter", async () => {
    await renderGame();
    await screen.findByText(/pending a summary/);
    let finish;
    kit.handlers[ApiPaths.Api_Proposals_Accept] = (body) => new Promise((resolve) => { finish = () => { kit.handlers[ApiPaths.Api_Proposals_Accept] = undefined; defaultRaw(ApiPaths.Api_Proposals_Accept, body).then(resolve); }; });
    await click(within(await openSummary()).getByText("Accept"));
    expect(within(summaryDialog()).getByText("Accept").disabled).toBe(true);
    fireEvent.click(within(summaryDialog()).getByText("Accept"));
    await click(within(summaryDialog()).getByTitle("Close"));
    await send("meanwhile");
    await screen.findByText(/Reply text/);
    await act(async () => { finish(); });
    expect(raw(ApiPaths.Api_Proposals_Accept)).toHaveLength(1);
    await waitFor(() => expect(kit.server[ApiPaths.Api_Summary]).toHaveLength(1));
    const again = await openSummary();
    await waitFor(() => expect(within(again).getByLabelText("Chapter 1 text").value).toBe("Drafted summary."));
  });
});
