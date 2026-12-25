"use client";

import { BookOpen, Search, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";

import { NavIcon } from "@/components/app-shell/nav-icon";
import { navHref, navKeys, type NavKey } from "@/components/app-shell/navigation";
import { Button } from "@/components/ui/button";
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { Role } from "@/lib/auth/roles";

import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH, type SearchResult } from "./types";

const WAIT_MS = 200;
const ICONS = { classes: BookOpen, people: UserRound };

type Found = { query: string; results: SearchResult[]; isError: boolean };
const NOTHING: Found = { query: "", results: [], isError: false };

const never = () => () => {};
const isMac = () => /mac|iphone|ipad/i.test(navigator.platform);

type Props = { role: Role; hidden: readonly NavKey[] };

/** Opens with a tap, or with Ctrl K (Command K on a Mac) from anywhere. */
export function SearchDialog({ role, hidden }: Props) {
  const t = useTranslations("search");
  const [isOpen, setIsOpen] = useState(false);
  // Null on the server, which does not know the keyboard.
  const shortcut = useSyncExternalStore(
    never,
    () => (isMac() ? "mac" : "other"),
    () => null,
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey)
        return;
      event.preventDefault();
      setIsOpen((open) => !open);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          aria-label={t("open")}
          aria-keyshortcuts="Control+K Meta+K"
          className="w-11 px-0 text-muted-foreground lg:w-56 lg:justify-start lg:px-3"
        >
          <Search aria-hidden />
          <span className="hidden lg:inline">{t("open")}</span>
          {shortcut ? (
            <kbd className="ml-auto hidden font-sans text-xs lg:inline">{t(`shortcut.${shortcut}`)}</kbd>
          ) : null}
        </Button>
      </DialogTrigger>
      {/* On phones it fills the screen from the top, so the keyboard never covers the results. */}
      <DialogContent
        closeLabel={t("close")}
        className="gap-0 overflow-hidden p-0 max-md:inset-0 max-md:max-h-none max-md:rounded-none max-md:border-0 md:top-24 md:max-h-[min(36rem,calc(100dvh-8rem))] md:translate-y-0 md:p-0"
      >
        <DialogTitle className="sr-only">{t("open")}</DialogTitle>
        <SearchPanel role={role} hidden={hidden} onChoose={() => setIsOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function SearchPanel({ role, hidden, onChoose }: Props & { onChoose: () => void }) {
  const t = useTranslations("search");
  const nav = useTranslations("nav.items");
  const router = useRouter();
  const [text, setText] = useState("");
  const [found, setFound] = useState<Found>(NOTHING);
  const [marked, setMarked] = useState("");
  const query = text.trim();
  // Parents have pages about their child, but none about classes or people.
  const isAsking = role !== "parent" && query.length >= MIN_QUERY_LENGTH;

  useEffect(() => {
    if (!isAsking) return;
    const request = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?${new URLSearchParams({ q: query })}`, { signal: request.signal });
        if (!response.ok) throw new Error(String(response.status));
        const { results } = (await response.json()) as { results: SearchResult[] };
        setFound({ query, results, isError: false });
      } catch {
        if (!request.signal.aborted) setFound({ query, results: [], isError: true });
      }
    }, WAIT_MS);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [isAsking, query]);

  const pages = navKeys(role)
    .filter((key) => !hidden.includes(key))
    .map((key) => ({ key, label: nav(`${key}.label`) }))
    .filter(({ label }) => label.toLowerCase().includes(query.toLowerCase()));
  const isWaiting = isAsking && found.query !== query;
  // The last results stay while the next ones load, so the list does not jump with every letter.
  const { results } = isAsking ? found : NOTHING;
  // In the order of the screen: the database sends classes before people.
  const ids = [...results.map(({ id }) => id), ...pages.map(({ key }) => `page-${key}`)];
  const isEmpty = ids.length === 0;
  const status = isWaiting
    ? t("searching")
    : isAsking && found.isError
      ? t("failed")
      : isEmpty
        ? t("empty", { query })
        : null;

  const go = (href: string) => {
    onChoose();
    router.push(href);
  };

  return (
    // The server has already searched, so the list shows what it gets.
    <Command
      shouldFilter={false}
      label={t("open")}
      // Results arrive later than the letters. The first one is marked again, so Enter always opens something.
      value={ids.includes(marked) ? marked : (ids[0] ?? "")}
      onValueChange={setMarked}
      className="flex-1"
    >
      <div className="pr-14 pl-4">
        <CommandInput
          value={text}
          onValueChange={setText}
          maxLength={MAX_QUERY_LENGTH}
          placeholder={t(role === "parent" ? "placeholderPages" : "placeholder")}
        />
      </div>
      <CommandList label={t("results")} className="flex-1 px-2">
        {(["classes", "people"] as const).map((group) => {
          const own = results.filter((result) => result.group === group);
          const Icon = ICONS[group];
          return own.length === 0 ? null : (
            <CommandGroup key={group} heading={t(`groups.${group}`)}>
              {own.map((result) => (
                <CommandItem key={result.id} value={result.id} onSelect={() => go(result.href)}>
                  <Icon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {result.title}
                    <span className="block text-sm text-muted-foreground">{result.detail}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          );
        })}
        {pages.length === 0 ? null : (
          <CommandGroup heading={t("groups.pages")}>
            {pages.map(({ key, label }) => (
              <CommandItem key={key} value={`page-${key}`} onSelect={() => go(navHref(role, key))}>
                <NavIcon name={key} className="text-muted-foreground" />
                {label}
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <p role="status" className="px-3 py-3 text-sm text-muted-foreground empty:hidden">
          {status}
        </p>
      </CommandList>
    </Command>
  );
}
