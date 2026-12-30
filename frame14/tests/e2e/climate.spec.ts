import { expect, test } from "@playwright/test";
import { dialReading, quietHouse, resetStub, splashGone, stub } from "./helpers";
import { STUB_URL } from "./ports";

test.describe("the Climate page", () => {
  test.beforeEach(async ({ request }) => {
    await resetStub(request);
  });

  test("shows every thermostat with what it's doing", async ({ page }) => {
    await page.goto("/climate");
    await expect(page.getByRole("button", { name: /^1st Floor: 64°, Heating to 70°/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^2nd Floor: 68°, Off/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^3rd Floor: 75°, Cooling to 72°/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Master Room: 68°, Off/ })).toBeVisible();
  });

  test("a lit tile's ring is rounded inside as well as out, as wide all round (0.149.0)", async ({ page }) => {
    await page.goto("/climate");
    // The ring's inner edge: the corner less the border and the inset ring
    // shadow's spread ("rgb(…) 0px 0px 0px 3px inset").
    const corner = (name: RegExp) =>
      page.getByRole("button", { name }).evaluate((el) => {
        const cs = getComputedStyle(el);
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const spread = parseFloat(/(-?[\d.]+)px inset/.exec(cs.boxShadow)?.[1] ?? "0");
        const outer = parseFloat(cs.borderTopLeftRadius);
        return { outer: outer / rem, ring: (parseFloat(cs.borderTopWidth) + spread) / rem, inner: (outer - parseFloat(cs.borderTopWidth) - spread) / rem };
      });
    // Heating: a 0.25rem ring, its inner edge `sm` (0.25rem) — it was square.
    await expect.poll(() => corner(/^1st Floor:/)).toEqual({ outer: 0.5, ring: 0.25, inner: 0.25 });
    // Off: the plain outline card, `sm` outside.
    expect((await corner(/^2nd Floor:/)).outer).toBe(0.25);
  });

  test("the dial's marked tick slides to a step, and the reading rolls (0.149.0)", async ({ page }) => {
    await page.goto("/climate");
    await page.getByRole("button", { name: /^1st Floor:/ }).click();
    const dialog = page.getByRole("dialog");
    const marker = dialog.locator("[data-dial-marker]");
    await expect.poll(() => dialReading(dialog)).toBe("70°");
    const degrees = async () => Number(/^rotate\((.+)deg\)$/.exec(await marker.evaluate((el) => el.style.transform))?.[1]);
    // 70° of 50–85° on the 120° arc from −150°.
    await expect(marker).toHaveCSS("transform", /^matrix/);
    expect(await degrees()).toBeCloseTo(-150 + (20 / 35) * 120);
    await dialog.getByRole("button", { name: "Raise the target temperature" }).click();
    // Turning, not jumped: a transform transition runs to 71°'s angle.
    expect(await marker.evaluate((el) => el.getAnimations().map((a) => (a as CSSTransition).transitionProperty))).toContain("transform");
    expect(await degrees()).toBeCloseTo(-78);
    await expect.poll(() => marker.evaluate((el) => el.getAnimations().length)).toBe(0);
    await expect.poll(() => dialReading(dialog)).toBe("71°");
  });

  test("in Embossed the dial is pressed in as the cards are: the shade inside its ring, the light on its lip outside (0.169.3)", async ({ page }) => {
    const html = page.locator("html");
    const dialog = page.getByRole("dialog");
    // The dial's shadows, layer by layer as Chromium writes them, beside the
    // page's first card's: its lip (cast outside the ring), its ring (the
    // face's own, with its width), the recess (the layer inside the ring, and
    // how far in it starts).
    const dial = () =>
      dialog.locator("[data-dial]").evaluate((el) => {
        const layers = (shadow: string) => (shadow === "none" ? [] : shadow.split(/,(?![^(]*\))/).map((l) => l.trim()));
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const face = el.querySelector("[data-dial-face]") as HTMLElement;
        const ring = layers(getComputedStyle(face).boxShadow);
        const recess = getComputedStyle(face, "::before");
        const card = layers(getComputedStyle(document.querySelector(".chakra-card__root") as Element).boxShadow);
        return {
          lip: layers(getComputedStyle(el).boxShadow),
          ring: ring.length,
          ringWidth: parseFloat(/(-?[\d.]+)px inset/.exec(ring[0])?.[1] ?? "0") / rem,
          shade: layers(recess.boxShadow),
          shadeFrom: parseFloat(recess.top) / rem,
          card: { inside: card.filter((l) => l.includes("inset")), outside: card.filter((l) => !l.includes("inset")) },
        };
      });
    const open = async () => {
      await page.getByRole("button", { name: /^1st Floor:/ }).click();
      await expect.poll(() => dialReading(dialog)).toBe("70°");
    };

    // Gray: the face and its ring, and nothing pressed in.
    await page.goto("/climate");
    await expect(html).toHaveAttribute("data-palette", "gray");
    await open();
    expect(await dial()).toMatchObject({ lip: [], ring: 1, ringWidth: 0.25, shade: [] });

    // Embossed, as a remote wearing its own colours (nothing is sent to the
    // server, so the frames' theme is left alone).
    await page.evaluate(() => {
      localStorage.setItem("device-mode", "controller");
      localStorage.setItem("local-theme-palette", "embossed");
    });
    await page.reload();
    await expect(html).toHaveAttribute("data-palette", "embossed");
    await open();
    const pressed = await dial();
    // A card's recess, in its two halves: the shade inside its top edge and
    // the hairline of light under it.
    expect(pressed.card.inside).toHaveLength(2);
    expect(pressed.card.outside).toHaveLength(1);
    // The dial's are the same: the shade on a layer that starts where the
    // ring ends, so the ring is the rim and keeps its colour — still the
    // face's one shadow — and the lip outside the ring.
    expect(pressed.shade).toEqual(pressed.card.inside);
    expect(pressed.shadeFrom).toBeCloseTo(0.25, 2);
    expect(pressed.lip).toEqual(pressed.card.outside);
    expect(pressed).toMatchObject({ ring: 1, ringWidth: 0.25 });
  });

  test("a tile opens the dialog, and a new mode reaches Home Assistant", async ({ page }) => {
    await page.goto("/climate");
    await page.getByRole("button", { name: /^2nd Floor:/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("System off")).toBeVisible();

    await dialog.getByText("Heat", { exact: true }).click();
    await expect(dialog.getByText("Heat standby")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: /^2nd Floor: 68°, Heat, set to 68°/ })).toBeVisible();
  });

  test("the dialog is a sheet on a phone, and its close button closes it", async ({ page, isMobile }) => {
    await page.goto("/climate");
    await page.getByRole("button", { name: /^2nd Floor:/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("System off")).toBeVisible();
    // A drawer from the bottom on a phone (0.134), as tall as the controls —
    // the whole screen in 0.133, which the user took back in 0.135. A desktop
    // keeps the md dialog, floating in the middle.
    await expect(dialog).toHaveClass(isMobile ? /chakra-drawer__content/ : /chakra-dialog__content/);
    const viewport = page.viewportSize()!;
    if (isMobile) {
      await expect
        .poll(async () => {
          const box = await dialog.boundingBox();
          return box && [box.x, Math.round(box.width), Math.round(box.y + box.height)];
        })
        .toEqual([0, viewport.width, viewport.height]);
      expect((await dialog.boundingBox())!.y).toBeGreaterThan(0);
    } else {
      await expect.poll(async () => (await dialog.boundingBox())?.width).toBeLessThan(viewport.width / 2);
    }
    // The header mic's square-cornered button, beside the title. The mic is
    // aria-hidden under the modal, so it's found by its label, not its role.
    const close = dialog.getByRole("button", { name: "Close" });
    const [closeRadius, micRadius] = await Promise.all([
      close.evaluate((el) => getComputedStyle(el).borderTopLeftRadius),
      page.locator('button[aria-label="Talk to Jetson"]').evaluate((el) => getComputedStyle(el).borderTopLeftRadius),
    ]);
    expect(closeRadius).toBe(micRadius);
    await close.click();
    await expect(dialog).toBeHidden();
  });

  test("the dial's − and + step the target, sent once the taps stop", async ({ page }) => {
    await page.goto("/climate");
    await page.getByRole("button", { name: /^1st Floor:/ }).click();
    const dialog = page.getByRole("dialog");
    const raise = dialog.getByRole("button", { name: "Raise the target temperature" });
    await raise.click();
    await raise.click();
    await expect.poll(() => dialReading(dialog)).toBe("72°");
    await dialog.getByRole("button", { name: "Lower the target temperature" }).click();
    await expect.poll(() => dialReading(dialog)).toBe("71°");
    // Closed before the taps' send: it still reaches Home Assistant.
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: /^1st Floor: 64°, Heating to 71°/ })).toBeVisible();
  });

  test("the fan speed slider's marks sit under the thumb's stops, inside the track (0.144.1)", async ({ page }) => {
    await page.goto("/climate");
    await page.getByRole("button", { name: /^1st Floor:/ }).click();
    const dialog = page.getByRole("dialog");
    const thumb = dialog.getByRole("slider", { name: "Fan speed" });
    await expect(thumb).toBeVisible();
    const marks = dialog.locator('[data-part="marker"]');
    // The stub's five fan modes, auto to turbo.
    await expect(marks).toHaveCount(5);
    // Measured once the dialog's enter animation has played: the desktop's
    // scale-in draws everything a few px towards its centre meanwhile. The
    // dialog's own animations alone — the dial's pulse inside never ends.
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const track = (await dialog.locator('[data-part="track"]').boundingBox())!;
    const centreOf = async (box: Promise<{ x: number; width: number } | null>) => {
      const b = await box;
      return b ? b.x + b.width / 2 : NaN;
    };
    // Home, then a step at a time to the end: the thumb's centre on each mark
    // (the ends included, where Chakra's own inset put them 4px apart) and
    // the thumb never past the track's ends.
    await thumb.press("Home");
    for (let i = 0; i < 5; i++) {
      if (i > 0) await thumb.press("ArrowRight");
      await expect(thumb).toHaveAttribute("aria-valuenow", String(i));
      await expect
        .poll(async () => Math.abs((await centreOf(thumb.boundingBox())) - (await centreOf(marks.nth(i).boundingBox()))))
        .toBeLessThan(0.5);
      const box = (await thumb.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(track.x - 0.5);
      expect(box.x + box.width).toBeLessThanOrEqual(track.x + track.width + 0.5);
    }
  });

  test("a phone's square tiles have the temperature at the centre and the status centred under it (0.145.2)", async ({ page, isMobile }) => {
    test.skip(!isMobile, "the squares are a phone's; the frame and a desktop have the wide tiles");
    await page.goto("/climate");
    const centre = async (box: Promise<{ x: number; y: number; width: number; height: number } | null>) => {
      const b = (await box)!;
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, bottom: b.y + b.height };
    };
    // Master Room's name is the long one: a line, ellipsised if it must
    // be, so its tile stays square with the dial's 6xl reading (0.145.3).
    for (const [name, reading, status] of [
      ["1st Floor", "64°", "Heating to 70°"],
      ["2nd Floor", "68°", "Off"],
      ["3rd Floor", "75°", "Cooling to 72°"],
      ["Master Room", "68°", "Off"],
    ]) {
      const tile = page.getByRole("button", { name: new RegExp(`^${name}:`) });
      await expect(tile).toBeVisible();
      const box = (await tile.boundingBox())!;
      // Square.
      expect(Math.abs(box.width - box.height), name).toBeLessThan(1.5);
      const t = await centre(Promise.resolve(box));
      const r = await centre(tile.getByText(reading, { exact: true }).boundingBox());
      const st = await centre(tile.getByText(status, { exact: true }).boundingBox());
      // The reading at the square's centre; the status centred across it,
      // in the bottom quarter.
      expect(Math.abs(r.x - t.x), `${name} reading x`).toBeLessThan(2);
      expect(Math.abs(r.y - t.y), `${name} reading y`).toBeLessThan(2);
      expect(Math.abs(st.x - t.x), `${name} status x`).toBeLessThan(2);
      expect(st.y, `${name} status y`).toBeGreaterThan(box.y + box.height * 0.75);
    }

    // The reading is the dial's, a size smaller (0.145.3): the same family,
    // weight (300) and figures as the readout in the dialog it opens, at 5xl
    // (3rem) where the dial is 6xl.
    const font = (el: import("@playwright/test").Locator) =>
      el.evaluate((node) => {
        const cs = getComputedStyle(node);
        return {
          family: cs.fontFamily,
          weight: cs.fontWeight,
          size: cs.fontSize,
          spacing: cs.letterSpacing,
          figures: cs.fontVariantNumeric,
        };
      });
    const tile = page.getByRole("button", { name: /^1st Floor:/ });
    const tileFont = await font(tile.getByText("64°", { exact: true }));
    await tile.click();
    const dialog = page.getByRole("dialog");
    // The dial reads the target, 70° (a NumberFlow since 0.149.0, in the
    // reading's type).
    await expect.poll(() => dialReading(dialog)).toBe("70°");
    const dialFont = await font(dialog.locator("[data-dial-reading]"));
    expect(tileFont.family).toBe(dialFont.family);
    expect(tileFont.figures).toBe(dialFont.figures);
    expect(tileFont.weight).toBe(dialFont.weight);
    expect(tileFont.weight).toBe("300");
    const px = (v: string) => Number.parseFloat(v);
    // 3rem against the dial's 3.75rem, whatever the root size.
    expect(px(tileFont.size) / px(dialFont.size)).toBeCloseTo(3 / 3.75, 2);
  });

  test("a desktop's tiles show the temperature a size larger", async ({ page, isMobile }) => {
    test.skip(isMobile, "a phone's tiles are the squares at the md size");
    await page.goto("/climate");
    const tile = page.getByRole("button", { name: /^1st Floor:/ });
    await expect(tile).toBeVisible();
    // 7xl, 4.5rem (0.127; the frame's lg tile is 6xl, 3.75rem). The root's
    // size grows with the screen, so compare with it rather than a pixel count.
    const sizes = await tile.getByText("64°").evaluate((el) => ({
      reading: parseFloat(getComputedStyle(el).fontSize),
      root: parseFloat(getComputedStyle(document.documentElement).fontSize),
    }));
    expect(sizes.reading / sizes.root).toBeCloseTo(4.5, 1);
  });

  // 0.157.0: Fan mode draws the Fans card's glyph, spinning at the fan
  // mode's pace, on the tile and in the dialog's readout.
  test("a thermostat in Fan mode spins its fan", async ({ page, request }) => {
    await page.goto("/climate");
    const tile = page.getByRole("button", { name: /^1st Floor:/ });
    await expect(tile).toHaveAccessibleName(/Heating to 70°/);
    await expect(tile.locator("[data-fan-icon]")).toHaveCount(0);
    await request.post(`${STUB_URL}/_stub/state`, {
      data: { entity_id: "climate.samsung_airconditioner_1", state: "fan_only", attributes: { hvac_action: "fan", fan_mode: "low" } },
    });
    await expect(tile).toHaveAccessibleName(/^1st Floor: 64°, Fan/);
    const icon = tile.locator("[data-fan-icon]");
    await expect(icon).toHaveCSS("animation-name", "spin");
    // Low: a quarter's pace, 7.5s a turn.
    await expect(icon).toHaveCSS("animation-duration", "7.5s");
    await tile.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Fan running")).toBeVisible();
    await expect(dialog.locator("[data-fan-icon]")).toHaveCSS("animation-name", "spin");
  });

  // 0.190.1, the user: "if you select say fan for a thermostat, and it
  // previously was on heat, it will go to heat instead of the selected fan
  // … It should just go to the mode you pick without an intermediary step".
  // The LocalThings Samsungs turn a unit on in its last mode before they set
  // the one picked: off, then heat, then fan_only 0.4s later (2026-12-22).
  test("a mode picked is shown until Home Assistant reports it, not the steps on the way", async ({ page, request }) => {
    const MASTER = "climate.samsung_airconditioner_3";
    // Home Assistant takes the call and says nothing: the test plays its reports.
    await stub(request, "/_stub/service", { silent: [MASTER] });
    await page.goto("/climate");
    await page.getByRole("button", { name: /^Master Room: 68°, Off/ }).click();
    const dialog = page.getByRole("dialog");
    const chosen = dialog.locator('[data-part="item"][data-state="checked"]');
    await expect(chosen).toHaveText("Off");
    await dialog.locator('[data-part="item"]', { hasText: "Fan" }).click();
    await expect
      .poll(async () => {
        const res = await request.get(`${STUB_URL}/_stub/calls`);
        const calls = (await res.json()) as { domain: string; service: string; data: Record<string, unknown> }[];
        return calls.filter((c) => c.domain === "climate").map((c) => ({ service: c.service, ...c.data }));
      })
      .toEqual([{ service: "set_hvac_mode", entity_id: MASTER, hvac_mode: "fan_only" }]);
    await expect(chosen).toHaveText("Fan");
    await expect(dialog.getByText("Fan running")).toBeVisible();

    // On in its last mode first, heating — the room warmer too, so the
    // report is seen to have landed: Fan still, and nothing of heat's. (The
    // reading is the room's only while Fan is shown: a dialog gone to Heat
    // reads the target, 68°, and fails here.)
    await stub(request, "/_stub/state", { entity_id: MASTER, state: "heat", attributes: { hvac_action: "heating", current_temperature: 66 } });
    await expect.poll(() => dialReading(dialog)).toBe("66°");
    await expect(chosen).toHaveText("Fan");
    await expect(dialog.getByText("Fan running")).toBeVisible();
    await expect(dialog.getByText("Heating now")).toHaveCount(0);

    // Then the mode picked: in step, and following Home Assistant again.
    // Each report seen to land before the next: the page applies a burst of
    // states once a frame, the last of an entity's alone, and a fan_only
    // skipped that way would leave Fan held for its ten seconds.
    await stub(request, "/_stub/state", { entity_id: MASTER, state: "fan_only", attributes: { hvac_action: "fan", current_temperature: 67 } });
    await expect.poll(() => dialReading(dialog)).toBe("67°");
    await expect(chosen).toHaveText("Fan");
    await stub(request, "/_stub/state", { entity_id: MASTER, state: "cool", attributes: { hvac_action: "cooling" } });
    await expect(chosen).toHaveText("Cool");
    await expect(dialog.getByText("Cooling now")).toBeVisible();
  });

  // 0.173.0, the user, of the fan's wind: "add some little animations in
  // the same style for the heat and cool icons on the thermostat cards. Use
  // their respective colors".
  test("heat rises off a thermostat's flame and cold sinks from its flake, feathered and in the mode's colour, faster while it runs", async ({ page, request }) => {
    await page.goto("/climate");
    const heat = page.getByRole("button", { name: /^1st Floor:/ });
    const cool = page.getByRole("button", { name: /^3rd Floor:/ });
    const off = page.getByRole("button", { name: /^2nd Floor:/ });
    await expect(heat).toHaveAccessibleName(/Heating to 70°/);
    await expect(cool).toHaveAccessibleName(/Cooling to 72°/);

    /** A wisp as it is drawn, and where it is at the start and near the end of its way. */
    const wispOf = (icon: ReturnType<typeof heat.locator>) =>
      icon.evaluate((el) => {
        const wisp = el.querySelector("[data-mode-wisp]")!;
        const glyph = el.querySelector("svg:not([data-mode-wisp])")!;
        const cs = getComputedStyle(wisp);
        const [animation] = wisp.getAnimations();
        const frames = (animation.effect as KeyframeEffect).getKeyframes();
        const duration = Number(animation.effect!.getComputedTiming().duration);
        const middle = (node: Element) => {
          const r = node.getBoundingClientRect();
          return r.top + r.height / 2;
        };
        animation.pause();
        animation.currentTime = duration * 0.02;
        const start = middle(wisp) - middle(glyph);
        animation.currentTime = duration * 0.95;
        const end = middle(wisp) - middle(glyph);
        animation.play();
        return {
          moved: [...new Set(frames.flatMap((f) => Object.keys(f)))].filter((k) => !["offset", "easing", "composite", "computedOffset"].includes(k)).sort(),
          ends: [frames[0].opacity, frames.at(-1)!.opacity],
          blur: cs.filter,
          colour: cs.color,
          own: getComputedStyle(glyph).color,
          taps: cs.pointerEvents,
          // The icon again, shape for shape.
          same: wisp.innerHTML === glyph.innerHTML,
          drift: end - start,
          seconds: duration / 1000,
          // Over the icon's own box: the tile is laid out as it was.
          room: [el.getBoundingClientRect().width, glyph.getBoundingClientRect().width],
        };
      });

    const flame = await wispOf(heat.locator('[data-mode-icon="heat"]'));
    const flake = await wispOf(cool.locator('[data-mode-icon="cool"]'));
    for (const wisp of [flame, flake]) {
      // Moved by the compositor alone, from nothing to nothing; the blur never changes.
      expect(wisp.moved).toEqual(["opacity", "transform"]);
      expect(wisp.ends).toEqual(["0", "0"]);
      expect(wisp.blur).toMatch(/^blur\([\d.]+px\)$/);
      expect(wisp.same).toBe(true);
      expect(wisp.colour).toBe(wisp.own);
      expect(wisp.taps).toBe("none");
      expect(wisp.room[0]).toBeCloseTo(wisp.room[1], 1);
    }
    // Heat goes up and cold comes down — each a good part of the icon's height.
    expect(flame.drift).toBeLessThan(-flame.room[1] * 0.3);
    expect(flake.drift).toBeGreaterThan(flake.room[1] * 0.3);
    // Their own colours: each tile's status line's, orange and blue.
    expect(flame.colour).not.toBe(flake.colour);
    expect(flame.colour).toBe(await heat.getByText("Heating to 70°").evaluate((el) => getComputedStyle(el).color));
    expect(flake.colour).toBe(await cool.getByText("Cooling to 72°").evaluate((el) => getComputedStyle(el).color));
    // Two of each on their way, the second half a wisp behind the first.
    for (const [tile, mode] of [[heat, "heat"], [cool, "cool"]] as const) {
      await expect(tile.locator(`[data-mode-icon="${mode}"] [data-mode-wisp]`)).toHaveCount(2);
    }
    await expect(heat.locator("[data-mode-wisp]").last()).toHaveCSS("animation-delay", `${-flame.seconds / 2}s`);
    // Running, a wisp is quicker than one of a thermostat waiting at its
    // set point, and the cold is the slower of the two.
    expect(flame.seconds).toBe(1.6);
    expect(flake.seconds).toBe(2.2);
    await stub(request, "/_stub/state", { entity_id: "climate.samsung_airconditioner_1", state: "heat", attributes: { hvac_action: "idle" } });
    await expect(heat).toHaveAccessibleName(/Heat, set to 70°/);
    await expect(heat.locator("[data-mode-wisp]").first()).toHaveCSS("animation-duration", "2.8s");

    // Nothing off a thermostat that is off: its icon alone.
    await expect(off.locator("svg")).toHaveCount(1);
    await expect(off.locator("[data-mode-wisp], [data-mode-icon]")).toHaveCount(0);

    // None under reduced motion.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(heat.locator("[data-mode-wisp]").first()).toBeHidden();
    await expect(cool.locator("[data-mode-wisp]").first()).toBeHidden();
    await page.emulateMedia({ reducedMotion: "no-preference" });

    // The dialog's readout wears its mode's icon the same way.
    await cool.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Cooling now")).toBeVisible();
    await expect(dialog.locator('[data-mode-icon="cool"] [data-mode-wisp]')).toHaveCount(2);
  });

  test("a live change from Home Assistant updates the tile", async ({ page, request }) => {
    await page.goto("/climate");
    await expect(page.getByRole("button", { name: /^1st Floor: 64°, Heating to 70°/ })).toBeVisible();
    await request.post(`${STUB_URL}/_stub/state`, {
      data: { entity_id: "climate.samsung_airconditioner_1", state: "heat", attributes: { current_temperature: 70, hvac_action: "idle" } },
    });
    await expect(page.getByRole("button", { name: /^1st Floor: 70°, Heat, set to 70°/ })).toBeVisible();
  });
});

