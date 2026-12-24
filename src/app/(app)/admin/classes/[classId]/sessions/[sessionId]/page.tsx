import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { getSession } from "@/features/schedule/queries";
import { SessionPage } from "@/features/schedule/session-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("schedule");
  return { title: t("sessionTitle") };
}

export default async function Page({ params }: { params: Promise<{ classId: string; sessionId: string }> }) {
  await requireRole("admin");
  const { classId, sessionId } = await params;
  if ((await getSession(sessionId))?.classId !== classId) notFound();
  const t = await getTranslations("admin");
  return (
    <SessionPage
      sessionId={sessionId}
      canChange
      back={{ href: `/admin/classes/${classId}`, label: t("backToClass") }}
    />
  );
}
