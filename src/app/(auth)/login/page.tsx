import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/language-switcher";
import { Logo } from "@/components/logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { DemoLoginButtons } from "@/features/auth/demo-login-buttons";
import { LoginForm } from "@/features/auth/login-form";
import { homePath } from "@/lib/auth/roles";
import { getProfile } from "@/lib/auth/session";
import { env } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("login");
  return { title: t("title") };
}

export default async function LoginPage() {
  const profile = await getProfile();
  if (profile) redirect(homePath(profile.role));

  const app = await getTranslations("app");
  const t = await getTranslations("login");

  return (
    <main className="mx-auto flex min-h-dvh max-w-220 flex-col justify-center gap-10 px-4 py-8 md:px-8">
      <header className="flex flex-col gap-2">
        <h1 className="flex items-center gap-3 text-xl font-bold">
          <Logo className="size-10" />
          {app("name")}
        </h1>
        <p className="max-w-[60ch] text-muted-foreground">{app("tagline")}</p>
      </header>
      <div className="grid gap-10 md:grid-cols-2 md:gap-12">
        {env.isDemoMode() ? (
          <section className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-bold">{t("demoTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("demoHint")}</p>
            </div>
            <DemoLoginButtons />
          </section>
        ) : null}
        <section className="flex flex-col gap-4 max-md:border-t max-md:pt-8 md:border-l md:pl-12">
          <h2 className="text-lg font-bold">{t("formTitle")}</h2>
          <LoginForm />
        </section>
      </div>
      <footer className="flex flex-wrap gap-4">
        <LanguageSwitcher />
        <ThemeSwitcher />
      </footer>
    </main>
  );
}
