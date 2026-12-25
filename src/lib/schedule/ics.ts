export type CalendarEvent = {
  /** Stays the same between downloads, so a calendar app updates the event instead of adding it again. */
  id: string;
  startsAt: string;
  endsAt: string;
  title: string;
  location: string;
  description: string;
  url: string;
  isCancelled: boolean;
};

const MAX_LINE_BYTES = 75;
const encoder = new TextEncoder();

/** 2026-12-24T03:00:00Z as 20261224T030000Z. In UTC, so no time zone table is needed. */
const stamp = (moment: Date) => `${moment.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;

const escape = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r\n|\r|\n/g, "\\n");

/** Long lines continue on the next one after a space. Counted in bytes, and never cut inside a character. */
function fold(line: string): string {
  const parts: string[] = [];
  let part = "";
  let size = 0;
  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (size + bytes > MAX_LINE_BYTES) {
      parts.push(part);
      part = " ";
      size = 1;
    }
    part += character;
    size += bytes;
  }
  return [...parts, part].join("\r\n");
}

/** A calendar file as described in RFC 5545. */
export function buildCalendar(name: string, events: readonly CalendarEvent[], now: Date): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Semesta//Demo//ID",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escape(name)}`,
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${event.id}@semesta`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(new Date(event.startsAt))}`,
      `DTEND:${stamp(new Date(event.endsAt))}`,
      `SUMMARY:${escape(event.title)}`,
      `LOCATION:${escape(event.location)}`,
      `DESCRIPTION:${escape(event.description)}`,
      `URL:${event.url}`,
      `STATUS:${event.isCancelled ? "CANCELLED" : "CONFIRMED"}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
