import { navMetadata } from "@/features/admin/page-parts";
import { InternshipListPage } from "@/features/internship/internship-list";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("internship");

type Props = { searchParams: Promise<{ course?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  await requireRole("lecturer");
  return <InternshipListPage role="lecturer" isMbkm={(await searchParams).course === "mbkm"} />;
}
