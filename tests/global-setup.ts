import { chromium, type FullConfig } from "@playwright/test";
import { verifyEnv } from "./setup/verify-env.mjs";

async function globalSetup(config: FullConfig) {
  await verifyEnv();

  // Metro can serve the document before it has compiled the browser bundle.
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: config.projects[0].use.baseURL });
    await page.goto("/", { timeout: 240_000 });
  } finally {
    await browser.close();
  }
}

export default globalSetup;
