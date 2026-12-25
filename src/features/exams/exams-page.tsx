import { Download } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { localized } from "@/i18n/localized";
import { jakartaDate } from "@/lib/academic/dates";

import { ExamTime } from "./exam-time";
import { EXAM_TYPES, getOwnExams, type OwnExam } from "./queries";

/** When and where the student sits each exam. The exams that come next are first. */
export async function ExamsPage({ profileId }: { profileId: string }) {
  const t = await getTranslations("exams");
  const exams = await getOwnExams(profileId);
  const now = new Date();
  const isOver = (exam: OwnExam) => new Date(exam.endsAt) <= now;
  const groups = EXAM_TYPES.map((type) => ({ type, exams: exams.filter((exam) => exam.type === type) }))
    .filter((group) => group.exams.length > 0)
    .toSorted((a, b) => Number(a.exams.every(isOver)) - Number(b.exams.every(isOver)));

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-xl font-bold">{t("title")}</h1>
      {groups.length === 0 ? <p className="text-muted-foreground">{t("empty")}</p> : null}
      {groups.map((group) => (
        <section key={group.type} className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{t(group.type)}</h2>
          <Exams label={t(group.type)} exams={group.exams} now={now} />
          <Button asChild variant="outline" className="self-start">
            <a href={`/api/exam-cards/${group.type}`} download>
              <Download aria-hidden />
              {t(`card.download.${group.type}`)}
            </a>
          </Button>
        </section>
      ))}
    </div>
  );
}

async function Exams({ label, exams, now }: { label: string; exams: OwnExam[]; now: Date }) {
  const t = await getTranslations("exams");
  const locale = await getLocale();
  const note = (exam: OwnExam) => {
    if (exam.isCancelled) return <StatusBadge status="session.cancelled" />;
    if (!exam.canSit)
      return <span className="font-medium text-absent">{t("blocked", { absences: exam.absences })}</span>;
    if (new Date(exam.endsAt) <= now) return <span className="text-muted-foreground">{t("done")}</span>;
    if (new Date(exam.startsAt) <= now) return <StatusBadge status="session.live" />;
    return jakartaDate(new Date(exam.startsAt)) === jakartaDate(now) ? (
      <span className="font-bold">{t("today")}</span>
    ) : null;
  };
  return (
    <DataTable
      label={label}
      rows={exams}
      rowKey={({ id }) => id}
      columns={[
        {
          key: "course",
          label: t("course"),
          isTitle: true,
          cell: (exam) => t("classLine", { course: localized(exam.course, locale), section: exam.section }),
        },
        {
          key: "when",
          label: t("when"),
          cell: (exam) => <ExamTime startsAt={exam.startsAt} endsAt={exam.endsAt} />,
        },
        { key: "room", label: t("room"), cell: (exam) => exam.room },
        {
          key: "seat",
          label: t("seat"),
          isNumber: true,
          cell: (exam) =>
            exam.seat === null ? (
              <span className="text-muted-foreground">{exam.canSit ? t("noSeat") : null}</span>
            ) : (
              <span className="text-lg font-bold">{exam.seat}</span>
            ),
        },
        // Without anything to say, the column would only be a row of empty labels on phones.
        ...(exams.some((exam) => note(exam) !== null) ? [{ key: "note", label: t("note"), cell: note }] : []),
      ]}
    />
  );
}
