import { expect, test } from "@playwright/test";

import { accessToken, authFile, PASSWORD_ROLES, sessionStatus } from "./helpers";

const PAGES = {
  student: [
    "/student",
    "/student/schedule",
    "/student/classes",
    "/student/messages",
    "/student/messages/new",
    "/student/scan",
    "/student/events",
    "/student/calendar",
    "/student/krs",
    "/student/graduation",
    "/student/thesis",
    "/student/internship",
    "/student/assistants",
    "/student/services",
    "/student/consultations",
    "/student/status",
    "/student/payments",
    "/student/profile",
    "/student/notifications",
    "/student/more",
  ],
  lecturer: [
    "/lecturer",
    "/lecturer/schedule",
    "/lecturer/classes",
    "/lecturer/messages",
    "/lecturer/messages/new",
    "/lecturer/leave",
    "/lecturer/services",
    "/lecturer/consultations",
    "/lecturer/events",
    "/lecturer/events/scan",
    "/lecturer/calendar",
    "/lecturer/guidance",
    "/lecturer/thesis",
    "/lecturer/internship",
    "/lecturer/assistants",
    "/lecturer/evaluations",
    "/lecturer/profile",
    "/lecturer/notifications",
  ],
  parent: [
    "/parent",
    "/parent/schedule",
    "/parent/attendance",
    "/parent/grades",
    "/parent/graduation",
    "/parent/status",
    "/parent/payments",
    "/parent/calendar",
    "/parent/profile",
    "/parent/notifications",
  ],
  admin: [
    "/admin",
    "/admin/semesters",
    "/admin/faculties",
    "/admin/courses",
    "/admin/classes",
    "/admin/krs",
    "/admin/thesis",
    "/admin/internship",
    "/admin/assistants",
    "/admin/graduation",
    "/admin/users",
    "/admin/first-year",
    "/admin/status",
    "/admin/services",
    "/admin/payments",
    "/admin/payments/scholarships",
    "/admin/payments/relief",
    "/admin/parents",
    "/admin/calendar",
    "/admin/announcements",
    "/admin/events",
    "/admin/evaluations",
    "/admin/history",
    "/admin/demo",
  ],
};
const ALL_PAGES = Object.values(PAGES).flat();

test("without a login, every page leads to the login page", async ({ request }) => {
  for (const path of ["/", ...ALL_PAGES]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toMatch(/\/login$/);
  }
});

for (const role of PASSWORD_ROLES) {
  test.describe(role, () => {
    test.use({ storageState: authFile(role) });

    test("opens its own pages and is sent home from all others", async ({ request }) => {
      // About 60 pages, one after another.
      test.slow();
      for (const path of ALL_PAGES) {
        const response = await request.get(path, { maxRedirects: 0 });
        if (path.startsWith(`/${role}`)) {
          expect(response.status(), path).toBe(200);
        } else {
          expect(response.status(), path).toBe(307);
          expect(response.headers().location, path).toMatch(new RegExp(`/${role}$`));
        }
      }
    });

    test("is sent home from the login page", async ({ request }) => {
      const response = await request.get("/login", { maxRedirects: 0 });
      expect(response.status()).toBe(307);
      expect(response.headers().location).toMatch(new RegExp(`/${role}$`));
    });
  });
}

test("the session cookie is hidden from page scripts", async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFile("student") });
  const session = (await context.cookies()).filter(({ name }) => name.startsWith("sb-"));
  expect(session.length).toBeGreaterThan(0);
  expect(session.every(({ httpOnly }) => httpOnly)).toBe(true);
  await context.close();
});

test("logging out leaves other visitors on the same account signed in", async ({ browser }) => {
  const [first, second] = await Promise.all([browser.newContext(), browser.newContext()]);
  const tokens: string[] = [];
  for (const context of [first, second]) {
    const page = await context.newPage();
    await page.goto("/login");
    await page.getByRole("button", { name: "Coba sebagai Admin" }).click();
    await expect(page).toHaveURL(/\/admin$/);
    tokens.push(await accessToken(context));
  }

  const page = first.pages()[0]!;
  await page.getByRole("button", { name: /Buka menu akun/ }).click();
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/login$/);

  expect(await sessionStatus(tokens[0]!)).not.toBe(200);
  expect(await sessionStatus(tokens[1]!)).toBe(200);
  await Promise.all([first.close(), second.close()]);
});
