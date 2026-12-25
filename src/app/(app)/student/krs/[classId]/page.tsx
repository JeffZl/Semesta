import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { SyllabusPage } from "@/features/syllabus/syllabus-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("syllabus");
  return { title: t("title") };
}

export default async function Page({ params }: { params: Promise<{ classId: string }> }) {
  await requireRole("student");
  const { classId } = await params;
  return <SyllabusPage classId={classId} />;
}
