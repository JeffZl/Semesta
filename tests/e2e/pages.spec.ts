import { readFileSync } from "node:fs";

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
    "/student/plan",
    "/student/classes",
    "/student/messages",
    "/student/messages/new",
    "/student/scan",
    "/student/events",
    "/student/events?view=mine",
    "/student/events?view=past",
    "/student/grades",
    "/student/grades?view=transcript",
    "/student/grades?view=history",
    "/student/graduation",
    "/student/graduation?view=points",
    "/student/graduation?view=yudisium",
    "/student/graduation?view=ceremony",
    "/student/thesis",
    "/student/internship",
    "/student/internship?course=community",
    "/student/internship?course=mbkm",
    "/student/assistants?view=vacancies",
    "/student/assistants?view=applications",
    "/student/services",
    "/student/consultations",
    "/student/exams",
    "/student/status",
    "/student/payments",
    "/student/payments?view=scholarships",
    "/student/profile",
    "/student/notifications",
  ],
  freshman: [
    "/student",
    "/student/first-year",
    "/student/first-year?view=orientation",
    "/student/first-year?view=campus",
  ],
  finalStudent: [
    "/student",
    "/student/thesis",
    "/student/internship",
    "/student/internship?course=internship",
    "/student/assistants?view=vacancies",
    "/student/assistants?view=applications",
    "/student/assistants?view=hours",
    "/student/graduation?view=points",
  ],
  graduate: [
    "/student",
    "/student/graduation",
    "/student/graduation?view=points",
    "/student/graduation?view=yudisium",
    "/student/graduation?view=ceremony",
  ],
  lecturer: [
    "/lecturer",
    "/lecturer/thesis",
    "/lecturer/internship",
    "/lecturer/internship?course=mbkm",
    "/lecturer/assistants?view=applications",
    "/lecturer/assistants?view=vacancies",
    "/lecturer/assistants?view=hours",
    "/lecturer/schedule",
    "/lecturer/guidance",
    "/lecturer/classes",
    "/lecturer/messages",
    "/lecturer/messages/new",
    "/lecturer/leave",
    "/lecturer/services",
    "/lecturer/consultations",
    "/lecturer/evaluations",
    "/lecturer/events",
    "/lecturer/events/scan",
    "/lecturer/profile",
    "/lecturer/notifications",
  ],
  parent: [
    "/parent",
    "/parent/schedule",
    "/parent/schedule?view=day",
    "/parent/attendance",
    "/parent/grades",
    "/parent/graduation",
    "/parent/status",
    "/parent/payments",
    "/parent/calendar",
    "/parent/profile",
    "/parent/notifications",
  ],
  owner: [
    "/admin",
    "/admin/semesters",
    "/admin/faculties",
    "/admin/courses",
    "/admin/classes",
    "/admin/journals",
    "/admin/krs",
    "/admin/thesis",
    "/admin/internship",
    "/admin/internship?course=mbkm",
    "/admin/assistants?view=applications",
    "/admin/assistants?view=vacancies",
    "/admin/assistants?view=hours",
    "/admin/graduation",
    "/admin/graduation?view=ceremony",
    "/admin/graduation?view=tracer",
    "/admin/exams",
    "/admin/exams?type=uas",
    "/admin/users",
    "/admin/first-year",
    "/admin/first-year?view=orientation",
    "/admin/first-year?view=groups",
    "/admin/first-year?view=campus",
    "/admin/status",
    "/admin/services",
    "/admin/payments",
    "/admin/payments/scholarships",
    "/admin/payments/relief",
    "/admin/parents",
    "/admin/users?view=lecturers",
    "/admin/calendar",
    "/admin/announcements",
    "/admin/events",
    "/admin/events?view=past",
    "/admin/evaluations",
    "/admin/history",
    "/admin/history?view=attendance",
    "/admin/demo",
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
            await expect(page.locator("[role=dialog], [role=alertdialog]")).toBeVisible();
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
        const assignments = page.locator("main li h2 a");
        const details = [
          (await assignments
            .filter({ hasText: /^Tugas/ })
            .first()
            .getAttribute("href"))!,
        ];
        // This one has a rubric.
        details.push((await assignments.filter({ hasText: /^Tugas 2/ }).getAttribute("href"))!);
        if (role === "lecturer") details.push(`${path}/syllabus`);
        if (role === "student") details.push(path.replace("/classes/", "/krs/"));
        if (role !== "student") {
          await page.goto(`${path}?tab=attendance`);
          details.push((await page.locator("main td a").first().getAttribute("href"))!);
        }

        await chooseLanguage(page, locale);
        const names = ["materials", "syllabus", "assignments", "attendance", "grades", "announcements", "people"];
        if (role !== "student") names.push("analytics");
        if (role !== "admin") names.push("discussion");
        const tabs = names.map((tab) => `${path}?tab=${tab}`);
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
            await page.keyboard.press("Escape");
          }
          const grade = page.locator("main td button[aria-haspopup=dialog]").first();
          if (role === "lecturer" && address === details[1]) {
            await grade.click();
            await expect(page.getByRole("dialog").getByRole("group")).toBeVisible();
            expect(await layoutProblems(page), `${locale} ${address} points`).toEqual([]);
          }
        }
      });
  });
}

