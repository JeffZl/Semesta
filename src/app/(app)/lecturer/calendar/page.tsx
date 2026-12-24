import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { CalendarPage, type CalendarSearch } from "@/features/calendar/calendar-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.items");
  return { title: t("calendar.label") };
}

export default async function Page({ searchParams }: { searchParams: CalendarSearch }) {
  await requireRole("lecturer");
  return <CalendarPage role="lecturer" searchParams={searchParams} />;
}
