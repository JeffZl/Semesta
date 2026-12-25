import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { LinkSelect } from "@/components/link-select";
import { emptyValues, NAME_FIELDS, type Field } from "@/features/admin/fields";
import { navMetadata, PageHeader, type Search } from "@/features/admin/page-parts";
import { nameValues, programOptions, rows } from "@/features/admin/queries";
import { DeleteButton, RecordDialog } from "@/features/admin/record-dialog";
import { YES_NO } from "@/features/admin/schemas";
import { localized } from "@/i18n/localized";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const generateMetadata = navMetadata("courses");

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  const params = await searchParams;
  const t = await getTranslations("admin");
  const nav = await getTranslations("nav.items");
  const locale = await getLocale();
  const format = await getFormatter();
  const programs = await programOptions();
  const program = programs.find(({ value }) => value === params.program) ?? programs[0];

  const supabase = await createServerSupabase();
  const courses = program
    ? rows(
        await supabase
          .from("courses")
          .select("*, course_prerequisites!course_prerequisites_course_id_fkey(id, required_course_id)")
          .eq("study_program_id", program.value)
          .order("recommended_semester")
          .order("code"),
      )
    : [];
  const titleOf = (course: (typeof courses)[number]) => `${course.code} ${localized(course.name, locale)}`;

  const fields: Field[] = [
    { name: "programId", type: "select", options: programs },
    { name: "code", type: "text", isHalf: true },
    {
      name: "kind",
      type: "select",
      isHalf: true,
      options: (["regular", "thesis", "internship", "community"] as const).map((value) => ({
        value,
        label: t(`courseKinds.${value}`),
      })),
    },
    ...NAME_FIELDS,
    { name: "sks", type: "number" },
    { name: "recommendedSemester", type: "number" },
    { name: "isRequired", type: "select", options: YES_NO.map((value) => ({ value, label: t(`yesNo.${value}`) })) },
  ];
  const requirementFields: Field[] = [
    {
      name: "courseId",
      type: "select",
      options: courses.map((course) => ({ value: course.id, label: titleOf(course) })),
    },
    {
      name: "requiredCourseId",
      type: "select",
      hint: "earlier",
      options: courses.map((course) => ({ value: course.id, label: titleOf(course) })),
    },
  ];
  const requirements = courses.flatMap((course) =>
    course.course_prerequisites.flatMap((row) => {
      const required = courses.find(({ id }) => id === row.required_course_id);
      return required ? [{ id: row.id, course: titleOf(course), required: titleOf(required) }] : [];
    }),
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <PageHeader title={nav("courses.label")}>
          <RecordDialog
            entity="course"
            fields={fields}
            values={emptyValues(fields, { programId: program?.value ?? "", kind: "regular", isRequired: "yes" })}
          />
        </PageHeader>
        {program ? (
          <div className="w-full md:w-72">
            <LinkSelect
              label={t("pickProgram")}
              value={program.value}
              options={programs.map((option) => ({ ...option, href: `/admin/courses?program=${option.value}` }))}
            />
          </div>
        ) : null}
        {courses.length === 0 ? (
          <p className="text-muted-foreground">{t("empty.courses")}</p>
        ) : (
          <DataTable
            label={nav("courses.label")}
            rows={courses}
            rowKey={(row) => row.id}
            columns={[
              { key: "name", label: t("columns.name"), isTitle: true, cell: titleOf },
              {
                key: "semester",
                label: t("columns.recommendedSemester"),
                isNumber: true,
                cell: (row) => format.number(row.recommended_semester),
              },
              { key: "sks", label: t("columns.sks"), isNumber: true, cell: (row) => format.number(row.sks) },
              {
                key: "required",
                label: t("columns.required"),
                isExtra: true,
                cell: (row) => t(`yesNo.${row.is_required ? "yes" : "no"}`),
              },
              {
                key: "actions",
                label: t("columns.actions"),
                isAction: true,
                cell: (row) => (
                  <>
                    <RecordDialog
                      entity="course"
                      id={row.id}
                      name={titleOf(row)}
                      fields={fields}
                      values={{
                        programId: row.study_program_id,
                        code: row.code,
                        kind: row.kind,
                        ...nameValues(row.name),
                        sks: String(row.sks),
                        recommendedSemester: String(row.recommended_semester),
                        isRequired: row.is_required ? "yes" : "no",
                      }}
                    />
                    <DeleteButton entity="course" id={row.id} name={titleOf(row)} />
                  </>
                ),
              },
            ]}
          />
        )}
      </div>

      {courses.length > 0 ? (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{t("prerequisitesTitle")}</h2>
            <RecordDialog entity="prerequisite" fields={requirementFields} values={emptyValues(requirementFields)} />
          </div>
          {requirements.length === 0 ? (
            <p className="text-muted-foreground">{t("empty.prerequisites")}</p>
          ) : (
            <DataTable
              label={t("prerequisitesTitle")}
              rows={requirements}
              rowKey={(row) => row.id}
              columns={[
                { key: "course", label: t("columns.course"), isTitle: true, cell: (row) => row.course },
                { key: "needs", label: t("columns.needs"), cell: (row) => row.required },
                {
                  key: "actions",
                  label: t("columns.actions"),
                  isAction: true,
                  cell: (row) => (
                    <DeleteButton entity="prerequisite" id={row.id} name={`${row.required}, ${row.course}`} />
                  ),
                },
              ]}
            />
          )}
        </section>
      ) : null}
    </div>
  );
}