for (const role of ["student", "lecturer"] as const) {
  test.describe(`discussions and messages of a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    for (const locale of LOCALES)
      test(`fit with every kind of content (${locale})`, async ({ page, browser }) => {
        test.slow();
        const paths: string[] = [];
        const collect = async (list: string) => {
          await page.goto(list);
          const links = page.locator(list.endsWith("/messages") ? "main li a" : "main li h2 a");
          await expect(links.first()).toBeVisible();
          paths.push(...(await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")!))));
        };
        await collect(`/${role}/messages`);
        // The discussion with demo content is in the first class of the demo lecturer, which the student takes too.
        const context = await browser.newContext({ storageState: authFile("lecturer") });
        const finder = await context.newPage();
        await finder.goto("/lecturer/classes");
        const link = await finder.locator("main h2 a").first().getAttribute("href");
        await context.close();
        const first = link!.replace("/lecturer/", `/${role}/`);
        await collect(`${first}?tab=discussion`);
        expect(paths.length).toBeGreaterThanOrEqual(6);
        await chooseLanguage(page, locale);
        for (const path of paths) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          await expect(page.getByRole("textbox")).toBeVisible();
          expect(await layoutProblems(page), `${locale} ${path}`).toEqual([]);
        }
      });
  });
}

for (const role of ["student", "lecturer", "admin"] as const) {
  test.describe(`group projects of a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    for (const locale of LOCALES)
      test(`fit at every stage (${locale})`, async ({ page, browser }) => {
        test.slow();
        // The projects belong to the demo lecturer, whose list is short. Admins open the same pages.
        const context = await browser.newContext({ storageState: authFile(role === "admin" ? "lecturer" : role) });
        const finder = await context.newPage();
        await finder.goto(role === "student" ? "/student/classes" : "/lecturer/classes");
        const classes = finder.locator("main h2 a");
        await expect(classes.first()).toBeVisible();
        const found = await classes.evaluateAll((all) => all.map((link) => link.getAttribute("href")!));
        const paths: string[] = [];
        for (const path of found) {
          if (paths.length === 3) break;
          await finder.goto(`${path}?tab=assignments`);
          await expect(finder.getByRole("heading", { level: 1 })).toBeVisible();
          const projects = finder.locator("main li h2 a").filter({ hasText: /^Proyek/ });
          const links = await projects.evaluateAll((all) => all.map((link) => link.getAttribute("href")!));
          paths.push(
            ...links.map((link) =>
              role === "admin" ? link.replace(/^\/lecturer(\/classes\/[^/]+)/, "/admin$1/learning") : link,
            ),
          );
        }
        await context.close();
        // Still forming, in progress, and graded.
        expect(paths).toHaveLength(3);
        for (const path of [...paths]) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          const group = page.locator("main a[href*='/groups/']").first();
          if ((await group.count()) > 0) paths.push((await group.getAttribute("href"))!);
        }
        expect(paths.length).toBeGreaterThanOrEqual(5);
        await chooseLanguage(page, locale);
        for (const path of paths) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await layoutProblems(page), `${locale} ${path}`).toEqual([]);
          const opener = page.locator("main button[aria-haspopup=dialog]").last();
          if (role === "admin" || (await opener.count()) === 0) continue;
          await opener.click();
          await expect(page.locator("[role=dialog], [role=alertdialog]")).toBeVisible();
          expect(await layoutProblems(page), `${locale} ${path} dialog`).toEqual([]);
        }
      });
  });
}

