import { useTranslations } from "next-intl";

import type { AttendanceStanding } from "@/lib/academic/attendance";

/** How many absences are left, or that the student can no longer sit the UAS. */
export function Standing({ standing }: { standing: AttendanceStanding }) {
  const t = useTranslations("attendance.standing");
  const { absences, left, canSitUas, isWarning } = standing;
  return (
    <section className="rounded-md border bg-surface p-4">
      <h2 className={isWarning ? "text-lg font-bold text-absent" : "text-lg font-bold"}>
        {canSitUas ? t("left", { left }) : t("blocked")}
      </h2>
      <p className="max-w-[70ch]">{t(canSitUas ? "body" : "blockedBody", { absences })}</p>
    </section>
  );
}
