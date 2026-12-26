import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { navHref, type NavKey } from "@/components/app-shell/navigation";
import { Button } from "@/components/ui/button";
import { AidCallout } from "@/features/aid/tabs";
import { ImportantDates } from "@/features/calendar/important-dates";
import { AssistantTasksCallout } from "@/features/assistants/pages";
import { GraduationCallout } from "@/features/graduation/callout";
import { getAllKrs } from "@/features/krs/queries";
import { MbkmCallout } from "@/features/mbkm/pages";
import { getActiveSemester } from "@/features/schedule/queries";
import { ServicesCallout } from "@/features/services/pages";
import { ThesisCallout } from "@/features/thesis/callout";
import { FULL_DATE } from "@/i18n/formats";
import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";
import { teachingWeeks, weekNumber } from "@/lib/academic/semester";
import { createServerSupabase } from "@/lib/supabase/server";

async function getTotals(today: string) {
  const supabase = await createServerSupabase();
  const exact = { count: "exact", head: true } as const;
  const semester = await getActiveSemester();
  const results = await Promise.all([
    supabase.from("students").select("id", exact).eq("status", "active"),
    supabase.from("lecturers").select("id", exact),
    supabase
      .from("classes")
      .select("id", exact)
      .eq("semester_id", semester?.id ?? "00000000-0000-0000-0000-000000000000"),
    supabase
      .from("class_sessions")
      .select("id", exact)
      .eq("status", "scheduled")
      .gte("starts_at", atJakarta(today, "00:00").toISOString())
      .lt("starts_at", atJakarta(addDays(today, 1), "00:00").toISOString()),
  ]);
  const failed = results.find(({ error }) => error);
  if (failed) throw new Error("Could not count the totals");
  const [students, lecturers, classes, sessions] = results.map(({ count }) => count ?? 0);
  return { students, lecturers, classes, sessions } as Record<
    "students" | "lecturers" | "classes" | "sessions",
    number
  >;
}

const LINKS = {
  students: "users",
  lecturers: "users",
  classes: "classes",
  sessions: "classes",
} as const satisfies Record<string, NavKey>;

export async function AdminHome() {
  const now = new Date();
  const today = jakartaDate(now);
  const t = await getTranslations("home");
  const nav = await getTranslations("nav.items");
  const term = await getTranslations("semester");
  const krsText = await getTranslations("krs");
  const format = await getFormatter();
  const [semester, totals, krs] = await Promise.all([getActiveSemester(), getTotals(today), getAllKrs()]);
  const week = semester ? weekNumber(semester.starts_on, today) : 0;
  const day = (date: string) => atJakarta(date, "12:00");

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-bold">{nav("summary.label")}</h1>
        <p className="text-muted-foreground">{format.dateTime(now, { weekday: "long", ...FULL_DATE })}</p>
      </div>
      <ThesisCallout role="admin" />
      <GraduationCallout role="admin" />
      <ServicesCallout role="admin" />
      <AidCallout />
      <MbkmCallout role="admin" />
      <AssistantTasksCallout role="admin" />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t("activeSemester")}</h2>
            {semester ? (
              <div>
                <p className="font-medium">
                  {term("name", { term: term(`terms.${semester.term}`), year: semester.academic_year })}
                </p>
                <p className="text-muted-foreground">
                  {format.dateTimeRange(day(semester.starts_on), day(semester.ends_on), FULL_DATE)}
                </p>
                {week >= 1 && week <= teachingWeeks(semester.term) ? (
                  <p className="text-muted-foreground">{t("week", { week, total: teachingWeeks(semester.term) })}</p>
                ) : null}
                <p className="text-muted-foreground">
                  {t(
                    now < new Date(semester.krs_opens_at)
                      ? "krsLater"
                      : now < new Date(semester.krs_closes_at)
                        ? "krsOpen"
                        : "krsClosed",
                  )}
                </p>
              </div>
            ) : (
              <p className="text-muted-foreground">{t("noSemester")}</p>
            )}
            {semester ? (
              <p>
                {krsText(semester.term === "antara" ? "admin.progressShort" : "admin.progress", {
                  approved: krs.filter(({ status }) => status === "approved").length,
                  total: krs.length,
                })}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-3">
              <Button asChild variant="outline">
                <Link href={navHref("admin", "krs")}>{krsText("home.seeAction")}</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href={navHref("admin", "semesters")}>{t("openSemesters")}</Link>
              </Button>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">{t("totals.title")}</h2>
            <dl className="divide-y rounded-md border bg-surface">
              {(Object.keys(LINKS) as (keyof typeof LINKS)[]).map((key) => (
                <div key={key} className="flex min-h-11 items-center justify-between gap-4 px-4">
                  <dt>
                    <Link
                      href={navHref("admin", LINKS[key])}
                      className="flex min-h-11 min-w-11 items-center underline-offset-4 hover:underline"
                    >
                      {t(`totals.${key}`)}
                    </Link>
                  </dt>
                  <dd className="font-bold tabular-nums">{format.number(totals[key])}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
        <ImportantDates calendarHref={navHref("admin", "calendar")} />
      </div>
    </div>
  );
}
