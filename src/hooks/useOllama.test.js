import { renderHook, act, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import { useOllama } from "./useOllama";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("react-hot-toast", () => ({ __esModule: true, default: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), postStream: jest.fn() } }));

const settings = { ollamaModel: "m", systemInstructions: "", options: {} };
beforeEach(() => {
  toast.error.mockReset();
  api.get.mockReset().mockResolvedValue([{ model: "m" }]);
  api.post.mockReset().mockResolvedValue(undefined);
  api.postStream.mockReset();
});

const generate = async (result, onStream = jest.fn()) => {
  await act(async () => { await result.current.generateStream("p", settings, onStream); });
  return onStream;
};

test("a failed generation shows the error in the story, toasts it and asks for a re-check", async () => {
  api.postStream.mockRejectedValue(new Error("fetch failed"));
  const onGenerateError = jest.fn();
  const { result } = renderHook(() => useOllama({ reachable: true, onGenerateError }));
  const onStream = await generate(result);
  expect(onStream).toHaveBeenCalledWith("Error: fetch failed");
  expect(toast.error).toHaveBeenCalledWith("fetch failed");
  expect(onGenerateError).toHaveBeenCalledTimes(1);
  expect(result.current.loading).toBe(false);
});

test("no toast while the banner is showing, but the error still lands in the story", async () => {
  api.postStream.mockRejectedValue(new Error("fetch failed"));
  const { result } = renderHook(() => useOllama({ reachable: false }));
  const onStream = await generate(result);
  expect(onStream).toHaveBeenCalledWith("Error: fetch failed");
  expect(toast.error).not.toHaveBeenCalled();
});

test("a successful stream shows no error", async () => {
  api.postStream.mockImplementation(async (_u, _d, onChunk) => { onChunk('{"response":"Hi"}\n'); });
  const onGenerateError = jest.fn();
  const { result } = renderHook(() => useOllama({ onGenerateError }));
  const onStream = await generate(result);
  expect(onStream).toHaveBeenCalledWith("Hi");
  expect(onGenerateError).not.toHaveBeenCalled();
});

test("models are fetched again when Ollama comes back, and not again when it was always up", async () => {
  api.get.mockRejectedValueOnce("down");
  const { result, rerender } = renderHook(({ r }) => useOllama({ reachable: r }), { initialProps: { r: null } });
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
  rerender({ r: false });
  rerender({ r: true });
  await waitFor(() => expect(result.current.models).toEqual([{ model: "m" }]));
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Models, { silent: false });
  rerender({ r: true });
  expect(api.get).toHaveBeenCalledTimes(2);
});

test("the first model fetch is not repeated when the status answers up", async () => {
  const { rerender } = renderHook(({ r }) => useOllama({ reachable: r }), { initialProps: { r: null } });
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
  rerender({ r: true });
  expect(api.get).toHaveBeenCalledTimes(1);
});
