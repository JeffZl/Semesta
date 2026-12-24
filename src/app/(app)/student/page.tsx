import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { TodayPage } from "@/features/home/today-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.items");
  return { title: t("today.label") };
}

export default async function Page() {
  const profile = await requireRole("student");
  return <TodayPage role="student" profileId={profile.id} />;
}
