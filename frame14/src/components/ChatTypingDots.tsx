import { keyframes } from "@emotion/react";
import { Box, HStack } from "@chakra-ui/react";
import { skin } from "../lib/skins";

// Each dot brightens and rises a little in turn: opacity and transform alone.
const bob = keyframes`
  0%, 60%, 100% { opacity: 0.35; transform: translateY(0); }
  30% { opacity: 1; transform: translateY(-0.2em); }
`;

/** A turn of the three dots, and how far apart they set out. */
const TURN_MS = 1200;
const STAGGER_MS = 160;

/**
 * The Chat page's reply before its first word (0.183.0): three dots, each
 * bobbing in turn. Still, at half strength, under reduced motion.
 */
export function ChatTypingDots() {
  return (
    <HStack
      gap="1"
      h="1.5em"
      align="center"
      role="status"
      aria-label="The assistant is writing"
      data-chat-typing=""
      css={skin("typingDots")}
    >
      {[0, 1, 2].map((i) => (
        <Box
          key={i}
          boxSize="0.45em"
          borderRadius="full"
          bg="fg.muted"
          opacity="0.35"
          animation={`${bob} ${TURN_MS}ms ease-in-out ${i * STAGGER_MS}ms infinite`}
          _motionReduce={{ animation: "none", opacity: 0.6 }}
        />
      ))}
    </HStack>
  );
}
