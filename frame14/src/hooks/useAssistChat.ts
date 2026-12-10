import { useSyncExternalStore } from "react";
import {
  getChatSnapshot,
  subscribeChat,
  type ChatSnapshot,
} from "../lib/assistChat";

/** This device's conversation with the voice pipeline's assistant (lib/assistChat). */
export function useAssistChat(): ChatSnapshot {
  return useSyncExternalStore(subscribeChat, getChatSnapshot);
}
