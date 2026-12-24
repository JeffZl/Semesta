import { navMetadata, type Search } from "@/features/admin/page-parts";
import { EventsPage } from "@/features/events/events-page";

export const generateMetadata = navMetadata("events");

export default async function Page({ searchParams }: { searchParams: Search }) {
  return <EventsPage role="student" view={(await searchParams).view} />;
}
