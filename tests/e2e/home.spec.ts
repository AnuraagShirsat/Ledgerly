import { expect, test } from "@playwright/test";

test("home page renders Ledgerly brand and landing heading", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Ledgerly" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "See who your money actually went to." })
  ).toBeVisible();
});
