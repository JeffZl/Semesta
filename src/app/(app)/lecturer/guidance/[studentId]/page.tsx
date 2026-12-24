import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { ReviewPage } from "@/features/krs/review-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("krs.review");
  return { title: t("studentTitle") };
}

export default async function Page({ params }: { params: Promise<{ studentId: string }> }) {
  await requireRole("lecturer");
  const { studentId } = await params;
  return <ReviewPage studentId={studentId} role="lecturer" listPath="/lecturer/guidance" />;
}
