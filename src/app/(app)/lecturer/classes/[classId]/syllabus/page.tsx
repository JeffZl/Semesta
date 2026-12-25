import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { EditSyllabusPage } from "@/features/syllabus/edit-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("syllabus");
  return { title: t("title") };
}

export default async function Page({ params }: { params: Promise<{ classId: string }> }) {
  const profile = await requireRole("lecturer");
  const { classId } = await params;
  return <EditSyllabusPage classId={classId} profileId={profile.id} />;
}
