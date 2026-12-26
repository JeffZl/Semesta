import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { dayState, FIRST_STEPS, openSteps } from "@/lib/academic/first-year";

import { getCheckIns, getDays, getFirstYears } from "./queries";

/** On Hari Ini of a first-year student: the check-in of today, or the steps that are still open. */
export async function FirstYearCallout() {
  const own = (await getFirstYears())[0];
  if (!own) return null;
  const open = openSteps(own);
  if (open.length === 0) return null;
  const t = await getTranslations("firstYear.home");
  const [days, checkIns] = await Promise.all([getDays(), getCheckIns(own.id)]);
  const now = new Date();
  const running = days.find((day) => dayState(day, checkIns.get(day.id) ?? null, now) === "check_in");
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p className="max-w-[70ch]">
        {running
          ? t("checkIn", { title: running.title })
          : t("steps", { done: FIRST_STEPS.length - open.length, total: FIRST_STEPS.length })}
      </p>
      <Button asChild className="self-start md:self-auto">
        <Link href={running ? "/student/first-year?view=orientation" : "/student/first-year"}>
          {t(running ? "openOrientation" : "openSteps")}
        </Link>
      </Button>
    </section>
  );
}
