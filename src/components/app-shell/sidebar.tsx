"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Logo } from "@/components/logo";
import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";

import { NavIcon } from "./nav-icon";
import { NAVIGATION, navHref, navKeyForPath, type NavKey } from "./navigation";

/** Desktop: always full. Tablet: icons with short labels, opened to full by tapping the menu button. */
export function Sidebar({ role, hidden }: { role: Role; hidden: readonly NavKey[] }) {
  const t = useTranslations("nav");
  const app = useTranslations("app");
  const active = navKeyForPath(role, usePathname());
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLElement>(null);

  // The menu can be longer than the screen, so the current page is never left outside it.
  useEffect(() => {
    const item = menu.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (!menu.current || !item) return;
    const frame = menu.current.getBoundingClientRect();
    const { top, bottom } = item.getBoundingClientRect();
    if (top < frame.top) menu.current.scrollTop -= frame.top - top + 48;
    else if (bottom > frame.bottom) menu.current.scrollTop += bottom - frame.bottom + 48;
  }, [active, open]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  const ToggleIcon = open ? PanelLeftClose : PanelLeftOpen;

  return (
    <>
      {open ? (
        <div
          aria-hidden
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-30 hidden bg-black/40 md:block lg:hidden"
        />
      ) : null}
      <aside
        data-sidebar={open ? "open" : "closed"}
        className={cn(
          "fixed inset-y-0 left-0 z-40 hidden w-22 flex-col border-r bg-surface transition-[width] duration-150 md:flex",
          "wide:w-64 data-[sidebar=open]:max-lg:shadow-lg",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-center border-b px-2 wide:justify-between wide:px-4">
          <Link
            href={`/${role}`}
            onClick={() => setOpen(false)}
            className="hidden min-h-11 items-center gap-3 rounded-md text-lg font-bold wide:flex"
          >
            <Logo />
            {app("name")}
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="sidebar-navigation"
            onClick={() => setOpen((value) => !value)}
            className="flex size-11 cursor-pointer items-center justify-center rounded-md hover:bg-accent lg:hidden"
          >
            <ToggleIcon aria-hidden className="size-5" />
            <span className="sr-only">{t(open ? "closeMenu" : "openMenu")}</span>
          </button>
        </div>
        <nav
          ref={menu}
          id="sidebar-navigation"
          aria-label={t("main")}
          className="scrollbar-slim flex-1 overscroll-contain p-2 [--slim-padding:0.5rem] wide:p-3 wide:[--slim-padding:0.75rem]"
        >
          {NAVIGATION[role].groups.map(([group, keys]) => (
            <div key={group} className="border-t py-2 first:border-t-0 first:pt-0 wide:border-t-0 wide:pt-3 wide:pb-0">
              <p className="hidden px-3 pt-1 pb-1.5 text-xs font-medium text-muted-foreground wide:block">
                {t(`groups.${group}`)}
              </p>
              <ul className="flex flex-col gap-0.5">
                {keys
                  .filter((key) => !hidden.includes(key))
                  .map((key) => (
                    <li key={key}>
                      <Link
                        href={navHref(role, key)}
                        aria-label={t(`items.${key}.label`)}
                        aria-current={active === key ? "page" : undefined}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex min-h-14 flex-col items-center justify-center gap-1 rounded-md px-1 text-xs text-muted-foreground",
                          "wide:min-h-11 wide:flex-row wide:justify-start wide:gap-3 wide:px-3 wide:text-sm",
                          "hover:bg-accent hover:text-foreground",
                          "aria-[current=page]:bg-primary/12 aria-[current=page]:font-bold aria-[current=page]:text-primary",
                        )}
                      >
                        <NavIcon name={key} />
                        <span className="wide:hidden">{t(`items.${key}.short`)}</span>
                        <span className="hidden wide:inline">{t(`items.${key}.label`)}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
