import { Button } from "@chakra-ui/react";
import { IoAdd } from "react-icons/io5";
import { useAssistChat } from "../hooks/useAssistChat";
import { newChat } from "../lib/assistChat";

/**
 * New chat (0.183.0): the conversation's words go and the assistant starts
 * afresh — in the Chat page's header and the chat dialog's. Nothing to do
 * before the first question.
 */
export function NewChatButton() {
  const { messages } = useAssistChat();
  return (
    <Button
      size="xs"
      variant="subtle"
      // Taller than a title row; don't let it grow the header.
      my="-1"
      onClick={newChat}
      disabled={messages.length === 0}
    >
      <IoAdd />
      New chat
    </Button>
  );
}
