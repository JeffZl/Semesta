import { navMetadata, type Search } from "@/features/admin/page-parts";
import { EventsPage } from "@/features/events/events-page";

export const generateMetadata = navMetadata("events");

export default async function Page({ searchParams }: { searchParams: Search }) {
  return <EventsPage role="lecturer" view={(await searchParams).view} />;
}
