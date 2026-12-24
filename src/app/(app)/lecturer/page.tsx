import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { TodayPage } from "@/features/home/today-page";
import { env } from "@/lib/env";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.items");
  return { title: t("today.label") };
}

export default async function Page() {
  const profile = await requireRole("lecturer");
  return (
    <TodayPage role="lecturer" profileId={profile.id} canStartLiveClass={env.isDemoMode() && profile.is_demo_account} />
  );
}
