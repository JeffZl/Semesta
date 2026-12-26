import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AssignmentPage } from "@/features/learning/assignment-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("learning.tabs");
  return { title: t("assignments") };
}

export default async function Page({ params }: { params: Promise<{ classId: string; assignmentId: string }> }) {
  const profile = await requireRole("student");
  return <AssignmentPage role="assistant" profileId={profile.id} {...await params} />;
}
