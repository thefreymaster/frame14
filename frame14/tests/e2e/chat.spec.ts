import { devices, expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { pageErrors, resetStub, settled, splashGone, stub } from "./helpers";
import { APP_URL, STUB_URL } from "./ports";

// The Chat page (0.183.0): questions typed to the voice pipeline's assistant,
// run through the same pipeline as the mic from its text stage. The stub's
// made-up agent says what it heard and how far into its conversation it is,
// a word at a time (`POST /_stub/assist` sets its pace, a failure, or forgets
// every conversation), and `GET /_stub/assist` lists the runs it was asked for.
test.beforeEach(async ({ request }) => {
  await resetStub(request);
});

type Run = { pipeline: string | null; conversation_id: string | null; text: string; start_stage: string; end_stage: string; cancelled: boolean };
const runs = async (request: APIRequestContext): Promise<Run[]> =>
  (await request.get(`${STUB_URL}/_stub/assist`)).json();

const field = (page: Page) => page.getByRole("textbox", { name: "Message" });
const questions = (page: Page) => page.locator('[data-chat-message="user"]');
const replies = (page: Page) => page.locator('[data-chat-message="assistant"]');

async function ask(page: Page, text: string) {
  await field(page).fill(text);
  await field(page).press("Enter");
}

test("a question is answered as it is written, and the next goes on with the same conversation", async ({ page, request }) => {
  const errors = pageErrors(page);
  await stub(request, "/_stub/assist", { delay_ms: 120 });
  await page.goto("/chat");
  // By the pipeline's name — Home Assistant's "Assistant" —, not its agent's
  // model file (0.183.1): the stub's "Jetson" (0.183.2), in the title and
  // the field's placeholder.
  const empty = page.locator('[data-chat-empty="ready"]');
  await expect(empty).toContainText("Talk to Jetson");
  await expect(empty).toContainText("The assistant the mic uses.");
  await expect(field(page)).toHaveAttribute("placeholder", "Ask Jetson…");
  await expect(page.getByRole("button", { name: "New chat" })).toBeDisabled();

  await ask(page, "Is the garage open?");
  await expect(field(page)).toHaveValue("");
  await expect(questions(page)).toHaveText(["Is the garage open?"]);
  const first = replies(page).first();
  const whole = "You said “Is the garage open?”. That is message 1 of this conversation.";

  // While it is written: part of it, and Stop where Send was.
  await expect(first).toHaveAttribute("data-chat-status", "streaming");
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  const part = (await first.innerText()).trim();
  expect(part.length).toBeGreaterThan(0);
  expect(part.length).toBeLessThan(whole.length);
  expect(whole.startsWith(part)).toBe(true);

  await expect(first).toHaveAttribute("data-chat-status", "done");
  await expect(first).toHaveText(whole);
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();

  await stub(request, "/_stub/assist", { delay_ms: 5 });
  await ask(page, "And the porch?");
  await expect(replies(page).nth(1)).toHaveText("You said “And the porch?”. That is message 2 of this conversation.");
  await expect(page.locator("[data-chat-started-over]")).toHaveCount(0);

  // The voice pipeline from its text, the preferred one (no id is set), the
  // second question in the first's conversation.
  const [one, two] = await runs(request);
  expect(one).toMatchObject({ start_stage: "intent", end_stage: "intent", text: "Is the garage open?", conversation_id: null, pipeline: null });
  expect(two.text).toBe("And the porch?");
  expect(two.conversation_id).toMatch(/^01[0-9A-Z]{24}$/);
  expect(errors).toEqual([]);
});

test("a conversation Home Assistant has forgotten is marked, and New chat starts afresh", async ({ page, request }) => {
  await stub(request, "/_stub/assist", { delay_ms: 0 });
  await page.goto("/chat");
  await ask(page, "One");
  await expect(replies(page).first()).toHaveAttribute("data-chat-status", "done");

  // A quiet while later, Home Assistant has let it go.
  await stub(request, "/_stub/assist", { forget: true });
  await ask(page, "Two");
  await expect(replies(page).nth(1)).toContainText("message 1 of this conversation");
  const line = page.locator("[data-chat-started-over]");
  await expect(line).toHaveText("New conversation — the assistant has forgotten the messages above");
  // Above the question it came back for.
  const lineBox = (await line.boundingBox())!;
  const twoBox = (await questions(page).nth(1).boundingBox())!;
  expect(lineBox.y + lineBox.height).toBeLessThanOrEqual(twoBox.y);

  await page.getByRole("button", { name: "New chat" }).click();
  await expect(page.locator('[data-chat-empty="ready"]')).toBeVisible();
  await expect(page.locator("[data-chat-message]")).toHaveCount(0);
  await ask(page, "Three");
  await expect(replies(page).first()).toContainText("message 1 of this conversation");
  expect((await runs(request)).at(-1)).toMatchObject({ text: "Three", conversation_id: null });
});

test("a failure says what went wrong, and Try again asks again", async ({ page, request }) => {
  await stub(request, "/_stub/assist", { delay_ms: 0, fail: "Error talking to the model" });
  await page.goto("/chat");
  await ask(page, "Hello");
  const reply = replies(page).first();
  await expect(reply).toHaveAttribute("data-chat-status", "failed");
  await expect(reply).toContainText("The assistant couldn't answer. Check that the model is running.");

  await stub(request, "/_stub/assist", { fail: null });
  await reply.getByRole("button", { name: "Try again" }).click();
  await expect(questions(page)).toHaveText(["Hello"]);
  await expect(replies(page)).toHaveCount(1);
  await expect(replies(page).first()).toHaveAttribute("data-chat-status", "done");
  await expect(replies(page).first()).toHaveText("You said “Hello”. That is message 1 of this conversation.");
});

test("Stop ends the reply and Home Assistant's run with it", async ({ page, request }) => {
  await stub(request, "/_stub/assist", { delay_ms: 400 });
  await page.goto("/chat");
  await ask(page, "Tell me a long story");
  const reply = replies(page).first();
  await expect(reply).toHaveAttribute("data-chat-status", "streaming");
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(reply).toHaveAttribute("data-chat-status", "stopped");
  await expect(reply).toContainText("Stopped");
  await expect(reply.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect.poll(async () => (await runs(request))[0]?.cancelled).toBe(true);
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
});

test("the conversation is kept on the device through a reload", async ({ page, request }) => {
  await stub(request, "/_stub/assist", { delay_ms: 0 });
  await page.goto("/chat");
  await ask(page, "Remember me");
  await expect(replies(page).first()).toHaveAttribute("data-chat-status", "done");
  await page.reload();
  await expect(questions(page)).toHaveText(["Remember me"]);
  await ask(page, "Still there?");
  await expect(replies(page).nth(1)).toContainText("message 2 of this conversation");
});

test("the page holds the screen: the conversation scrolls in its card, the composer stays above the bar", async ({ page, isMobile }) => {
  // A long conversation, kept from before.
  await page.addInitScript(() => {
    const messages = Array.from({ length: 40 }, (_, i) =>
      i % 2 === 0
        ? { id: `q${i}`, role: "user", text: `Question ${i / 2 + 1}`, at: i }
        : { id: `a${i}`, role: "assistant", text: `The answer to question ${(i + 1) / 2}, which runs on for a line or two so that the card fills.`, at: i, status: "done" },
    );
    localStorage.setItem("assist-chat", JSON.stringify({ conversationId: null, messages }));
  });
  await page.goto("/chat");
  await splashGone(page);
  const log = page.locator("[data-chat-log]");
  await expect(questions(page)).toHaveCount(20);

  await expect
    .poll(() =>
      page.evaluate(() => {
        const room = document.querySelector<HTMLElement>("[data-page-room]")!;
        const el = document.querySelector<HTMLElement>("[data-chat-log]")!;
        return {
          // Nothing but the conversation scrolls…
          roomStill: room.scrollHeight <= room.clientHeight + 1 && document.documentElement.scrollHeight <= innerHeight + 1,
          logScrolls: el.scrollHeight > el.clientHeight,
          // …and it opens at its end.
          atEnd: el.scrollHeight - el.scrollTop - el.clientHeight < 2,
        };
      }),
    )
    .toEqual({ roomStill: true, logScrolls: true, atEnd: true });
  await expect(page.getByText("The answer to question 20,")).toBeInViewport();

  const composer = (await page.locator("[data-chat-composer]").boundingBox())!;
  const logBox = (await log.boundingBox())!;
  expect(composer.y).toBeGreaterThanOrEqual(logBox.y + logBox.height - 1);
  const viewport = page.viewportSize()!;
  if (isMobile) {
    const barTop = await page.locator('[data-nav="bar"]').evaluate((el) => el.getBoundingClientRect().top);
    expect(composer.y + composer.height).toBeLessThan(barTop);
    // A whole rem: under 16px an iPhone zooms in on a focused field.
    expect(await field(page).evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  } else {
    expect(composer.y + composer.height).toBeLessThanOrEqual(viewport.height);
  }
});

test("a frame's nav has it, and a tap on it moves no other frame", async ({ page, browser, isMobile }) => {
  test.skip(isMobile, "the phone project is a remote: its entry is off until turned on in Settings");
  const other = await browser.newContext({ baseURL: APP_URL });
  await other.addInitScript(() => localStorage.setItem("device-mode", "frame"));
  const frame = await other.newPage();
  try {
    await frame.goto("/home");
    await page.goto("/home");
    const rail = page.locator('[data-nav="rail"]');
    await expect.poll(async () => (await rail.getByRole("tab").allTextContents()).slice(-3)).toEqual(["Chat", "Speed test", "Settings"]);

    await rail.getByRole("tab", { name: "Calendar" }).click();
    await expect(frame).toHaveURL(/\/calendar$/);
    await rail.getByRole("tab", { name: "Chat" }).click();
    await expect(page).toHaveURL(/\/chat$/);
    await expect(page.getByRole("heading", { name: "Chat" })).toBeVisible();
    await frame.waitForTimeout(500);
    await expect(frame).toHaveURL(/\/calendar$/);
  } finally {
    await other.close();
    // The server keeps the frames' view for every later page: back Home.
    await page.locator('[data-nav="rail"]').getByRole("tab", { name: "Home" }).click();
  }
});

test("the header's chat button opens a new conversation in a dialog each time, where a reply can be answered", async ({ page, request, isMobile }) => {
  const errors = pageErrors(page);
  await stub(request, "/_stub/assist", { delay_ms: 0 });
  await page.goto("/home");
  await splashGone(page);
  const header = page.locator("[data-header-buttons]");
  // Beside the mic: the buttons are mic, chat, then the rest.
  await expect(header.locator("[data-header-chat]")).toBeVisible();
  await page.getByRole("button", { name: "Chat", exact: true }).click();

  const dialog = page.locator("[data-chat-dialog]");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('[data-chat-empty="ready"]')).toBeVisible();
  // The pipeline that answers, in a badge in the header, by its whole name
  // (0.183.1) — between the title and New chat, clear of both.
  const badge = dialog.locator("[data-chat-pipeline]");
  await expect(badge).toHaveText("Jetson");
  await settled(page);
  const badgeBox = (await badge.boundingBox())!;
  const titleBox = (await dialog.getByText("Chat", { exact: true }).boundingBox())!;
  const newChatBox = (await dialog.getByRole("button", { name: "New chat" }).boundingBox())!;
  expect(badgeBox.x).toBeGreaterThan(titleBox.x + titleBox.width);
  expect(badgeBox.x + badgeBox.width).toBeLessThan(newChatBox.x);
  // Whole, and right after the title: a drawer's title stretched to its row
  // and left the badge against New chat on a desktop.
  expect(await badge.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  expect(badgeBox.x - (titleBox.x + titleBox.width)).toBeLessThan(16);
  const box = dialog.getByRole("textbox", { name: "Message" });
  // A desktop's opens ready to type; a touch screen's leaves the keyboard down.
  if (isMobile) await expect(box).not.toBeFocused();
  else await expect(box).toBeFocused();

  await box.fill("Is the porch light on?");
  await box.press("Enter");
  await expect(dialog.locator('[data-chat-message="assistant"]').first()).toHaveText(
    "You said “Is the porch light on?”. That is message 1 of this conversation.",
  );
  // An answer to the answer, in the same conversation.
  await box.fill("Turn it off then");
  await box.press("Enter");
  await expect(dialog.locator('[data-chat-message="assistant"]').nth(1)).toContainText("message 2 of this conversation");

  // The question in the logo's own blue.
  const bubble = dialog.locator('[data-chat-message="user"] > div').first();
  expect(await bubble.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(24, 160, 255)");

  // A sheet from the bottom on a phone, a panel down the right on a desktop —
  // measured once it has come in (the stub answers faster than it slides).
  await settled(page);
  const rect = (await dialog.boundingBox())!;
  const viewport = page.viewportSize()!;
  if (isMobile) {
    expect(rect.x).toBe(0);
    expect(Math.round(rect.y + rect.height)).toBe(viewport.height);
    expect(rect.height).toBeLessThan(viewport.height);
  } else {
    expect(rect.x + rect.width).toBeGreaterThan(viewport.width - 40);
    expect(rect.x).toBeGreaterThan(viewport.width / 3);
  }

  // Closed and opened again, it is a new conversation (0.183.1, "Clicking the
  // chat button should start a new chat each time"): nothing of the last one
  // shown, and the next question goes to the assistant with no id.
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(dialog.locator('[data-chat-empty="ready"]')).toBeVisible();
  await expect(dialog.locator("[data-chat-message]")).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "New chat" })).toBeDisabled();
  await box.fill("Is the garage shut?");
  await box.press("Enter");
  await expect(dialog.locator('[data-chat-message="assistant"]').first()).toHaveText(
    "You said “Is the garage shut?”. That is message 1 of this conversation.",
  );
  expect((await runs(request)).at(-1)).toMatchObject({ text: "Is the garage shut?", conversation_id: null });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toBeHidden();

  // The Chat page shows the dialog's last conversation (one store) and goes
  // on with it, and has no header button of its own.
  await page.goto("/chat");
  await expect(questions(page)).toHaveText(["Is the garage shut?"]);
  await expect(page.locator("[data-header-chat]")).toHaveCount(0);
  await ask(page, "And now?");
  await expect(replies(page).nth(1)).toContainText("message 2 of this conversation");
  expect(errors).toEqual([]);
});

// An iPhone ticks through a label lib/haptics lays over every button
// (0.170.1): a tap on Send lands on that label, not the button. Send is its
// form's submit button, with no click handler of its own, and Chromium 161
// no longer submits a form for a click on a label inside its submit button
// (WebKit does, and Chromium 156 did): lib/haptics submits it where the
// browser hasn't — once, never twice.
test("on an iPhone, where a tap lands on the label over Send, the question is sent, once", async ({ browser, request, isMobile }) => {
  test.skip(!isMobile, "once is enough");
  await stub(request, "/_stub/assist", { delay_ms: 0 });
  // An iPhone's size, touch and name; the engine stays this project's.
  const { userAgent, viewport, deviceScaleFactor, hasTouch } = devices["iPhone 15"];
  const context = await browser.newContext({ baseURL: APP_URL, userAgent, viewport, deviceScaleFactor, isMobile: true, hasTouch });
  await context.addInitScript(() => {
    // Safari has no Vibration API.
    Reflect.deleteProperty(Navigator.prototype, "vibrate");
  });
  try {
    const page = await context.newPage();
    const errors = pageErrors(page);
    await page.goto("/chat");
    await splashGone(page);
    await field(page).fill("Is the garage open?");
    const send = page.getByRole("button", { name: "Send" });
    await expect(send.locator("label[data-haptic-trigger]")).toHaveCount(1);
    await send.tap();
    await expect(replies(page).first()).toHaveText("You said “Is the garage open?”. That is message 1 of this conversation.");
    await expect(questions(page)).toHaveText(["Is the garage open?"]);
    await expect(field(page)).toHaveValue("");
    // One run for it: not one from the browser and another from lib/haptics.
    await page.waitForTimeout(300);
    expect((await runs(request)).map((run) => run.text)).toEqual(["Is the garage open?"]);
    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
