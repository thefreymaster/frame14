import { IconButton } from "@chakra-ui/react";
import { IoMic } from "react-icons/io5";
import { useAssistantName } from "../hooks/useAssistConfig";
import type { VoiceState } from "../lib/voiceAssist";
import { Tooltip } from "./ui/tooltip";

/**
 * The mic button, on every view: you walk up to the panel and talk. A plain
 * button at the right of StatusBanner, after the status icons (before the
 * clock on a desktop), on every device, with the tiles' small corner as
 * every button has (0.169.1). A tooltip says what a tap does: talk to the
 * assistant, by the pipeline's name ("Talk to Jetson", 0.183.2 —
 * lib/assistantName; "the house" without one), which is the button's name
 * too, or, while a question is under way, stop it (on a pointer's hover or
 * a keyboard's focus; a touch only taps).
 */
export function VoiceAssistButton({
  onTap,
  state,
}: {
  onTap: () => void;
  state: VoiceState;
}) {
  const active = state !== "idle";
  const label = `Talk to ${useAssistantName() ?? "the house"}`;

  return (
    <Tooltip content={active ? "Stop" : label} showArrow>
      <IconButton
        aria-label={label}
        aria-pressed={active}
        onClick={onTap}
        variant={active ? "solid" : "subtle"}
        size="xs"
      >
        <IoMic />
      </IconButton>
    </Tooltip>
  );
}
