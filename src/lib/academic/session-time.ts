export const JOIN_OPENS_MINUTES = 15;

type Times = { startsAt: string; endsAt: string; isCancelled: boolean };

export type SessionPhase = "cancelled" | "upcoming" | "live" | "over";

export function sessionPhase({ startsAt, endsAt, isCancelled }: Times, now: Date): SessionPhase {
  if (isCancelled) return "cancelled";
  if (now.getTime() < Date.parse(startsAt)) return "upcoming";
  return now.getTime() < Date.parse(endsAt) ? "live" : "over";
}

export const joinOpensAt = (startsAt: string): Date => new Date(Date.parse(startsAt) - JOIN_OPENS_MINUTES * 60_000);

/** An online session can be joined from 15 minutes before the start until the end. */
export function canJoin(session: Times, now: Date): boolean {
  const phase = sessionPhase(session, now);
  return phase === "live" || (phase === "upcoming" && now >= joinOpensAt(session.startsAt));
}

/** The session to show largest: the one running now, or else the first one still to come. */
export function nextSession<T extends Times>(sessions: readonly T[], now: Date): T | undefined {
  return [...sessions]
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .find((session) => ["live", "upcoming"].includes(sessionPhase(session, now)));
}
