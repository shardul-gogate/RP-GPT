import defaultClient, { publicUrl, redact } from '../utils/ollamaClient.js';

export { publicUrl };
import { ApiPaths, Ollama_Host_URL } from '../utils/constants.js';

// Running generations by the client's stream id, so Stop ends only its own.
// Each entry is { stream, stopped }; stopped means Stop arrived before ollama.generate returned its stream.
const activeStreams = new Map();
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

  app.post(ApiPaths.Api_Ollama_Generate_Stream, async (req, res) => {
    const { prompt, model, system, options, streamId } = req.body ?? {};
    if (!validStreamId(streamId)) {
      return res.status(400).json({ ok: false, message: 'A streamId is required.' });
    }
    if (activeStreams.has(streamId)) {
      return res.status(409).json({ ok: false, message: 'That streamId is already running.' });
    }
    const entry = { stream: null, stopped: false };
    activeStreams.set(streamId, entry);

    try {
      const payload = {
        model,
        prompt,
        system,
        options,
        stream: true,
        think: false
      };

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const stream = await ollama.generate(payload);
      entry.stream = stream;
      if (entry.stopped) stream.abort();

      for await (const chunk of stream) {
        res.write(JSON.stringify(chunk) + '\n');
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
        console.error("An error occurred after headers were sent:", err);
        res.end(); // End the stream
      }
    } finally {
      activeStreams.delete(streamId);
    }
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
