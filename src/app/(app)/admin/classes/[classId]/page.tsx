import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";

import { DataTable } from "@/components/data-table";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { navMetadata } from "@/features/admin/page-parts";
import { rows } from "@/features/admin/queries";
import { getClassSessions, lecturerNames } from "@/features/schedule/queries";
import { FULL_DATE, TIME } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const generateMetadata = navMetadata("classes");

export default async function Page({ params }: { params: Promise<{ classId: string }> }) {
  await requireRole("admin");
  const { classId } = await params;
  if (!z.uuid().safeParse(classId).success) notFound();

  const t = await getTranslations("admin");
  const schedule = await getTranslations("schedule");
  const learning = await getTranslations("learning");
  const locale = await getLocale();
  const format = await getFormatter();
  const supabase = await createServerSupabase();
  const { data: found, error } = await supabase
    .from("classes")
    .select("id, section, capacity, lecturer_id, semester_id, courses(code, name, study_program_id)")
    .eq("id", classId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the class: ${error.code}`);
  if (!found) notFound();

  const [sessions, people, names] = await Promise.all([
    getClassSessions(classId),
    supabase.rpc("class_people", { p_class_id: classId }).then(rows),
    lecturerNames([found.lecturer_id]),
  ]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <Button asChild variant="ghost" className="-ml-3 self-start px-3">
          <Link href={`/admin/classes?semester=${found.semester_id}&program=${found.courses.study_program_id}`}>
            <ChevronLeft aria-hidden />
            {t("backToClasses")}
          </Link>
        </Button>
        <div>
          <h1 className="text-xl font-bold">
            {t("className", {
              course: `${found.courses.code} ${localized(found.courses.name, locale)}`,
              section: found.section,
            })}
          </h1>
          <p className="text-muted-foreground">
            {names.get(found.lecturer_id)}
            <span className="block">{t("seatsLong", { taken: people.length, total: found.capacity })}</span>
          </p>
        </div>
        <Button asChild variant="outline" className="self-start">
          <Link href={`/admin/classes/${classId}/learning`}>{learning("admin.open")}</Link>
        </Button>
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">{t("sessionsTitle")}</h2>
        {sessions.length === 0 ? (
          <p className="text-muted-foreground">{t("empty.sessions")}</p>
        ) : (
          <DataTable
            label={t("sessionsTitle")}
            rows={sessions.toSorted((a, b) => a.number - b.number)}
            rowKey={(row) => row.id}
            columns={[
              {
                key: "number",
                label: t("columns.session"),
                isTitle: true,
                cell: (row) => (
                  <Link
                    href={`/admin/classes/${classId}/sessions/${row.id}`}
                    className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                  >
                    {row.type === "lecture"
                      ? t("sessionName", { number: row.number })
                      : t("examName", { number: row.number, exam: schedule(`type.${row.type}`) })}
                  </Link>
                ),
              },
              {
                key: "date",
                label: t("columns.date"),
                cell: (row) => format.dateTime(new Date(row.startsAt), { weekday: "short", ...FULL_DATE }),
              },
              {
                key: "time",
                label: t("columns.time"),
                cell: (row) => (
                  <span className="whitespace-nowrap tabular-nums">
                    {format.dateTimeRange(new Date(row.startsAt), new Date(row.endsAt), TIME)}
                  </span>
                ),
              },
              {
                key: "place",
                label: t("columns.place"),
                isExtra: true,
                cell: (row) => (row.mode === "online" ? schedule("online") : row.room),
              },
              {
                key: "status",
                label: t("columns.status"),
                cell: (row) =>
                  row.isCancelled ? (
                    <StatusBadge status="session.cancelled" />
                  ) : row.originalStartsAt ? (
                    <StatusBadge status="session.rescheduled" />
                  ) : (
                    t("asPlanned")
                  ),
              },
            ]}
          />
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-bold">{t("studentsTitle")}</h2>
        {people.length === 0 ? (
          <p className="text-muted-foreground">{t("empty.classStudents")}</p>
        ) : (
          <DataTable
            label={t("studentsTitle")}
            rows={people}
            rowKey={(row) => row.student_id}
            columns={[
              { key: "name", label: t("columns.name"), isTitle: true, cell: (row) => row.full_name },
              { key: "nim", label: t("columns.nim"), isNumber: true, cell: (row) => row.nim },
            ]}
          />
        )}
      </section>
    </div>
  );
}
