import { navMetadata, type Search } from "@/features/admin/page-parts";
import { FirstYearPage } from "@/features/first-year/student-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("firstYear");

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("student");
  return <FirstYearPage view={(await searchParams).view} />;
}
