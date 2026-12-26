import { getFormatter, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { emptyValues, type Field } from "@/features/admin/fields";
import { navMetadata, PageHeader } from "@/features/admin/page-parts";
import { rows, semesterName } from "@/features/admin/queries";
import { ActivateButton, DeleteButton, RecordDialog } from "@/features/admin/record-dialog";
import { FULL_DATE } from "@/i18n/formats";
import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";
import { TERMS } from "@/lib/academic/semester";
import { requireRole } from "@/lib/auth/session";
import { createServerSupabase } from "@/lib/supabase/server";

export const generateMetadata = navMetadata("semesters");

export default async function Page() {
  await requireRole("admin");
  const t = await getTranslations("admin");
  const nav = await getTranslations("nav.items");
  const terms = await getTranslations("semester.terms");
  const format = await getFormatter();
  const supabase = await createServerSupabase();
  const found = rows(await supabase.from("semesters").select("*").order("starts_on", { ascending: false }));

  const semesters = await Promise.all(
    found.map(async (row) => ({
      ...row,
      name: await semesterName(row.term, row.academic_year),
      krsOpensOn: jakartaDate(new Date(row.krs_opens_at)),
      // Stored as the moment it closes, shown as the last day it is open.
      krsLastDay: addDays(jakartaDate(new Date(row.krs_closes_at)), -1),
    })),
  );
  const range = (from: string, to: string) =>
    format.dateTimeRange(atJakarta(from, "12:00"), atJakarta(to, "12:00"), FULL_DATE);

  const fields: Field[] = [
    { name: "firstYear", type: "number", hint: "firstYear" },
    {
      name: "term",
      type: "select",
      isHalf: true,
      options: TERMS.map((value) => ({ value, label: terms(value) })),
    },
    { name: "startsOn", type: "date", hint: "monday" },
    { name: "endsOn", type: "date" },
    { name: "krsOpensOn", type: "date" },
    { name: "krsLastDay", type: "date" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={nav("semesters.label")}>
        <RecordDialog entity="semester" fields={fields} values={emptyValues(fields)} />
      </PageHeader>
      {semesters.length === 0 ? <p className="text-muted-foreground">{t("empty.semesters")}</p> : null}
      {semesters.length > 0 ? (
        <DataTable
          label={nav("semesters.label")}
          rows={semesters}
          rowKey={(row) => row.id}
          columns={[
            { key: "name", label: t("columns.semester"), isTitle: true, cell: (row) => row.name },
            { key: "dates", label: t("columns.dates"), cell: (row) => range(row.starts_on, row.ends_on) },
            {
              key: "krs",
              label: t("columns.krs"),
              isExtra: true,
              cell: (row) => range(row.krsOpensOn, row.krsLastDay),
            },
            {
              key: "status",
              label: t("columns.status"),
              cell: (row) => (row.is_active ? <strong>{t("active")}</strong> : t("notActive")),
            },
            {
              key: "actions",
              label: t("columns.actions"),
              isAction: true,
              cell: (row) => (
                <>
                  {row.is_active ? null : <ActivateButton id={row.id} name={row.name} />}
                  <RecordDialog
                    entity="semester"
                    id={row.id}
                    name={row.name}
                    fields={fields}
                    values={{
                      firstYear: row.academic_year.slice(0, 4),
                      term: row.term,
                      startsOn: row.starts_on,
                      endsOn: row.ends_on,
                      krsOpensOn: row.krsOpensOn,
                      krsLastDay: row.krsLastDay,
                    }}
                  />
                  <DeleteButton entity="semester" id={row.id} name={row.name} />
                </>
              ),
            },
          ]}
        />
      ) : null}
    </div>
  );
}
