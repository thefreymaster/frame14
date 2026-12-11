import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { pageErrors, resetStub, stub } from "./helpers";
import { STUB_URL } from "./ports";

// Listening for the wake word (0.184.0): a device turned on to listen in
// Settings' Voice card streams its microphone to the server, which runs the
// pipeline from its wake word stage — the stub's, which counts the audio it is
// sent (`GET /_stub/assist`) and hears the word when told to
// (`POST /_stub/assist/wake`), then plays the turn after it. The browser here
// has a microphone for once: Chromium's fake capture device, its permission
// given, and autoplay allowed as Fully Kiosk's setting allows it on the frame.
test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
  permissions: ["microphone"],
});

test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

type Run = {
  id: number;
  start_stage: string;
  end_stage: string;
  conversation_id: string | null;
  input: { sample_rate: number; timeout: number } | null;
  timeout: number | null;
  cancelled: boolean;
  audio_bytes: number;
  heard: boolean;
};
const listening = async (request: APIRequestContext): Promise<Run[]> =>
  ((await (await request.get(`${STUB_URL}/_stub/assist`)).json()) as Run[]).filter((r) => r.start_stage === "wake_word");

async function turnOn(page: Page) {
  await page.goto("/control/device");
  const toggle = page.locator("[data-wake-switch]");
  await expect(toggle).toContainText("Listen for “Hey Jarvis”");
  await toggle.click();
  await expect(page.locator("[data-wake-status]")).toHaveText("Listening for “Hey Jarvis”.");
}

test("a device turned on to listen streams its microphone to the wake word, and the word heard is a turn", async ({ page, request }) => {
  const errors = pageErrors(page);
  await page.goto("/control/device");
  // The pipeline's word, as its engine says it; off until it is turned on.
  await expect(page.getByText("Wake word", { exact: true })).toBeVisible();
  await expect(page.getByText("Hey Jarvis", { exact: true })).toBeVisible();
  await expect(page.locator("[data-wake-switch] input")).not.toBeChecked();
  await page.waitForTimeout(500);
  expect(await listening(request)).toEqual([]);

  await turnOn(page);
  // From the wake word stage, an hour of quiet and an hour a run, the audio
  // flowing.
  await expect.poll(async () => (await listening(request)).at(-1)?.audio_bytes ?? 0).toBeGreaterThan(8_000);
  const [run] = await listening(request);
  expect(run).toMatchObject({
    end_stage: "tts",
    input: { sample_rate: 16000, timeout: 3600 },
    timeout: 3600,
    cancelled: false,
  });

  // On every page, kept through a reload, with no tap: a run of its own.
  await page.goto("/home");
  await expect.poll(async () => (await listening(request)).length).toBe(2);
  await expect.poll(async () => (await listening(request))[1].audio_bytes).toBeGreaterThan(8_000);
  // The first went with its page.
  expect((await listening(request))[0].cancelled).toBe(true);

  // The word: the overlay opens on what was heard, the turn is answered (the
  // lights: a chime, no words), it goes, and the device listens again — in
  // the same conversation.
  await stub(request, "/_stub/assist", { delay_ms: 150 });
  await stub(request, "/_stub/assist/wake", { text: "turn on the kitchen lights" });
  const overlay = page.locator("[data-voice-overlay]");
  await expect(overlay).toBeVisible();
  await expect(overlay).toContainText("“turn on the kitchen lights”");
  await expect(overlay).toBeHidden({ timeout: 10_000 });
  await expect.poll(async () => (await listening(request)).length).toBe(3);
  const again = (await listening(request))[2];
  expect(again.conversation_id).toMatch(/^01[0-9A-Z]{24}$/);
  await expect.poll(async () => (await listening(request))[2].audio_bytes).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test("turned off, the listening run is stopped and nothing more is sent", async ({ page, request }) => {
  await turnOn(page);
  await expect.poll(async () => (await listening(request)).at(-1)?.audio_bytes ?? 0).toBeGreaterThan(0);
  await page.locator("[data-wake-switch]").click();
  await expect(page.locator("[data-wake-status]")).toHaveCount(0);
  await expect.poll(async () => (await listening(request)).at(-1)?.cancelled).toBe(true);
  const sent = (await listening(request)).at(-1)!.audio_bytes;
  await page.waitForTimeout(600);
  expect((await listening(request)).at(-1)!.audio_bytes).toBe(sent);
  expect(await listening(request)).toHaveLength(1);

  // And stays off through a reload.
  await page.reload();
  await expect(page.locator("[data-wake-switch] input")).not.toBeChecked();
  await page.waitForTimeout(500);
  expect(await listening(request)).toHaveLength(1);
});

test("a tap on the mic while listening is a turn on the same microphone, and listening comes back after it", async ({ page, request }) => {
  await turnOn(page);
  await expect.poll(async () => (await listening(request)).length).toBe(1);
  await page.goto("/home");
  await expect.poll(async () => (await listening(request)).length).toBe(2);
  await expect.poll(async () => (await listening(request))[1].audio_bytes).toBeGreaterThan(0);

  // The stub refuses a spoken turn from a tap: the overlay says so, and the
  // device puts it away by itself to listen again.
  await page.getByRole("button", { name: "Talk to Jetson" }).click();
  await expect.poll(async () => (await listening(request))[1].cancelled).toBe(true);
  const overlay = page.locator("[data-voice-overlay]");
  await expect(overlay).toContainText("Home Assistant refused to start the voice pipeline.");
  await expect(overlay).toBeHidden({ timeout: 12_000 });
  await expect.poll(async () => (await listening(request)).length).toBe(3);
});