for (const role of ["lecturer", "admin"] as const) {
  test.describe(`theses of a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    for (const locale of LOCALES)
      test(`fit at every step (${locale})`, async ({ page }) => {
        test.slow();
        await chooseLanguage(page, locale);
        await page.goto(`/${role}/thesis`);
        const links = page.locator("main td a");
        await expect(links.first()).toBeVisible();
        const paths = await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")!));
        // The generator makes one for every step, and an admin sees them all.
        expect(paths.length).toBeGreaterThanOrEqual(role === "admin" ? 13 : 5);
        for (const path of paths) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await layoutProblems(page), path).toEqual([]);
          const opener = page.locator("main button[aria-haspopup=dialog]").first();
          if ((await opener.count()) === 0) continue;
          await opener.click();
          await expect(page.getByRole("dialog")).toBeVisible();
          expect(await layoutProblems(page), `${path} dialog`).toEqual([]);
        }
      });
  });
}

for (const role of ["lecturer", "admin"] as const) {
  test.describe(`internships of a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    for (const locale of LOCALES)
      test(`fit at every step (${locale})`, async ({ page }) => {
        test.slow();
        await chooseLanguage(page, locale);
        const messages = JSON.parse(readFileSync(`messages/${locale}.json`, "utf8")) as {
          status: { internship: Record<string, string> };
        };
        await page.goto(`/${role}/internship`);
        const rows = page.locator("main tbody tr");
        await expect(rows.first()).toBeVisible();
        // Many are finished and look the same, so one for each step is enough.
        const paths: string[] = [];
        for (const status of Object.values(messages.status.internship)) {
          const row = rows.filter({ has: page.getByText(status, { exact: true }) });
          if ((await row.count()) > 0) paths.push((await row.first().getByRole("link").getAttribute("href"))!);
        }
        expect(paths.length).toBeGreaterThanOrEqual(role === "admin" ? 5 : 4);
        for (const path of paths) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await layoutProblems(page), path).toEqual([]);
          const openers = page.locator("main button[aria-haspopup=dialog]");
          for (let index = 0; index < Math.min(await openers.count(), 3); index += 1) {
            await openers.nth(index).click();
            await expect(page.getByRole("dialog")).toBeVisible();
            expect(await layoutProblems(page), `${path} dialog ${index}`).toEqual([]);
            await page.keyboard.press("Escape");
            await expect(page.getByRole("dialog")).toBeHidden();
          }
        }
      });
  });
}

for (const [role, list, sample] of [
  ["student", "/student/payments", "a[aria-label][href^='/student/payments/']"],
  ["student", "/student/payments?view=scholarships", null],
  ["admin", "/admin/payments/scholarships", null],
  ["admin", "/admin/payments/relief", null],
] as const) {
  test.describe(`payment help for a ${role} on ${sample ? "a bill" : list}`, () => {
    test.use({ storageState: authFile(role) });

    test("has dialogs that fit in every language", async ({ page }) => {
      test.slow();
      await page.goto(list);
      const path = sample ? (await page.locator(`main ${sample}`).first().getAttribute("href"))! : list;
      for (const locale of LOCALES) {
        await chooseLanguage(page, locale);
        await page.goto(path);
        const openers = page.locator("main button[aria-haspopup=dialog]");
        await expect(openers.first()).toBeVisible();
        for (let index = 0; index < Math.min(await openers.count(), 4); index += 1) {
          await openers.nth(index).click();
          await expect(page.getByRole("dialog")).toBeVisible();
          expect(await layoutProblems(page), `${locale} dialog ${index}`).toEqual([]);
          await page.keyboard.press("Escape");
          await expect(page.getByRole("dialog")).toBeHidden();
        }
      }
    });
  });
}

