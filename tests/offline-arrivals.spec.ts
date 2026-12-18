import { apiLogin, deleteVisitsForPeople, DEMO } from "./helpers/api";
import { expect, test } from "@playwright/test";
import { DEMO_EMAIL, DEMO_PASSWORD, enableManned, searchSmith, startKiosk } from "./helpers/kiosk";

test("staffed station can hold a family offline and review it after reconnect without submitting attendance", async ({ page, context }) => {
  await startKiosk(page);
  await expect(page.getByRole("button", { name: /Arrival list/ })).toHaveCount(0);
  await enableManned(page);
  const submissions: string[] = [];
  page.on("request", req => {
    if (req.method() === "POST" && req.url().includes("/visits/checkin")) submissions.push(req.url());
  });
  await context.setOffline(true);
  await page.getByRole("button", { name: /Arrival list/ }).click();
  await page.getByPlaceholder("Last four phone digits").fill("0101");
  await page.getByRole("button", { name: "Add to waiting list" }).click();
  await expect(page.getByText(/••• 0101/)).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("button", { name: /Offline · 1 waiting/ })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("button", { name: /1 waiting/ }).click();
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByRole("button", { name: /John Smith/ })).toBeVisible();
  await page.getByRole("button", { name: /1 waiting/ }).click();
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(/••• 0101/)).toHaveCount(0);
  expect(submissions).toEqual([]);
});

test("an interrupted submission never announces success or replays attendance", async ({ page, request }) => {
  const { attendance } = await apiLogin(request);
  await deleteVisitsForPeople(request, attendance, DEMO.serviceId, ["PER00000001"]);
  await startKiosk(page);
  await searchSmith(page);
  await page.getByRole("button", { name: /John Smith/ }).click();
  await expect(page.getByText("Who's checking in?")).toBeVisible();
  await page.getByRole("button", { name: /John Smith/ }).click();
  await page.getByRole("button", { name: "Select Group" }).first().click();
  await page.getByRole("button", { name: /Children/ }).click();
  await page.getByRole("button", { name: /Preschool/ }).click();
  let attempts = 0;
  await page.route("**/visits/checkin?*", async route => {
    if (route.request().method() !== "POST") return route.continue();
    attempts++;
    await page.getByText("Confirming check-in…").waitFor();
    await expect(page.getByText("You're all set!")).toHaveCount(0);
    await route.abort();
  });
  await page.getByRole("button", { name: /Check In/ }).click();
  const duplicate = page.getByRole("button", { name: "Check In Again" });
  await duplicate.or(page.getByText("Check-in unconfirmed")).first().waitFor();
  if (await duplicate.isVisible()) await duplicate.click();
  await expect(page.getByText("Check-in unconfirmed")).toBeVisible();
  await expect(page.getByText("You're all set!")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to lookup" }).click();
  await expect(page.getByText("Welcome! Let's check you in.").last()).toBeVisible();
  expect(attempts).toBe(1);
});

test("restart offers count-only recovery after authentication and logout deletes the encrypted list", async ({ page, context }) => {
  await startKiosk(page);
  await enableManned(page);
  await context.setOffline(true);
  await page.getByRole("button", { name: /Arrival list/ }).click();
  await page.getByPlaceholder("Last four phone digits").fill("0427");
  await page.getByRole("button", { name: "Add to waiting list" }).click();
  await expect(page.getByText(/Expires at/)).toBeVisible();
  const vaultState = () => page.evaluate(() => new Promise<string>((resolve, reject) => {
    const request = indexedDB.open("b1arrivals");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const read = db.transaction("vault").objectStore("vault").get(1);
      read.onsuccess = () => {
        const data = read.result;
        db.close();
        resolve(!data ? "empty" : data.key.extractable === false && data.ciphertext instanceof ArrayBuffer ? "encrypted" : "unsafe");
      };
      read.onerror = () => reject(read.error);
    };
  }));
  expect(await vaultState()).toBe("encrypted");
  await context.setOffline(false);
  await page.goto("/");
  await expect(page.getByPlaceholder("Email")).toBeVisible();
  await expect(page.getByText(/0427|Resume waiting list/)).toHaveCount(0);
  await page.getByPlaceholder("Email").fill(DEMO_EMAIL);
  await page.getByPlaceholder("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Login" }).click();
  await page.getByRole("button", { name: /Grace Community Church/ }).click();
  const service = page.getByRole("button", { name: /Sunday Morning Service/ });
  await expect(service).toContainText("Resume waiting list (1)");
  await expect(page.getByText(/0427/)).toHaveCount(0);
  await service.click();
  await page.getByRole("button", { name: /1 waiting/ }).click();
  await expect(page.getByText(/••• 0427/)).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  for (let i = 0; i < 7; i++) await page.getByTestId("header-logo").last().click();
  await page.getByRole("button", { name: "Logout" }).click();
  await page.getByTestId("confirm-logout").click();
  await expect(page.getByPlaceholder("Email")).toBeVisible();
  expect(await vaultState()).toBe("empty");
  expect(await page.evaluate(() => localStorage.getItem("@StationMode"))).toBeNull();
});
