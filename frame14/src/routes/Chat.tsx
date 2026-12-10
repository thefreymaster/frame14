import { Flex } from "@chakra-ui/react";
import { IoChatbubblesOutline } from "react-icons/io5";
import { Board } from "../components/Board";
import { ChatConversation } from "../components/ChatConversation";
import { NewChatButton } from "../components/NewChatButton";
import { PageHeader } from "../components/PageHeader";
import { PageShell } from "../components/PageShell";
import { PAGE_GUTTER } from "../lib/navMetrics";

/**
 * A conversation in writing with the voice pipeline's assistant (0.183.0,
 * "Add the ability to chat with the local ai model that the voice pipeline
 * uses"): the same pipeline the mic runs — `assist_pipeline_id`, else Home
 * Assistant's preferred — run from its text, so the same agent answers, with
 * its tools and its local intents, and nothing is heard or spoken. Its reply
 * is drawn as it is written (lib/assistChat, POST /api/assist/chat). The
 * header's chat button opens the same store in a dialog from any page
 * (ChatButton), a new conversation each tap — so this page shows the
 * dialog's last one.
 *
 * The page holds the screen on every device — a remote's pages scroll, but
 * not this one — and the conversation scrolls in its card, the composer at
 * the card's foot, over the bottom bar. It is this device's own, kept on it
 * through a reload: a frame's tap on its nav entry moves no other frame
 * (LandscapeNav's LOCAL_ONLY_PATHS), and a remote has the entry once it is
 * turned on in Settings. New chat starts afresh.
 */
export function Chat() {
  return (
    <PageShell>
      <Flex
        direction="column"
        gap="gutter"
        // The page's height exactly (what is left between the header and the
        // bar), wherever the layout would let a page grow.
        h={`calc(var(--page-height, 100dvh) - 2 * ${PAGE_GUTTER})`}
        data-chat=""
      >
        <PageHeader
          icon={<IoChatbubblesOutline />}
          title="Chat"
          actions={<NewChatButton />}
        />
        <Board fill>
          <ChatConversation />
        </Board>
      </Flex>
    </PageShell>
  );
}
