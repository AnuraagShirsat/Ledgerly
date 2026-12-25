import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const AUTH_DIR = path.join(process.cwd(), "tests", "e2e", ".auth");
const AUTH_FILE = path.join(AUTH_DIR, "user.json");
const BASE_URL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";

async function launchBrowser() {
  const launchOptions = {
    headless: false,
    ignoreDefaultArgs: ["--enable-automation"],
    args: ["--disable-gpu", "--disable-blink-features=AutomationControlled"],
  };
  for (const channel of ["chrome", "msedge"]) {
    try {
      return await chromium.launch({ ...launchOptions, channel });
    } catch {
      // Try next installed browser channel
    }
  }
  return chromium.launch(launchOptions);
}

async function main() {
  if (BASE_URL.includes("your-app.vercel.app")) {
    console.error(
      "Replace https://your-app.vercel.app with your actual Vercel URL (e.g. https://ledgerly-jml1uc0mx-anuraag11.vercel.app)."
    );
    process.exit(1);
  }

  fs.mkdirSync(AUTH_DIR, { recursive: true });

  const browser = await launchBrowser();
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log(`Opening ${BASE_URL} — please complete Google sign-in manually...`);
  await page.goto(BASE_URL);

  // Wait until the user is redirected into an authenticated route (/payees or /upload)
  await page.waitForURL(/\/(payees|upload|statements)/, { timeout: 180_000 });
  await context.storageState({ path: AUTH_FILE });

  console.log(`Saved authenticated session to ${AUTH_FILE}`);
  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
