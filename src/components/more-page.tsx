import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { LogoutButton } from "@/components/app-shell/header";
import { NavIcon } from "@/components/app-shell/nav-icon";
import { NAVIGATION, navHref, type NavKey } from "@/components/app-shell/navigation";
import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

type Props = { role: Role; unread: number; hidden: readonly NavKey[] };

/** "Lainnya": every page that does not fit in the phone's bottom bar. */
export function MorePage({ role, unread, hidden }: Props) {
  const t = useTranslations("nav");
  const notifications = useTranslations("notifications");
  const { groups, account, bottom } = NAVIGATION[role];
  const inBar = new Set<NavKey>(bottom);
  const sections = [...groups, ["account", account] as const]
    .map(([group, keys]) => [group, keys.filter((key) => !inBar.has(key) && !hidden.includes(key))] as const)
    .filter(([, keys]) => keys.length > 0);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-bold">{t("items.more.label")}</h1>
      <div className="grid gap-6 md:grid-cols-2">
        {sections.map(([group, keys]) => (
          <section key={group} className="flex flex-col gap-1">
            <h2 className="text-sm text-muted-foreground">{t(`groups.${group}`)}</h2>
            <ul className="divide-y">
              {keys.map((key) => (
                <li key={key}>
                  <Link href={navHref(role, key)} className="flex min-h-12 items-center gap-3 rounded-md">
                    <NavIcon name={key} className="text-muted-foreground" />
                    {t(`items.${key}.label`)}
                    {key === "notifications" && unread > 0 ? (
                      <span className="ml-auto text-sm font-medium">{notifications("unread", { count: unread })}</span>
                    ) : null}
                    <ChevronRight
                      aria-hidden
                      className={cn(
                        "size-4 text-muted-foreground",
                        !(key === "notifications" && unread > 0) && "ml-auto",
                      )}
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="max-w-80">
        <LogoutButton />
      </div>
    </div>
  );
}
