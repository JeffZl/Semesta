import { describe, expect, it } from "vitest";

import { dayState, FIRST_STEPS, firstSteps, isOrientationDone, openSteps, type FirstYearFacts } from "./first-year";

const nothing: FirstYearFacts = {
  hasPaid: false,
  krs: null,
  hasMetAdvisor: false,
  hasCard: false,
  days: 4,
  attended: 0,
};
const everything: FirstYearFacts = {
  hasPaid: true,
  krs: "approved",
  hasMetAdvisor: true,
  hasCard: true,
  days: 4,
  attended: 4,
};

describe("the checklist of a first-year student", () => {
  it("starts with everything open, in a fixed order", () => {
    expect(openSteps(nothing)).toEqual([...FIRST_STEPS]);
    expect(openSteps(everything)).toEqual([]);
    expect(firstSteps(everything).map(({ key }) => key)).toEqual([...FIRST_STEPS]);
  });

  it.each([
    [{ hasPaid: true }, "fee"],
    [{ krs: "approved" }, "krs"],
    [{ hasMetAdvisor: true }, "advisor"],
    [{ hasCard: true }, "card"],
    [{ attended: 4 }, "orientation"],
  ] as const)("%o finishes only the step %s", (change, step) => {
    expect(openSteps({ ...nothing, ...change })).toEqual(FIRST_STEPS.filter((key) => key !== step));
  });

  it.each([null, "draft", "submitted", "rejected"] as const)("a KRS that is %s is not done", (krs) => {
    expect(openSteps({ ...everything, krs })).toEqual(["krs"]);
  });

  it("needs every day of the PKKMB", () => {
    expect(isOrientationDone({ days: 4, attended: 3 })).toBe(false);
    expect(isOrientationDone({ days: 4, attended: 4 })).toBe(true);
    // Nobody finishes a PKKMB that has no days yet.
    expect(isOrientationDone({ days: 0, attended: 0 })).toBe(false);
  });
});

describe("one day of the PKKMB", () => {
  const day = { startsAt: "2026-08-20T01:00:00Z", endsAt: "2026-08-20T09:00:00Z" };
  const at = (time: string) => new Date(`2026-08-20T${time}Z`);

  it("opens an hour before and closes at the end", () => {
    expect(dayState(day, null, new Date("2026-08-19T23:59:59Z"))).toBe("upcoming");
    expect(dayState(day, null, at("00:00:00"))).toBe("check_in");
    expect(dayState(day, null, at("08:59:59"))).toBe("check_in");
    expect(dayState(day, null, at("09:00:00"))).toBe("missed");
  });

  it("stays attended after the check-in", () => {
    for (const now of [at("02:00:00"), at("23:00:00")])
      expect(dayState(day, "2026-08-20T01:10:00Z", now)).toBe("attended");
  });
});
