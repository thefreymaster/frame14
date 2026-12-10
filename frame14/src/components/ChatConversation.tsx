import { useAssistChat } from "../hooks/useAssistChat";
import { useAssistConfig } from "../hooks/useAssistConfig";
import { retryChat, sendChat, stopChat } from "../lib/assistChat";
import { assistantName } from "../lib/assistantName";
import { ChatComposer } from "./ChatComposer";
import { ChatEmptyState } from "./ChatEmptyState";
import { ChatMessageList } from "./ChatMessageList";

/**
 * The conversation with the voice pipeline's assistant (0.183.0): its
 * messages, scrolling in themselves, over the field a question is typed in —
 * the Chat page's card and the header's chat dialog alike, one conversation
 * (lib/assistChat), so a question asked in one is answered in the other and
 * a reply can be answered from either. It fills the column it is put in,
 * which must have a height.
 */
export function ChatConversation({
  inputRef,
}: {
  /** The composer's field, for a dialog to focus as it opens. */
  inputRef?: React.Ref<HTMLTextAreaElement>;
}) {
  const { messages, busy, slowHint } = useAssistChat();
  const { data: config } = useAssistConfig();
  const unavailable = config != null && !config.enabled;

  return (
    <>
      <ChatMessageList
        messages={messages}
        slowHint={slowHint}
        onRetry={retryChat}
        empty={<ChatEmptyState config={config} />}
      />
      <ChatComposer
        busy={busy}
        disabled={unavailable}
        onSend={(text) => void sendChat(text)}
        onStop={stopChat}
        inputRef={inputRef}
        assistant={assistantName(config)}
      />
    </>
  );
}
