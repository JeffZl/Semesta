import { expect, test, type Page } from "@playwright/test";

import { authFile, layoutProblems } from "./helpers";

const LANGUAGES = ["Indonesia", "English", "中文"];

async function expectGoodLayout(page: Page) {
  // Retries for a moment, because the sidebar changes width with a short animation.
  await expect.poll(() => layoutProblems(page), { timeout: 2000 }).toEqual([]);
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
    await expect(navigation.getByRole("link")).toHaveCount(isPhone(page) ? 5 : 19);
    await expect(navigation.getByRole("link", { name: "Jadwal" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "Buka menu", exact: true })).toBeVisible({ visible: isTablet(page) });
  });

  test("scrolls the menu to the current page, and the logo leads home", async ({ page }) => {
    // Events are the last item of a menu that is longer than the screen.
    await page.goto("/student/events");
    const current = page.getByRole("navigation", { name: "Navigasi utama" }).locator("[aria-current=page]");
    await expect(current).toBeInViewport({ ratio: 1 });
    await page.getByRole("link", { name: "Semesta", exact: true }).click();
    await expect(page).toHaveURL(/\/student$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hari Ini");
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

test.describe("search", () => {
  test.describe("of a student", () => {
    test.use({ storageState: authFile("student") });

    test("finds pages, classes, and classmates, and opens them with the keyboard or a tap", async ({ page }) => {
      await page.goto("/student");
      await page.getByRole("banner").getByRole("button", { name: "Cari" }).click();
      const box = page.getByRole("combobox");
      await expect(box).toBeFocused();
      await box.fill("bayar");
      await expect(page.getByRole("option", { name: "Pembayaran" })).toBeVisible();
      await expectGoodLayout(page);
      await box.fill("if");
      const course = page.getByRole("group", { name: "Kelas" }).getByRole("option").first();
      await expect(course).toBeVisible();
      await expectGoodLayout(page);
      // The first result is marked as soon as it arrives.
      await expect(course).toHaveAttribute("aria-selected", "true");
      await course.click();
      await expect(page).toHaveURL(/\/student\/classes\/[0-9a-f-]+$/);
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await page.keyboard.press("Control+k");
      await expect(box).toBeFocused();
      await box.fill("status k");
      await expect(page.getByRole("option")).toHaveCount(1);
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(/\/student\/status$/);

      await page.keyboard.press("Control+k");
      await box.fill("zzzz");
      await expect(page.getByText("Tidak ada yang cocok dengan “zzzz”")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });
  });

  test.describe("of an admin", () => {
    test.use({ storageState: authFile("admin") });

    test("finds a person by name", async ({ page }) => {
      await page.goto("/admin");
      await page.getByRole("banner").getByRole("button", { name: "Cari" }).click();
      await page.getByRole("combobox").fill("raka pratama");
      await page.getByRole("option", { name: /^Raka Pratama/ }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nilai Raka Pratama");
    });
  });
});
