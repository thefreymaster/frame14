import { useEffect, useLayoutEffect, useRef } from "react";
import { Box, Stack } from "@chakra-ui/react";
import type { ChatMessage as Message, ChatSlowHint } from "../lib/assistChat";
import { ChatMessage } from "./ChatMessage";
import { skin } from "../lib/skins";

/** Within this of the end, the list counts as at its end and follows the reply. */
const AT_END_PX = 48;

/**
 * The Chat page's messages (0.183.0), scrolling in themselves while the page
 * stands still. It keeps to its end as a reply is written, as the composer
 * grows and as the keyboard takes room — unless it has been scrolled back to
 * read, when it stays where it was put; a new question takes it to the end
 * either way.
 */
export function ChatMessageList({
  messages,
  slowHint,
  onRetry,
  empty,
}: {
  messages: Message[];
  slowHint: ChatSlowHint;
  onRetry: () => void;
  /** What the list holds before the first question. */
  empty: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const count = useRef(messages.length);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (messages.length > count.current) atEnd.current = true;
    count.current = messages.length;
    if (atEnd.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // The list's own height changes — the composer grows, a keyboard opens on
  // the frame — and its end has to stay in view.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const last = messages.at(-1);

  return (
    <Box
      ref={ref}
      flex="1"
      minH="0"
      overflowY="auto"
      overscrollBehavior="contain"
      // Room for a well's inner shadow at the list's edges.
      mx="-1"
      px="1"
      onScroll={(e) => {
        const el = e.currentTarget;
        atEnd.current =
          el.scrollHeight - el.scrollTop - el.clientHeight < AT_END_PX;
      }}
      role="log"
      aria-label="Conversation"
      data-chat-log=""
      css={skin("chatLog")}
    >
      {messages.length === 0 ? (
        <Box
          h="100%"
          display="flex"
          alignItems="center"
          justifyContent="center"
        >
          {empty}
        </Box>
      ) : (
        <Stack gap="3" py="1">
          {messages.map((m) => (
            <ChatMessage
              key={m.id}
              message={m}
              slowHint={m === last ? slowHint : "none"}
              onRetry={m === last ? onRetry : undefined}
            />
          ))}
        </Stack>
      )}
    </Box>
  );
}
