import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SchedulePage, type ScheduleSearch } from "@/features/schedule/schedule-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("schedule");
  return { title: t("title") };
}

export default async function Page({ searchParams }: { searchParams: ScheduleSearch }) {
  await requireRole("lecturer");
  return <SchedulePage role="lecturer" searchParams={searchParams} />;
}
