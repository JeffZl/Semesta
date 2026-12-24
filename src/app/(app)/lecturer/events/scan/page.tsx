import { navMetadata, type Search } from "@/features/admin/page-parts";
import { ScanPage } from "@/features/events/scan-page";

export const generateMetadata = navMetadata("events");

export default async function Page({ searchParams }: { searchParams: Search }) {
  return <ScanPage role="lecturer" eventId={(await searchParams).event} />;
}
