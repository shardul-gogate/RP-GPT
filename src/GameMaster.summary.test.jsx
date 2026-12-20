import { screen, waitFor, act, fireEvent, within } from "@testing-library/react";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import toast from "react-hot-toast";
import { kit, tid, story, baseSettings, raw, ok, refuse, send, click, settle, renderGame, openSummary, summaryDialog, setup } from "./summaryTestKit";

// V2-S9: the auto summary wired into GameMaster (draft, banner, Accept, Decline, pause), with a stub server. No real Ollama, no real backend.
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
const changePosts = () => api.post.mock.calls.filter(([u]) => u === ApiPaths.Api_Changes);

describe("the automatic draft", () => {
  test("a story over recentShare gets one draft of the oldest turns, never the last minRecentTurns, with the story's turn ids", async () => {
    await renderGame();
    await waitFor(() => expect(drafts()).toHaveLength(1));
    const [d] = drafts();
    expect(d.kind).toBe("draft");
    expect(d.fromTurnId).toBe(tid(1));
    expect(d.toTurnId).toBe(tid(8));
    expect(d.turns.map((t) => t.id)).toEqual(Array.from({ length: 8 }, (_, i) => tid(i + 1)));
    expect(d.turnIds).toEqual(Array.from({ length: 12 }, (_, i) => tid(i + 1)));
    await settle();
    expect(drafts()).toHaveLength(1);
  });

  test("a story under recentShare gets nothing", async () => {
    kit.server[ApiPaths.Api_Progress] = { schemaVersion: 2, turns: story(6, 100) }; // 600 words: exactly 0.6, not above
    await renderGame();
    await settle();
    expect(drafts()).toHaveLength(0);
  });

  test("a reply that tips the story over recentShare starts a draft that leaves the newest turns out", async () => {
    kit.server[ApiPaths.Api_Progress] = { schemaVersion: 2, turns: story(6, 100) };
    await renderGame();
    await settle();
    expect(drafts()).toHaveLength(0);
    await send("go on");
    await screen.findByText(/Reply text/);
    await waitFor(() => expect(drafts()).toHaveLength(1));
    expect(drafts()[0].turnIds).toHaveLength(8);
    expect(drafts()[0].toTurnId).toBe(tid(4));
    expect(drafts()[0].turns).toHaveLength(4);
  });

  test("the banner names the pending turns, the preview says they stay in the prompt, and nothing was written", async () => {
    await renderGame();
    expect((await screen.findByText(/Turns 1 to 8 are pending a summary/)).getAttribute("role")).toBe("status");
    await click(screen.getByTitle("Prompt preview"));
    expect(screen.getByRole("dialog", { name: "Prompt preview" }).textContent).toMatch(/Turns 1 to 8 are waiting for a summary/);
    expect(changePosts()).toHaveLength(0);
    expect(kit.server[ApiPaths.Api_Summary]).toEqual([]);
  });

  test("it waits while a world update runs, then starts", async () => {
    kit.server[ApiPaths.Api_Progress] = { schemaVersion: 2, turns: story(6, 100) };
    kit.server[ApiPaths.Api_Settings] = { ...baseSettings, worldUpdates: "review" };
    let finish;
    kit.handlers[ApiPaths.Api_World_Extract] = () => new Promise((resolve) => { finish = () => resolve(ok({ status: "ok", turnId: "x", proposals: [], dropped: [], droppedTotal: 0 })); });
    await renderGame();
    await send("go on");
    await screen.findByText(/Reply text/);
    await waitFor(() => expect(raw(ApiPaths.Api_World_Extract)).toHaveLength(1));
    await settle();
    expect(drafts()).toHaveLength(0);
    await act(async () => { finish(); });
    await waitFor(() => expect(drafts()).toHaveLength(1));
  });

  test("a failed draft shows its message with Retry; it is not tried again by itself", async () => {
    kit.handlers[ApiPaths.Api_Summary_Draft] = async () => refuse(502, "invalid_output", "no usable answer");
    await renderGame();
    expect((await screen.findByText(/Summary failed: no usable answer/)).getAttribute("role")).toBe("status");
    await settle();
    expect(raw(ApiPaths.Api_Summary_Draft)).toHaveLength(1);
    kit.handlers[ApiPaths.Api_Summary_Draft] = undefined;
    await click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(drafts()).toHaveLength(1));
    await screen.findByText(/pending a summary/);
  });

  test("a draft refused because a world update runs waits quietly", async () => {
    kit.handlers[ApiPaths.Api_Summary_Draft] = async () => refuse(409, "world_running");
    await renderGame();
    await screen.findByText(/waiting for the world update/);
    await settle();
    expect(raw(ApiPaths.Api_Summary_Draft)).toHaveLength(1);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("Accept, Decline and the pause", () => {
  test("the draft is editable; Accept sends the edited text and the turn ids, the chapter appears and the banner goes", async () => {
    await renderGame();
    await screen.findByText(/pending a summary/);
    const dialog = await openSummary();
    const box = within(dialog).getByLabelText("Draft text");
    expect(box.value).toBe("Drafted summary.");
    fireEvent.change(box, { target: { value: "  My own summary.  " } });
    await click(within(dialog).getByText("Accept"));
    const [body] = raw(ApiPaths.Api_Proposals_Accept);
    expect(body).toMatchObject({ text: "My own summary.", turnIds: Array.from({ length: 12 }, (_, i) => tid(i + 1)) });
    await waitFor(() => expect(within(summaryDialog()).getByLabelText("Chapter 1 text").value).toBe("My own summary."));
    expect(screen.queryByText(/pending a summary/)).toBeNull();
    expect(within(summaryDialog()).getByText("edited")).toBeTruthy();
  });

  test("Accept without an edit sends no text", async () => {
    await renderGame();
    await screen.findByText(/pending a summary/);
    await click(within(await openSummary()).getByText("Accept"));
    expect(raw(ApiPaths.Api_Proposals_Accept)[0]).not.toHaveProperty("text");
  });

  test("Decline writes nothing and starts no new automatic draft for 5 turns; then it starts again", async () => {
    await renderGame();
    await screen.findByText(/pending a summary/);
    await click(within(await openSummary()).getByText("Decline"));
    expect(raw(ApiPaths.Api_Proposals_Accept)).toHaveLength(0);
    expect(kit.server[ApiPaths.Api_Summary]).toEqual([]);
    expect(changePosts()).toHaveLength(0);
    await click(within(summaryDialog()).getByTitle("Close"));
    await settle();
    expect(drafts()).toHaveLength(1);
    await send("one");
    await send("two");
    await settle();
    expect(drafts()).toHaveLength(1);
    await send("three");
    await waitFor(() => expect(drafts()).toHaveLength(2));
  });

  test("Summarize now still works during the pause", async () => {
    await renderGame();
    await screen.findByText(/pending a summary/);
    await click(within(await openSummary()).getByText("Decline"));
    await click(within(summaryDialog()).getByText("Summarize now"));
    await waitFor(() => expect(drafts()).toHaveLength(2));
  });

  test("a draft the server calls out of date shows only Decline", async () => {
    await renderGame();
    await screen.findByText(/pending a summary/);
    kit.handlers[ApiPaths.Api_Proposals_Accept] = async () => {
      kit.server[ApiPaths.Api_Proposals] = kit.server[ApiPaths.Api_Proposals].map((p) => ({ ...p, status: "stale" }));
      return refuse(409, "stale", "no longer fits");
    };
    await click(within(await openSummary()).getByText("Accept"));
    await screen.findByText(/is out of date\. Decline it/);
    expect(within(summaryDialog()).queryByText("Accept")).toBeNull();
    expect(within(summaryDialog()).getByText("Decline")).toBeTruthy();
  });
});
