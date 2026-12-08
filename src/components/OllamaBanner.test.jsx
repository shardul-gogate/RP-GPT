import { render, screen, fireEvent } from "@testing-library/react";
import OllamaBanner from "./OllamaBanner";

const base = { reachable: false, url: "http://localhost:11434", serverDown: false, checking: false, onRetry: jest.fn() };

test("shows an alert naming the URL and the fix", () => {
  render(<OllamaBanner {...base} />);
  const alert = screen.getByRole("alert");
  expect(alert.textContent).toContain("http://localhost:11434");
  expect(alert.textContent).toMatch(/start ollama/i);
  expect(alert.textContent).toContain("OLLAMA_URL");
});
test("Retry now calls onRetry", () => {
  const onRetry = jest.fn();
  render(<OllamaBanner {...base} onRetry={onRetry} />);
  fireEvent.click(screen.getByRole("button", { name: "Retry now" }));
  expect(onRetry).toHaveBeenCalledTimes(1);
});
test("has no dismiss control", () => {
  render(<OllamaBanner {...base} />);
  expect(screen.getAllByRole("button")).toHaveLength(1);
});
test("the button is disabled while checking", () => {
  render(<OllamaBanner {...base} checking />);
  expect(screen.getByRole("button").disabled).toBe(true);
});
test.each([[true], [null]])("renders nothing when reachable is %s", (reachable) => {
  const { container } = render(<OllamaBanner {...base} reachable={reachable} />);
  expect(container.innerHTML).toBe("");
});
test("says the server is down when the health request failed", () => {
  render(<OllamaBanner {...base} serverDown url={null} />);
  expect(screen.getByRole("alert").textContent).toMatch(/RP-GPT server/);
});
