import { useQuery } from "@tanstack/react-query";
import { assistantName } from "../lib/assistantName";

export interface AssistConfig {
  enabled: boolean;
  error?: "unknown_pipeline" | "ha_unreachable";
  pipelineId?: string;
  name?: string;
  language?: string;
  sttEngine?: string;
  ttsEngine?: string;
  conversationEngine?: string;
  /** The agent's name in Home Assistant, for the Chat page (0.183.0). */
  agentName?: string | null;
  /**
   * The pipeline's wake word (0.184.0): what a device listening for it
   * listens for, and how it is said ("Hey Jarvis"). Null without an engine.
   */
  wakeWord?: { entity: string; id: string | null; name: string | null } | null;
  usingPreferred?: boolean;
  speaker?: string | null;
  configuredId?: string;
  available?: { id: string; name: string }[];
}

async function fetchAssistConfig(): Promise<AssistConfig> {
  const res = await fetch("/api/assist/config");
  if (!res.ok) throw new Error(`Assist config fetch failed: ${res.status}`);
  return res.json() as Promise<AssistConfig>;
}

export function useAssistConfig() {
  return useQuery<AssistConfig>({
    queryKey: ["assist-config"],
    queryFn: fetchAssistConfig,
    staleTime: Infinity,
  });
}

/** The assistant's name, the pipeline's (lib/assistantName): "Jetson". */
export function useAssistantName(): string | undefined {
  const { data } = useAssistConfig();
  return assistantName(data);
}
