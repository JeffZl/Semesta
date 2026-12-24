import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";

import { Button } from "@/components/ui/button";
import { countWaitingLeave } from "@/features/leave/queries";
import { getMyClasses } from "@/features/learning/queries";
import { localized } from "@/i18n/localized";
import { attendanceStanding } from "@/lib/academic/attendance";
import { isRecorded } from "@/lib/academic/session-strip";

import { getSessionStates } from "./queries";

/** Classes where the student has one absence left or none. Often nothing. */
export async function AttendanceWarnings({ profileId }: { profileId: string }) {
  const t = await getTranslations("attendance.standing");
  const learning = await getTranslations("learning");
  const locale = await getLocale();
  const classes = await getMyClasses("student", profileId);
  const states = await getSessionStates("student", classes.map(({ id }) => id).join(","));
  const warnings = classes
    .map((item) => ({
      item,
      standing: attendanceStanding(
        item.sessions.flatMap(({ id, type }) => {
          const state = states.get(id);
          return state && isRecorded(state) ? [{ type, status: state }] : [];
        }),
      ),
    }))
    .filter(({ standing }) => standing.isWarning);
  if (warnings.length === 0) return null;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-bold">{t("warnings")}</h2>
      <ul className="divide-y rounded-md border bg-surface">
        {warnings.map(({ item, standing }) => (
          <li key={item.id} className="p-4">
            <h3 className="font-medium">
              <Link
                href={`/student/classes/${item.id}?tab=attendance`}
                className="inline-flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
              >
                {learning("classLine", { code: localized(item.name, locale), section: item.section })}
              </Link>
            </h3>
            <p className="text-sm font-medium text-absent">
              {standing.canSitUas ? t("warning", { absences: standing.absences, left: standing.left }) : t("blocked")}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How many leave requests wait for this lecturer. Often nothing. */
export async function LeaveCallout() {
  const count = await countWaitingLeave();
  if (count === 0) return null;
  const t = await getTranslations("leave");
  return (
    <section className="flex flex-col gap-3 rounded-md border bg-surface p-4 md:flex-row md:items-center md:justify-between">
      <p>{t("home", { count })}</p>
      <Button asChild className="self-start md:self-auto">
        <Link href="/lecturer/leave">{t("review")}</Link>
      </Button>
    </section>
  );
}
