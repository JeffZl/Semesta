import type { SessionType } from "./session-strip";

/** The limits of a class journal. The database checks them again. */
export const LONGEST_JOURNAL = 2000;
export const LONGEST_JOURNAL_NOTE = 1000;

type Session = { type: SessionType; startsAt: string; endsAt: string; isCancelled: boolean };

/** A lecture that is over needs a journal. Exams and cancelled sessions do not. */
export const needsJournal = ({ type, endsAt, isCancelled }: Session, now: Date): boolean =>
  type === "lecture" && !isCancelled && Date.parse(endsAt) <= now.getTime();

/** It can already be written during the lecture, until the final grades are published. */
export const canWriteJournal = (
  { type, startsAt, isCancelled }: Session,
  { isFinal, now }: { isFinal: boolean; now: Date },
): boolean => type === "lecture" && !isCancelled && !isFinal && Date.parse(startsAt) <= now.getTime();

type JournalSession = Session & { number: number; hasJournal: boolean };

/** How many lectures are over, and the numbers of those without a journal. */
export function journalProgress(sessions: readonly JournalSession[], now: Date): { due: number; missing: number[] } {
  const due = sessions.filter((session) => needsJournal(session, now));
  return {
    due: due.length,
    missing: due
      .filter(({ hasJournal }) => !hasJournal)
      .map(({ number }) => number)
      .toSorted((a, b) => a - b),
  };
}
