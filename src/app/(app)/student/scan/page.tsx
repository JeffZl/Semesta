import { navMetadata, type Search } from "@/features/admin/page-parts";
import { ScanPage } from "@/features/events/scan-page";

export const generateMetadata = navMetadata("scan");

export default async function Page({ searchParams }: { searchParams: Search }) {
  return <ScanPage role="student" eventId={(await searchParams).event} />;
}
