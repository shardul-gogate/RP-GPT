import { Button } from "./ui/Button";
// Shown while Ollama is unreachable. Not dismissible: it clears itself when Ollama answers.
export default function OllamaBanner({ reachable, url, serverDown, checking, onRetry }) {
  if (reachable !== false) return null;
  return (
    <div className="ollama-banner" role="alert">
      <span className="ollama-banner-text">
        {serverDown
          ? "Cannot reach the RP-GPT server. Start it (npm start in node/) and retry."
          : `Cannot reach Ollama at ${url}. Start Ollama, or set OLLAMA_URL and restart the server.`}
      </span>
      <Button className="ollama-banner-retry" onClick={onRetry} disabled={checking}>
        {checking ? "Checking…" : "Retry now"}
      </Button>
    </div>
  );
}
