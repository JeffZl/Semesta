import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { RecordPage, type RecordSearch } from "@/features/records/record-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("grades");
  return { title: t("title") };
}

type Props = { params: Promise<{ studentId: string }>; searchParams: RecordSearch };

export default async function Page({ params, searchParams }: Props) {
  await requireRole("admin");
  const { studentId } = await params;
  return (
    <RecordPage
      studentId={studentId}
      path={`/admin/users/${studentId}`}
      backHref="/admin/users"
      searchParams={searchParams}
    />
  );
}
