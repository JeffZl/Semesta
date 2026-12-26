import { Download } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { localized } from "@/i18n/localized";
import { semesterGpa } from "@/lib/academic/grades";

import { ChosenClasses } from "./chosen-classes";
import { getStudentKrs, getStudentName } from "./queries";
import { ReviewForm } from "./review-form";
import { ReviewNote } from "./review-note";
import type { OfferedClass, Result } from "./types";

type Props = { studentId: string; role: "lecturer" | "admin"; listPath: string };

/** One student's KRS with the record behind it. Only the advisor can decide; admins look. */
export async function ReviewPage({ studentId, role, listPath }: Props) {
  const t = await getTranslations("krs.review");
  const papers = await getTranslations("krs.paper");
  const grades = await getTranslations("grades");
  const status = await getTranslations("studentStatus");
  const plan = await getTranslations("plan");
  const graduation = await getTranslations("graduation");
  const format = await getFormatter();
  const data = await getStudentKrs(studentId);
  if (!data) notFound();

  const { student, offer, results, krs, ips, ipk, passed, limit } = data;
  const name = await getStudentName(student.id, role);
  const chosen = offer.filter(({ id }) => krs?.classIds.includes(id));
  const gpa = (value: number | null) =>
    value === null ? t("noGrades") : format.number(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const facts = [
    ["ips", gpa(ips)],
    ["ipk", gpa(ipk)],
    ["passed", format.number(passed)],
    ["limit", format.number(limit)],
  ] as const;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-2">
        <Button asChild variant="outline" className="self-start">
          <Link href={listPath}>{t("backToList")}</Link>
        </Button>
        <h1 className="text-xl font-bold">{name}</h1>
        <p className="text-muted-foreground tabular-nums">{student.nim}</p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t("record")}</h2>
        <dl className="grid gap-x-8 rounded-md border bg-surface px-4 md:grid-cols-2">
          {facts.map(([key, value]) => (
            <div key={key} className="flex min-h-11 items-center justify-between gap-4">
              <dt>{t(key)}</dt>
              <dd className="font-bold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <Button asChild variant="outline" className="self-start">
          <Link href={role === "admin" ? `/admin/users/${student.id}` : `/lecturer/guidance/${student.id}/grades`}>
            {grades("open")}
          </Link>
        </Button>
        <Button asChild variant="outline" className="self-start">
          <Link href={role === "admin" ? `/admin/status/${student.id}` : `/lecturer/guidance/${student.id}/status`}>
            {status("open")}
          </Link>
        </Button>
        <Button asChild variant="outline" className="self-start">
          <Link
            href={role === "admin" ? `/admin/graduation/${student.id}` : `/lecturer/guidance/${student.id}/graduation`}
          >
            {graduation("open")}
          </Link>
        </Button>
        {role === "lecturer" ? (
          <Button asChild variant="outline" className="self-start">
            <Link href={`/lecturer/guidance/${student.id}/plan`}>{plan("open")}</Link>
          </Button>
        ) : null}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">{t("krsTitle")}</h2>
          {krs ? <StatusBadge status={`krs.${krs.status}`} /> : null}
        </div>
        {krs ? <ReviewNote krs={krs} /> : null}
        {!krs ? (
          <p className="text-muted-foreground">{t("noKrs")}</p>
        ) : chosen.length === 0 ? (
          <p className="text-muted-foreground">{t("noItems")}</p>
        ) : (
          <ChosenClasses classes={chosen} attempts={results} />
        )}
        <Queues classes={offer.filter(({ place }) => place !== null)} />
        {krs?.status === "approved" ? (
          <Button asChild variant="outline" className="self-start">
            <a href={`/api/records/${student.id}/krs`} download>
              <Download aria-hidden />
              {papers("download")}
            </a>
          </Button>
        ) : null}
        {role === "lecturer" && krs?.status === "submitted" ? <ReviewForm krsId={krs.id} name={name} /> : null}
        {role === "lecturer" && krs?.status === "draft" ? (
          <p className="text-muted-foreground">{t("stillDraft")}</p>
        ) : null}
      </section>

      <History results={results} />
    </div>
  );
}

/** Full classes this student waits for. One of them can still be added to a submitted KRS. */
async function Queues({ classes }: { classes: readonly OfferedClass[] }) {
  if (classes.length === 0) return null;
  const t = await getTranslations("krs.queue");
  const locale = await getLocale();
  return (
    <div className="flex flex-col gap-1">
      <h3 className="font-medium">{t("review")}</h3>
      <ul className="tabular-nums">
        {classes.map((item) => (
          <li key={item.id}>
            {t("reviewLine", {
              course: localized(item.name, locale),
              section: item.section,
              place: item.place!,
              waiting: item.waiting,
            })}
          </li>
        ))}
      </ul>
      <p className="max-w-[70ch] text-sm text-muted-foreground">{t("reviewHint")}</p>
    </div>
  );
}

async function History({ results }: { results: readonly Result[] }) {
  const t = await getTranslations("krs");
  const term = await getTranslations("semester");
  const format = await getFormatter();
  const locale = await getLocale();
  const semesters = [...new Set(results.map(({ semesterStartsOn }) => semesterStartsOn))].sort().reverse();

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("review.history")}</h2>
      {semesters.length === 0 ? <p className="text-muted-foreground">{t("review.noHistory")}</p> : null}
      {semesters.map((startsOn) => {
        const rows = results.filter((row) => row.semesterStartsOn === startsOn);
        const { year, term: key } = rows[0]!;
        const title = term("name", { term: term(`terms.${key}`), year });
        const ips = format.number(semesterGpa(rows, startsOn) ?? 0, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        return (
          <details key={startsOn}>
            <summary className="min-h-11 cursor-pointer py-2.5 font-medium">
              {t("review.historyLine", { semester: title, ips })}
            </summary>
            <DataTable
              label={title}
              rows={rows}
              rowKey={(row) => row.courseId}
              columns={[
                {
                  key: "course",
                  label: t("columns.course"),
                  isTitle: true,
                  cell: (row) => localized(row.name, locale),
                },
                { key: "class", label: t("columns.class"), cell: (row) => row.code },
                { key: "sks", label: t("columns.sks"), isNumber: true, cell: (row) => row.sks },
                { key: "grade", label: t("columns.grade"), isNumber: true, cell: (row) => row.letter },
              ]}
            />
          </details>
        );
      })}
    </section>
  );
}
