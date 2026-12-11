import { useSyncExternalStore } from "react";
import { getWakeSnapshot, subscribeWake, type WakeSnapshot } from "../lib/voiceAssist";
import { setWakeWordOn, subscribeWakeWordOn, wakeWordOn } from "../lib/wakeWord";

/**
 * This device's wake word listening (0.184.0): whether it is turned on here
 * (lib/wakeWord) and how the listening is going (lib/voiceAssist).
 */
export function useWakeWord(): WakeSnapshot & { on: boolean; setOn: (on: boolean) => void } {
  const on = useSyncExternalStore(subscribeWakeWordOn, wakeWordOn, wakeWordOn);
  const snapshot = useSyncExternalStore(subscribeWake, getWakeSnapshot, getWakeSnapshot);
  return { ...snapshot, on, setOn: setWakeWordOn };
}
