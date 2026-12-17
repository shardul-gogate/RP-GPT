import OllamaBanner from "./OllamaBanner";
import { noop } from "../stories/fixtures";

export default { title: "Screens/Ollama banner", parameters: { layout: "padded" } };
export const Unreachable = { render: () => <OllamaBanner reachable={false} url="http://localhost:11434" serverDown={false} checking={false} onRetry={noop} /> };
export const Checking = { render: () => <OllamaBanner reachable={false} url="http://localhost:11434" serverDown={false} checking onRetry={noop} /> };
export const ServerDown = { render: () => <OllamaBanner reachable={false} url="" serverDown checking={false} onRetry={noop} /> };
