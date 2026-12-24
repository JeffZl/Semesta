import type { BrowserContext, Page } from "@playwright/test";

import accounts from "../../src/lib/demo/accounts.json" with { type: "json" };

export const PASSWORD_ROLES = ["student", "lecturer", "parent", "admin"] as const;
export type TestRole = (typeof PASSWORD_ROLES)[number];

export const authFile = (role: TestRole) => `tests/e2e/.auth/${role}.json`;

export function emailOf(key: string): string {
  const account = accounts.find((candidate) => candidate.key === key);
  if (!account) throw new Error(`Unknown demo account: ${key}`);
  return account.email;
}

export async function logInWithForm(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi").fill(password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

/** The access token inside the session cookie, which may be split into numbered parts. */
export async function accessToken(context: BrowserContext): Promise<string> {
  const parts = (await context.cookies())
    .filter(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  const value = parts.map((part) => part.value).join("");
  return JSON.parse(Buffer.from(value.replace(/^base64-/, ""), "base64url").toString("utf8")).access_token;
}

/** Asks Supabase itself whether a session still exists. A token alone stays readable for an hour. */
export async function sessionStatus(token: string): Promise<number> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, authorization: `Bearer ${token}` },
  });
  return response.status;
}
