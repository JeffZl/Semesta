import { getFormatter, getTranslations } from "next-intl/server";

import { ViewLinks } from "@/components/view-links";
import { Pager, queryOf, SearchForm } from "@/features/admin/list-parts";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { ChangeTable } from "@/features/history/change-table";
import { getChanges, HISTORY_KINDS } from "@/features/history/queries";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("history");

const PATH = "/admin/history";

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const view = HISTORY_KINDS.find((value) => value === params.view) ?? "all";
  const query = queryOf(params);
  const t = await getTranslations("history");
  const nav = await getTranslations("nav.items");
  const admin = await getTranslations("admin");
  const format = await getFormatter();
  const { changes, page, pages, total } = await getChanges(view, query, Number(params.page));
  const list = { path: PATH, view, query };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={nav("history.label")} />
      <p className="max-w-[70ch] text-muted-foreground">{t("intro")}</p>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap">
        <ViewLinks
          label={t("pick")}
          current={view}
          className="self-start"
          options={HISTORY_KINDS.map((value) => ({
            value,
            label: t(`kinds.${value}`),
            href: `${PATH}?${new URLSearchParams({ view: value, ...(query && { q: query }) })}`,
          }))}
        />
        <SearchForm {...list} />
      </div>
      <p role="status" className="text-sm text-muted-foreground tabular-nums">
        {t("found", { count: total, shown: format.number(total) })}
      </p>
      {changes.length === 0 ? (
        <p className="text-muted-foreground">{query ? admin("empty.search") : t("empty")}</p>
      ) : (
        <ChangeTable changes={changes} />
      )}
      <Pager {...list} page={page} pages={pages} />
    </div>
  );
}
