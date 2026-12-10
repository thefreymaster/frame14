import { useState } from "react";
import { Flex, IconButton, Textarea } from "@chakra-ui/react";
import { IoArrowForward, IoStop } from "react-icons/io5";
import { MAX_QUESTION } from "../lib/assistChat";

/**
 * Where a question is typed, on the Chat page and in the header's chat
 * dialog (0.183.0): a field that grows
 * with what is in it, and beside it Send — or Stop, while a reply is on its
 * way. Enter sends and Shift+Enter starts a new line; a phone's keyboard
 * says Send on its key. The field stays open while a reply comes, so the
 * next question can be typed, and Send waits for the reply to be done. Its type
 * is a whole rem, as every field's is: under 16px an iPhone zooms in on it.
 */
export function ChatComposer({
  busy,
  disabled,
  onSend,
  onStop,
  inputRef,
  assistant,
}: {
  busy: boolean;
  /** Nobody to ask: the pipeline is missing or Home Assistant is away. */
  disabled: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  /** The field, for a dialog to put the focus in as it opens. */
  inputRef?: React.Ref<HTMLTextAreaElement>;
  /** Who answers, for the placeholder ("Ask Jetson…"; lib/assistantName). */
  assistant?: string;
}) {
  const [draft, setDraft] = useState("");
  const ready = !busy && !disabled && draft.trim() !== "";

  const send = () => {
    if (!ready) return;
    onSend(draft);
    setDraft("");
  };

  return (
    <Flex
      as="form"
      gap="2"
      align="end"
      pt="3"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      data-chat-composer=""
    >
      <Textarea
        ref={inputRef}
        size="lg"
        rows={1}
        autoresize
        maxH="10rem"
        resize="none"
        value={draft}
        maxLength={MAX_QUESTION}
        disabled={disabled}
        placeholder={disabled ? "Nobody to ask right now" : `Ask ${assistant ?? "the house"}…`}
        aria-label="Message"
        enterKeyHint="send"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          // Not while an input method is composing a word: its Enter is the word's.
          if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing)
            return;
          e.preventDefault();
          send();
        }}
      />
      {busy ? (
        <IconButton
          type="button"
          size="xl"
          variant="subtle"
          aria-label="Stop"
          onClick={onStop}
        >
          <IoStop />
        </IconButton>
      ) : (
        <IconButton
          type="submit"
          size="xl"
          variant="solid"
          aria-label="Send"
          disabled={!ready}
        >
          <IoArrowForward />
        </IconButton>
      )}
    </Flex>
  );
}
