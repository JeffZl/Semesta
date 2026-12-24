import { expect, test } from "@playwright/test";

import { authFile, LANGUAGES, layoutProblems, switchLanguage } from "./helpers";

test.use({ storageState: authFile("owner") });

test("demo panel and its confirmation fit in every language", async ({ page }) => {
  await page.goto("/admin/demo");
  for (const language of LANGUAGES) {
    await switchLanguage(page, language);
    expect(await layoutProblems(page)).toEqual([]);

    await page.locator("main button[aria-haspopup=dialog]").first().click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
  }
});
