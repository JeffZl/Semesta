import { ScanScreen } from "@/features/attendance/scan-screen";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";

import { getEvent } from "./queries";

type Props = { role: "student" | "lecturer"; eventId: string | string[] | undefined };

/** The camera. Students also use it for their classes, and then there is no event. */
export async function ScanPage({ role, eventId }: Props) {
  const profile = await requireRole(role);
  const event = typeof eventId === "string" ? await getEvent(eventId, profile.id) : null;
  const home = role === "student" ? "/student" : "/lecturer/events";
  return (
    <ScanScreen
      // Only a class has something to simulate without an event, and only students go to a class to scan.
      canSimulate={env.isDemoMode() && (event !== null || role === "student")}
      event={event ? { id: event.id, title: event.title } : undefined}
      doneHref={event ? `/${role}/events/${event.id}` : home}
    />
  );
}
