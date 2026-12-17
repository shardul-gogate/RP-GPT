import PromptPreviewModal from "./PromptPreviewModal";
import { contextIncluded, contextCut, contextRefused, contextWarning, contextEmpty, summaryPending, noop } from "../stories/fixtures";

export default { title: "Screens/Prompt preview" };
const preview = (props) => ({ render: () => <PromptPreviewModal closeModal={noop} {...props} /> });
export const Included = preview({ context: contextIncluded });
export const Cut = preview({ context: contextCut });
export const Refused = preview({ context: contextRefused });
export const Warning = preview({ context: contextWarning });
export const Empty = preview({ context: contextEmpty });
export const WhileStreamingWithPendingSummary = preview({ context: contextIncluded, streaming: true, pendingSummary: summaryPending });
