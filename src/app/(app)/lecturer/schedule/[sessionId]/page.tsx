import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SessionPage } from "@/features/schedule/session-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("schedule");
  return { title: t("sessionTitle") };
}

export default async function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  await requireRole("lecturer");
  const { sessionId } = await params;
  return <SessionPage sessionId={sessionId} canChange={true} schedulePath="/lecturer/schedule" />;
}
