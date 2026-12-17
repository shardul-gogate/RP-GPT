import defaultClient, { publicUrl, redact } from '../utils/ollamaClient.js';

export { publicUrl };
import { ApiPaths, Ollama_Host_URL } from '../utils/constants.js';

// Running generations by the client's stream id, so Stop ends only its own.
// Each entry is { stream, stopped }; stopped means Stop arrived before ollama.generate returned its stream.
const activeStreams = new Map();
const ChatRoles = ['system', 'user', 'assistant'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// Returns an error message or null. The last message must be the player's (a real or hidden Continue line), never the assistant's.
const validateChatBody = (model, messages, options) => {
  if (typeof model !== 'string' || model.trim() === '') return 'A model is required.';
  if (!Array.isArray(messages) || messages.length === 0) return 'messages must be a non-empty array.';
  for (const m of messages) {
    if (!isObject(m) || !ChatRoles.includes(m.role) || typeof m.content !== 'string') {
      return 'Every message needs a role (system, user or assistant) and text content.';
    }
  }
  if (messages[messages.length - 1].role !== 'user') return 'The last message must be a user message.';
  if (options !== undefined && !isObject(options)) return 'options must be an object.';
  return null;
};
// Only the options the Settings screen can set; wrong types are dropped, not rejected.
const IntOptions = ['num_ctx', 'num_predict', 'top_k', 'repeat_last_n', 'seed'];
const NumOptions = ['temperature', 'top_p', 'repeat_penalty'];
const cleanOptions = (options) => {
  if (!isObject(options)) return undefined;
  const out = {};
  for (const k of IntOptions) if (Number.isInteger(options[k])) out[k] = options[k];
  for (const k of NumOptions) if (Number.isFinite(options[k])) out[k] = options[k];
  const { stop } = options;
  if (typeof stop === 'string') out.stop = stop;
  else if (Array.isArray(stop) && stop.every((x) => typeof x === 'string')) out.stop = stop;
  return out;
};
// Load Game ends every running story stream (V2_PLAN §7). Each client request then finishes as if the player had pressed Stop.
export const cancelAllStreams = () => {
  for (const entry of activeStreams.values()) { entry.stopped = true; entry.stream?.abort(); }
};
const validStreamId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 100;

// client and healthTimeoutMs are injectable so tests need no network.
export default function register(app, { client = defaultClient, healthTimeoutMs = 2000 } = {}) {
  const ollama = client;

  app.get(ApiPaths.Api_Ollama_Health, async (_req, res) => {
    let timer;
    let reachable = false;
    try {
      await Promise.race([
        ollama.list(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), healthTimeoutMs); }),
      ]);
      reachable = true;
    } catch {
      // Unreachable is an answer, not a failure of this endpoint.
    } finally {
      clearTimeout(timer);
    }
    res.json({ ok: true, data: { reachable, url: publicUrl(Ollama_Host_URL) } });
  });

  app.get(ApiPaths.Api_Ollama_Models, async (_req, res) => {
    try {
      const response = await ollama.list();
      res.json({
        ok: true,
        message: 'Ollama models retrieved successfully',
        data: response.models,
      });
    } catch (err) {
      res.status(500).json({
        ok: false,
        message: 'Failed to retrieve Ollama models. Is Ollama running?',
        error: redact(err.message),
      });
    }
  });

  // Shared by both stream routes. start(stream payload) returns Ollama's stream; every chunk goes out as one JSON line.
  // Each entry in activeStreams is { stream, stopped }; stopped means Stop arrived before start() returned its stream.
  const runStream = async (req, res, start, mapChunk = (c) => c) => {
    const { streamId } = req.body ?? {};
    if (!validStreamId(streamId)) {
      return res.status(400).json({ ok: false, message: 'A streamId is required.' });
    }
    if (activeStreams.has(streamId)) {
      return res.status(409).json({ ok: false, message: 'That streamId is already running.' });
    }
    const entry = { stream: null, stopped: false };
    activeStreams.set(streamId, entry);

    try {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      // Client left (refresh, closed tab): stop Ollama and free the streamId. A finished response is left alone.
      res.on('close', () => {
        if (res.writableFinished) return;
        entry.stopped = true;
        entry.stream?.abort();
      });

      const stream = await start();
      entry.stream = stream;
      if (entry.stopped) stream.abort();

      for await (const chunk of stream) {
        res.write(JSON.stringify(mapChunk(chunk)) + '\n');
      }

      res.end();

    } catch (err) {
      // This will not be sent to the client if headers are already sent
      if (!res.headersSent) {
        return res
          .status(500)
          .json({
            ok: false,
            message: "An unexpected error occurred",
            error: redact(err.message),
          });
      } else {
        console.error("An error occurred after headers were sent:", redact(err.message));
        res.end(); // End the stream
      }
    } finally {
      activeStreams.delete(streamId);
    }
  };

  app.post(ApiPaths.Api_Ollama_Generate_Stream, (req, res) => {
    const { prompt, model, system, options } = req.body ?? {};
    return runStream(req, res, () => ollama.generate({ model, prompt, system, options: cleanOptions(options), stream: true, think: false }));
  });

  // Story turns: roles in, newline-delimited chunks out ({ message: { content }, done }). Thinking text is dropped.
  app.post(ApiPaths.Api_Ollama_Chat_Stream, (req, res) => {
    const { model, messages, options } = req.body ?? {};
    const invalid = validateChatBody(model, messages, options);
    if (invalid) return res.status(400).json({ ok: false, message: invalid });
    return runStream(
      req, res,
      () => ollama.chat({ model, messages: messages.map(({ role, content }) => ({ role, content })), options: cleanOptions(options), stream: true, think: false }),
      (chunk) => {
        if (!chunk?.message || !('thinking' in chunk.message)) return chunk;
        const { thinking: _dropped, ...message } = chunk.message;
        return { ...chunk, message };
      },
    );
  });

  app.post(ApiPaths.Api_Ollama_Stop, (req, res) => {
    const { streamId } = req.body ?? {};
    if (!validStreamId(streamId)) {
      return res.status(400).json({ ok: false, message: 'A streamId is required.' });
    }
    // An unknown id is fine: the generation may have just ended.
    const entry = activeStreams.get(streamId);
    if (entry) {
      entry.stopped = true;
      entry.stream?.abort();
    }
    res.json({
      ok: true,
      message: 'Generation stopped',
    });
  });
}
