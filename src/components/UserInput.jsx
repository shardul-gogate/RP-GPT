import { useRef, useEffect } from "react";
import { InputIcon } from "./InputIcon";
import { TextArea } from "./ui/Fields";
import ReplyLengthSelect from "./ReplyLengthSelect";
import { InputIconEnum } from "../utils/enums";

export default function UserInput({ value, onChange, placeholder, onSend, eraseLastMessage, retry, continueChat, replyLength, onReplyLength, numPredict }) {
  const textareaRef = useRef(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = textareaRef.current.scrollHeight + "px";
    }
  }, [value]);

  return (
    <div className="user-input-area">
      <TextArea
        className="user-input"
        ref={textareaRef}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Your action"
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSend();
          }
        }}
      />
      <div className="game-state">
        {onReplyLength && <ReplyLengthSelect value={replyLength} onChange={onReplyLength} numPredict={numPredict} />}
        <div className="user-input-icons">
          <InputIcon icon={InputIconEnum.SEND} onClick={onSend} />
          <InputIcon icon={InputIconEnum.DELETE}  onClick={eraseLastMessage} />
          <InputIcon icon={InputIconEnum.REGENERATE} onClick={retry} />
          <InputIcon icon={InputIconEnum.CONTINUE} onClick={continueChat} />
        </div>
      </div>
    </div>
  );
}
