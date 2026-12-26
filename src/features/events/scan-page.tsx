import { ScanScreen } from "@/features/attendance/scan-screen";
import { getDays } from "@/features/first-year/queries";
import { getCeremonies } from "@/features/graduation/queries";
import { requireRole } from "@/lib/auth/session";
import { env } from "@/lib/env";

import { getEvent } from "./queries";

type Param = string | string[] | undefined;
type Props = { role: "student" | "lecturer"; eventId: Param; ceremonyId?: Param; dayId?: Param };

/** The camera. Students also use it for their classes, and then there is nothing in the address. */
export async function ScanPage({ role, eventId, ceremonyId, dayId }: Props) {
  const profile = await requireRole(role);
  const event = typeof eventId === "string" ? await getEvent(eventId, profile.id) : null;
  const ceremony =
    typeof ceremonyId === "string" ? (await getCeremonies(null)).find(({ id }) => id === ceremonyId) : undefined;
  const day =
    typeof dayId === "string" && role === "student" ? (await getDays()).find(({ id }) => id === dayId) : undefined;
  const target = day
    ? { kind: "orientation" as const, id: day.id, title: day.title }
    : ceremony
      ? { kind: "ceremony" as const, id: ceremony.id, title: ceremony.location }
      : event
        ? { kind: "event" as const, id: event.id, title: event.title }
        : undefined;
  const home = role === "student" ? "/student" : "/lecturer/events";
  return (
    <ScanScreen
      // Only a class has something to simulate without a target, and only students go to a class to scan.
      canSimulate={env.isDemoMode() && (target !== undefined || role === "student")}
      target={target}
      doneHref={
        day
          ? "/student/first-year?view=orientation"
          : ceremony
            ? "/student/graduation?view=ceremony"
            : event
              ? `/${role}/events/${event.id}`
              : home
      }
    />
  );
}
