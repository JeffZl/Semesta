import Link from "next/link";
import { useTranslations } from "next-intl";

import { NavIcon } from "@/components/app-shell/nav-icon";
import { NAVIGATION, navHref, type NavKey } from "@/components/app-shell/navigation";
import { Button } from "@/components/ui/button";
import type { Role } from "@/lib/auth/roles";

/** Stands in for a page that a later phase builds. */
export function NotReady({ role, page }: { role: Role; page: NavKey }) {
  const t = useTranslations("notReady");
  const nav = useTranslations("nav.items");
  const home = NAVIGATION[role].bottom[0];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold">{nav(`${page}.label`)}</h1>
      <div className="flex flex-col items-start gap-4 border-t pt-6">
        <NavIcon name={page} className="size-6 text-muted-foreground" />
        <div className="flex max-w-[60ch] flex-col gap-1">
          <h2 className="font-medium">{t("title")}</h2>
          <p className="text-muted-foreground">{t("body", { page: nav(`${page}.label`) })}</p>
        </div>
        {page === home ? null : (
          <Button asChild variant="outline">
            <Link href={navHref(role, home)}>{t("home", { home: nav(`${home}.label`) })}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
