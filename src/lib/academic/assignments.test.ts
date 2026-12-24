import { describe, expect, it } from "vitest";

import { canSubmit, isTaskDueSoon, submissionState, type AssignmentTiming } from "./assignments";
import { jakartaDate } from "./dates";

const now = new Date("2026-12-24T10:00:00+07:00");
const isToday = (moment: string) => jakartaDate(new Date(moment)) === jakartaDate(now);
const YESTERDAY = "2026-12-23T23:59:00+07:00";
const TODAY = "2026-12-24T23:59:00+07:00";
const LATER = "2026-12-30T23:59:00+07:00";
const assignment = (change: Partial<AssignmentTiming> = {}): AssignmentTiming => ({
  dueAt: LATER,
  allowLate: false,
  submittedAt: null,
  scoresPublishedAt: null,
  hasScore: false,
  ...change,
});

describe("submissionState", () => {
  it.each<[string, Partial<AssignmentTiming>, boolean]>([
    ["open", {}, true],
    ["due_today", { dueAt: TODAY }, true],
    ["missing", { dueAt: YESTERDAY }, false],
    ["late_open", { dueAt: YESTERDAY, allowLate: true }, true],
    ["missing", { dueAt: YESTERDAY, allowLate: true, scoresPublishedAt: TODAY }, false],
    ["submitted", { submittedAt: YESTERDAY }, true],
    ["submitted", { dueAt: YESTERDAY, submittedAt: YESTERDAY }, false],
    ["submitted_late", { dueAt: YESTERDAY, submittedAt: "2026-12-24T01:00:00+07:00", allowLate: true }, false],
    // A score stays hidden until it is published.
    ["submitted", { dueAt: YESTERDAY, submittedAt: YESTERDAY, hasScore: true }, false],
    ["scored", { dueAt: YESTERDAY, submittedAt: YESTERDAY, hasScore: true, scoresPublishedAt: TODAY }, false],
  ])("%s for %j", (state, change, open) => {
    expect(submissionState(assignment(change), now, isToday)).toBe(state);
    expect(canSubmit(assignment(change), now)).toBe(open);
  });
});

describe("isTaskDueSoon", () => {
  it("covers the next seven days and late work that is still accepted", () => {
    expect(isTaskDueSoon(assignment(), now, 7)).toBe(true);
    expect(isTaskDueSoon(assignment({ dueAt: "2027-01-01T10:00:00+07:00" }), now, 7)).toBe(false);
    expect(isTaskDueSoon(assignment({ submittedAt: YESTERDAY }), now, 7)).toBe(false);
    expect(isTaskDueSoon(assignment({ dueAt: YESTERDAY }), now, 7)).toBe(false);
    expect(isTaskDueSoon(assignment({ dueAt: YESTERDAY, allowLate: true }), now, 7)).toBe(true);
  });
});
