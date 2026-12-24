import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { AdminHome } from "@/features/home/admin-home";
import { requireRole } from "@/lib/auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.items");
  return { title: t("summary.label") };
}

export default async function Page() {
  await requireRole("admin");
  return <AdminHome />;
}
