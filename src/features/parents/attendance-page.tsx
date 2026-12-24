import { getLocale, getTranslations } from "next-intl/server";

import { SessionStrip } from "@/components/session-strip";
import { toCells } from "@/features/learning/queries";
import { localized } from "@/i18n/localized";
import { attendanceStanding } from "@/lib/academic/attendance";
import { cn } from "@/lib/utils";

import { getChildClasses } from "./queries";

/** Every class of the child with its session strip, and how many absences are left. */
export async function ChildAttendance({ studentId, picker }: { studentId: string; picker: React.ReactNode }) {
  const t = await getTranslations("parents");
  const standingText = await getTranslations("attendance.standing");
  const learning = await getTranslations("learning");
  const nav = await getTranslations("nav.items");
  const locale = await getLocale();
  const classes = await getChildClasses(studentId);
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      {picker}
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-bold">{nav("attendance.label")}</h1>
        <p className="max-w-[70ch] text-muted-foreground">{t("attendanceHint")}</p>
      </div>
      {classes.length === 0 ? (
        <p className="text-muted-foreground">{t("noClasses")}</p>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {classes.map((item) => {
            const { absences, left, canSitUas, isWarning } = attendanceStanding(item.recorded);
            return (
              <li key={item.id} className="flex min-w-0 flex-col gap-4 rounded-md border bg-surface p-4">
                <div>
                  <h2 className="font-medium">{localized(item.name, locale)}</h2>
                  <p className="text-sm text-muted-foreground">
                    {learning("classLine", { code: item.code, section: item.section })}
                    <span className="block">{item.lecturerName}</span>
                  </p>
                </div>
                <SessionStrip size="large" cells={toCells(item.sessions, item.states, now)} />
                <p className={cn("mt-auto text-sm font-medium", isWarning && "text-absent")}>
                  {canSitUas ? standingText("warning", { absences, left }) : standingText("blocked")}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
