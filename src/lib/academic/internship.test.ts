import { describe, expect, it } from "vitest";

import {
  internshipScore,
  internshipSteps,
  internshipTasks,
  LOGBOOK_MIN_ENTRIES,
  nextInternshipAction,
  type InternshipFacts,
} from "./internship";

const facts = (change: Partial<InternshipFacts> = {}): InternshipFacts => ({
  status: "active",
  confirmedEntries: 0,
  pendingEntries: 0,
  ...change,
});
const ENOUGH = LOGBOOK_MIN_ENTRIES;

describe("internshipScore", () => {
  it.each([
    [80, 90, 86],
    [100, 0, 40],
    [0, 100, 60],
    [77.5, 82.25, 80.35],
    [84.99, 85.01, 85],
    // 33.332 + 40.002: rounded once, at the end.
    [83.33, 66.67, 73.33],
  ])("field supervisor %s and lecturer %s make %s", (field, supervisor, score) => {
    expect(internshipScore(field, supervisor)).toBe(score);
  });
});

describe("the steps", () => {
  const states = (change: Partial<InternshipFacts>) => internshipSteps(facts(change)).map(({ state }) => state);

  it("go from the place to the grade", () => {
    expect(states({ status: "submitted" })).toEqual(["current", "upcoming", "upcoming", "upcoming"]);
    expect(states({ status: "returned" })).toEqual(["current", "upcoming", "upcoming", "upcoming"]);
    expect(states({ confirmedEntries: ENOUGH - 1 })).toEqual(["done", "current", "upcoming", "upcoming"]);
    expect(states({ confirmedEntries: ENOUGH })).toEqual(["done", "done", "current", "upcoming"]);
    expect(states({ status: "report", confirmedEntries: ENOUGH })).toEqual(["done", "done", "done", "current"]);
    expect(states({ status: "finished", confirmedEntries: ENOUGH })).toEqual(["done", "done", "done", "done"]);
  });

  it.each([
    [{ status: "submitted" }, "wait_place"],
    [{ status: "returned" }, "change_place"],
    [{ confirmedEntries: ENOUGH - 1, pendingEntries: 5 }, "write_logbook"],
    [{ confirmedEntries: ENOUGH }, "upload_report"],
    [{ status: "report", confirmedEntries: ENOUGH }, "wait_grade"],
    [{ status: "finished", confirmedEntries: ENOUGH }, "finished"],
  ] as const)("%o is followed by %s", (change, action) => {
    expect(nextInternshipAction(facts(change))).toBe(action);
  });
});

describe("internshipTasks", () => {
  const coordinator = { isCoordinator: true, isSupervisor: false };
  const supervisor = { isCoordinator: false, isSupervisor: true };

  it("gives each duty its own work", () => {
    expect(internshipTasks(facts({ status: "submitted" }), coordinator)).toEqual(["review_place"]);
    expect(internshipTasks(facts({ status: "submitted" }), supervisor)).toEqual([]);
    expect(internshipTasks(facts({ pendingEntries: 2 }), supervisor)).toEqual(["confirm_logbook"]);
    expect(internshipTasks(facts({ pendingEntries: 2 }), coordinator)).toEqual([]);
    expect(internshipTasks(facts({ status: "report", pendingEntries: 1 }), supervisor)).toEqual([
      "confirm_logbook",
      "grade",
    ]);
  });

  it("has nothing left once the grade is there", () => {
    const both = { isCoordinator: true, isSupervisor: true };
    expect(internshipTasks(facts({ status: "finished", pendingEntries: 3 }), both)).toEqual([]);
  });
});
