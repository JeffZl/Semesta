import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { LanguageSwitcher } from "@/components/language-switcher";
import { Logo } from "@/components/logo";
import { ThemeSwitcher } from "@/components/theme-switcher";

/** For people without an account, such as an employer who got a certificate or checks a student card. */
export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const t = await getTranslations("app");
  return (
    <main className="mx-auto flex min-h-dvh max-w-160 flex-col gap-10 px-4 py-8 md:px-8 md:py-16">
      <header>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-3 text-lg font-bold underline-offset-4 hover:underline"
        >
          <Logo />
          {t("name")}
        </Link>
        <p className="max-w-[60ch] text-sm text-muted-foreground">{t("tagline")}</p>
      </header>
      <div className="flex flex-1 flex-col gap-8">{children}</div>
      <footer className="flex flex-wrap gap-4">
        <LanguageSwitcher />
        <ThemeSwitcher />
      </footer>
    </main>
  );
}
