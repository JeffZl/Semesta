import { createECDH, randomBytes } from "node:crypto";

import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

import { emailOf, logInWithForm } from "./helpers";

test("the app has what a phone needs to install it", async ({ page, request }) => {
  await page.goto("/login");
  const href = (await page.locator("link[rel=manifest]").getAttribute("href"))!;
  const manifest = await (await request.get(href)).json();
  expect(manifest).toMatchObject({ name: "Semesta", start_url: "/", scope: "/", display: "standalone" });
  expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === "maskable")).toBe(true);
  const icons: { src: string; sizes: string }[] = [
    ...manifest.icons,
    { src: (await page.locator("link[rel=apple-touch-icon]").getAttribute("href"))!, sizes: "180x180" },
  ];
  for (const { src, sizes } of icons) {
    const size = await page.evaluate(async (address) => {
      const image = await createImageBitmap(await (await fetch(address)).blob());
      return `${image.width}x${image.height}`;
    }, src);
    expect(size, src).toBe(sizes);
  }
  await expect(page.locator("meta[name=theme-color]")).toHaveCount(2);
});

async function logOut(page: Page) {
  await page.getByRole("banner").getByRole("button").last().click();
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/login$/);
}

/** Every address that is stored in this browser. */
const stored = (page: Page) =>
  page.evaluate(async () => {
    const names = await caches.keys();
    const requests = await Promise.all(names.map(async (name) => (await caches.open(name)).keys()));
    return requests.flat().map(({ url }) => new URL(url).pathname);
  });

test("nothing private stays in the browser, and without a connection there is a friendly page", async ({ browser }) => {
  // Its own login, because this test logs out.
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await logInWithForm(page, emailOf("student"), process.env.DEMO_ACCOUNT_PASSWORD!);
  await expect(page).toHaveURL(/\/student$/);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  // The service worker sees every one of these pages.
  for (const path of ["/student/grades", "/student/payments", "/student/profile"]) {
    const response = await page.goto(path);
    expect(response!.headers()["cache-control"], path).toMatch(/no-store/);
  }
  expect(await stored(page)).toEqual(["/offline"]);

  await context.setOffline(true);
  await page.goto("/student/grades");
  await expect(page.getByRole("heading", { name: "Tidak ada koneksi" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "No connection" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "无网络连接" })).toBeVisible();
  expect(await page.content()).not.toContain("Raka");

  await context.setOffline(false);
  await page.getByRole("button", { name: /Coba lagi/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Nilai" })).toBeVisible();

  await page.goto("/student/profile");
  await logOut(page);
  expect(await stored(page)).toEqual(["/offline"]);
  await page.goBack();
  await expect(page.getByLabel("Kata sandi")).toBeVisible();
  await context.close();
});

test.describe("push messages", () => {
  test.use({ storageState: { cookies: [], origins: [] }, permissions: ["notifications"] });

  // Unknown to the push service, so nobody ever gets a message through it.
  const endpoint = `https://fcm.googleapis.com/fcm/send/semesta-test-${randomBytes(12).toString("hex")}`;
  const database = () =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
      auth: { persistSession: false },
    }).from("push_subscriptions");
  const owner = async () => {
    const { data, error } = await database().select("locale, profiles(email)").eq("endpoint", endpoint);
    if (error) throw error;
    return data.map(({ locale, profiles }) => `${(profiles as unknown as { email: string }).email} ${locale}`);
  };
  test.afterAll(async () => void (await database().delete().eq("endpoint", endpoint)));

  test("belong to the person who is signed in, in the language of the browser", async ({ page }) => {
    // The test browser has no push service and always blocks notifications, so this is what a real one would answer.
    const keys = createECDH("prime256v1");
    const subscription = {
      endpoint,
      keys: { p256dh: keys.generateKeys("base64url"), auth: randomBytes(16).toString("base64url") },
    };
    await page.addInitScript((answer) => {
      Object.defineProperty(Notification, "permission", { get: () => "granted" });
      Notification.requestPermission = () => Promise.resolve("granted");
      PushManager.prototype.subscribe = () => Promise.resolve({ toJSON: () => answer } as unknown as PushSubscription);
    }, subscription);

    await page.goto("/login");
    await page.getByRole("button", { name: "Coba sebagai Mahasiswa", exact: true }).click();
    await expect(page).toHaveURL(/\/student$/);
    await page.goto("/student/notifications");
    await page.getByRole("link", { name: "Atur notifikasi di perangkat ini" }).click();
    await page.getByRole("button", { name: "Aktifkan notifikasi" }).click();
    await expect(page.getByText("Perangkat ini mendapat notifikasi Anda.")).toBeVisible();
    expect(await owner()).toEqual([`${emailOf("student")} id`]);
    const cookie = (await page.context().cookies()).find(({ name }) => name === "semesta-device");
    expect(cookie?.httpOnly).toBe(true);

    await page.getByRole("banner").getByRole("button").last().click();
    await page.getByRole("radio", { name: "English" }).check({ force: true });
    await expect(page.getByText("This device gets your notifications.")).toBeAttached();
    expect(await owner()).toEqual([`${emailOf("student")} en`]);
    await page.getByRole("radio", { name: "Indonesia" }).check({ force: true });
    await expect(page.locator("html")).toHaveAttribute("lang", "id");
    await page.keyboard.press("Escape");

    // The next person on this device starts without them.
    await logOut(page);
    expect(await owner()).toEqual([]);
    await page.getByRole("button", { name: "Coba sebagai Dosen" }).click();
    await expect(page).toHaveURL(/\/lecturer$/);
    await page.goto("/lecturer/profile");
    await expect(page.getByRole("button", { name: "Aktifkan notifikasi" })).toBeVisible();

    await page.getByRole("button", { name: "Aktifkan notifikasi" }).click();
    await expect(page.getByText("Perangkat ini mendapat notifikasi Anda.")).toBeVisible();
    expect(await owner()).toEqual([`${emailOf("lecturer")} id`]);
    await page.getByRole("button", { name: "Matikan notifikasi" }).click();
    await expect(page.getByRole("button", { name: "Aktifkan notifikasi" })).toBeVisible();
    expect(await owner()).toEqual([]);
  });
});
