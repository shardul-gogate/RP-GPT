import { render, screen, act } from "@testing-library/react";
import toast from "react-hot-toast";
import { ToastHost } from "./Toast";

// V2-S12 review break 14: the host that every toast.error(...) in the app goes through must announce errors as alerts.
beforeEach(() => { window.matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }); }); // react-hot-toast reads prefers-reduced-motion
afterEach(() => { act(() => { toast.remove(); }); delete window.matchMedia; });

test("toast.error shows in the host as an alert with the error look; toast.success as a status", async () => {
  render(<ToastHost />);
  act(() => { toast.error("It failed"); });
  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("It failed");
  expect(alert.closest(".ui-toast--error")).not.toBeNull();
  expect(alert.getAttribute("aria-live")).toBe("assertive");
  act(() => { toast.success("Saved"); });
  const status = (await screen.findByText("Saved")).closest("[role]");
  expect(status.getAttribute("role")).toBe("status");
  expect(status.closest(".ui-toast--success")).not.toBeNull();
});
