import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { DataTable } from "@/components/data-table";
import { emptyValues, NAME_FIELDS, type Field } from "@/features/admin/fields";
import { navMetadata, PageHeader } from "@/features/admin/page-parts";
import { facultyOptions, getFaculties, getPrograms, nameValues } from "@/features/admin/queries";
import { DeleteButton, RecordDialog } from "@/features/admin/record-dialog";
import { DEGREES } from "@/features/admin/schemas";
import { localized } from "@/i18n/localized";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("faculties");

export default async function Page() {
  await requireRole("admin");
  const t = await getTranslations("admin");
  const nav = await getTranslations("nav.items");
  const locale = await getLocale();
  const format = await getFormatter();
  const [faculties, programs, options] = await Promise.all([getFaculties(), getPrograms(), facultyOptions()]);
  const rupiah = (value: number) =>
    format.number(value, { style: "currency", currency: "IDR", maximumFractionDigits: 0 });

  const facultyFields: Field[] = [{ name: "code", type: "text" }, ...NAME_FIELDS];
  const programFields: Field[] = [
    { name: "facultyId", type: "select", options },
    { name: "code", type: "text", isHalf: true },
    { name: "degree", type: "select", isHalf: true, options: DEGREES.map((value) => ({ value, label: value })) },
    ...NAME_FIELDS,
    { name: "registrationFee", type: "number" },
    { name: "feePerSks", type: "number" },
  ];

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={nav("faculties.label")} />

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{t("facultiesTitle")}</h2>
          <RecordDialog entity="faculty" fields={facultyFields} values={emptyValues(facultyFields)} />
        </div>
        {faculties.length === 0 ? (
          <p className="text-muted-foreground">{t("empty.faculties")}</p>
        ) : (
          <DataTable
            label={t("facultiesTitle")}
            rows={faculties}
            rowKey={(row) => row.id}
            columns={[
              { key: "name", label: t("columns.name"), isTitle: true, cell: (row) => localized(row.name, locale) },
              { key: "code", label: t("columns.code"), cell: (row) => row.code },
              {
                key: "programs",
                label: t("columns.programs"),
                isNumber: true,
                cell: (row) => format.number(programs.filter(({ faculty_id }) => faculty_id === row.id).length),
              },
              {
                key: "actions",
                label: t("columns.actions"),
                isAction: true,
                cell: (row) => (
                  <>
                    <RecordDialog
                      entity="faculty"
                      id={row.id}
                      name={localized(row.name, locale)}
                      fields={facultyFields}
                      values={{ code: row.code, ...nameValues(row.name) }}
                    />
                    <DeleteButton entity="faculty" id={row.id} name={localized(row.name, locale)} />
                  </>
                ),
              },
            ]}
          />
        )}
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{t("programsTitle")}</h2>
          <RecordDialog entity="program" fields={programFields} values={emptyValues(programFields, { degree: "S1" })} />
        </div>
        {programs.length === 0 ? (
          <p className="text-muted-foreground">{t("empty.programs")}</p>
        ) : (
          <DataTable
            label={t("programsTitle")}
            rows={programs}
            rowKey={(row) => row.id}
            columns={[
              { key: "name", label: t("columns.name"), isTitle: true, cell: (row) => localized(row.name, locale) },
              { key: "code", label: t("columns.code"), cell: (row) => `${row.code} (${row.degree})` },
              {
                key: "faculty",
                label: t("columns.faculty"),
                isExtra: true,
                cell: (row) => options.find(({ value }) => value === row.faculty_id)?.label,
              },
              {
                key: "registration",
                label: t("columns.registrationFee"),
                isNumber: true,
                cell: (row) => rupiah(row.registration_fee),
              },
              { key: "sks", label: t("columns.feePerSks"), isNumber: true, cell: (row) => rupiah(row.fee_per_sks) },
              {
                key: "actions",
                label: t("columns.actions"),
                isAction: true,
                cell: (row) => (
                  <>
                    <RecordDialog
                      entity="program"
                      id={row.id}
                      name={localized(row.name, locale)}
                      fields={programFields}
                      values={{
                        facultyId: row.faculty_id,
                        code: row.code,
                        degree: row.degree,
                        ...nameValues(row.name),
                        registrationFee: String(row.registration_fee),
                        feePerSks: String(row.fee_per_sks),
                      }}
                    />
                    <DeleteButton entity="program" id={row.id} name={localized(row.name, locale)} />
                  </>
                ),
              },
            ]}
          />
        )}
      </section>
    </div>
  );
}
