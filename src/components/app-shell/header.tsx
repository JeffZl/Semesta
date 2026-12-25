"use client";

import { ChevronDown, LogOut } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { logout } from "@/features/auth/actions";
import { DemoLoginButtons } from "@/features/auth/demo-login-buttons";
import { SearchDialog } from "@/features/search/search-dialog";
import type { Role } from "@/lib/auth/roles";

import { NavIcon } from "./nav-icon";
import { UnreadMark } from "./unread-mark";
import { NAVIGATION, navHref, type NavKey } from "./navigation";

type Props = {
  role: Role;
  name: string;
  isDemoMode: boolean;
  /** The owner sees the label only, so one tap cannot end the owner's session. */
  canSwitchRole: boolean;
  unread: number;
  hidden: readonly NavKey[];
};

export function Header({ role, name, isDemoMode, canSwitchRole, unread, hidden }: Props) {
  const app = useTranslations("app");
  const nav = useTranslations("nav");
  const account = useTranslations("account");
  const roles = useTranslations("role");
  const notifications = useTranslations("notifications");
  const shortcuts = NAVIGATION[role].account;

  return (
    <header className="sticky top-0 z-20 border-b bg-background">
      <div className="mx-auto flex h-16 max-w-300 items-center gap-2 px-4 md:px-8">
        <span className="text-lg font-bold md:hidden">{app("name")}</span>
        <div className="ml-auto flex items-center gap-2 md:ml-0 md:flex-1 md:justify-between">
          {isDemoMode ? <DemoMode canSwitchRole={canSwitchRole} /> : <span />}
          <div className="flex items-center gap-1">
            <SearchDialog role={role} hidden={hidden} />
            {shortcuts.map((key) => (
              <Button key={key} asChild variant="ghost" size="icon" className="max-md:hidden">
                <Link
                  href={navHref(role, key)}
                  aria-label={
                    key === "notifications" && unread > 0
                      ? notifications("withUnread", { count: unread })
                      : nav(`items.${key}.label`)
                  }
                  className="relative"
                >
                  <NavIcon name={key} />
                  {key === "notifications" ? <UnreadMark count={unread} /> : null}
                </Link>
              </Button>
            ))}
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" size="icon" aria-label={account("open", { name })}>
                  <span aria-hidden className="font-bold">
                    {initials(name)}
                  </span>
                </Button>
              </PopoverTrigger>
              <PopoverContent className="flex flex-col gap-4">
                <div>
                  <p className="font-medium">{name}</p>
                  <p className="text-sm text-muted-foreground">{roles(role)}</p>
                </div>
                <LanguageSwitcher />
                <ThemeSwitcher />
                <LogoutButton />
              </PopoverContent>
            </Popover>
          </div>
        </div>
      </div>
    </header>
  );
}

export function LogoutButton() {
  const t = useTranslations("account");
  return (
    <form action={logout}>
      <Button type="submit" variant="outline" className="w-full">
        <LogOut aria-hidden />
        {t("logout")}
      </Button>
    </form>
  );
}

function DemoMode({ canSwitchRole }: { canSwitchRole: boolean }) {
  const t = useTranslations("demo");
  if (!canSwitchRole) return <span className="text-sm text-muted-foreground">{t("label")}</span>;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="px-3">
          {t("label")}
          <ChevronDown aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="flex w-64 flex-col gap-3">
        <p className="text-sm text-muted-foreground">{t("switchTitle")}</p>
        <DemoLoginButtons compact />
      </PopoverContent>
    </Popover>
  );
}

function initials(name: string): string {
  const words = name.split(/\s+/).filter((word) => word && !word.endsWith("."));
  return [words[0], words.length > 1 ? words[words.length - 1] : undefined]
    .map((word) => word?.[0]?.toUpperCase() ?? "")
    .join("");
}
