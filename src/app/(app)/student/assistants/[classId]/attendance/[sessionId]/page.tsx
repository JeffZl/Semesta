import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AttendancePage } from "@/features/attendance/attendance-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("attendance");
  return { title: t("title") };
}

export default async function Page({ params }: { params: Promise<{ classId: string; sessionId: string }> }) {
  const profile = await requireRole("student");
  return <AttendancePage role="assistant" profileId={profile.id} {...await params} />;
}
