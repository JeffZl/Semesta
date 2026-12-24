import { expect, it } from "vitest";

import { graduationChecks, isReadyToGraduate, type GraduationFacts } from "./graduation";

const ready: GraduationFacts = { passedSks: 144, gpa: 2, missing: 0, thesis: "finished" };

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
])("stops at %s with %j", (code, change) => {
  const facts = { ...ready, ...change };
  expect(isReadyToGraduate(facts)).toBe(false);
  expect(graduationChecks(facts).filter(({ isMet }) => !isMet)).toEqual([{ code, isMet: false }]);
});
