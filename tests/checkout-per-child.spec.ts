import { expect, test } from "@playwright/test";
import { enableManned, startKiosk } from "./helpers/kiosk";
import { apiLogin, deleteVisitsForPeople, DEMO } from "./helpers/api";

const AJWT = (jwt: string) => ({ Authorization: "Bearer " + jwt });
const ATT = (process.env.API_BASE || "http://127.0.0.1:8084") + "/attendance";
const [olivia, noah] = DEMO.davisKids;
let code = "";

// Both Davis kids are checked in together so they share one pickup code.
test.beforeAll(async ({ request }) => {
  const { attendance } = await apiLogin(request);
  await deleteVisitsForPeople(request, attendance, DEMO.serviceId, DEMO.davisKids);
  const visits = DEMO.davisKids.map(personId => ({ personId, serviceId: DEMO.serviceId, visitSessions: [{ session: { serviceTimeId: DEMO.serviceTimeId, groupId: DEMO.elementaryK2 } }] }));
  const url = ATT + "/visits/checkin?serviceId=" + DEMO.serviceId + "&peopleIds=" + DEMO.davisKids.join(",") + "&acknowledgeWarnings=true";
  const res = await request.post(url, { headers: AJWT(attendance), data: visits });
  expect(res.ok()).toBeTruthy();
  code = (await res.json()).securityCode;
});

test.afterAll(async ({ request }) => {
  const { attendance } = await apiLogin(request);
  await deleteVisitsForPeople(request, attendance, DEMO.serviceId, DEMO.davisKids);
});

test("checkout refuses a partial roster or a code spanning households", async ({ page }) => {
  await startKiosk(page);
  await enableManned(page);
  await page.getByRole("button", { name: "Check Out" }).click();
  const input = page.getByPlaceholder("____");
  for (const mode of ["missing", "mixed"]) {
    await page.route("**/membership/people/ids?*", async route => {
      const response = await route.fetch();
      const rows = await response.json();
      if (mode === "missing") rows.pop();
      else rows[1].householdId = "different";
      await route.fulfill({ response, json: rows });
    }, { times: 1 });
    await input.fill(code);
    await expect(page.getByText("Couldn't look up that code. Please try again.")).toBeVisible();
    await expect(input).toHaveValue("");
    await expect(page.getByText("Who is picking up?")).toHaveCount(0);
  }
});

test("manned check-out lists each child checked and sends only the checked visits", async ({ page, request }) => {
  await startKiosk(page);
  await enableManned(page);
  await page.getByRole("button", { name: "Check Out" }).click();
  await page.getByPlaceholder("____").fill(code);

  const oliviaBox = page.getByRole("checkbox", { name: "Olivia Davis" });
  const noahBox = page.getByRole("checkbox", { name: "Noah Davis" });
  await expect(oliviaBox).toBeChecked({ timeout: 30000 });
  await expect(noahBox).toBeChecked();

  // With nobody checked, pickup is blocked until a child is picked again.
  await oliviaBox.click();
  await noahBox.click();
  await expect(page.getByText("Select at least one child to check out.")).toBeVisible();
  await oliviaBox.click();
  await expect(oliviaBox).toBeChecked();
  await expect(noahBox).not.toBeChecked();

  let submitted = 0;
  page.on("request", r => { if (r.url().includes("/visits/checkout") && r.method() === "POST") submitted++; });
  const post = page.waitForRequest(r => r.url().includes("/visits/checkout") && r.method() === "POST");
  await page.getByRole("button", { name: "Emily Davis" }).click();
  expect(submitted).toBe(0);
  await page.getByRole("button", { name: "Confirm checkout" }).evaluate(element => {
    (element as HTMLElement).click();
    (element as HTMLElement).click();
  });
  expect((await post).postDataJSON().visitIds).toHaveLength(1);
  await expect(page.getByText("Checked out successfully")).toBeVisible();

  expect(submitted).toBe(1);
  // Noah stays checked in; only Olivia is checked out.
  const { attendance } = await apiLogin(request);
  const active = await (await request.get(ATT + "/visits/active?peopleIds=" + olivia + "," + noah, { headers: AJWT(attendance) })).json();
  expect(active.map((v: any) => v.personId)).toEqual([noah]);
});
