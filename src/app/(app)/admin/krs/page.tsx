import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { LinkSelect } from "@/components/link-select";
import { Button } from "@/components/ui/button";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { KrsTable } from "@/features/krs/krs-table";
import { getAllKrs, isKrsOpen } from "@/features/krs/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import { FULL_DATE } from "@/i18n/formats";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("krs");

const FILTERS = ["submitted", "approved", "rejected", "draft", "none"] as const;

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const t = await getTranslations("krs");
  const status = await getTranslations("status.krs");
  const term = await getTranslations("semester");
  const format = await getFormatter();
  const semester = await getActiveSemester();
  if (!semester) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title={t("title")} />
        <p className="text-muted-foreground">{t("noSemester")}</p>
      </div>
    );
  }

  const all = await getAllKrs();
  const matching = (filter: string) => all.filter((row) => (row.status ?? "none") === filter);
  const filter = FILTERS.find((value) => value === params.status);
  const rows = filter ? matching(filter) : all;
  const now = new Date();
  const lastDay = format.dateTime(new Date(Date.parse(semester.krs_closes_at) - 1), FULL_DATE);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t("title")}>
        <Button asChild variant="outline">
          <Link href="/admin/semesters">{t("admin.setPeriod")}</Link>
        </Button>
      </PageHeader>
      <div>
        <p className="font-medium">
          {term("name", { term: term(`terms.${semester.term}`), year: semester.academic_year })}
        </p>
        <p className="text-muted-foreground">
          {isKrsOpen(semester, now)
            ? t("openUntil", { date: lastDay })
            : now < new Date(semester.krs_opens_at)
              ? t("opensOn", { date: format.dateTime(new Date(semester.krs_opens_at), FULL_DATE) })
              : t("closedOn", { date: lastDay })}
        </p>
        <p>
          {t(semester.term === "antara" ? "admin.progressShort" : "admin.progress", {
            approved: matching("approved").length,
            total: all.length,
          })}
        </p>
      </div>
      <div className="md:max-w-xs">
        <LinkSelect
          label={t("admin.filter")}
          value={filter ?? ""}
          options={[
            { value: "", label: t("admin.all", { count: all.length }), href: "/admin/krs" },
            ...FILTERS.map((value) => ({
              value,
              label: t("admin.option", {
                status: value === "none" ? t("none") : status(value),
                count: matching(value).length,
              }),
              href: `/admin/krs?status=${value}`,
            })),
          ]}
        />
      </div>
      {rows.length > 0 ? (
        <KrsTable label={t("title")} rows={rows} path="/admin/krs" />
      ) : (
        <p className="text-muted-foreground">{t("admin.empty")}</p>
      )}
    </div>
  );
}
