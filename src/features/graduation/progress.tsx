import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { ProgressSteps } from "@/components/progress-steps";
import { StatusBadge } from "@/components/status-badge";
import { localized } from "@/i18n/localized";
import { GRADUATION_MIN_GPA, GRADUATION_SKS, graduationChecks } from "@/lib/academic/graduation";

import { getGraduation, type Progress } from "./queries";

export const graduationStatus = ({ status, isReady }: Progress) =>
  status === "graduated" ? "graduation.graduated" : isReady ? "graduation.ready" : "graduation.waiting";

/** "Progres Kelulusan": every requirement, and the required courses that are still missing. */
export async function GraduationProgress({ studentId }: { studentId: string }) {
  const progress = await getGraduation(studentId);
  if (!progress) return null;
  const t = await getTranslations("graduation");
  const status = await getTranslations("status.thesis");
  const locale = await getLocale();
  const format = await getFormatter();
  const { facts, missing } = progress;
  const gpa = (value: number) => format.number(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const detail = {
    sks: t("sksDetail", { have: facts.passedSks, need: GRADUATION_SKS }),
    courses: t("coursesDetail", { count: facts.missing }),
    gpa: t("gpaDetail", { have: facts.gpa === null ? "-" : gpa(facts.gpa), need: gpa(GRADUATION_MIN_GPA) }),
    thesis: facts.thesis ? status(facts.thesis) : t("noThesis"),
  };

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">{t("title")}</h2>
          <StatusBadge status={graduationStatus(progress)} />
        </div>
        <p className="max-w-[70ch] text-muted-foreground">
          {t(progress.status === "graduated" ? "graduated" : progress.isReady ? "ready" : "notReady")}
        </p>
        <ProgressSteps
          label={t("title")}
          isSequence={false}
          steps={graduationChecks(facts).map(({ code, isMet }) => ({
            key: code,
            label: t(`checks.${code}`),
            state: isMet ? "done" : "upcoming",
            detail: detail[code],
          }))}
        />
      </section>
      {missing.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">{t("missing")}</h2>
          <ul className="divide-y rounded-md border bg-surface">
            {missing.map((course) => (
              <li key={course.code} className="flex items-center justify-between gap-4 px-4 py-3">
                <span className="min-w-0">
                  <span className="font-medium">{localized(course.name, locale)}</span>
                  <span className="block text-sm text-muted-foreground">{course.code}</span>
                </span>
                <span className="shrink-0 tabular-nums">{t("sks", { count: course.sks })}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
