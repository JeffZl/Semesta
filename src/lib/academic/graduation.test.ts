import { describe, expect, it } from "vitest";

import {
  canChangeSeat,
  ceremonyState,
  graduationChecks,
  isReadyToGraduate,
  periodState,
  predicateOf,
  type GraduationFacts,
} from "./graduation";

const ready: GraduationFacts = {
  passedSks: 144,
  gpa: 2,
  missing: 0,
  thesis: "finished",
  points: 100,
  billsPaid: true,
  hasThesisFile: true,
  library: true,
  lab: true,
};

it("is ready with exactly enough of everything", () => {
  expect(isReadyToGraduate(ready)).toBe(true);
});

it.each<[string, Partial<GraduationFacts>]>([
  ["sks", { passedSks: 143 }],
  ["courses", { missing: 1 }],
  ["gpa", { gpa: 1.99 }],
  ["gpa", { gpa: null }],
  ["thesis", { thesis: "final" }],
  ["thesis", { thesis: null }],
  ["points", { points: 99 }],
  ["bills", { billsPaid: false }],
  ["file", { hasThesisFile: false }],
  ["library", { library: false }],
  ["lab", { lab: false }],
])("stops at %s with %j", (code, change) => {
  const facts = { ...ready, ...change };
  expect(isReadyToGraduate(facts)).toBe(false);
  expect(graduationChecks(facts).filter(({ isMet }) => !isMet)).toEqual([{ code, isMet: false }]);
});

it.each([
  [2.75, 8, false, null],
  [2.76, 8, false, "satisfactory"],
  [3.0, 8, false, "satisfactory"],
  [3.01, 8, false, "very_satisfactory"],
  [3.5, 8, false, "very_satisfactory"],
  [3.51, 8, false, "honors"],
  [4, 8, false, "honors"],
  [3.9, 9, false, "very_satisfactory"],
  [3.9, 8, true, "very_satisfactory"],
  [2.9, 14, true, "satisfactory"],
] as const)("gives an IPK of %s after %s semesters (failed: %s) %s", (gpa, semesters, hasFailed, expected) => {
  expect(predicateOf({ gpa, semesters, hasFailed })).toBe(expected);
});

it("opens a period at its first moment and closes it at its last", () => {
  const period = { opensAt: "2026-12-01T00:00:00Z", closesAt: "2026-12-10T00:00:00Z" };
  const at = (moment: string) => periodState(period, new Date(moment));
  expect(periodState(null, new Date())).toBe("none");
  expect(at("2026-11-30T23:59:59Z")).toBe("early");
  expect(at("2026-12-01T00:00:00Z")).toBe("open");
  expect(at("2026-12-09T23:59:59Z")).toBe("open");
  expect(at("2026-12-10T00:00:00Z")).toBe("closed");
});

describe("a ceremony", () => {
  const ceremony = {
    startsAt: "2026-12-20T02:00:00Z",
    endsAt: "2026-12-20T05:00:00Z",
    registrationClosesAt: "2026-12-13T00:00:00Z",
    quota: 2,
    taken: 1,
  };
  const seat = { checkedInAt: null };
  const state = (moment: string, own: { checkedInAt: string | null } | null, taken = 1) =>
    ceremonyState({ ...ceremony, taken }, own, new Date(moment));

  it("is open until it is full, closed, or over", () => {
    expect(state("2026-12-12T00:00:00Z", null)).toBe("open");
    expect(state("2026-12-12T00:00:00Z", null, 2)).toBe("full");
    expect(state("2026-12-13T00:00:00Z", null)).toBe("closed");
    expect(state("2026-12-20T05:00:00Z", null)).toBe("over");
  });

  it("lets people with a seat check in from an hour before", () => {
    expect(state("2026-12-20T00:59:59Z", seat)).toBe("registered");
    expect(state("2026-12-20T01:00:00Z", seat)).toBe("check_in");
    expect(state("2026-12-20T05:00:00Z", seat)).toBe("missed");
    expect(state("2026-12-21T00:00:00Z", { checkedInAt: "2026-12-20T01:30:00Z" })).toBe("attended");
  });

  it("keeps a seat as it is once registration closes", () => {
    expect(canChangeSeat(ceremony, seat, new Date("2026-12-12T23:59:59Z"))).toBe(true);
    expect(canChangeSeat(ceremony, seat, new Date("2026-12-13T00:00:00Z"))).toBe(false);
    expect(canChangeSeat(ceremony, null, new Date("2026-12-12T00:00:00Z"))).toBe(false);
  });
});
