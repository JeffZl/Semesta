import { navMetadata, type Search } from "@/features/admin/page-parts";
import { EvaluationResultsPage } from "@/features/evaluations/results-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("evaluations");

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("admin");
  return <EvaluationResultsPage role="admin" semester={(await searchParams).semester} />;
}