for (const role of ["parent", "admin"] as const) {
  test.describe(`bills of a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    test("fit in every language, open and paid", async ({ page }) => {
      test.slow();
      const paths: string[] = [];
      for (const list of role === "admin" ? ["?view=overdue", "?view=paid"] : [""]) {
        await page.goto(`/${role}/payments${list}`);
        const links = page.locator(`main td a[href^='/${role}/payments/']`);
        await expect(links.first()).toBeVisible();
        const found = await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")!));
        paths.push(found[0]!, found.at(-1)!);
      }
      for (const locale of LOCALES) {
        await chooseLanguage(page, locale);
        for (const path of new Set(paths)) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await layoutProblems(page), `${locale} ${path}`).toEqual([]);
        }
      }
    });
  });
}

for (const role of ["student", "lecturer", "admin"] as const) {
  test.describe(`events of a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    test("fit in every language, before, during, and after", async ({ page }) => {
      test.slow();
      const paths: string[] = [];
      for (const view of ["upcoming", "past"]) {
        await page.goto(`/${role}/events?view=${view}`);
        const links = page.locator(`main a[href^='/${role}/events/']`);
        await expect(links.first()).toBeVisible();
        paths.push(...(await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")!))));
      }
      // The six that the generator makes.
      expect(new Set(paths).size).toBeGreaterThanOrEqual(6);
      for (const locale of LOCALES) {
        await chooseLanguage(page, locale);
        for (const path of new Set(paths)) {
          await page.goto(path);
          await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
          expect(await layoutProblems(page), `${locale} ${path}`).toEqual([]);
        }
      }
    });
  });
}

test.describe("a class of an assistant", () => {
  test.use({ storageState: authFile("finalStudent") });

  test("fits on every tab and in every language", async ({ page }) => {
    test.slow();
    await page.goto("/student/assistants");
    const path = (await page.locator("main a[href^='/student/assistants/']").first().getAttribute("href"))!;
    await page.goto(`${path}?tab=assignments`);
    const work = page.locator("main li h2 a");
    const details = [(await work.filter({ hasText: /^Tugas 2/ }).getAttribute("href"))!];
    details.push((await work.filter({ hasText: /^Proyek 1/ }).getAttribute("href"))!);
    await page.goto(`${path}?tab=discussion`);
    details.push((await page.locator("main li h2 a").first().getAttribute("href"))!);
    const tabs = ["materials", "syllabus", "assignments", "discussion", "attendance", "people"];
    for (const locale of LOCALES) {
      await chooseLanguage(page, locale);
      for (const address of [...tabs.map((tab) => `${path}?tab=${tab}`), ...details]) {
        await page.goto(address);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expect(page.locator("main [aria-hidden].animate-pulse")).toHaveCount(0);
        expect(await layoutProblems(page), `${locale} ${address}`).toEqual([]);
        const opener = page.locator("main button[aria-haspopup=dialog]").first();
        if ((await opener.count()) === 0) continue;
        await opener.click();
        await expect(page.locator("[role=dialog], [role=alertdialog]")).toBeVisible();
        expect(await layoutProblems(page), `${locale} ${address} dialog`).toEqual([]);
      }
    }
  });
});

for (const [role, path] of [
  ["student", "/student/assistants"],
  ["finalStudent", "/student/assistants?view=hours"],
  ["lecturer", "/lecturer/assistants"],
  ["lecturer", "/lecturer/assistants?view=vacancies"],
  ["lecturer", "/lecturer/assistants?view=hours"],
  ["admin", "/admin/assistants"],
  ["admin", "/admin/assistants?view=vacancies"],
  ["admin", "/admin/assistants?view=hours"],
] as const) {
  test.describe(`assistants for a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    test(`${path} has dialogs that fit in every language`, async ({ page }) => {
      test.slow();
      for (const locale of LOCALES) {
        await chooseLanguage(page, locale);
        await page.goto(path);
        const openers = page.locator("main button[aria-haspopup=dialog]");
        await expect(openers.first()).toBeVisible();
        for (let index = 0; index < Math.min(await openers.count(), 4); index += 1) {
          await openers.nth(index).click();
          await expect(page.getByRole("dialog")).toBeVisible();
          expect(await layoutProblems(page), `${locale} dialog ${index}`).toEqual([]);
          await page.keyboard.press("Escape");
          await expect(page.getByRole("dialog")).toBeHidden();
        }
      }
    });
  });
}

test("the public pages fit in every language", async ({ page }) => {
  for (const locale of LOCALES) {
    await chooseLanguage(page, locale);
    for (const path of ["/verify", "/verify?code=salah", "/verify/222222222222", "/card/salah"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await layoutProblems(page), `${locale} ${path}`).toEqual([]);
    }
  }
});

test.describe("dialogs of an admin", () => {
  test.use({ storageState: authFile("admin") });

  for (const path of ["/admin/status", "/admin/parents"])
    test(`${path} fits with its dialog`, async ({ page }) => {
      for (const locale of LOCALES) {
        await chooseLanguage(page, locale);
        await page.goto(path);
        await page.locator("main button[aria-haspopup=dialog]").last().click();
        await expect(page.getByRole("dialog")).toBeVisible();
        expect(await layoutProblems(page), locale).toEqual([]);
      }
    });
});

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

for (const role of ["student", "lecturer", "parent"] as const) {
  test.describe(`the calendar file of a ${role}`, () => {
    test.use({ storageState: authFile(role) });

    test("has this semester's sessions, without any meeting link", async ({ page }) => {
      await page.goto(`/${role}/schedule`);
      const href = (await page.getByRole("link", { name: "Unduh kalender" }).getAttribute("href"))!;
      const response = await page.request.get(href);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toContain("text/calendar");
      expect(response.headers()["cache-control"]).toContain("no-store");
      const file = (await response.text()).replaceAll("\r\n ", "");
      expect(file.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
      expect(file.match(/^BEGIN:VEVENT/gm)!.length).toBeGreaterThanOrEqual(16);
      // The generator uses these for its online classes.
      expect(file).not.toContain("meet.example.com");
      expect(file).toContain(`/${role}/schedule`);
    });
  });
}

test("the calendar files and the search need a login", async ({ request }) => {
  for (const path of ["/api/schedule", "/api/search?q=basis"]) {
    expect((await request.get(path)).status(), path).toBe(401);
  }
});

test.describe("an evaluation of a student", () => {
  test.use({ storageState: authFile("student") });

  test("fits in every language", async ({ page }) => {
    for (const locale of LOCALES) {
      await chooseLanguage(page, locale);
      await page.goto("/student/grades");
      await page.locator("main button[aria-haspopup=dialog]").first().click();
      await expect(page.getByRole("dialog").getByRole("group")).toHaveCount(5);
      expect(await layoutProblems(page), locale).toEqual([]);
    }
  });
});

test("the calendar PDF needs a login", async ({ request }) => {
  const response = await request.get("/api/calendar/00000000-0000-4000-a000-000000000000");
  expect(response.status()).toBe(401);
});

test.describe("results of a student", () => {
  test.use({ storageState: authFile("student") });

  test("download as PDF, only for people who may see them", async ({ page, browser, playwright, baseURL }) => {
    // The newest KHS waits for an evaluation. The one before it is open.
    await page.goto("/student/grades");
    const semesters = page.getByRole("combobox", { name: "Pilih semester" }).locator("option");
    await page.goto(`/student/grades?semester=${await semesters.nth(1).getAttribute("value")}`);
    const khs = (await page.getByRole("link", { name: "Unduh PDF" }).getAttribute("href"))!;
    await page.goto("/student/grades?view=transcript");
    const transcript = (await page.getByRole("link", { name: "Unduh PDF" }).getAttribute("href"))!;
    for (const [address, name] of [
      [khs, "khs"],
      [transcript, "transcript"],
    ] as const) {
      const response = await page.request.get(address);
      expect(response.status()).toBe(200);
      expect(response.headers()["cache-control"]).toContain("no-store");
      expect(response.headers()["content-disposition"]).toMatch(new RegExp(`semesta-${name}-\\d+\\.pdf`));
      expect((await response.body()).subarray(0, 5).toString()).toBe("%PDF-");
    }
    expect((await page.request.get(khs.split("?")[0]!)).status()).toBe(404);

    // Without this, the new context would quietly use the login of this test.
    const visitor = await playwright.request.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
    expect((await visitor.get(transcript)).status()).toBe(401);
    await visitor.dispose();

    // The advisor and admins may open it. Another student's results stay closed to this student.
    const admin = await browser.newContext({ storageState: authFile("admin") });
    const users = await admin.newPage();
    await users.goto("/admin/users");
    expect((await users.request.get(transcript)).status()).toBe(200);
    const own = transcript.split("/")[3]!;
    const others = await users.locator("main td a").evaluateAll((links) => links.map((a) => a.getAttribute("href")!));
    const other = others.map((href) => href.split("/").at(-1)!).find((id) => id !== own)!;
    expect((await page.request.get(`/api/records/${other}/transcript`)).status()).toBe(404);
    await admin.close();
  });
});

test.describe("graduation of one person", () => {
  test.use({ storageState: authFile("owner") });

  test("the admin pages of a student and a ceremony fit in every language", async ({ page }) => {
    for (const locale of LOCALES) {
      await chooseLanguage(page, locale);
      for (const [list, link] of [
        ["/admin/graduation", "main a[href^='/admin/graduation/']"],
        ["/admin/graduation?view=ceremony", "main a[href^='/admin/graduation/ceremonies/']"],
      ] as const) {
        await page.goto(list);
        const href = (await page.locator(link).first().getAttribute("href"))!;
        await page.goto(href);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await layoutProblems(page), `${locale} ${href}`).toEqual([]);
      }
    }
  });
});
