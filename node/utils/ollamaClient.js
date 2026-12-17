import { Ollama } from 'ollama';
import { Ollama_Host_URL } from './constants.js';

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

// The client's fetch refuses a URL with userinfo, so split it out and send it as Basic auth.
export const clientConfig = (raw) => {
  try {
    const u = new URL(raw);
    if (!u.username && !u.password) return { host: raw };
    const user = decodeURIComponent(u.username);
    const pass = decodeURIComponent(u.password);
    return {
      host: publicUrl(raw),
      headers: { Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString('base64')}` },
    };
  } catch {
    return { host: raw };
  }
};

// Error text that is safe to send to the browser: no userinfo in any URL, and not the configured password.
export const redact = (text) => {
  let out = String(text).replace(/(\/\/)[^\s/@]*@/g, '$1');
  try {
    const { username, password } = new URL(Ollama_Host_URL);
    for (const s of [password, decodeURIComponent(password)]) if (s) out = out.split(s).join('***');
    for (const s of [username, decodeURIComponent(username)]) if (s.length > 3) out = out.split(s).join('***');
  } catch { /* not a URL: nothing to redact */ }
  return out;
};

// One client for every route, so OLLAMA_URL is honoured everywhere (the package default only reads OLLAMA_HOST).
export default new Ollama(clientConfig(Ollama_Host_URL));

// A client of its own for one world update (V2_PLAN §1.3): abort() on it stops that call only, never a story stream or another update.
// The signal is the run's own: the ollama package only registers a request for abort() after the response headers arrive, so a signal on fetch is the
// only way to close the socket while Ollama is still reading the prompt. A caller's own init.signal is kept (both end the call).
export const createWorldClient = (signal, url = Ollama_Host_URL) => new Ollama({
  ...clientConfig(url),
  ...(signal ? { fetch: (u, init) => fetch(u, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, signal]) : signal }) } : {}),
});
