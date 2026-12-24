import { navMetadata } from "@/features/admin/page-parts";
import { EventPage } from "@/features/events/event-page";

export const generateMetadata = navMetadata("events");

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  return <EventPage role="lecturer" eventId={(await params).eventId} />;
}
