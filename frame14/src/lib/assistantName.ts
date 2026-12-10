import type { AssistConfig } from "../hooks/useAssistConfig";

/**
 * Who answers, by name: the pipeline's, which is what Home Assistant calls
 * an "Assistant" (Settings → Voice assistants) and where the user names it
 * — "Jetson" here (0.183.2, "Let's have our AI for this app be called
 * Jetson. Rename the pipeline to Jetson too"; Orin in 0.183.1) — less a note
 * in brackets at its end, so "Jetson (llama.cpp)" is Jetson ("Just talk to
 * Orin not (llama.cpp)"). The conversation agent's name only for a pipeline
 * without one, as it is an integration's (llama.cpp's is its model file's).
 * Nothing for a pipeline that can't be reached: the words fall back to
 * "the house".
 */
export function assistantName(config: AssistConfig | undefined): string | undefined {
  if (!config?.enabled) return undefined;
  const pipeline = config.name?.replace(/\s*\([^()]*\)\s*$/, "").trim();
  return pipeline || config.agentName || undefined;
}
