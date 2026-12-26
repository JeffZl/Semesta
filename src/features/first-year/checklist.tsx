import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { ProgressSteps } from "@/components/progress-steps";
import { Button } from "@/components/ui/button";
import { getRecord } from "@/features/records/queries";
import { FIRST_STEPS, firstSteps, openSteps, type FirstStep } from "@/lib/academic/first-year";

import type { FirstYear } from "./queries";

const LINKS: Record<FirstStep, string> = {
  fee: "/student/payments",
  krs: "/student/krs",
  advisor: "/student/consultations",
  card: "/student/profile",
  orientation: "/student/first-year?view=orientation",
};

/** Langkah pertama. Every step follows the real data, so nobody ticks anything. */
export async function Checklist({ own }: { own: FirstYear }) {
  const t = await getTranslations("firstYear.steps");
  const open = openSteps(own);
  const advisor = (await getRecord(own.id))?.student.advisor;
  const detail: Record<FirstStep, string> = {
    fee: t(own.hasPaid ? "fee.done" : "fee.open"),
    krs: t(`krs.${own.krs === null ? "none" : own.krs}`),
    advisor: advisor ? t(own.hasMetAdvisor ? "advisor.done" : "advisor.open", { name: advisor }) : t("advisor.none"),
    card: t(own.hasCard ? "card.done" : "card.open"),
    orientation:
      own.days === 0 ? t("orientation.none") : t("orientation.days", { attended: own.attended, days: own.days }),
  };
  return (
    <section className="flex flex-col gap-6 rounded-md border bg-surface p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-bold">
          {open.length === 0
            ? t("allDone")
            : t("count", { done: FIRST_STEPS.length - open.length, total: FIRST_STEPS.length })}
        </h2>
        <p className="max-w-[70ch] text-muted-foreground">{t(open.length === 0 ? "allDoneBody" : "intro")}</p>
      </div>
      <ProgressSteps
        label={t("label")}
        isSequence={false}
        steps={firstSteps(own).map(({ key, isDone }) => ({
          key,
          label: t(`${key}.title`),
          state: isDone ? "done" : key === open[0] ? "current" : "upcoming",
          detail: (
            <div className="flex flex-col items-start gap-3">
              <p className="max-w-[70ch]">{detail[key]}</p>
              {isDone || (key === "advisor" && !advisor) ? null : (
                <Button asChild variant={key === open[0] ? "default" : "outline"}>
                  <Link href={LINKS[key]}>{t(`${key}.action`)}</Link>
                </Button>
              )}
            </div>
          ),
        }))}
      />
    </section>
  );
}
