import Link from "next/link";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { LinkSelect } from "@/components/link-select";
import { emptyValues, type Field } from "@/features/admin/fields";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { lecturerOptions, programOptions, rows, semesterName } from "@/features/admin/queries";
import { DeleteButton, RecordDialog } from "@/features/admin/record-dialog";
import { getSemesters } from "@/features/calendar/queries";
import { localized } from "@/i18n/localized";
import { addDays, atJakarta } from "@/lib/academic/dates";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const generateMetadata = navMetadata("classes");

/** Any Monday, to name the weekdays. */
const A_MONDAY = "2024-01-01";

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const t = await getTranslations("admin");
  const nav = await getTranslations("nav.items");
  const queue = await getTranslations("krs.queue");
  const locale = await getLocale();
  const format = await getFormatter();
  const weekday = (day: number) => format.dateTime(atJakarta(addDays(A_MONDAY, day - 1), "12:00"), { weekday: "long" });

  const [semesters, programs, lecturers] = await Promise.all([getSemesters(), programOptions(), lecturerOptions()]);
  const semester =
    semesters.find(({ id }) => id === params.semester) ?? semesters.find(({ isActive }) => isActive) ?? semesters[0];
  const program = programs.find(({ value }) => value === params.program) ?? programs[0];
  const semesterOptions = await Promise.all(
    semesters.map(async (row) => ({ value: row.id, label: await semesterName(row.term, row.academicYear) })),
  );

  const supabase = await createServerSupabase();
  const [courses, classes, totals] =
    semester && program
      ? await Promise.all([
          supabase
            .from("courses")
            .select("id, code, name")
            .eq("study_program_id", program.value)
            .order("code")
            .then(rows),
          supabase
            .from("classes")
            .select(
              `id, section, capacity, lecturer_id, courses!inner(code, name, kind, study_program_id),
               class_meetings(weekday, start_time, end_time, room), enrollments(count), class_syllabi(published_at)`,
            )
            .eq("semester_id", semester.id)
            .eq("courses.study_program_id", program.value)
            .then(rows),
          supabase.rpc("waitlist_totals", { p_semester_id: semester.id }).then(rows),
        ])
      : [[], [], []];
  const waiting = new Map(totals.map((row) => [row.class_id, row.waiting]));
  const nameOf = (row: (typeof classes)[number]) =>
    t("className", { course: `${row.courses.code} ${localized(row.courses.name, locale)}`, section: row.section });
  const sorted = classes.toSorted((a, b) =>
    `${a.courses.code} ${a.section}`.localeCompare(`${b.courses.code} ${b.section}`),
  );
  // A thesis or an internship has no sessions, so there is nothing to plan.
  const syllabusState = (row: (typeof classes)[number]) =>
    row.courses.kind !== "regular"
      ? null
      : !row.class_syllabi
        ? "none"
        : row.class_syllabi.published_at
          ? "published"
          : "draft";
  const withoutSyllabus = sorted.filter((row) => ["none", "draft"].includes(syllabusState(row) ?? "")).length;
  const href = (change: { semester?: string; program?: string }) =>
    `/admin/classes?${new URLSearchParams({ semester: semester?.id ?? "", program: program?.value ?? "", ...change })}`;

  const editFields: Field[] = [
    { name: "lecturerId", type: "select", options: lecturers },
    { name: "section", type: "text", isHalf: true },
    { name: "capacity", type: "number" },
  ];
  const weekdays = [1, 2, 3, 4, 5, 6, 7].map((day) => ({ value: String(day), label: weekday(day) }));
  const newFields: Field[] = [
    { name: "semesterId", type: "select", options: semesterOptions },
    {
      name: "courseId",
      type: "select",
      options: courses.map((row) => ({ value: row.id, label: `${row.code} ${localized(row.name, locale)}` })),
    },
    ...editFields,
    { name: "weekday", type: "select", isOptional: true, isHalf: true, options: weekdays },
    {
      name: "secondWeekday",
      type: "select",
      isOptional: true,
      isHalf: true,
      options: weekdays,
      hint: "secondDay",
    },
    { name: "room", type: "text" },
    { name: "startTime", type: "time" },
    { name: "endTime", type: "time", hint: "thesis" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={nav("classes.label")}>
        {semester && program ? (
          <RecordDialog
            key={`${semester.id}-${program.value}`}
            entity="newClass"
            fields={newFields}
            values={emptyValues(newFields, { semesterId: semester.id, section: "A", capacity: "30" })}
          />
        ) : null}
      </PageHeader>
      {semester && program ? (
        <div className="grid gap-3 md:grid-cols-[18rem_18rem]">
          <LinkSelect
            label={t("pickSemester")}
            value={semester.id}
            options={semesterOptions.map((option) => ({ ...option, href: href({ semester: option.value }) }))}
          />
          <LinkSelect
            label={t("pickProgram")}
            value={program.value}
            options={programs.map((option) => ({ ...option, href: href({ program: option.value }) }))}
          />
        </div>
      ) : null}
      {sorted.length > 0 ? <p className="tabular-nums">{t("syllabus.summary", { count: withoutSyllabus })}</p> : null}
      {sorted.length === 0 ? (
        <p className="text-muted-foreground">{t("empty.classes")}</p>
      ) : (
        <DataTable
          label={nav("classes.label")}
          rows={sorted}
          rowKey={(row) => row.id}
          columns={[
            {
              key: "name",
              label: t("columns.class"),
              isTitle: true,
              cell: (row) => (
                <Link
                  href={`/admin/classes/${row.id}`}
                  className="inline-flex min-h-11 items-center underline-offset-4 hover:underline"
                >
                  {nameOf(row)}
                </Link>
              ),
            },
            {
              key: "lecturer",
              label: t("columns.lecturer"),
              cell: (row) => lecturers.find(({ value }) => value === row.lecturer_id)?.label,
            },
            {
              key: "time",
              label: t("columns.weekly"),
              isExtra: true,
              cell: (row) =>
                row.class_meetings.length === 0
                  ? t("noWeekly")
                  : row.class_meetings.map((meeting) => (
                      <span key={`${meeting.weekday}-${meeting.start_time}`} className="block tabular-nums">
                        {t("weekly", {
                          day: weekday(meeting.weekday),
                          start: meeting.start_time.slice(0, 5),
                          end: meeting.end_time.slice(0, 5),
                          room: meeting.room,
                        })}
                      </span>
                    )),
            },
            {
              key: "syllabus",
              label: t("columns.syllabus"),
              cell: (row) => {
                const state = syllabusState(row);
                return state ? <span className="whitespace-nowrap">{t(`syllabus.${state}`)}</span> : null;
              },
            },
            {
              key: "seats",
              label: t("columns.seats"),
              isNumber: true,
              cell: (row) => (
                <>
                  {t("seats", { taken: row.enrollments[0]?.count ?? 0, total: row.capacity })}
                  {waiting.has(row.id) ? (
                    <span className="block text-sm">{queue("waiting", { count: waiting.get(row.id)! })}</span>
                  ) : null}
                </>
              ),
            },
            {
              key: "actions",
              label: t("columns.actions"),
              isAction: true,
              cell: (row) => (
                <>
                  <RecordDialog
                    entity="class"
                    id={row.id}
                    name={nameOf(row)}
                    fields={editFields}
                    values={{ lecturerId: row.lecturer_id, section: row.section, capacity: String(row.capacity) }}
                  />
                  <DeleteButton entity="class" id={row.id} name={nameOf(row)} />
                </>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
