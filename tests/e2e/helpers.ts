import type { BrowserContext, Page } from "@playwright/test";

import accounts from "../../src/lib/demo/accounts.json" with { type: "json" };

export const PASSWORD_ROLES = ["student", "lecturer", "parent", "admin"] as const;
export type TestRole = (typeof PASSWORD_ROLES)[number];

export const OWNER_EMAIL = "owner@example.com";

export const authFile = (role: TestRole | "freshman" | "finalStudent" | "graduate" | "owner") =>
  `tests/e2e/.auth/${role}.json`;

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

/** What an element check needs to know about the layout: no sideways scrolling, no tiny or cut-off controls. */
export async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const found: string[] = [];
    if (root.scrollWidth > root.clientWidth) found.push(`scrolls sideways by ${root.scrollWidth - root.clientWidth}px`);
    for (const element of document.querySelectorAll<HTMLElement>("a, button, label:has(input[type=radio])")) {
      if (!element.checkVisibility({ visibilityProperty: true }) || element.getRootNode() !== document) continue;
      const { width, height } = element.getBoundingClientRect();
      if (width < 44 || height < 44) found.push(`too small: ${element.textContent} (${width}x${height})`);
      if (element.scrollWidth > element.clientWidth + 1) found.push(`text cut off: ${element.textContent}`);
    }
    for (const table of document.querySelectorAll("table")) {
      const extra = table.scrollWidth - table.parentElement!.clientWidth;
      if (extra > 1) found.push(`table too wide by ${extra}px: ${table.getAttribute("aria-label")}`);
    }
    return found;
  });
}

export const LANGUAGES = [
  { name: "Indonesia", lang: "id" },
  { name: "English", lang: "en" },
  { name: "中文", lang: "zh-Hans" },
] as const;

/** Changes the language from the account menu in the header. */
export async function switchLanguage(page: Page, { name, lang }: (typeof LANGUAGES)[number]) {
  await page.getByRole("banner").getByRole("button").last().click();
  await page.getByRole("radio", { name }).check({ force: true });
  await page.locator(`html[lang="${lang}"]`).waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "detached" });
}

/** Opens the next pages in this language, as if the visitor had chosen it. */
export async function chooseLanguage(page: Page, locale: "id" | "en" | "zh") {
  await page.context().addCookies([{ name: "semesta-locale", value: locale, url: "http://localhost:3000" }]);
}
export const LOCALES = ["id", "en", "zh"] as const;
