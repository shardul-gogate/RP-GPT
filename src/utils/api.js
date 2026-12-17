import toast from 'react-hot-toast';

const api = {
  // silent: no toasts (the caller shows the failure itself, e.g. the Ollama status banner).
  get: async (url, { silent = false } = {}) => {
    return fetch(url)
      .then((r) => handleResponse(r, silent))
      .catch((e) => handleError(e, silent));
  },
  post: async (url, data) => {
    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    })
      .then(handleResponse)
      .catch(handleError);
  },
  // For callers that read the failure body themselves (undo asks questions with a 409): no toast, resolves { ok, status, body }.
  postRaw: async (url, data) => {
    const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    return { ok: response.ok, status: response.status, body: await response.json().catch(() => null) };
  },
  postStream: async (url, data, onChunk, signal) => {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
        signal,
      });

      if (!response.ok) {
        throw new Error(await errorText(response));
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while(true) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }
        const chunk = decoder.decode(value, { stream: true });
        onChunk(chunk);
      }
    } catch (error) {
      if (error.name === 'AbortError') {
        return;
      }
      // No toast here: the caller (useOllama) reports the failure, so it can avoid repeating it under the banner.
      throw error;
    }
  },
  put: async (url, data) => {
    return fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    })
      .then(handleResponse)
      .catch(handleError);
  },
  delete: async (url) => {
    return fetch(url, {
      method: 'DELETE',
    })
      .then(handleResponse)
      .catch(handleError);
  },
};

// Server message (plus detail when given) from a failed response; falls back to the status text.
const errorText = async (response) => {
  const data = await response.json().catch(() => null);
  const message = (data && data.message) || response.statusText || `HTTP ${response.status}`;
  return data && data.error ? `${message}: ${data.error}` : message;
};

const handleResponse = async (response, silent = false) => {
  const data = await response.json();
  if (response.ok) {
    if (data.message && !silent) {
      toast.success(data.message);
    }
    return data.data;
  } else {
    const error = (data && data.message) || response.statusText;
    if (!silent) toast.error(error);
    return Promise.reject(error);
  }
};

const handleError = (error, silent = false) => {
  if (!silent) toast.error(error.toString());
  return Promise.reject(error);
};

export default api;
