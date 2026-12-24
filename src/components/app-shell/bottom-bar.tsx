"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

import { NavIcon } from "./nav-icon";
import { NAVIGATION, navHref, navKeyForPath, type NavKey } from "./navigation";
import { UnreadMark } from "./unread-mark";

/** Phones only. Pages without their own place in the bar belong to "Lainnya". */
export function BottomBar({ role, hidden, unread }: { role: Role; hidden: readonly NavKey[]; unread: number }) {
  const t = useTranslations("nav");
  const notifications = useTranslations("notifications");
  const current = navKeyForPath(role, usePathname());
  const bottom: readonly NavKey[] = NAVIGATION[role].bottom.filter((key) => !hidden.includes(key));
  const active = current && bottom.includes(current) ? current : "more";

  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="flex h-16">
        {[...bottom, "more" as const].map((key) => (
          <li key={key} className="min-w-0 flex-1">
            <Link
              href={navHref(role, key)}
              aria-label={
                key === "more" && unread > 0 ? notifications("moreUnread", { count: unread }) : t(`items.${key}.label`)
              }
              aria-current={active === key ? "page" : undefined}
              className="flex h-full flex-col items-center justify-center text-xs text-muted-foreground -outline-offset-2 aria-[current=page]:font-bold aria-[current=page]:text-primary"
            >
              <span
                className={cn(
                  "relative flex h-8 w-11 items-center justify-center",
                  key === "scan" && "rounded-md bg-primary text-primary-foreground",
                )}
              >
                <NavIcon name={key} />
                {key === "more" ? <UnreadMark count={unread} /> : null}
              </span>
              {t(`items.${key}.short`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
