import { ChevronLeft, ChevronRight, Search as SearchIcon } from "lucide-react";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const PAGE_SIZE = 20;

type Params = Record<string, string | string[] | undefined>;

export const queryOf = (params: Params): string => (typeof params.q === "string" ? params.q.trim().slice(0, 100) : "");

/** One page of a list. A page number that does not exist becomes the nearest one. */
export function pageOf<T>(found: readonly T[], params: Params) {
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Math.trunc(Number(params.page)) || 1));
  return { page, pages, shown: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
}

/** The whole university is a few hundred people, so searching here is quick and covers name and number. */
export function matches(query: string, ...texts: string[]): boolean {
  return texts.join(" ").toLowerCase().includes(query.toLowerCase());
}

type SearchProps = { path: string; view: string; query: string };

export function SearchForm({ path, view, query }: SearchProps) {
  const t = useTranslations("admin");
  return (
    <form action={path} className="flex min-w-0 flex-1 gap-2">
      <input type="hidden" name="view" value={view} />
      <Input
        key={`${view}-${query}`}
        type="search"
        name="q"
        defaultValue={query}
        aria-label={t("search")}
        placeholder={t("search")}
      />
      <Button type="submit" variant="outline" size="icon" aria-label={t("searchButton")}>
        <SearchIcon aria-hidden />
      </Button>
    </form>
  );
}

type PagerProps = SearchProps & { page: number; pages: number };

export function Pager({ path, view, query, page, pages }: PagerProps) {
  const t = useTranslations("admin");
  const format = useFormatter();
  if (pages <= 1) return null;
  const href = (target: number) =>
    `${path}?${new URLSearchParams({ view, ...(query && { q: query }), page: String(target) })}`;
  return (
    <nav aria-label={t("pages")} className="flex items-center justify-center gap-4">
      <PageLink href={href(page - 1)} isOff={page === 1} label={t("previousPage")}>
        <ChevronLeft aria-hidden />
      </PageLink>
      <span className="text-sm tabular-nums">
        {t("pageOf", { page: format.number(page), pages: format.number(pages) })}
      </span>
      <PageLink href={href(page + 1)} isOff={page === pages} label={t("nextPage")}>
        <ChevronRight aria-hidden />
      </PageLink>
    </nav>
  );
}

type PageLinkProps = { href: string; isOff: boolean; label: string; children: React.ReactNode };

function PageLink({ href, isOff, label, children }: PageLinkProps) {
  if (isOff) {
    return (
      <Button variant="outline" size="icon" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="icon">
      <Link href={href} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
