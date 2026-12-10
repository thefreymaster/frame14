import { useRef } from "react";
import { Box, IconButton, Portal } from "@chakra-ui/react";
import { IoChatbubblesOutline, IoClose } from "react-icons/io5";
import { useBottomDrawer } from "../hooks/useBottomDrawer";
import { useDesktop } from "../hooks/useDesktop";
import { PAGE_GUTTER } from "../lib/navMetrics";
import { ChatConversation } from "./ChatConversation";
import * as Modal from "./Modal";
import { NewChatButton } from "./NewChatButton";
import { SectionTitle } from "./SectionTitle/SectionTitle";

/**
 * How tall the sheet is: a conversation needs a height to scroll in, and a
 * sheet is as tall as its content — never the whole screen (Modal: SHEET_MAX_H
 * still caps it a gutter short of the status bar).
 */
const SHEET_H = "85dvh";

/**
 * The conversation with the voice pipeline's assistant in a dialog, from the
 * header's chat button on any page (0.183.0, "Add a chat icon to the header
 * that opens a chat dialog. Allow for on going chat so you can respond to a
 * response"): the Chat page's own conversation (ChatConversation, one
 * store), so a reply can be answered here or there, and it is still there
 * the next time the dialog opens. A sheet from the bottom on a phone and the
 * frame, `SHEET_H` tall, swiped down to close; on a desktop a panel down the
 * right edge (Modal's `side`, as the weather and energy details are), the
 * page still in view beside it.
 *
 * On a desktop it opens with the focus in the field, ready to type; on a
 * touch screen on the panel itself, so the keyboard doesn't cover the
 * conversation before anyone asked for it.
 */
export function ChatDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const sheet = useBottomDrawer();
  const desktop = useDesktop();
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const inset = (side: string) =>
    sheet
      ? undefined
      : `calc(env(safe-area-inset-${side}, 0px) + ${PAGE_GUTTER})`;

  return (
    <Modal.Root
      open={open}
      onOpenChange={(e) => {
        if (!e.open) onClose();
      }}
      side
      size="lg"
      initialFocusEl={() =>
        desktop ? inputRef.current : contentRef.current
      }
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Modal.Backdrop />
        <Modal.Positioner
          pt={inset("top")}
          pb={inset("bottom")}
          pl={inset("left")}
          pr={inset("right")}
        >
          <Modal.Content
            ref={contentRef}
            h={sheet ? SHEET_H : "100%"}
            maxH={sheet ? undefined : "100%"}
            data-chat-dialog=""
          >
            <Modal.Header alignItems="center" gap="3">
              <Box flex="1" minW="0">
                <Modal.Title>
                  <SectionTitle icon={<IoChatbubblesOutline />}>Chat</SectionTitle>
                </Modal.Title>
              </Box>
              <NewChatButton />
              <Modal.CloseTrigger asChild inRow>
                <IconButton aria-label="Close" variant="subtle" size="xs">
                  <IoClose />
                </IconButton>
              </Modal.CloseTrigger>
            </Modal.Header>
            <Modal.Body
              display="flex"
              flexDirection="column"
              minH="0"
              // The messages scroll in themselves; the body doesn't.
              overflow="hidden"
              pb="4"
            >
              <ChatConversation inputRef={inputRef} />
            </Modal.Body>
          </Modal.Content>
        </Modal.Positioner>
      </Portal>
    </Modal.Root>
  );
}
