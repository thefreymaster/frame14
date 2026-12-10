import { useState } from "react";
import { IconButton } from "@chakra-ui/react";
import { IoChatbubbleEllipsesOutline } from "react-icons/io5";
import { useAssistantName } from "../hooks/useAssistConfig";
import { newChat } from "../lib/assistChat";
import { ChatDialog } from "./ChatDialog";
import { Tooltip } from "./ui/tooltip";

/**
 * The header's chat button (0.183.0), beside the mic: the voice pipeline's
 * assistant in writing, in a dialog over whatever page is up (ChatDialog).
 * Every tap starts a new conversation (0.183.1, "Clicking the chat button
 * should start a new chat each time, not retain the previous chat"): it is
 * forgotten as the dialog opens, not as it closes, so the closing panel
 * doesn't empty under the eye. Inside the dialog a reply can still be
 * answered, and the Chat page shows the dialog's last conversation (one
 * store) until the next tap. Subtle and `xs`, as the mic is;
 * a tooltip on a pointer's hover naming who answers ("Chat with Jetson",
 * 0.183.2: the pipeline's name, lib/assistantName). Layout shows it where the mic would be
 * shown but for a microphone — a working pipeline, the nav up — and not on
 * the Chat page, which is the conversation already.
 */
export function ChatButton() {
  const [open, setOpen] = useState(false);
  const who = useAssistantName() ?? "the house";
  return (
    <>
      <Tooltip content={`Chat with ${who}`} showArrow>
        <IconButton
          aria-label="Chat"
          variant="subtle"
          size="xs"
          onClick={() => {
            newChat();
            setOpen(true);
          }}
          data-header-chat=""
        >
          <IoChatbubbleEllipsesOutline />
        </IconButton>
      </Tooltip>
      <ChatDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
