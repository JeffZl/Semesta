import { useTranslations } from "next-intl";

import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";

/** Becomes a redirect to the login page or the role's home page once login exists. */
export default function RootPage() {
  const t = useTranslations("app");

  return (
    <main className="mx-auto flex min-h-dvh max-w-300 flex-col justify-center gap-6 px-4 py-8 md:px-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-bold">{t("name")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t("tagline")}</p>
      </div>
      <div className="flex flex-wrap gap-4">
        <LanguageSwitcher />
        <ThemeSwitcher />
      </div>
    </main>
  );
}
