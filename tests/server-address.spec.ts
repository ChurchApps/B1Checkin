import { expect, Page, test } from "@playwright/test";
import { openSettings, startKiosk } from "./helpers/kiosk";

const API = process.env.API_BASE || "http://127.0.0.1:8084";
const OWN = "https://church.example.org";

// Stands in for a church's own server: everything under /api is answered by the test API.
async function serveOwn(page: Page) {
  await page.route(OWN + "/**", async route => {
    const url = route.request().url();
    if (!url.startsWith(OWN + "/api/")) return route.fulfill({ contentType: "text/html", body: "<h1>Our church</h1>" });
    return route.fulfill({ response: await route.fetch({ url: url.replace(OWN + "/api", API) }) });
  });
}
const saved = (page: Page) => page.evaluate(() => window.localStorage.getItem("@ServerAddress"));

test("a station can move to a church's own server and back", async ({ page }) => {
  test.setTimeout(180000);
  await serveOwn(page);
  await page.goto("/");
  await page.getByTestId("server-link").click();

  const address = page.getByTestId("server-address");
  const connect = page.getByTestId("server-connect");
  await address.fill("http://church.example.org");
  await connect.click();
  await expect(page.getByText("Enter a secure address")).toBeVisible();

  // The site's own address is enough; the app finds the API under /api.
  await address.fill("church.example.org");
  await connect.click();
  await expect(page.getByTestId("server-link")).toHaveText("Server: church.example.org", { timeout: 30000 });
  expect(await saved(page)).toBe(OWN + "/api");

  const elsewhere: string[] = [];
  page.on("request", r => { if (r.url().startsWith(API)) elsewhere.push(r.url()); });
  await startKiosk(page);
  expect(elsewhere).toEqual([]);

  // Signed in, leaving the server signs the station out first, and only after asking.
  await openSettings(page);
  await page.getByTestId("server-settings").click();
  await page.getByTestId("server-standard").click();
  await expect(page.getByText("Change servers?")).toBeVisible();
  expect(await saved(page)).toBe(OWN + "/api");
  await page.getByTestId("server-confirm").click();
  await expect(page.getByTestId("server-link")).toHaveText("Server", { timeout: 30000 });
  await expect(page.getByPlaceholder("Email")).toBeVisible();
  expect(await saved(page)).toBeNull();
  expect(await page.evaluate(() => window.localStorage.getItem("@KioskPIN"))).toBeNull();
});

test("an address that is not a B1 server changes nothing", async ({ page }) => {
  await page.route(OWN + "/**", route => route.fulfill({ contentType: "text/html", body: "<h1>Our church</h1>" }));
  await page.goto("/");
  await page.getByTestId("server-link").click();
  await page.getByTestId("server-address").fill(OWN);
  await page.getByTestId("server-connect").click();
  await expect(page.getByText("it isn't a B1 server")).toBeVisible();
  expect(await saved(page)).toBeNull();
});
