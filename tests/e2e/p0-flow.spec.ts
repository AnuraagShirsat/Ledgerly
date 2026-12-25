import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const AUTH_FILE = path.join(
  process.cwd(),
  "tests",
  "e2e",
  ".auth",
  "user.json"
);

function escapePdfText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Builds a minimal single-page text PDF in memory for E2E upload tests. */
function buildMinimalPdf(lines: string[]): Buffer {
  const textOps = lines
    .map((line, i) => `${i === 0 ? "72 720 Td" : "0 -18 Td"} (${escapePdfText(line)}) Tj`)
    .join("\n");
  const stream = `BT\n/F1 12 Tf\n${textOps}\nET`;
  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(stream, "utf8")} >> stream\n${stream}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${obj}\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

test.describe("P0 flow: upload -> review -> ranked list -> alias -> merge -> delete", () => {
  test.skip(
    !fs.existsSync(AUTH_FILE),
    "Requires saved Google session at tests/e2e/.auth/user.json (run: node tests/e2e/save-auth.mjs)"
  );

  test.use({ storageState: AUTH_FILE });

  test("completes full P0 workflow with a saved Google session", async ({ page }) => {
    test.setTimeout(90_000);
    const pdfBuffer = buildMinimalPdf([
      "Account Statement",
      "01/12/2026 UPI-CHAIWALA-chai@okicici 120.00 Dr",
      "02/12/2026 UPI-SNACKSHOP-snacks@ybl 80.00 Dr",
      "Total Debit 200.00",
    ]);

    // 1. Upload
    await page.goto("/upload");
    await expect(page.getByRole("heading", { name: "Upload statement" })).toBeVisible();

    const fileInput = page.getByLabel("Choose PDF, JPG or PNG files");
    await fileInput.setInputFiles({
      name: "e2e-statement.pdf",
      mimeType: "application/pdf",
      buffer: pdfBuffer,
    });

    await page.getByRole("button", { name: "Read statement" }).click();

    // 2. Review (either lands on /review/:id or auto-redirects to /payees if 0 flagged rows)
    await page.waitForURL(/\/(review\/|payees)/, { timeout: 30_000 });
    if (page.url().includes("/review/")) {
      await page.waitForURL(/\/payees/, { timeout: 30_000 }).catch(async () => {
        const goLink = page.getByRole("link", { name: /Go to ranked list|Skip to ranked list/i });
        if (await goLink.isVisible()) {
          await goLink.click();
        }
      });
    }

    // 3. Ranked list
    await page.waitForURL(/\/payees/, { timeout: 15_000 });
    await expect(page.getByText("Total spent")).toBeVisible();

    // Open first payee
    const firstPayeeButton = page.locator("ol li button").first();
    await expect(firstPayeeButton).toBeVisible({ timeout: 15_000 });
    await firstPayeeButton.click();
    await page.waitForURL(/\/payees\/.+/, { timeout: 15_000 });

    // 4. Alias
    const aliasInput = page.getByLabel("Display name (alias)");
    await aliasInput.fill("E2E Alias");
    await page.getByRole("button", { name: "Save alias" }).click();
    await expect(page.getByText(/Renamed to "E2E Alias"/i)).toBeVisible({ timeout: 10_000 });

    // 5. Merge
    await page.getByRole("button", { name: "Merge with another payee" }).click();
    const mergeSelect = page.locator("select").first();
    if (await mergeSelect.isVisible()) {
      await page.getByRole("button", { name: "Confirm merge" }).click();
      await expect(page.getByText(/Merged/i)).toBeVisible({ timeout: 10_000 });
    }

    // 6. Delete statement
    await page.goto("/statements");
    await expect(page.getByRole("heading", { name: "Statements and data" })).toBeVisible();
    const deleteButtons = page.getByRole("button", { name: "Delete statement" });
    await expect(deleteButtons.first()).toBeVisible({ timeout: 10_000 });
    await deleteButtons.first().click();

    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Delete statement" })
      .click();
    await expect(page.getByText("Statement deleted.")).toBeVisible({ timeout: 10_000 });
  });
});
