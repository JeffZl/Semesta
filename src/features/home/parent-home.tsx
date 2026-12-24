import { getFormatter, getTranslations } from "next-intl/server";

import { ImportantDates } from "@/features/calendar/important-dates";
import { HomeAnnouncements } from "@/features/learning/home-sections";
import { FULL_DATE } from "@/i18n/formats";

/** Phase 8 adds the child's schedule, attendance, grades, and bills here. */
export async function ParentHome() {
  const t = await getTranslations("home");
  const nav = await getTranslations("nav.items");
  const format = await getFormatter();

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-bold">{nav("summary.label")}</h1>
        <p className="text-muted-foreground">{format.dateTime(new Date(), { weekday: "long", ...FULL_DATE })}</p>
      </div>
      <p className="max-w-[70ch] text-muted-foreground">{t("parentSoon")}</p>
      <HomeAnnouncements />
      <ImportantDates calendarHref="/parent/calendar" />
    </div>
  );
}
