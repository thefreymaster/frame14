import { IoChatbubblesOutline, IoWarningOutline } from "react-icons/io5";
import type { AssistConfig } from "../hooks/useAssistConfig";
import { assistantName } from "../lib/assistantName";
import { EmptyState } from "./ui/empty-state";

/**
 * The Chat page before its first question (0.183.0): who answers — the
 * assistant the mic talks to, by name (lib/assistantName: "Talk to Jetson",
 * 0.183.2) — or, when the pipeline can't be reached, why there is nobody to
 * ask.
 */
export function ChatEmptyState({
  config,
}: {
  config: AssistConfig | undefined;
}) {
  if (config?.error === "unknown_pipeline")
    return (
      <EmptyState
        icon={<IoWarningOutline />}
        title="The voice pipeline is missing"
        description="No pipeline in Home Assistant matches the add-on's assist_pipeline_id. Settings › Voice lists the ones there are."
        data-chat-empty="unavailable"
      />
    );
  if (config?.error === "ha_unreachable")
    return (
      <EmptyState
        icon={<IoWarningOutline />}
        title="Home Assistant isn't reachable"
        description="The chat comes back when it is."
        data-chat-empty="unavailable"
      />
    );

  const who = assistantName(config);
  return (
    <EmptyState
      icon={<IoChatbubblesOutline />}
      title={who ? `Talk to ${who}` : "Ask the house"}
      description={
        who
          ? "The assistant the mic uses. Ask it something, or tell it what to do."
          : "Talk to the assistant the mic uses. Ask it something, or tell it what to do."
      }
      data-chat-empty="ready"
    />
  );
}
