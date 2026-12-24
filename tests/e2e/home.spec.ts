import { expect, test } from "@playwright/test";

test("home page renders Ledgerly heading", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Ledgerly" })).toBeVisible();
});
