import { expect, test, type Page } from "@playwright/test";

const LANGUAGES = [
  { name: "Indonesia", lang: "id", title: "Pratinjau tampilan" },
  { name: "English", lang: "en", title: "Interface preview" },
  { name: "中文", lang: "zh-Hans", title: "界面预览" },
];

const heading = (page: Page) => page.getByRole("heading", { level: 1 });

for (const { name, lang, title } of LANGUAGES) {
  test(`${name}: switches, stays after a reload, and never scrolls sideways`, async ({ page }) => {
    await page.goto("/dev/ui");
    await page.getByRole("radio", { name }).check({ force: true });
    await expect(heading(page)).toHaveText(title);

    await page.reload();
    await expect(heading(page)).toHaveText(title);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);

    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      return root.scrollWidth - root.clientWidth;
    });
    expect(overflow).toBe(0);
  });
}

test.describe("first visit", () => {
  test.use({ locale: "zh-CN" });

  test("follows the browser language", async ({ page }) => {
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
  });
});

test("the Chinese font loads only on Chinese pages", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/fonts/noto-sans-sc/")) requests.push(request.url());
  });
  await page.goto("/login");
  await page.evaluate(() => document.fonts.ready);
  expect(requests).toEqual([]);

  await page.getByRole("radio", { name: "中文" }).check({ force: true });
  await expect(page.locator("html")).toHaveAttribute("lang", "zh-Hans");
  await expect.poll(() => page.evaluate(() => document.fonts.check('16px "Noto Sans SC Variable"', "课"))).toBe(true);
  expect(requests.length).toBeGreaterThan(1);
});

test("buttons and choices are at least 44 px", async ({ page }) => {
  await page.goto("/dev/ui");
  const small = await page.locator("button:visible, label:visible").evaluateAll((elements) =>
    elements
      // Skips the Next.js developer button, which lives in a shadow root and is not ours.
      .filter((element) => element.getRootNode() === document)
      .map((element) => ({ text: element.textContent, box: element.getBoundingClientRect() }))
      .filter(({ box }) => box.width < 44 || box.height < 44)
      .map(({ text }) => text),
  );
  expect(small).toEqual([]);
});

test("dark mode is saved", async ({ page }) => {
  await page.goto("/dev/ui");
  await page.getByRole("radio", { name: "Gelap" }).check({ force: true });
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(12, 15, 13)");
});

test("rotating keeps the page and its choices", async ({ page, viewport }) => {
  await page.goto("/dev/ui");
  await page.getByRole("radio", { name: "Gelap" }).check({ force: true });
  await page.setViewportSize({ width: viewport!.height, height: viewport!.width });
  await expect(page.getByRole("radio", { name: "Gelap" })).toBeChecked();
  await expect(page).toHaveURL(/\/dev\/ui$/);
});

test("the strip reads out every session", async ({ page }) => {
  await page.goto("/dev/ui");
  const strip = page.getByRole("list", { name: "Kehadiran per pertemuan" }).first();
  await expect(strip.getByRole("listitem")).toHaveCount(16);
  await expect(strip.getByText("Pertemuan 3: Terlambat")).toBeAttached();
  await expect(strip.getByText("Pertemuan 11, hari ini: Belum berlangsung")).toBeAttached();
});
