import { faStop } from "@fortawesome/free-solid-svg-icons";
import { IconButton } from "./ui/Button";

// Shown while a reply is written: a turning ring with a Stop button in its middle.
export default function LoadingIndicator({ onStop }) {
  return <IconButton className="loading-indicator" icon={faStop} label="Stop Generating" onClick={onStop} />;
}
