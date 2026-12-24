import { expect, test, type Page, type Request } from "@playwright/test";

import { authFile } from "./helpers";

// These tests replace the demo data, so they run one after another.
test.describe.configure({ mode: "serial" });

const isAction = (request: Request) => request.method() === "POST" && Boolean(request.headers()["next-action"]);
const generatedAt = (page: Page) => page.getByRole("definition").nth(1).textContent();

async function replaceData(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  const sent = page.waitForRequest(isAction);
  await page.getByRole("alertdialog").getByRole("button", { name: button }).click();
  return sent;
}

test("only the owner can replace the data, even by copying the owner's request", async ({ browser }) => {
  const ownerContext = await browser.newContext({ storageState: authFile("owner") });
  const owner = await ownerContext.newPage();
  await owner.goto("/admin/demo");

  await owner.getByRole("radio", { name: /^KRS/ }).check();
  const generate = await replaceData(owner, "Buat Data Demo");
  await expect(owner.getByText("Data demo baru sudah siap.")).toBeVisible({ timeout: 20_000 });
  await expect(owner.getByRole("definition").first()).toHaveText("KRS");

  const reset = await replaceData(owner, "Reset Data Demo");
  await expect(owner.getByText("Data demo sudah direset.")).toBeVisible({ timeout: 20_000 });
  await expect(owner.getByRole("definition").first()).toHaveText("KRS");

  const visitorContext = await browser.newContext({ storageState: authFile("admin") });
  const visitor = await visitorContext.newPage();
  await visitor.goto("/admin/demo");
  await expect(visitor.getByText("Hanya pemilik Semesta")).toBeVisible();
  await expect(visitor.getByRole("button", { name: /Buat Data Demo|Reset Data Demo/ })).toHaveCount(0);
  const before = await generatedAt(visitor);

  for (const request of [generate, reset]) {
    const headers = request.headers();
    const response = await visitorContext.request.post(request.url(), {
      headers: {
        "next-action": headers["next-action"]!,
        "content-type": headers["content-type"]!,
        accept: headers.accept!,
        origin: new URL(request.url()).origin,
      },
      data: request.postData()!,
    });
    expect(await response.text()).toContain('"code":"not_allowed"');
  }
  await visitor.reload();
  expect(await generatedAt(visitor)).toBe(before);

  await owner.getByRole("radio", { name: /^Normal/ }).check();
  await replaceData(owner, "Buat Data Demo");
  await expect(owner.getByText("Data demo baru sudah siap.")).toBeVisible({ timeout: 20_000 });
  await Promise.all([ownerContext.close(), visitorContext.close()]);
});

test.describe("public demo admin", () => {
  test.use({ storageState: authFile("admin") });

  test("can start one live class, and gets the same one again", async ({ page }) => {
    await page.goto("/admin/demo");
    const button = page.getByRole("button", { name: "Mulai Kelas Sekarang" });
    await button.click();
    const result = page.getByText(/Ruang Demo, sampai pukul \d{2}[.:]\d{2}/);
    await expect(result).toBeVisible();
    await expect(page.getByText(/kelas LIVE/)).toBeVisible();
    const first = await result.textContent();

    await page.reload();
    await button.click();
    await expect(result).toHaveText(first!);
  });
});

test("the nightly address is closed without the secret", async ({ request }) => {
  for (const headers of [undefined, { authorization: "Bearer salah" }, { authorization: "Bearer undefined" }]) {
    expect((await request.get("/api/cron/demo-reset", { headers })).status()).toBe(401);
  }
});
