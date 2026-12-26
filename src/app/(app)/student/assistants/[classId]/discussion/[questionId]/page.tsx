import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { QuestionPage } from "@/features/discussions/question-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("discussion");
  return { title: t("title") };
}

type Params = Promise<{ classId: string; questionId: string }>;

export default async function Page({ params }: { params: Params }) {
  const profile = await requireRole("student");
  return <QuestionPage role="assistant" profileId={profile.id} {...await params} />;
}
