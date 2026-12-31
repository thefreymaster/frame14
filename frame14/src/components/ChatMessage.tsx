import {
  Box,
  Button,
  Card,
  Flex,
  HStack,
  Separator,
  Text,
} from "@chakra-ui/react";
import { IoAlertCircleOutline, IoRefresh } from "react-icons/io5";
import type { ChatMessage as Message, ChatSlowHint } from "../lib/assistChat";
import { ChatTypingDots } from "./ChatTypingDots";
import { Well } from "./Well";
import { skin } from "../lib/skins";

/** The voice overlay's words for a reply that's slow to come. */
const SLOW_HINT: Record<ChatSlowHint, string> = {
  none: "",
  "still-thinking": "Still thinking…",
  "waking-model":
    "The model is waking up — this can take a minute the first time.",
};

/** As wide as a message runs: most of a phone's card, a readable line on a desktop's. */
const BUBBLE_MAX_W = "min(85%, 40rem)";

/**
 * One message of the Chat page and the chat dialog (0.183.0). A question at
 * the right in the logo's bright blue; a reply at the left in a well, as what is read is
 * (pressed into the card in Embossed) — its dots until the first word, its
 * words as they are written, and what went wrong when it went wrong, with
 * Try again on the last. A question whose reply came in a new conversation
 * has a line above it saying the assistant has forgotten what came before.
 */
export function ChatMessage({
  message,
  slowHint = "none",
  onRetry,
}: {
  message: Message;
  /** For a reply still waiting for its first word. */
  slowHint?: ChatSlowHint;
  /** Offered on a failed or stopped reply (the last one). */
  onRetry?: () => void;
}) {
  if (message.role === "user")
    return (
      <>
        {message.startedOver && (
          <HStack gap="3" color="fg.muted" data-chat-started-over="">
            <Separator flex="1" />
            <Text textStyle="xs" textAlign="center" flexShrink={1}>
              New conversation — the assistant has forgotten the messages above
            </Text>
            <Separator flex="1" />
          </HStack>
        )}
        <Flex justify="end" data-chat-message="user">
          <Box
            maxW={BUBBLE_MAX_W}
            // The logo's own blue (0.183.0, the user: "Use the same bright
            // blue as the logo"). Its text is dark: white on it is under 3:1.
            bg="brand.solid"
            color="black"
            css={skin("chatQuestion")}
            borderRadius="sm"
            px="3"
            py="2"
            whiteSpace="pre-wrap"
            overflowWrap="anywhere"
          >
            {message.text}
          </Box>
        </Flex>
      </>
    );

  const { status, text } = message;
  const failed = status === "failed";
  const waiting = status === "waiting";
  const hint = waiting ? SLOW_HINT[slowHint] : "";

  return (
    <Flex
      justify="start"
      data-chat-message="assistant"
      data-chat-status={status}
      aria-busy={waiting || status === "streaming"}
    >
      <Well maxW={BUBBLE_MAX_W} minW="0">
        <Card.Body px="3" py="2" gap="2">
          {waiting && <ChatTypingDots />}
          {hint && (
            <Text textStyle="sm" color="fg.muted">
              {hint}
            </Text>
          )}
          {text && (
            <HStack
              align="start"
              gap="2"
              color={failed ? "fg.error" : undefined}
            >
              {failed && (
                <Box as="span" flexShrink={0} mt="0.2em" aria-hidden>
                  <IoAlertCircleOutline />
                </Box>
              )}
              <Text whiteSpace="pre-wrap" overflowWrap="anywhere" minW="0">
                {text}
              </Text>
            </HStack>
          )}
          {status === "stopped" && (
            <Text textStyle="sm" color="fg.muted">
              Stopped
            </Text>
          )}
          {onRetry && (failed || status === "stopped") && (
            <Box>
              <Button size="xs" variant="subtle" onClick={onRetry}>
                <IoRefresh />
                Try again
              </Button>
            </Box>
          )}
        </Card.Body>
      </Well>
    </Flex>
  );
}
