import { useState } from "react";
import UserInput from "./UserInput";
import { noop } from "../stories/fixtures";

// The input row with the Reply length select (V2-S15). On a phone (a window of 700px or less) the select takes its own row above the four icons.
export default { title: "Screens/Input row", component: UserInput, parameters: { layout: "padded" } };

const Row = ({ replyLength, numPredict }) => {
  const [value, setValue] = useState(replyLength);
  return <UserInput value="" onChange={noop} placeholder="Describe your action or dialogue" onSend={noop} eraseLastMessage={noop} retry={noop} continueChat={noop} replyLength={value} onReplyLength={setValue} numPredict={numPredict} />;
};

export const Normal = { render: () => <Row replyLength="normal" numPredict={2000} /> };
export const VeryLongWithHint = { render: () => <Row replyLength="very_long" numPredict={256} /> };
