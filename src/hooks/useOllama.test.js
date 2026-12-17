import { renderHook, act, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import { useOllama } from "./useOllama";
import { ApiPaths } from "../utils/constants";
import api from "../utils/api";

jest.mock("react-hot-toast", () => ({ __esModule: true, default: { success: jest.fn(), error: jest.fn() } }));
jest.mock("../utils/api", () => ({ __esModule: true, default: { get: jest.fn(), post: jest.fn(), postStream: jest.fn() } }));

const settings = { ollamaModel: "m", options: {} };
const msgs = [{ role: "system", content: "s" }, { role: "user", content: "p" }];
beforeEach(() => {
  toast.error.mockReset();
  api.get.mockReset().mockResolvedValue([{ model: "m" }]);
  api.post.mockReset().mockResolvedValue(undefined);
  api.postStream.mockReset();
});

const generate = async (result, onStream = jest.fn()) => {
  await act(async () => { await result.current.generateChat(msgs, settings, onStream); });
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
  api.postStream.mockImplementation(async (_u, _d, onChunk) => { onChunk('{"message":{"role":"assistant","content":"Hi"}}\n{"done":true}\n'); });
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
  expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Models, { silent: true });
  rerender({ r: true });
  expect(api.get).toHaveBeenCalledTimes(2);
});

test("the first model fetch is not repeated when the status answers up", async () => {
  const { rerender } = renderHook(({ r }) => useOllama({ reachable: r }), { initialProps: { r: null } });
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
  rerender({ r: true });
  expect(api.get).toHaveBeenCalledTimes(1);
});

test("on mount (status unknown) a failing models call is silent and does not throw", async () => {
  api.get.mockReset().mockRejectedValue("Failed to retrieve Ollama models");
  const { result } = renderHook(() => useOllama({ reachable: null }));
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
  expect(api.get).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Models, { silent: true });
  expect(result.current.models).toEqual([]);
  expect(toast.error).not.toHaveBeenCalled();
});

test("a stream that ends without done:true is an error", async () => {
  api.postStream.mockImplementation(async (_u, _d, onChunk) => { onChunk('{"message":{"role":"assistant","content":"Hi"}}\n'); });
  const onGenerateError = jest.fn();
  const { result } = renderHook(() => useOllama({ reachable: true, onGenerateError }));
  const onStream = await generate(result);
  expect(onStream).toHaveBeenCalledWith("Hi");
  expect(onStream).toHaveBeenCalledWith("Error: Generation ended early");
  expect(toast.error).toHaveBeenCalledWith("Generation ended early");
  expect(onGenerateError).toHaveBeenCalledTimes(1);
});

test("done:true on a last line with no newline still counts", async () => {
  api.postStream.mockImplementation(async (_u, _d, onChunk) => { onChunk('{"message":{"role":"assistant","content":"Hi"}}\n{"done":true}'); });
  const { result } = renderHook(() => useOllama({ reachable: true }));
  const onStream = await generate(result);
  expect(onStream).not.toHaveBeenCalledWith(expect.stringContaining("Error"));
});

test("a stopped generation (abort) is quiet even without done:true", async () => {
  api.postStream.mockImplementation((_u, _d, _onChunk, signal) => new Promise((resolve) => signal.addEventListener("abort", () => resolve())));
  const onGenerateError = jest.fn();
  const { result } = renderHook(() => useOllama({ reachable: true, onGenerateError }));
  const onStream = jest.fn();
  let p;
  act(() => { p = result.current.generateChat(msgs, settings, onStream); });
  await act(async () => { result.current.stopGeneration(); await p; });
  expect(onStream).not.toHaveBeenCalled();
  expect(toast.error).not.toHaveBeenCalled();
  expect(onGenerateError).not.toHaveBeenCalled();
});

test("each generation sends its own stream id, and Stop sends the id of the running one", async () => {
  const ids = [];
  api.postStream.mockImplementation((_u, data, _onChunk, signal) => { ids.push(data.streamId); return new Promise((resolve) => signal.addEventListener("abort", () => resolve())); });
  const { result } = renderHook(() => useOllama({ reachable: true }));
  for (let i = 0; i < 2; i++) {
    let p;
    act(() => { p = result.current.generateChat(msgs, settings, jest.fn()); });
    await act(async () => { result.current.stopGeneration(); await p; });
  }
  expect(ids[0]).toEqual(expect.any(String));
  expect(ids[1]).not.toBe(ids[0]);
  expect(api.post).toHaveBeenNthCalledWith(1, ApiPaths.Api_Ollama_Stop, { streamId: ids[0] });
  expect(api.post).toHaveBeenNthCalledWith(2, ApiPaths.Api_Ollama_Stop, { streamId: ids[1] });
});

