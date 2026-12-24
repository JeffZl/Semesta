import { expect, test, type Page } from "@playwright/test";

import { authFile } from "./helpers";

const LANGUAGES = ["Indonesia", "English", "中文"];

async function expectGoodLayout(page: Page) {
  const problems = await page.evaluate(() => {
    const root = document.documentElement;
    const found: string[] = [];
    if (root.scrollWidth > root.clientWidth) found.push(`scrolls sideways by ${root.scrollWidth - root.clientWidth}px`);
    for (const element of document.querySelectorAll<HTMLElement>("a, button, label:has(input[type=radio])")) {
      if (!element.checkVisibility({ visibilityProperty: true }) || element.getRootNode() !== document) continue;
      const { width, height } = element.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`too small: ${element.textContent} (${width}x${height})`);
      if (element.scrollWidth > element.clientWidth + 1) found.push(`text cut off: ${element.textContent}`);
    }
    return found;
  });
  expect(problems).toEqual([]);
}

const isPhone = (page: Page) => page.viewportSize()!.width < 768;
const isTablet = (page: Page) => !isPhone(page) && page.viewportSize()!.width < 1024;

test("login page fits in every language", async ({ page }) => {
  await page.goto("/login");
  for (const language of LANGUAGES) {
    await page.getByRole("radio", { name: language }).check({ force: true });
    await expect(page.locator("html")).toHaveAttribute(
      "lang",
      { Indonesia: "id", English: "en", 中文: "zh-Hans" }[language]!,
    );
    await expectGoodLayout(page);
  }
});

test("login errors appear next to the field and typed text survives rotation", async ({ page, viewport }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("bukan-email");
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await expect(page.getByText("Tulis alamat email lengkap")).toBeVisible();
  await expect(page.getByText("Tulis kata sandi Anda.")).toBeVisible();

  await page.setViewportSize({ width: viewport!.height, height: viewport!.width });
  await expect(page.getByLabel("Email")).toHaveValue("bukan-email");
});

for (const role of ["student", "lecturer", "parent", "admin"] as const) {
  test.describe(role, () => {
    test.use({ storageState: authFile(role) });

    test("navigation fits in every language", async ({ page }) => {
      await page.goto(`/${role}/more`);
      for (const language of LANGUAGES) {
        await page.getByRole("banner").getByRole("button").last().click();
        await page.getByRole("radio", { name: language }).check({ force: true });
        await expect(page.locator("html")).toHaveAttribute(
          "lang",
          { Indonesia: "id", English: "en", 中文: "zh-Hans" }[language]!,
        );
        await expectGoodLayout(page);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expectGoodLayout(page);
      }
    });
  });
}

test.describe("navigation", () => {
  test.use({ storageState: authFile("student") });

  test("shows the right form for the screen and marks the current page", async ({ page }) => {
    await page.goto("/student/schedule");
    const navigation = page.getByRole("navigation", { name: "Navigasi utama" });
    await expect(navigation).toHaveCount(1);
    await expect(navigation.getByRole("link")).toHaveCount(isPhone(page) ? 5 : 12);
    await expect(navigation.getByRole("link", { name: "Jadwal" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "Buka menu", exact: true })).toBeVisible({ visible: isTablet(page) });
  });

  test("opens on a tablet by tapping, then closes after choosing a page", async ({ page }) => {
    test.skip(!isTablet(page), "Only tablets have a sidebar that opens");
    await page.goto("/student");
    const sidebar = page.getByRole("complementary");
    const before = (await sidebar.boundingBox())!.width;
    await page.getByRole("button", { name: "Buka menu", exact: true }).tap();
    await expect.poll(async () => (await sidebar.boundingBox())!.width).toBe(256);
    await sidebar.getByRole("link", { name: "Kalender Akademik" }).tap();
    await expect(page).toHaveURL(/\/student\/calendar$/);
    await expect.poll(async () => (await sidebar.boundingBox())!.width).toBe(before);
  });

  test("reaches the pages that do not fit in the phone bar", async ({ page }) => {
    test.skip(!isPhone(page), "Only phones have a bottom bar");
    await page.goto("/student");
    await page.getByRole("link", { name: "Lainnya" }).tap();
    await page.getByRole("link", { name: "Pembayaran" }).tap();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pembayaran");
    await expect(page.getByRole("link", { name: "Lainnya" })).toHaveAttribute("aria-current", "page");
  });

  test("rotating keeps the page", async ({ page, viewport }) => {
    await page.goto("/student/grades");
    await page.setViewportSize({ width: viewport!.height, height: viewport!.width });
    await expect(page).toHaveURL(/\/student\/grades$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nilai");
    await expectGoodLayout(page);
  });
});
