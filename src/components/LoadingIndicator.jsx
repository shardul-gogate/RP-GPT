import { IconButton } from "./ui/Button";

// Shown while a reply is written: a turning ring with a Stop button in its middle.
export default function LoadingIndicator({ onStop }) {
  return <IconButton className="loading-indicator" icon="stop" label="Stop Generating" onClick={onStop} />;
}
