import { useState } from "react";
import { IconButton } from "@chakra-ui/react";
import { IoChatbubbleEllipsesOutline } from "react-icons/io5";
import { ChatDialog } from "./ChatDialog";
import { Tooltip } from "./ui/tooltip";

/**
 * The header's chat button (0.183.0), beside the mic: the voice pipeline's
 * assistant in writing, in a dialog over whatever page is up (ChatDialog) —
 * the same conversation as the Chat page's. Subtle and `xs`, as the mic is;
 * a tooltip on a pointer's hover. Layout shows it where the mic would be
 * shown but for a microphone — a working pipeline, the nav up — and not on
 * the Chat page, which is the conversation already.
 */
export function ChatButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tooltip content="Chat with the house" showArrow>
        <IconButton
          aria-label="Chat"
          variant="subtle"
          size="xs"
          onClick={() => setOpen(true)}
          data-header-chat=""
        >
          <IoChatbubbleEllipsesOutline />
        </IconButton>
      </Tooltip>
      <ChatDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
