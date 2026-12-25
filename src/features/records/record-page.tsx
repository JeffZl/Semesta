import { Download } from "lucide-react";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { LinkSelect } from "@/components/link-select";
import { TabLinks } from "@/components/tab-links";
import { Button } from "@/components/ui/button";
import { OpenEvaluations } from "@/features/evaluations/open-evaluations";
import { isKhsWaiting } from "@/features/evaluations/queries";
import { GraduationProgress } from "@/features/graduation/progress";
import { BackLink } from "@/features/learning/class-frame";
import { localized } from "@/i18n/localized";
import { isLowGpa, repeatedCourses } from "@/lib/academic/grades";

import { Paper } from "./paper";
import { getFailedCourses, getPendingCourses, getRecord, type StudentRecord } from "./queries";
import { paperText } from "./text";

const VIEWS = ["khs", "transcript", "history", "graduation"] as const;
export type RecordSearch = Promise<Record<string, string | string[] | undefined>>;

type Props = {
  studentId: string;
  /** The address of this page, without a view. */
  path: string;
  /** For advisors and admins: where they came from. */
  backHref?: string;
  /** For parents: which child this is. */
  picker?: React.ReactNode;
  searchParams: RecordSearch;
};

/** KHS, transcript, and every attempt of one student. */
export async function RecordPage({ studentId, path, backHref, picker, searchParams }: Props) {
  const record = await getRecord(studentId);
  if (!record) notFound();
  const params = await searchParams;
  const view = VIEWS.find((value) => value === params.view) ?? "khs";
  const semester = record.semesters.find(({ id }) => id === params.semester) ?? record.semesters[0];

  const t = await getTranslations("grades");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  const isOwn = !backHref && !picker;
  const pending = isOwn ? await getPendingCourses(studentId) : [];
  // Only the student is held back. Parents, advisors, and admins cannot answer, so they read the KHS as always.
  const isWaiting = isOwn && view === "khs" && semester !== undefined && (await isKhsWaiting(semester.id));
  const list = new Intl.ListFormat(locale);
  const semesterName = ({ term, year }: StudentRecord["semesters"][number]) =>
    names("name", { term: names(`terms.${term}`), year });

  return (
    <div className="flex flex-col gap-6">
      {backHref ? <BackLink href={backHref}>{t("back")}</BackLink> : null}
      {picker}
      <h1 className="text-xl font-bold">{backHref ? t("ofStudent", { name: record.student.name }) : t("title")}</h1>
      {isOwn ? <OpenEvaluations /> : null}
      <LowGpaNote record={record} isOwn={isOwn} />
      {pending.length > 0 ? (
        <p className="max-w-[70ch] text-muted-foreground">
          {t("pending", { courses: list.format(pending.map((name) => localized(name, locale))) })}
        </p>
      ) : null}
      {semester ? (
        <>
          <TabLinks
            label={t("views.label")}
            current={view}
            options={VIEWS.map((value) => ({ value, label: t(`views.${value}`), href: `${path}?view=${value}` }))}
          />
          {view === "graduation" ? (
            <GraduationProgress studentId={studentId} />
          ) : view === "history" ? (
            <History record={record} />
          ) : (
            <>
              <div className="flex flex-col gap-3 md:flex-row md:items-center">
                {view === "khs" ? (
                  <LinkSelect
                    label={t("semester")}
                    value={semester.id}
                    options={record.semesters.map((item) => ({
                      value: item.id,
                      label: semesterName(item),
                      href: `${path}?view=khs&semester=${item.id}`,
                    }))}
                  />
                ) : null}
                {isWaiting ? null : (
                  <Button asChild variant="outline" className="self-start md:self-auto">
                    <a
                      href={`/api/records/${studentId}/${view}${view === "khs" ? `?semester=${semester.id}` : ""}`}
                      download
                    >
                      <Download aria-hidden />
                      {t("download")}
                    </a>
                  </Button>
                )}
              </div>
              {view === "transcript" ? <p className="max-w-[70ch] text-muted-foreground">{t("best")}</p> : null}
              {isWaiting ? (
                <p className="max-w-[70ch] rounded-md border bg-surface p-4">{t("evaluateFirst")}</p>
              ) : (
                <Paper text={await paperText(view, record, semester)} />
              )}
            </>
          )}
          <Failed record={record} />
        </>
      ) : (
        <p className="text-muted-foreground">{t("empty")}</p>
      )}
    </div>
  );
}

async function LowGpaNote({ record, isOwn }: { record: StudentRecord; isOwn: boolean }) {
  const latest = record.semesters.find(({ gpa }) => gpa !== null);
  if (!latest || !isLowGpa(latest.gpa)) return null;
  const t = await getTranslations("grades");
  const names = await getTranslations("semester");
  const format = await getFormatter();
  const { term, year } = latest;
  const semester = names("name", { term: names(`terms.${term}`), year });
  const ips = format.number(latest.gpa!, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <section className="rounded-md border bg-surface p-4">
      <h2 className="font-bold text-absent">{t("low.title")}</h2>
      <p className="max-w-[70ch]">
        {isOwn
          ? t("low.student", { semester, ips, advisor: record.student.advisor ?? t("low.advisor") })
          : t("low.other", { semester, ips })}
      </p>
    </section>
  );
}

/** Failed courses, and what cannot be taken until they are passed. */
async function Failed({ record }: { record: StudentRecord }) {
  const failed = await getFailedCourses(record);
  if (failed.length === 0) return null;
  const t = await getTranslations("grades.failed");
  const locale = await getLocale();
  const list = new Intl.ListFormat(locale);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <ul className="divide-y rounded-md border bg-surface">
        {failed.map(({ course, blocks }) => (
          <li key={course.courseId} className="p-4">
            <h3 className="font-medium">
              {localized(course.name, locale)}
              <span className="ml-2 font-bold text-absent">{course.letter}</span>
            </h3>
            <p className="text-sm text-muted-foreground">
              {blocks.length > 0
                ? t("blocks", { courses: list.format(blocks.map((name) => localized(name, locale))) })
                : t("free")}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function History({ record }: { record: StudentRecord }) {
  const t = await getTranslations("grades");
  const names = await getTranslations("semester");
  const locale = await getLocale();
  const repeated = repeatedCourses(record.results);
  const best = new Set(record.best);
  if (repeated.length === 0) return <p className="text-muted-foreground">{t("historyEmpty")}</p>;
  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-[70ch] text-muted-foreground">{t("historyHint")}</p>
      {repeated.map((attempts) => {
        const name = localized(attempts[0]!.name, locale);
        return (
          <section key={attempts[0]!.courseId} className="flex flex-col gap-2">
            <h2 className="text-lg font-bold">{name}</h2>
            <DataTable
              label={name}
              rows={attempts.map((attempt, index) => ({ attempt, number: index + 1 }))}
              rowKey={({ attempt }) => attempt.semesterId}
              columns={[
                {
                  key: "attempt",
                  label: t("columns.attempt"),
                  isTitle: true,
                  cell: ({ number }) => t("attemptNumber", { number }),
                },
                {
                  key: "semester",
                  label: t("columns.semester"),
                  cell: ({ attempt }) => names("name", { term: names(`terms.${attempt.term}`), year: attempt.year }),
                },
                { key: "letter", label: t("columns.letter"), cell: ({ attempt }) => attempt.letter },
                {
                  key: "counts",
                  label: t("columns.counts"),
                  cell: ({ attempt }) => t(best.has(attempt) ? "yes" : "no"),
                },
              ]}
            />
          </section>
        );
      })}
    </div>
  );
}
