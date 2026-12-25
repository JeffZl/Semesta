import { navMetadata, type Search } from "@/features/admin/page-parts";
import { EvaluationResultsPage } from "@/features/evaluations/results-page";
import { requireRole } from "@/lib/auth/session";

export const generateMetadata = navMetadata("evaluations");

export default async function Page({ searchParams }: { searchParams: Search }) {
  await requireRole("lecturer");
  return <EvaluationResultsPage role="lecturer" semester={(await searchParams).semester} />;
}
