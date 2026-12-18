import { render, screen, fireEvent } from "@testing-library/react";
import ReplyLengthSelect from "./ReplyLengthSelect";

test("a stored value that is not one of the five shows as Normal (V2-S15 review N1)", () => {
  render(<ReplyLengthSelect value="huge" onChange={() => {}} numPredict={2000} />);
  expect(screen.getByLabelText("Reply length").value).toBe("normal");
  render(<ReplyLengthSelect value={undefined} onChange={() => {}} numPredict={2000} />);
  expect(screen.getAllByLabelText("Reply length")[1].value).toBe("normal");
});

test("a chosen length is passed up, and a long one with a low num_predict shows the hint", () => {
  const onChange = jest.fn();
  render(<ReplyLengthSelect value="very_long" onChange={onChange} numPredict={256} />);
  const select = screen.getByLabelText("Reply length");
  expect(select.getAttribute("aria-describedby")).toBe(screen.getByText(/num_predict is 256/).id);
  fireEvent.change(select, { target: { value: "short" } });
  expect(onChange).toHaveBeenCalledWith("short");
});
