import { screen, waitFor, act, fireEvent, within } from "@testing-library/react";
import { ApiPaths } from "./utils/constants";
import api from "./utils/api";
import toast from "react-hot-toast";
import { kit, story, raw, ok, send, click, settle, renderGame, openSummary, setup, reset, rewire } from "./summaryTestKit";

// V2-S9 review round 2: S4 (no draft or merge during a reply; the click is refused by the disabled buttons and again, with a toast, by the handlers) and N10 (a draft cancelled by a world update is asked for again).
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

describe("S4: Summarize now and Merge older chapters wait for the reply", () => {
  const holdStream = () => api.postStream.mockImplementation(() => new Promise(() => {}));

  test("while a reply streams both buttons are off and a click starts no draft", async () => {
    reset(story(8, 20));
    rewire();
    await renderGame();
    holdStream();
    await send("go");
    const dialog = await openSummary();
    expect(within(dialog).getByText("Summarize now").disabled).toBe(true);
    expect(within(dialog).getByText("Merge older chapters").disabled).toBe(true);
    fireEvent.click(within(dialog).getByText("Summarize now"));
    fireEvent.click(within(dialog).getByText("Merge older chapters"));
    await settle();
    expect(drafts()).toHaveLength(0);
    expect(raw(ApiPaths.Api_Summary_Draft)).toHaveLength(0);
  });
});

describe("N10: a draft cancelled by a world update is asked for again", () => {
  test("every world update that cancels the held draft is followed by a new draft", async () => {
    let held = [];
    kit.handlers[ApiPaths.Api_Summary_Draft] = (body) => new Promise((resolve) => { drafts().push(body); held.push(resolve); });
    // The world call cancels the held draft, as the server does.
    kit.handlers[ApiPaths.Api_World_Extract] = async (body) => {
      held.splice(0).forEach((resolve) => resolve(ok({ status: "cancelled" })));
      return ok({ status: "ok", turnId: body.turnId, proposals: [], dropped: [], droppedTotal: 0 });
    };
    await renderGame();
    await waitFor(() => expect(drafts()).toHaveLength(1));
    await send("go"); // cancels draft 1 (the client side)
    await screen.findByText(/Reply text/);
    held.splice(0).forEach((resolve) => resolve(ok({ status: "cancelled" })));
    await click("Update world"); // world runs and ends "done"
    await waitFor(() => expect(drafts().length).toBeGreaterThanOrEqual(2));
    const before = drafts().length;
    await click("Update world"); // cancels the held draft; the world run ends "done" again: same key as before
    await waitFor(() => expect(drafts()).toHaveLength(before + 1));
    await click("Update world");
    await waitFor(() => expect(drafts()).toHaveLength(before + 2));
  });
});

// V2-S12 review r2 N4: "Summarize now" is the one primary button of the dialog, "Merge older chapters" is secondary.
test("Summarize now is primary and Merge older chapters is secondary", async () => {
  reset(story(8, 20));
  rewire();
  await renderGame();
  const dialog = await openSummary();
  expect(within(dialog).getByText("Summarize now").className).toContain("ui-btn--primary");
  expect(within(dialog).getByText("Merge older chapters").className).toContain("ui-btn--secondary");
  expect(within(dialog).getByText("Merge older chapters").className).not.toContain("ui-btn--primary");
});
