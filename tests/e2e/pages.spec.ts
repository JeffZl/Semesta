import { expect, test } from "@playwright/test";

import { addDays, jakartaDate, mondayOf } from "@/lib/academic/dates";

import { authFile, chooseLanguage, layoutProblems, LOCALES } from "./helpers";

const today = jakartaDate(new Date());

const PAGES = {
  student: [
    "/student",
    "/student/schedule",
    "/student/schedule?view=day",
    "/student/calendar",
    "/student/calendar?view=list",
    "/student/krs",
    "/student/classes",
    "/student/scan",
    "/student/notifications",
  ],
  lecturer: [
    "/lecturer",
    "/lecturer/schedule",
    "/lecturer/guidance",
    "/lecturer/classes",
    "/lecturer/leave",
    "/lecturer/notifications",
  ],
  parent: ["/parent", "/parent/calendar", "/parent/notifications"],
  owner: [
    "/admin",
    "/admin/semesters",
    "/admin/faculties",
    "/admin/courses",
    "/admin/classes",
    "/admin/krs",
    "/admin/users",
    "/admin/users?view=lecturers",
    "/admin/calendar",
    "/admin/announcements",
  ],
} as const;

for (const [role, paths] of Object.entries(PAGES) as [keyof typeof PAGES, readonly string[]][]) {
  test.describe(role, () => {
    test.use({ storageState: authFile(role) });

    for (const path of paths) {
      test(`${path} fits in every language`, async ({ page }) => {
        const errors: string[] = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
        for (const locale of LOCALES) {
          await chooseLanguage(page, locale);
          await page.goto(path);
          await expect(page.locator(`html[lang^="${locale}"]`)).toBeAttached();
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await layoutProblems(page), locale).toEqual([]);

          const add = page.locator("main button[aria-haspopup=dialog]").first();
          if (role === "owner" && (await add.count()) > 0) {
            await add.click();
            await expect(page.getByRole("dialog")).toBeVisible();
            expect(await layoutProblems(page), `${locale} dialog`).toEqual([]);
          }
        }
        expect(errors).toEqual([]);
      });
    }
  });
}

for (const role of ["student", "lecturer", "admin"] as const) {
  test.describe(`a class of a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    for (const locale of LOCALES)
      test(`fits on every tab (${locale})`, async ({ page }) => {
        test.slow();
        await page.goto(`/${role}/classes`);
        // The first classes of the active semester are the ones with demo content.
        const link = page.locator(role === "admin" ? "main a[href^='/admin/classes/']" : "main h2 a").first();
        const path = (await link.getAttribute("href"))! + (role === "admin" ? "/learning" : "");
        await page.goto(`${path}?tab=assignments`);
        const details = [(await page.locator("main li h2 a").first().getAttribute("href"))!];
        if (role !== "student") {
          await page.goto(`${path}?tab=attendance`);
          details.push((await page.locator("main td a").first().getAttribute("href"))!);
        }

        await chooseLanguage(page, locale);
        const tabs = ["materials", "assignments", "attendance", "announcements", "people"].map(
          (tab) => `${path}?tab=${tab}`,
        );
        for (const address of [...tabs, ...details]) {
          await page.goto(address);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await expect(page.locator("main [aria-hidden].animate-pulse")).toHaveCount(0);
          expect(await layoutProblems(page), `${locale} ${address}`).toEqual([]);
          const opener = page.locator("main button[aria-haspopup=dialog]").first();
          if (role === "lecturer" && (await opener.count()) > 0) {
            await opener.click();
            await expect(page.locator("[role=dialog], [role=alertdialog]")).toBeVisible();
            expect(await layoutProblems(page), `${locale} ${address} dialog`).toEqual([]);
          }
        }
      });
  });
}

test.describe("student schedule", () => {
  test.use({ storageState: authFile("student") });

  test("starts with one day on phones and the week on wider screens", async ({ page, viewport }) => {
    await page.goto("/student/schedule");
    const isPhone = viewport!.width < 768;
    await expect(page.getByRole("list", { name: "Pilih hari" })).toBeVisible({ visible: isPhone });
    await expect(page.getByRole("navigation", { name: "Tampilan jadwal" })).toBeVisible({ visible: !isPhone });
  });

  test("labels cancelled and moved sessions with the reason", async ({ page }) => {
    // The generator cancels one session next week, and moves one to a Saturday two or three weeks from now.
    const found = { "Alasan: Dosen berhalangan hadir": "", "Alasan: Ruangan dipakai untuk acara fakultas": "" };
    const nextMonday = addDays(mondayOf(today), 7);
    for (const day of [0, 1, 2, 3, 4, 5, 12, 19]) {
      const date = addDays(nextMonday, day);
      await page.goto(`/student/schedule?date=${date}&view=day`);
      // The page shows a placeholder until its data arrives.
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jadwal");
      for (const reason of Object.keys(found) as (keyof typeof found)[]) {
        if (await page.getByText(reason).first().isVisible()) found[reason] ||= date;
      }
    }
    expect(Object.values(found).every(Boolean), JSON.stringify(found)).toBe(true);

    await page.goto(`/student/schedule?date=${found["Alasan: Dosen berhalangan hadir"]}&view=day`);
    await expect(page.getByText("Dibatalkan", { exact: true }).first()).toBeVisible();
    await page.goto(`/student/schedule?date=${found["Alasan: Ruangan dipakai untuk acara fakultas"]}&view=day`);
    await expect(page.getByText("Dijadwal ulang", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/^Dipindah dari /).first()).toBeVisible();
  });

  test("does not open a session of someone else's class", async ({ page }) => {
    await page.goto("/student/schedule/00000000-0000-4000-a000-000000000000");
    await expect(page.getByRole("link", { name: "Kembali ke jadwal" })).toHaveCount(0);
  });
});

test.describe("academic calendar", () => {
  test.use({ storageState: authFile("student") });

  test("moves between months and downloads a PDF in the chosen language", async ({ page }) => {
    await page.goto("/student/calendar");
    const month = page.getByRole("heading", { name: /\d{4}$/ });
    const before = await month.textContent();
    await page.getByRole("link", { name: "Bulan berikutnya" }).click();
    await expect(month).not.toHaveText(before!);
    await expect(page.getByText(/hari lagi|Mulai besok/).first()).toBeVisible();

    const href = (await page.getByRole("link", { name: "Unduh PDF" }).getAttribute("href"))!;
    const sizes: number[] = [];
    for (const locale of LOCALES) {
      await chooseLanguage(page, locale);
      const response = await page.request.get(href);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toBe("application/pdf");
      expect(response.headers()["cache-control"]).toContain("no-store");
      const body = await response.body();
      expect(body.subarray(0, 5).toString()).toBe("%PDF-");
      sizes.push(body.length);
    }
    // The Chinese file carries the characters of a second font.
    expect(sizes[2]!).toBeGreaterThan(sizes[0]! + 4000);
  });
});

test("the calendar PDF needs a login", async ({ request }) => {
  const response = await request.get("/api/calendar/00000000-0000-4000-a000-000000000000");
  expect(response.status()).toBe(401);
});
