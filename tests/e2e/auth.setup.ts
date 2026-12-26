import { createClient } from "@supabase/supabase-js";
import { expect, test as setup } from "@playwright/test";

import { authFile, emailOf, logInWithForm, OWNER_EMAIL, PASSWORD_ROLES } from "./helpers";

setup.describe.configure({ mode: "serial" });

setup("demo login repairs a password that a visitor changed", async ({ page }) => {
  const visitor = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const original = process.env.DEMO_ACCOUNT_PASSWORD!;
  const signedIn = await visitor.auth.signInWithPassword({ email: emailOf("lecturer"), password: original });
  expect(signedIn.error).toBeNull();
  const changed = await visitor.auth.updateUser({ password: `changed-${crypto.randomUUID()}` });
  expect(changed.error).toBeNull();

  await page.goto("/login");
  await page.getByRole("button", { name: "Coba sebagai Dosen" }).click();
  await expect(page).toHaveURL(/\/lecturer$/);

  const again = await visitor.auth.signInWithPassword({ email: emailOf("lecturer"), password: original });
  expect(again.error).toBeNull();
});

for (const role of PASSWORD_ROLES) {
  setup(`log in as ${role}`, async ({ page }) => {
    await logInWithForm(page, emailOf(role), process.env.DEMO_ACCOUNT_PASSWORD!);
    await expect(page).toHaveURL(new RegExp(`/${role}$`));
    await page.context().storageState({ path: authFile(role) });
  });
}

for (const [key, label] of [
  ["freshman", "Mahasiswa Baru"],
  ["finalStudent", "Mahasiswa Tingkat Akhir"],
  ["graduate", "Calon Wisudawan"],
] as const) {
  setup(`log in as ${label}`, async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: `Coba sebagai ${label}` }).click();
    await expect(page).toHaveURL(/\/student$/);
    await page.context().storageState({ path: authFile(key) });
  });
}

setup("log in as the owner", async ({ page }) => {
  await logInWithForm(page, OWNER_EMAIL, process.env.OWNER_PASSWORD!);
  await expect(page).toHaveURL(/\/admin$/);
  await page.context().storageState({ path: authFile("owner") });
});
