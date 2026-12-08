import toast from "react-hot-toast";
import { TextEncoder, TextDecoder } from "util";
import api from "./api";

global.TextEncoder = TextEncoder; // jsdom lacks both
global.TextDecoder = TextDecoder;

jest.mock("react-hot-toast", () => ({ __esModule: true, default: { success: jest.fn(), error: jest.fn() } }));

const jsonResponse = (body, ok = true, statusText = "Bad") => ({ ok, statusText, json: () => Promise.resolve(body) });

beforeEach(() => {
  toast.success.mockReset();
  toast.error.mockReset();
  global.fetch = jest.fn();
});

describe("get/post envelope handling", () => {
  test("unwraps data and toasts the success message", async () => {
    fetch.mockResolvedValue(jsonResponse({ ok: true, message: "Saved", data: [1] }));
    await expect(api.get("/x")).resolves.toEqual([1]);
    expect(toast.success).toHaveBeenCalledWith("Saved");
  });
  test("no toast when the envelope has no message", async () => {
    fetch.mockResolvedValue(jsonResponse({ ok: true, data: 5 }));
    await expect(api.get("/x")).resolves.toBe(5);
    expect(toast.success).not.toHaveBeenCalled();
  });
  test("a non-ok response toasts the server message and rejects with it", async () => {
    fetch.mockResolvedValue(jsonResponse({ ok: false, message: "Invalid save name." }, false));
    await expect(api.post("/x", {})).rejects.toBe("Invalid save name.");
    expect(toast.error).toHaveBeenCalledWith("Invalid save name.");
  });
  test("non-ok without a message falls back to statusText", async () => {
    fetch.mockResolvedValue(jsonResponse({}, false, "Server Error"));
    await expect(api.get("/x")).rejects.toBe("Server Error");
    expect(toast.error).toHaveBeenCalledWith("Server Error");
  });
  test("a network failure toasts and rejects", async () => {
    fetch.mockRejectedValue(new Error("offline"));
    await expect(api.get("/x")).rejects.toThrow("offline");
    expect(toast.error).toHaveBeenCalledWith("Error: offline");
  });
  test("post sends JSON with the right method and headers", async () => {
    fetch.mockResolvedValue(jsonResponse({ ok: true }));
    await api.post("/x", { a: 1 });
    expect(fetch).toHaveBeenCalledWith("/x", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"a":1}',
    });
  });
});

describe("postStream", () => {
  const streamOf = (parts) => {
    const enc = new TextEncoder();
    let i = 0;
    return { ok: true, body: { getReader: () => ({ read: () => Promise.resolve(i < parts.length ? { done: false, value: enc.encode(parts[i++]) } : { done: true }) }) } };
  };

  test("passes each decoded chunk to onChunk in order", async () => {
    fetch.mockResolvedValue(streamOf(["ab", "cd"]));
    const onChunk = jest.fn();
    await api.postStream("/s", {}, onChunk);
    expect(onChunk.mock.calls.map((c) => c[0])).toEqual(["ab", "cd"]);
  });
  test("a multi-byte character split across chunks is decoded intact", async () => {
    const bytes = new TextEncoder().encode("é"); // 2 bytes
    let i = 0;
    const parts = [bytes.slice(0, 1), bytes.slice(1)];
    fetch.mockResolvedValue({ ok: true, body: { getReader: () => ({ read: () => Promise.resolve(i < 2 ? { done: false, value: parts[i++] } : { done: true }) }) } });
    const out = [];
    await api.postStream("/s", {}, (c) => out.push(c));
    expect(out.join("")).toBe("é");
  });
  test("an abort is silent", async () => {
    const err = new Error("aborted"); err.name = "AbortError";
    fetch.mockRejectedValue(err);
    await expect(api.postStream("/s", {}, jest.fn())).resolves.toBeUndefined();
    expect(toast.error).not.toHaveBeenCalled();
  });
  test("a network error rejects without a toast", async () => {
    fetch.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.postStream("/s", {}, jest.fn())).rejects.toThrow("Failed to fetch");
    expect(toast.error).not.toHaveBeenCalled();
  });
  test("a non-ok response rejects with the server message and detail", async () => {
    fetch.mockResolvedValue(jsonResponse({ ok: false, message: "An unexpected error occurred", error: "fetch failed" }, false));
    await expect(api.postStream("/s", {}, jest.fn())).rejects.toThrow("An unexpected error occurred: fetch failed");
    expect(toast.error).not.toHaveBeenCalled();
  });
  test("a non-ok response that is not JSON falls back to the status text", async () => {
    fetch.mockResolvedValue({ ok: false, statusText: "Bad Gateway", status: 502, json: () => Promise.reject(new Error("not json")) });
    await expect(api.postStream("/s", {}, jest.fn())).rejects.toThrow("Bad Gateway");
  });
  test("a failure while reading the stream rejects", async () => {
    fetch.mockResolvedValue({ ok: true, body: { getReader: () => ({ read: () => Promise.reject(new Error("reset")) }) } });
    await expect(api.postStream("/s", {}, jest.fn())).rejects.toThrow("reset");
  });
});

describe("get with silent", () => {
  test("a failed response rejects without a toast", async () => {
    fetch.mockResolvedValue(jsonResponse({ message: "nope" }, false));
    await expect(api.get("/x", { silent: true })).rejects.toBe("nope");
    expect(toast.error).not.toHaveBeenCalled();
  });
  test("a network error rejects without a toast", async () => {
    fetch.mockRejectedValue(new Error("offline"));
    await expect(api.get("/x", { silent: true })).rejects.toThrow("offline");
    expect(toast.error).not.toHaveBeenCalled();
  });
  test("a success message is not toasted", async () => {
    fetch.mockResolvedValue(jsonResponse({ ok: true, message: "hi", data: 1 }));
    await expect(api.get("/x", { silent: true })).resolves.toBe(1);
    expect(toast.success).not.toHaveBeenCalled();
  });
});
