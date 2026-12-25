import { describe, expect, it } from "vitest";

import { canWriteJournal, journalProgress, needsJournal } from "./journal";

const now = new Date("2026-10-07T06:00:00Z");
const lecture = {
  type: "lecture" as const,
  startsAt: "2026-10-07T03:00:00Z",
  endsAt: "2026-10-07T05:00:00Z",
  isCancelled: false,
};
const running = { ...lecture, endsAt: "2026-10-07T07:00:00Z" };
const later = { ...lecture, startsAt: "2026-10-08T03:00:00Z", endsAt: "2026-10-08T05:00:00Z" };

describe("needsJournal", () => {
  it("asks for one after every lecture that took place", () => {
    expect(needsJournal(lecture, now)).toBe(true);
    expect(needsJournal({ ...lecture, endsAt: now.toISOString() }, now)).toBe(true);
    expect(needsJournal(running, now)).toBe(false);
    expect(needsJournal(later, now)).toBe(false);
    expect(needsJournal({ ...lecture, isCancelled: true }, now)).toBe(false);
    expect(needsJournal({ ...lecture, type: "uts" }, now)).toBe(false);
  });
});

describe("canWriteJournal", () => {
  it("opens when the lecture starts and closes with the final grades", () => {
    expect(canWriteJournal(lecture, { isFinal: false, now })).toBe(true);
    expect(canWriteJournal(running, { isFinal: false, now })).toBe(true);
    expect(canWriteJournal(later, { isFinal: false, now })).toBe(false);
    expect(canWriteJournal(lecture, { isFinal: true, now })).toBe(false);
    expect(canWriteJournal({ ...lecture, isCancelled: true }, { isFinal: false, now })).toBe(false);
    expect(canWriteJournal({ ...lecture, type: "uas" }, { isFinal: false, now })).toBe(false);
  });
});

describe("journalProgress", () => {
  it("counts what is over and names what is missing, in order", () => {
    const sessions = [
      { ...lecture, number: 3, hasJournal: false },
      { ...lecture, number: 1, hasJournal: false },
      { ...lecture, number: 2, hasJournal: true },
      { ...lecture, number: 4, hasJournal: false, isCancelled: true },
      { ...running, number: 5, hasJournal: false },
      { ...later, number: 6, hasJournal: false },
    ];
    expect(journalProgress(sessions, now)).toEqual({ due: 3, missing: [1, 3] });
    expect(journalProgress([], now)).toEqual({ due: 0, missing: [] });
  });
});
