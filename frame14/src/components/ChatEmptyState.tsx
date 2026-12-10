import { IoChatbubblesOutline, IoWarningOutline } from "react-icons/io5";
import type { AssistConfig } from "../hooks/useAssistConfig";
import { EmptyState } from "./ui/empty-state";

/**
 * Who answers, by name: the pipeline's, which is what Home Assistant calls
 * an "Assistant" (Settings → Voice assistants) and where the user names it
 * (0.183.1, the user: "Call the AI Orin") — less a note in brackets at its
 * end, so "Orin (llama.cpp)" is Orin ("Just talk to Orin not (llama.cpp)").
 * The conversation agent's name only for a pipeline without one, as it is
 * an integration's (llama.cpp's is its model file's).
 */
function assistantName(config: AssistConfig | undefined): string | undefined {
  const pipeline = config?.name?.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return pipeline || config?.agentName || undefined;
}

/**
 * The Chat page before its first question (0.183.0): who answers — the
 * assistant the mic talks to, by name (`assistantName`) — or, when the
 * pipeline can't be reached, why there is nobody to ask.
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
      title="Ask the house"
      description={
        who
          ? `Talk to ${who}, the assistant the mic uses. Ask it something, or tell it what to do.`
          : "Talk to the assistant the mic uses. Ask it something, or tell it what to do."
      }
      data-chat-empty="ready"
    />
  );
}
