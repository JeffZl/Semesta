export const EVENT_KINDS = ["seminar", "workshop", "ukm"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** People come early to an event, so check-in opens an hour before it starts. The database has the same number. */
export const EVENT_CHECK_IN_OPENS_MINUTES = 60;

export type EventTimes = { startsAt: string; endsAt: string; registrationClosesAt: string };
export type OwnRegistration = { checkedInAt: string | null };

/** Check-in runs from an hour before the start until the end. */
export function isCheckInOpen({ startsAt, endsAt }: Pick<EventTimes, "startsAt" | "endsAt">, now: Date): boolean {
  const opens = Date.parse(startsAt) - EVENT_CHECK_IN_OPENS_MINUTES * 60_000;
  return now.getTime() >= opens && now.getTime() < Date.parse(endsAt);
}

export type EventState =
  /** For people who have a place. */
  | "attended"
  | "check_in"
  | "registered"
  | "missed"
  /** For everyone else. */
  | "over"
  | "closed"
  | "full"
  | "open";

/** What an event means for one person right now. Exactly one of these is always true. */
export function eventState(
  event: EventTimes & { quota: number; taken: number },
  own: OwnRegistration | null,
  now: Date,
): EventState {
  const isOver = now.getTime() >= Date.parse(event.endsAt);
  if (own?.checkedInAt) return "attended";
  if (own) return isOver ? "missed" : isCheckInOpen(event, now) ? "check_in" : "registered";
  if (isOver) return "over";
  if (now.getTime() >= Date.parse(event.registrationClosesAt)) return "closed";
  return event.taken >= event.quota ? "full" : "open";
}

/** Giving up a place is possible as long as someone else could still take it. */
export const canCancelRegistration = (event: EventTimes, own: OwnRegistration | null, now: Date): boolean =>
  own !== null && own.checkedInAt === null && now.getTime() < Date.parse(event.registrationClosesAt);

/** For people who came, once the event is over. */
export const hasCertificate = (event: Pick<EventTimes, "endsAt">, own: OwnRegistration | null, now: Date): boolean =>
  own !== null && own.checkedInAt !== null && now.getTime() >= Date.parse(event.endsAt);

/** Letters and numbers that are hard to mix up when someone types them from paper: no 0, O, 1, or I. */
const CODE = /^[2-9A-HJ-NP-Z]{12}$/;

/** What someone typed or scanned, without spaces and dashes. Null when it cannot be a code. */
export function readCertificateCode(text: string): string | null {
  const code = text.replace(/[\s-]/g, "").toUpperCase();
  return CODE.test(code) ? code : null;
}

/** As printed on the certificate, such as "7KQM-2XWB-9TRA". */
export const showCertificateCode = (code: string): string => code.match(/.{1,4}/g)?.join("-") ?? code;