// 0.193.0, the user: "allow double tap of a thermostat card on the home
// screen to turn it off".
test.describe("the Home page's Climate card", () => {
  test.beforeEach(async ({ request }) => {
    await resetStub(request);
    // A quiet house, so the fitted desktop board shows the card whole.
    await quietHouse(request);
  });

  test("a double tap on a thermostat turns it off, and a single tap still opens its dialog", async ({ page, request }) => {
    const climateCalls = async () => {
      const res = await request.get(`${STUB_URL}/_stub/calls`);
      const calls = (await res.json()) as { domain: string; service: string; data: Record<string, unknown> }[];
      return calls.filter((c) => c.domain === "climate").map((c) => ({ service: c.service, ...c.data }));
    };
    await page.goto("/home");
    await splashGone(page);
    const card = page.locator('[data-card="climate"]');
    const first = card.getByRole("button", { name: /^1st Floor:/ });
    await expect(first).toHaveAccessibleName(/Heating to 70°/);
    await first.dblclick();
    await expect
      .poll(climateCalls)
      .toEqual([{ service: "set_hvac_mode", entity_id: "climate.samsung_airconditioner_1", hvac_mode: "off" }]);
    await expect(first).toHaveAccessibleName(/^1st Floor: 64°, Off/);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await card.getByRole("button", { name: /^3rd Floor:/ }).click();
    await expect(page.getByRole("dialog").getByRole("heading", { name: "3rd Floor" })).toBeVisible();
    expect(await climateCalls()).toHaveLength(1);
  });
});