test("Stop with nothing running sends no request", async () => {
  const { result } = renderHook(() => useOllama({ reachable: true }));
  act(() => result.current.stopGeneration());
  expect(api.post).not.toHaveBeenCalled();
});

test("generateChat resolves true on a normal end, false on a failure", async () => {
  api.postStream.mockImplementationOnce(async (_u, _d, onChunk) => { onChunk('{"done":true}\n'); });
  const { result } = renderHook(() => useOllama({ reachable: true }));
  let ok;
  await act(async () => { ok = await result.current.generateChat(msgs, settings, jest.fn()); });
  expect(ok).toBe(true);
  api.postStream.mockRejectedValueOnce(new Error("x"));
  await act(async () => { ok = await result.current.generateChat(msgs, settings, jest.fn()); });
  expect(ok).toBe(false);
});

test("a Stop followed by a new run: the old run finishing does not clear the new run's stream id", async () => {
  let finishFirst;
  api.postStream
    .mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
    .mockImplementationOnce(() => new Promise(() => {})); // second run stays open
  const { result } = renderHook(() => useOllama());
  let first;
  act(() => { first = result.current.generateChat(msgs, settings, jest.fn()); });
  const firstId = api.postStream.mock.calls[0][1].streamId;
  act(() => { result.current.stopGeneration(); });
  act(() => { result.current.generateChat(msgs, settings, jest.fn()); });
  const secondId = api.postStream.mock.calls[1][1].streamId;
  await act(async () => { finishFirst(); await first; });
  api.post.mockClear();
  act(() => { result.current.stopGeneration(); });
  expect(firstId).not.toBe(secondId);
  expect(api.post).toHaveBeenCalledWith(ApiPaths.Api_Ollama_Stop, { streamId: secondId });
});

test("a Stop followed by a new run: the old run finishing does not drop the new run's abort controller", async () => {
  let finishFirst;
  let secondSignal;
  api.postStream
    .mockImplementationOnce(() => new Promise((resolve) => { finishFirst = resolve; }))
    .mockImplementationOnce((_u, _d, _c, signal) => { secondSignal = signal; return new Promise(() => {}); });
  const { result } = renderHook(() => useOllama());
  let first;
  act(() => { first = result.current.generateChat(msgs, settings, jest.fn()); });
  act(() => { result.current.stopGeneration(); });
  act(() => { result.current.generateChat(msgs, settings, jest.fn()); });
  await act(async () => { finishFirst(); await first; });
  act(() => { result.current.stopGeneration(); });
  expect(secondSignal.aborted).toBe(true);
});

test("generation goes to the chat route with messages, model and options (no prompt field)", async () => {
  api.postStream.mockImplementation(async (_u, _d, onChunk) => { onChunk('{"done":true}\n'); });
  const { result } = renderHook(() => useOllama());
  await act(async () => { await result.current.generateChat(msgs, { ollamaModel: "mm", options: { num_ctx: 5 } }, jest.fn()); });
  const [url, payload] = api.postStream.mock.calls[0];
  expect(url).toBe(ApiPaths.Api_Ollama_Chat_Stream);
  expect(payload).toMatchObject({ model: "mm", messages: msgs, options: { num_ctx: 5 }, streamId: expect.any(String) });
  expect(payload.prompt).toBeUndefined();
});

test("the reader joins a line split across reads, ignores thinking text, and reads message.content only", async () => {
  api.postStream.mockImplementation(async (_u, _d, onChunk) => {
    onChunk('{"message":{"role":"assistant","content":"Hel');
    onChunk('lo","thinking":"hmm"}}\n{"message":{"role":"assistant","thinking":"only thinking"}}\n{"message":{"content":"!"}}\n');
    onChunk('{"done":true}'); // last line without a newline
  });
  const { result } = renderHook(() => useOllama());
  const onStream = jest.fn();
  let ok;
  await act(async () => { ok = await result.current.generateChat(msgs, settings, onStream); });
  expect(onStream.mock.calls.map((c) => c[0])).toEqual(["Hello", "!"]);
  expect(ok).toBe(true);
});

test("a chat stream that ends without done:true fails, even after some text", async () => {
  api.postStream.mockImplementation(async (_u, _d, onChunk) => { onChunk('{"message":{"content":"part"}}\n'); });
  const { result } = renderHook(() => useOllama({ reachable: true }));
  const onStream = jest.fn();
  let ok;
  await act(async () => { ok = await result.current.generateChat(msgs, settings, onStream); });
  expect(ok).toBe(false);
  expect(onStream).toHaveBeenLastCalledWith("Error: Generation ended early");
});
