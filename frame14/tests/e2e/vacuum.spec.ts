import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { pageErrors, registryBack, resetStub, stub } from "./helpers";
import { STUB_URL } from "./ports";

// The vacuum's rooms (0.182.0): Clean goes everywhere, or to the one room
// picked in a dropdown — the Home Assistant areas the vacuum's entity
// settings match to its segments (the stub's STUB.vacuumAreas: three on its
// First Floor map, two on its Second Floor, its hallway on none), sent as
// vacuum.clean_area.

const VACUUM = "vacuum.roborock_q5_pro";

const rooms = (page: Page) => page.locator("[data-vacuum-rooms]");
const clean = (page: Page) => page.getByRole("button", { name: "Clean", exact: true });

/** The dropdown's options: each one's group, name, and whether it can be picked. */
function options(page: Page) {
  return rooms(page).evaluate((el) =>
    [...(el as HTMLSelectElement).options].map((o) => {
      const group = o.parentElement instanceof HTMLOptGroupElement ? o.parentElement : null;
      return { group: group?.label ?? null, name: o.text, enabled: !o.disabled && !group?.disabled };
    }),
  );
}

/** The service calls the stub has had since its reset. */
async function calls(request: APIRequestContext) {
  const res = await request.get(`${STUB_URL}/_stub/calls`);
  return (await res.json()) as { domain: string; service: string; data: Record<string, unknown> }[];
}

const docked = (request: APIRequestContext) => stub(request, "/_stub/state", { entity_id: VACUUM, state: "docked" });

test.describe("the vacuum's rooms", () => {
  test.beforeEach(async ({ request }) => {
    await resetStub(request);
  });

  test("are the areas Home Assistant matches to its segments, under the floor each is on", async ({ page, request }) => {
    const errors = pageErrors(page);
    await docked(request);
    await page.goto("/vacuum");
    await expect(page.getByLabel("Room", { exact: true })).toHaveAttribute("data-vacuum-rooms");
    await expect
      .poll(() => options(page))
      .toEqual([
        { group: null, name: "All of First Floor", enabled: true },
        { group: "First Floor", name: "Dining Room", enabled: true },
        { group: "First Floor", name: "Kitchen", enabled: true },
        { group: "First Floor", name: "Living Room", enabled: true },
        // Roborock cleans only the map it is on: the other's rooms are shown,
        // and can't be picked. The hallway is matched to no area.
        { group: "Second Floor (not the current map)", name: "Aiden's Room", enabled: false },
        { group: "Second Floor (not the current map)", name: "Primary Bedroom", enabled: false },
      ]);
    await expect(rooms(page)).toHaveValue("");
    expect(errors).toEqual([]);
  });

  test("Clean with a room picked sends the vacuum there alone, and with none everywhere", async ({ page, request }) => {
    await docked(request);
    await page.goto("/vacuum");
    await rooms(page).selectOption({ label: "Kitchen" });
    await clean(page).click();
    await expect
      .poll(async () => (await calls(request)).filter((c) => c.domain === "vacuum"))
      .toEqual([{ domain: "vacuum", service: "clean_area", data: { entity_id: VACUUM, cleaning_area_id: ["kitchen"] } }]);
    // A running clean is Pause's: the dropdown waits for it.
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await expect(rooms(page)).toBeDisabled();

    await docked(request);
    await expect(rooms(page)).toBeEnabled();
    await expect(rooms(page)).toHaveValue("kitchen");
    await rooms(page).selectOption({ label: "All of First Floor" });
    await clean(page).click();
    await expect
      .poll(async () => (await calls(request)).filter((c) => c.domain === "vacuum").map((c) => c.service))
      .toEqual(["clean_area", "start"]);
  });

  test("follow the map it is on and the matching in Home Assistant, live", async ({ page, request }) => {
    await docked(request);
    await page.goto("/vacuum");
    await rooms(page).selectOption({ label: "Kitchen" });

    // Carried upstairs: the Second Floor's rooms are the ones to pick, and the
    // kitchen is picked no more.
    await stub(request, "/_stub/state", { entity_id: "select.roborock_q5_pro_selected_map", state: "Second Floor" });
    await expect
      .poll(() => options(page))
      .toEqual([
        { group: null, name: "All of Second Floor", enabled: true },
        { group: "First Floor (not the current map)", name: "Dining Room", enabled: false },
        { group: "First Floor (not the current map)", name: "Kitchen", enabled: false },
        { group: "First Floor (not the current map)", name: "Living Room", enabled: false },
        { group: "Second Floor", name: "Aiden's Room", enabled: true },
        { group: "Second Floor", name: "Primary Bedroom", enabled: true },
      ]);
    await expect(rooms(page)).toHaveValue("");

    try {
      // Matched to no area any more, the vacuum has no rooms: no dropdown, and
      // Clean is everywhere.
      await stub(request, "/_stub/registry", { entity_id: VACUUM, options: {} });
      await expect(rooms(page)).toHaveCount(0);
      await expect(clean(page)).toBeEnabled();
    } finally {
      // The server has no rooms for it either, until it has read the
      // registry again: the test after this one opens on a vacuum with rooms.
      await registryBack(request, (config) => (config.vacuumRooms?.[VACUUM]?.length ?? 0) > 0);
    }
  });

  test("a refusal is a toast in Home Assistant's words", async ({ page, request }) => {
    await docked(request);
    await stub(request, "/_stub/service", { fail: { [VACUUM]: "The vacuum is stuck under the couch" } });
    await page.goto("/vacuum");
    await rooms(page).selectOption({ label: "Living Room" });
    await clean(page).click();
    await expect(page.getByText("Couldn't clean Living Room")).toBeVisible();
    await expect(page.getByText("The vacuum is stuck under the couch")).toBeVisible();
  });
});
