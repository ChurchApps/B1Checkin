import { test, expect } from "@playwright/test";
import { startKiosk, enableManned, openSettings } from "./helpers/kiosk";
import { DEMO, apiLogin, deleteVisitsForPeople, directCheckin } from "./helpers/api";

const personId = DEMO.davisKids[0];
let code = "";
test.beforeEach(async ({ request }) => {
  const { attendance } = await apiLogin(request);
  await deleteVisitsForPeople(request, attendance, DEMO.serviceId, [personId]);
  code = (await directCheckin(request, attendance, { personId, serviceId: DEMO.serviceId, serviceTimeId: DEMO.serviceTimeId, groupId: DEMO.elementaryK2 })).securityCode;
});
test.afterEach(async ({ request }) => {
  const { attendance } = await apiLogin(request);
  await deleteVisitsForPeople(request, attendance, DEMO.serviceId, [personId]);
});

test("assisted checkout checks restrictions on cards", async ({ page }) => {
  await startKiosk(page);
  await enableManned(page);
  await page.route("**/householdpickup/*", route => route.fulfill({ json: [{ name: "Emily Davis", status: "notAuthorized" }] }));
  await expect(page.getByRole("button", { name: "Volunteer desk" })).toHaveCount(0);
  await page.getByRole("button", { name: "Check Out" }).click();
  await page.getByPlaceholder("____").fill(code);
  await page.getByRole("button", { name: "Emily Davis" }).click();
  await expect(page.getByText("Not authorized for pickup", { exact: true })).toBeVisible();
});

test("a delayed name lookup cannot replace a new code entry", async ({ page }) => {
  await startKiosk(page);
  await enableManned(page);
  await page.getByRole("button", { name: "Check Out" }).click();
  await page.getByTestId("checkout-search-button").click();
  await page.getByPlaceholder("Enter last name").last().fill("Davis");
  await page.getByTestId("checkout-name-search").click();
  let resume!: () => void;
  const wait = new Promise<void>(resolve => { resume = resolve; });
  await page.route("**/visits/active?*", async route => { await wait; await route.continue(); });
  const pending = page.waitForRequest("**/visits/active?*");
  await page.getByText("Michael Davis", { exact: true }).last().click();
  await pending;
  await page.getByTestId("checkout-back-to-code").click();
  const received = page.waitForResponse("**/visits/active?*");
  resume();
  await received;
  await expect(page.getByPlaceholder("____")).toBeVisible();
  await page.getByPlaceholder("____").fill(code);
  await expect(page.getByRole("checkbox", { name: "Olivia Davis" })).toBeChecked();
});

test("dedicated checkout resets to the keypad without a second PIN", async ({ page }) => {
  await startKiosk(page);
  await openSettings(page);
  await page.getByRole("radio", { name: "Checkout", exact: true }).click();
  await page.getByRole("button", { name: "Back to Kiosk" }).click();
  await page.getByPlaceholder("____").fill(code);
  await expect(page.getByText("Move room")).toHaveCount(0);
  await page.getByRole("button", { name: "Emily Davis" }).click();
  await page.getByRole("button", { name: "Confirm checkout" }).click();
  await expect(page.getByPlaceholder("____")).toHaveValue("");
  await expect(page.getByText("Who is picking up?")).toHaveCount(0);
});

test("inactivity clears checkout and returns to an empty lookup", async ({ page }) => {
  await page.clock.install();
  await startKiosk(page);
  await enableManned(page);
  await page.getByRole("button", { name: "Check Out" }).click();
  await page.getByPlaceholder("____").fill(code);
  await expect(page.getByText("Who is picking up?")).toBeVisible();
  await page.clock.fastForward(106000);
  await expect(page.getByText("Still here?")).toBeVisible();
  await page.clock.fastForward(16000);
  await expect(page.getByRole("button", { name: "Check Out" })).toBeVisible();
  await expect(page.getByText("Olivia Davis", { exact: true })).toHaveCount(0);
});

test("a registered station takes remote mode changes and signs out on revocation", async ({ page, request }) => {
  await page.clock.install();
  await startKiosk(page);
  await openSettings(page);
  await page.getByText("Register station", { exact: true }).click();
  const name = "Test entrance";
  await page.getByPlaceholder("Station name").fill(name);
  const registration = page.waitForResponse("**/apiKeys/stations");
  await page.getByRole("button", { name: "Register device" }).click();
  const { id, key } = await (await registration).json();
  expect(id).toBeTruthy();
  const base = process.env.API_BASE || "http://127.0.0.1:8084";
  const { membership } = await apiLogin(request);
  const headers = { Authorization: "Bearer " + membership };
  try {
    await expect(page.getByText("Welcome! Let's check you in.").last()).toBeVisible();
    const denied = await request.get(base + "/attendance/visits/station?serviceId=" + DEMO.serviceId, { headers: { Authorization: "Bearer " + key } });
    expect([401, 403]).toContain(denied.status());
    const change = await request.post(base + "/membership/apiKeys/stations", { headers, data: { id, name, mode: "checkout" } });
    expect(change.ok()).toBeTruthy();
    await page.clock.fastForward(16000);
    await page.getByPlaceholder("____").fill(code);
    await expect(page.getByRole("checkbox", { name: "Olivia Davis" })).toBeChecked();
  } finally {
    expect((await request.delete(base + "/membership/apiKeys/" + id, { headers })).ok()).toBeTruthy();
  }
  await page.clock.fastForward(16000);
  await expect(page.getByPlaceholder("Email")).toBeVisible();
});
