import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { ProgressSteps } from "@/components/progress-steps";
import { StatusBadge } from "@/components/status-badge";
import { GPA } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import {
  CLEARANCE_CHECKS,
  GRADUATION_MIN_GPA,
  GRADUATION_POINTS,
  GRADUATION_SKS,
  graduationChecks,
  STUDY_CHECKS,
  type GraduationCheck,
} from "@/lib/academic/graduation";

import type { Clearance, Progress } from "./queries";

export const graduationStatus = ({ status, isReady, registration }: Progress) =>
  status === "graduated"
    ? "graduation.graduated"
    : registration === "submitted"
      ? "graduation.submitted"
      : isReady
        ? "graduation.ready"
        : "graduation.waiting";

/** Every requirement in two groups, and the required courses that are still missing. */
export async function GraduationProgress({
  progress,
  clearances,
}: {
  progress: Progress;
  clearances: readonly Clearance[];
}) {
  const t = await getTranslations("graduation");
  const status = await getTranslations("status.thesis");
  const locale = await getLocale();
  const format = await getFormatter();
  const { facts, missing } = progress;
  const gpa = (value: number) => format.number(value, GPA);
  const checkedBy = (kind: Clearance["kind"], isCleared: boolean) =>
    isCleared
      ? t("clearance.cleared")
      : (clearances.find((row) => row.kind === kind)?.note ?? t("clearance.unchecked"));
  const detail: Record<GraduationCheck["code"], string> = {
    sks: t("sksDetail", { have: facts.passedSks, need: GRADUATION_SKS }),
    courses: t("coursesDetail", { count: facts.missing }),
    gpa: t("gpaDetail", { have: facts.gpa === null ? "-" : gpa(facts.gpa), need: gpa(GRADUATION_MIN_GPA) }),
    thesis: facts.thesis ? status(facts.thesis) : t("noThesis"),
    points: t("pointsDetail", { have: facts.points, need: GRADUATION_POINTS }),
    bills: t(facts.billsPaid ? "billsPaid" : "billsOpen"),
    file: t(facts.hasThesisFile ? "fileThere" : "fileMissing"),
    library: checkedBy("library", facts.library),
    lab: checkedBy("lab", facts.lab),
  };
  const checks = graduationChecks(facts);
  const groups = [
    { key: "study", codes: STUDY_CHECKS },
    { key: "clear", codes: CLEARANCE_CHECKS },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-md border bg-surface p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-bold">{t("title")}</h2>
          <StatusBadge status={graduationStatus(progress)} />
        </div>
        <p className="max-w-[70ch] text-muted-foreground">
          {t(
            progress.status === "graduated"
              ? "graduated"
              : progress.registration === "submitted"
                ? "submitted"
                : progress.isReady
                  ? "ready"
                  : "notReady",
          )}
        </p>
        <div className="grid gap-6 md:grid-cols-2">
          {groups.map(({ key, codes }) => (
            <div key={key} className="flex min-w-0 flex-col gap-3">
              <h3 className="font-medium">{t(`groups.${key}`)}</h3>
              <ProgressSteps
                label={t(`groups.${key}`)}
                isSequence={false}
                steps={codes.map((code) => ({
                  key: code,
                  label: t(`checks.${code}`),
                  state: checks.find((check) => check.code === code)!.isMet ? "done" : "upcoming",
                  detail: detail[code],
                }))}
              />
            </div>
          ))}
        </div>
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
