import { describe, expect, it } from "vitest";

import {
  defenseNeeds,
  defenseScore,
  lecturerTasks,
  needsSchedule,
  nextAction,
  possibleResults,
  thesisSteps,
  type ThesisDuty,
  type ThesisFacts,
} from "./thesis";

const now = new Date("2026-12-24T03:00:00Z");
const facts = (change: Partial<ThesisFacts> = {}): ThesisFacts => ({
  status: "guidance",
  isSeminarPassed: false,
  confirmedMeetings: 0,
  supervisors: 1,
  approvals: 0,
  defense: null,
  hasFinalFile: false,
  ...change,
});
const ready = { isSeminarPassed: true, confirmedMeetings: 8, approvals: 1 };
const current = (value: ThesisFacts | null) => thesisSteps(value).find(({ state }) => state === "current")?.step;

describe("the score of a sidang", () => {
  it("counts one supervisor for 40% and each examiner for 30%", () => {
    expect(defenseScore([90], [80, 70])).toBe(81);
  });

  it("averages two supervisors", () => {
    expect(defenseScore([90, 80], [80, 70])).toBe(79);
  });

  it("rounds to two decimals, halves up", () => {
    // 40% of 80.01 and 30% of 80 twice is 80.004. With 80.01 and 80.02 for the supervisors it is 80.006.
    expect(defenseScore([80.01], [80, 80])).toBe(80);
    expect(defenseScore([80.01, 80.02], [80, 80])).toBe(80.01);
    // Exactly 80.005.
    expect(defenseScore([80.01, 80.015], [80, 80])).toBe(80.01);
  });

  it("is unknown until everyone has scored, and needs two examiners", () => {
    expect(defenseScore([90, null], [80, 70])).toBeNull();
    expect(defenseScore([90], [80, null])).toBeNull();
    expect(defenseScore([90], [80])).toBeNull();
    expect(defenseScore([], [80, 80])).toBeNull();
  });

  it("keeps a 0 as a score", () => {
    expect(defenseScore([0], [0, 0])).toBe(0);
  });
});

describe("the result", () => {
  it("fails below C, and never otherwise", () => {
    expect(possibleResults(54.99)).toEqual(["failed"]);
    expect(possibleResults(55)).toEqual(["passed", "revisions"]);
  });
});

describe("signing up for the sidang", () => {
  it("lists everything that is missing", () => {
    expect(defenseNeeds(facts({ confirmedMeetings: 7, supervisors: 2, approvals: 1 }))).toEqual([
      { code: "meetings", have: 7, need: 8 },
      { code: "seminar" },
      { code: "approvals", have: 1, need: 2 },
    ]);
  });

  it("needs nothing more once all three are there", () => {
    expect(defenseNeeds(facts(ready))).toEqual([]);
  });
});

describe("the timeline", () => {
  it.each<[string, ThesisFacts | null, string | undefined]>([
    ["no title yet", null, "title"],
    ["waiting for the coordinator", facts({ status: "submitted" }), "title"],
    ["returned", facts({ status: "returned" }), "title"],
    ["guidance", facts(), "guidance"],
    ["enough meetings", facts({ confirmedMeetings: 8 }), "seminar"],
    ["ready to sign up", facts(ready), "registration"],
    ["signed up", facts({ ...ready, status: "defense" }), "defense"],
    ["revisions", facts({ ...ready, status: "revision" }), "revision"],
    ["final file", facts({ ...ready, status: "final" }), "final"],
    ["finished", facts({ ...ready, status: "finished" }), undefined],
  ])("%s", (_name, value, step) => {
    expect(current(value)).toBe(step);
  });

  it("shows a seminar that was passed before the last meetings", () => {
    const steps = thesisSteps(facts({ isSeminarPassed: true, confirmedMeetings: 5 }));
    expect(steps.slice(0, 4).map(({ state }) => state)).toEqual(["done", "current", "done", "upcoming"]);
  });
});

describe("what comes next", () => {
  const defense = (startsAt: string, result: "failed" | null = null) =>
    facts({ ...ready, status: "defense", defense: { startsAt, result, missingScores: 4 } });

  it.each<[ThesisFacts | null, string]>([
    [null, "submit_title"],
    [facts({ status: "submitted" }), "wait_title"],
    [facts({ status: "returned" }), "change_title"],
    [facts(), "meet"],
    [facts(ready), "register"],
    [facts({ ...ready, status: "defense" }), "wait_schedule"],
    [defense("2026-12-25T03:00:00Z"), "attend"],
    [defense("2026-12-24T03:00:00Z"), "wait_result"],
    [defense("2026-12-01T03:00:00Z", "failed"), "wait_schedule_again"],
    [facts({ status: "revision" }), "revise"],
    [facts({ status: "final" }), "upload_final"],
    [facts({ status: "final", hasFinalFile: true }), "wait_grade"],
    [facts({ status: "finished" }), "finished"],
  ])("%j", (value, expected) => {
    expect(nextAction(value, now)).toBe(expected);
  });
});

describe("what waits for a lecturer", () => {
  const nobody: ThesisDuty = {
    isCoordinator: false,
    isSupervisor: false,
    hasApproved: false,
    waitingMeetings: 0,
    needsMyScore: false,
  };
  const coordinator = { ...nobody, isCoordinator: true };
  const supervisor = { ...nobody, isSupervisor: true };
  const defense = (startsAt: string, missingScores: number, result: "failed" | null = null) =>
    facts({ ...ready, status: "defense", defense: { startsAt, result, missingScores } });
  const past = "2026-12-24T02:00:00Z";

  it.each<[string, ThesisFacts, ThesisDuty, string[]]>([
    ["a new title", facts({ status: "submitted" }), coordinator, ["review_title"]],
    ["a new title for someone else", facts({ status: "submitted" }), supervisor, []],
    ["a meeting", facts(), { ...supervisor, waitingMeetings: 1 }, ["confirm_meetings"]],
    ["everything but the approval", facts({ ...ready, approvals: 0 }), supervisor, ["approve_defense"]],
    ["an approval given before", facts({ ...ready, approvals: 0 }), { ...supervisor, hasApproved: true }, []],
    ["an approval that is too early", facts({ confirmedMeetings: 8 }), supervisor, []],
    ["a score", defense(past, 1), { ...nobody, needsMyScore: true }, ["score"]],
    ["a sidang still to come", defense("2026-12-24T04:00:00Z", 1), { ...nobody, needsMyScore: true }, []],
    ["all scores in", defense(past, 0), supervisor, ["decide"]],
    ["a decided sidang", defense(past, 0, "failed"), supervisor, []],
    ["revisions", facts({ status: "revision" }), supervisor, ["confirm_revisions"]],
    ["a final file", facts({ status: "final", hasFinalFile: true }), coordinator, ["publish"]],
    ["no final file", facts({ status: "final" }), coordinator, []],
  ])("%s", (_name, value, duty, expected) => {
    expect(lecturerTasks(value, duty, now)).toEqual(expected);
  });

  it("tells admins when a sidang must be planned", () => {
    expect(needsSchedule(facts({ ...ready, status: "defense" }))).toBe(true);
    expect(needsSchedule(defense(past, 0, "failed"))).toBe(true);
    expect(needsSchedule(defense(past, 0))).toBe(false);
    expect(needsSchedule(facts(ready))).toBe(false);
  });
});
