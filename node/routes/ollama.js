import defaultClient from '../utils/ollamaClient.js';
import { ApiPaths, Ollama_Host_URL } from '../utils/constants.js';

let activeStream = null;

// The URL shown to the user: credentials, if any were put in OLLAMA_URL, are removed.
export const publicUrl = (raw) => {
  try {
    const u = new URL(raw);
    u.username = '';
    u.password = '';
    return u.toString().replace(/\/$/, '');
  } catch {
    return 'invalid OLLAMA_URL';
  }
};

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
        error: err.message,
      });
    }
  });

  app.post(ApiPaths.Api_Ollama_Generate_Stream, async (req, res) => {
    const { prompt, model, system, options } = req.body;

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
      activeStream = stream;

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
            error: err.message,
          });
      } else {
        console.error("An error occurred after headers were sent:", err);
        res.end(); // End the stream
      }
    } finally {
      activeStream = null;
    }
  });

  app.post(ApiPaths.Api_Ollama_Stop, (_req, res) => {
    activeStream?.abort();
    res.json({
      ok: true,
      message: 'Generation stopped',
    });
  });
}
