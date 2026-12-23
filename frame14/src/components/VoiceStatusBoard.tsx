import { Alert, Field, Text, VStack } from "@chakra-ui/react";
import { Board } from "./Board";
import { SectionTitle } from "./SectionTitle/SectionTitle";
import { useAssistConfig } from "../hooks/useAssistConfig";
import { useWakeWord } from "../hooks/useWakeWord";
import type { WakeSnapshot } from "../lib/voiceAssist";
import { micAvailable } from "../lib/voiceRecorder";
import { appListens } from "../lib/kiosk";
import { DataListItem, DataListRoot } from "./ui/data-list";
import { Switch } from "./ui/switch";
import { IoMicOutline } from "react-icons/io5";

function Notice({
  status,
  title,
  children,
}: {
  status: "warning" | "error" | "info";
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <Alert.Root status={status} borderRadius="sm">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{title}</Alert.Title>
        {children && <Alert.Description>{children}</Alert.Description>}
      </Alert.Content>
    </Alert.Root>
  );
}

/** How this device's listening for the wake word is going, in words. */
function wakeStatusText({ status, message }: WakeSnapshot, word: string, appHears: boolean): string {
  switch (status) {
    case "listening":
      return `Listening for “${word}”.`;
    case "waiting-for-tap":
      return "Tap the screen once to start listening: the browser holds the microphone's sound back until the page is touched. (In Fully Kiosk, its autoplay setting lifts that.)";
    case "paused":
      return appHears
        ? "Paused while another app is on the screen."
        : "Paused while the page isn't on the screen.";
    case "error":
      return message ?? "Not listening.";
    default:
      return "Starting the microphone…";
  }
}

/**
 * Voice diagnostics, and this device's wake word.
 *
 * The pipeline is chosen in the addon's configuration, not here — this exists so
 * a mistyped id or a missing microphone shows up somewhere, instead of the mic
 * button just silently never appearing. Since 0.184.0 it is also where a
 * device is set to listen for the pipeline's wake word (lib/wakeWord): its
 * own choice, off until turned on, with how the listening is going under it.
 */
export function VoiceStatusBoard() {
  const { data, isPending } = useAssistConfig();
  const hasMic = micAvailable();
  const appHears = appListens();
  const wake = useWakeWord();
  const word = data?.wakeWord?.name ?? data?.wakeWord?.id ?? null;

  return (
    <Board
      // Folds to its header, as every card of Settings' Display and Device
      // tabs does (0.172.0), and starts out folded (0.173.0).
      collapsible
      storageKey="settings-voice"
      defaultOpen={false}
      title={<SectionTitle icon={<IoMicOutline />}>Voice</SectionTitle>}
    >
      <VStack align="stretch" gap="4">
        {isPending && <Text color="fg.muted">Checking…</Text>}

        {!isPending && data?.enabled && (
          <>
            <DataListRoot orientation="horizontal">
              <DataListItem label="Pipeline" value={data.name ?? "—"} />
              <DataListItem
                label="Speech to text"
                value={data.sttEngine ?? "—"}
              />
              <DataListItem
                label="Assistant"
                value={data.conversationEngine ?? "—"}
              />
              <DataListItem label="Voice" value={data.ttsEngine ?? "—"} />
              <DataListItem label="Wake word" value={word ?? "None"} />
              {data.speaker && (
                <DataListItem label="Also plays on" value={data.speaker} />
              )}
            </DataListRoot>
            {data.usingPreferred && (
              <Text textStyle="sm" color="fg.muted">
                Using Home Assistant's preferred pipeline. Set
                `assist_pipeline_id` in the addon configuration to pin a
                specific one.
              </Text>
            )}
            <Field.Root disabled={!(hasMic || appHears) || !word}>
              <Switch
                checked={wake.on}
                onCheckedChange={(e) => wake.setOn(e.checked)}
                data-wake-switch=""
              >
                {word ? `Listen for “${word}”` : "Listen for the wake word"}
              </Switch>
              <Field.HelperText>
                {!word
                  ? "The voice pipeline has no wake word. Pick one for it in Home Assistant's Voice assistants settings."
                  : appHears
                    ? "On this device: the Frame14 app keeps the tablet's microphone on, with the screen off as well, and Home Assistant listens for the word in what it hears. The word turns the screen on. Say it, then what you want, as after a tap on the mic."
                    : "On this device: its microphone stays on while the page is on the screen, and Home Assistant listens for the word in what it hears. Say it, then what you want, as after a tap on the mic."}
              </Field.HelperText>
              {wake.on && word && wake.status !== "off" && (
                <Text
                  textStyle="sm"
                  color={wake.status === "error" ? "fg.error" : "fg.muted"}
                  data-wake-status={wake.status}
                >
                  {wakeStatusText(wake, word, appHears)}
                </Text>
              )}
            </Field.Root>
          </>
        )}

        {!isPending && data?.error === "unknown_pipeline" && (
          <Notice
            status="warning"
            title="No pipeline matches the configured id."
          >
            <Text as="span" display="block">
              Configured: {data.configuredId || "(empty)"}
            </Text>
            {!!data.available?.length && (
              <>
                <Text as="span" display="block" mt="2">
                  Available:
                </Text>
                {data.available.map((p) => (
                  <Text as="span" display="block" key={p.id}>
                    {p.name} — {p.id}
                  </Text>
                ))}
              </>
            )}
          </Notice>
        )}

        {!isPending && data?.error === "ha_unreachable" && (
          <Notice
            status="error"
            title="Home Assistant isn't reachable, so voice is unavailable."
          />
        )}

        {!hasMic && (
          <Notice
            status="info"
            title="This device has no microphone available."
          >
            The button needs an https connection and microphone permission.
          </Notice>
        )}
      </VStack>
    </Board>
  );
}
