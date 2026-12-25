import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { GroupPage } from "@/features/groups/group-page";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("groups");
  return { title: t("title") };
}

type Params = Promise<{ classId: string; assignmentId: string; groupId: string }>;

export default async function Page({ params }: { params: Params }) {
  const profile = await requireRole("lecturer");
  return <GroupPage role="lecturer" profileId={profile.id} {...await params} />;
}
