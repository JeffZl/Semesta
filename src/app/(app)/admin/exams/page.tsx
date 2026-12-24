import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { ViewLinks } from "@/components/view-links";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { ExamTime } from "@/features/exams/exam-time";
import { EXAM_TYPES, getExams } from "@/features/exams/queries";
import { SeatsButton } from "@/features/exams/seats-button";
import { localized } from "@/i18n/localized";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("exams");

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const type = params.type === "uas" ? "uas" : "uts";
  const t = await getTranslations("exams");
  const locale = await getLocale();
  const found = await getExams(type);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t("title")} />
      <ViewLinks
        label={t("type")}
        current={type}
        className="self-start"
        options={EXAM_TYPES.map((value) => ({
          value,
          label: value.toUpperCase(),
          href: `/admin/exams?type=${value}`,
        }))}
      />
      {!found ? (
        <p className="text-muted-foreground">{t("noSemester")}</p>
      ) : found.exams.length === 0 ? (
        <p className="text-muted-foreground">{t("noExams")}</p>
      ) : (
        <>
          <SeatsButton key={type} semesterId={found.semesterId} type={type} />
          <DataTable
            label={t(type)}
            rows={found.exams}
            rowKey={({ id }) => id}
            columns={[
              {
                key: "course",
                label: t("course"),
                isTitle: true,
                cell: (exam) => (
                  <Link
                    href={`/admin/classes/${exam.classId}`}
                    className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                  >
                    {t("classLine", { course: localized(exam.course, locale), section: exam.section })}
                  </Link>
                ),
              },
              {
                key: "when",
                label: t("when"),
                cell: (exam) => <ExamTime startsAt={exam.startsAt} endsAt={exam.endsAt} />,
              },
              { key: "room", label: t("room"), cell: (exam) => exam.room },
              {
                key: "seats",
                label: t("seats"),
                isNumber: true,
                cell: (exam) => t("seatCount", { given: exam.given, total: exam.total }),
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
