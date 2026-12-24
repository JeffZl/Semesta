import { getFormatter, getLocale, getTranslations } from "next-intl/server";

import { renderCalendarPdf } from "@/features/calendar/calendar-pdf";
import { getCalendarItems, getSemesters } from "@/features/calendar/queries";
import { FULL_DATE } from "@/i18n/formats";
import { localized } from "@/i18n/localized";
import { atJakarta } from "@/lib/academic/dates";
import { getProfile } from "@/lib/auth/session";

/** The academic calendar of one semester as a PDF, in the visitor's language. */
export async function GET(_request: Request, { params }: { params: Promise<{ semesterId: string }> }) {
  if (!(await getProfile())) return Response.json({ code: "not_allowed" }, { status: 401 });

  const { semesterId } = await params;
  const semester = (await getSemesters()).find(({ id }) => id === semesterId);
  if (!semester) return Response.json({ code: "not_found" }, { status: 404 });

  const locale = await getLocale();
  const t = await getTranslations("calendar");
  const nav = await getTranslations("nav.items");
  const names = await getTranslations("semester");
  const format = await getFormatter();
  const items = (await getCalendarItems()).filter((item) => item.semesterId === semesterId);

  const pdf = await renderCalendarPdf({
    title: nav("calendar.label"),
    semester: names("name", { term: names(`terms.${semester.term}`), year: semester.academicYear }),
    language: locale,
    columns: { dates: t("pdf.dates"), name: t("pdf.name"), kind: t("pdf.kind") },
    rows: items.map((item) => ({
      id: item.id,
      dates: format.dateTimeRange(atJakarta(item.startsOn, "12:00"), atJakarta(item.endsOn, "12:00"), FULL_DATE),
      name: localized(item.title, locale),
      kind: t(`kinds.${item.kind}`),
    })),
    empty: t("empty"),
    footer: t("pdf.footer", { date: format.dateTime(new Date(), FULL_DATE) }),
  });

  const name = `semesta-calendar-${semester.academicYear.replace("/", "-")}-${semester.term}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "private, no-store",
    },
  });
}
