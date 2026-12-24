import { getLocale, getTranslations } from "next-intl/server";

import { emptyValues, NAME_FIELDS, type Field } from "@/features/admin/fields";
import { navMetadata } from "@/features/admin/page-parts";
import { nameValues, semesterName } from "@/features/admin/queries";
import { DeleteButton, RecordDialog } from "@/features/admin/record-dialog";
import { CalendarPage, type CalendarSearch } from "@/features/calendar/calendar-page";
import { CALENDAR_KINDS } from "@/features/calendar/kinds";
import { getSemesters } from "@/features/calendar/queries";
import { localized } from "@/i18n/localized";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("calendar");

export default async function Page({ searchParams }: { searchParams: CalendarSearch }) {
  await requireRole("admin");
  const kinds = await getTranslations("calendar.kinds");
  const locale = await getLocale();
  const semesters = await Promise.all(
    (await getSemesters()).map(async (row) => ({
      value: row.id,
      label: await semesterName(row.term, row.academicYear),
    })),
  );
  const fields: Field[] = [
    { name: "semesterId", type: "select", options: semesters },
    { name: "kind", type: "select", options: CALENDAR_KINDS.map((value) => ({ value, label: kinds(value) })) },
    ...NAME_FIELDS,
    { name: "startsOn", type: "date" },
    { name: "endsOn", type: "date" },
  ];

  return (
    <CalendarPage
      role="admin"
      searchParams={searchParams}
      addButton={(semesterId) => (
        <RecordDialog
          key={semesterId}
          entity="calendarItem"
          fields={fields}
          values={emptyValues(fields, { semesterId })}
        />
      )}
      itemButton={(item) => (
        <div className="flex shrink-0 gap-2">
          <RecordDialog
            entity="calendarItem"
            id={item.id}
            name={localized(item.title, locale)}
            fields={fields}
            values={{
              semesterId: item.semesterId,
              kind: item.kind,
              ...nameValues(item.title),
              startsOn: item.startsOn,
              endsOn: item.endsOn,
            }}
          />
          <DeleteButton entity="calendarItem" id={item.id} name={localized(item.title, locale)} />
        </div>
      )}
    />
  );
}
