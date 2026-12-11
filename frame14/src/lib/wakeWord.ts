/**
 * Whether this device listens for the wake word (0.184.0): its own choice,
 * kept on it (localStorage `wake-word`), and off until it is turned on — a
 * microphone open all day is for the device that is asked to, the kitchen's
 * frame, not every phone that opens the page. Layout hands it, with the
 * pipeline's word and a microphone, to lib/voiceAssist's `setWakeListening`.
 */

const KEY = "wake-word";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false;
  }
}

let on = read();
const listeners = new Set<() => void>();

export function wakeWordOn(): boolean {
  return on;
}

export function setWakeWordOn(value: boolean): void {
  on = value;
  try {
    if (value) localStorage.setItem(KEY, "on");
    else localStorage.removeItem(KEY);
  } catch {
    /* a private window: this page's choice only */
  }
  for (const fn of listeners) fn();
}

export function subscribeWakeWordOn(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
