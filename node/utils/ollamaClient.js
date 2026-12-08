import { Ollama } from 'ollama';
import { Ollama_Host_URL } from './constants.js';

// One client for every route, so OLLAMA_URL is honoured everywhere (the package default only reads OLLAMA_HOST).
export default new Ollama({ host: Ollama_Host_URL });
