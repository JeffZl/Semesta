import { describe, expect, it } from "vitest";

import { reliefBlock, scholarshipBlock, scholarshipDiscount } from "./aid";

const now = new Date("2026-08-20T10:00:00+07:00");
const LATER = "2026-08-24T00:00:00+07:00";
const BEFORE = "2026-08-20T10:00:00+07:00";

describe("a scholarship", () => {
  const scholarship = { percent: 25, quota: 2, taken: 1, minimumGpa: 3.25, closesAt: LATER };
  const student = { gpa: 3.25, hasOne: false };

  it("is open to someone with the IPK, while there is a place", () => {
    expect(scholarshipBlock(scholarship, student, now)).toBeNull();
    expect(scholarshipBlock(scholarship, { ...student, gpa: 3.24 }, now)).toBe("gpa_too_low");
    expect(scholarshipBlock({ ...scholarship, taken: 2 }, student, now)).toBe("scholarship_full");
    expect(scholarshipBlock({ ...scholarship, closesAt: BEFORE }, student, now)).toBe("scholarship_closed");
  });

  it("needs no grades when it has no minimum", () => {
    expect(scholarshipBlock(scholarship, { ...student, gpa: null }, now)).toBe("gpa_too_low");
    expect(scholarshipBlock({ ...scholarship, minimumGpa: 0 }, { ...student, gpa: null }, now)).toBeNull();
  });

  it("is one at a time", () => {
    expect(scholarshipBlock(scholarship, { ...student, hasOne: true }, now)).toBe("already_applied");
  });

  it("lowers a bill by whole rupiah", () => {
    expect(scholarshipDiscount(2_500_000, 20)).toBe(500_000);
    expect(scholarshipDiscount(333, 50)).toBe(167);
    expect(scholarshipDiscount(2_500_000, 100)).toBe(2_500_000);
  });
});

describe("relief", () => {
  const bill = { paidAt: null, items: [{ kind: "sks" as const }], parts: [] };
  const part = { number: 1, amount: 500_000, dueAt: LATER, paidAt: null };

  it("is for a bill that nobody has paid yet", () => {
    expect(reliefBlock(bill, false)).toBeNull();
    expect(reliefBlock({ ...bill, parts: [part] }, false)).toBeNull();
    expect(reliefBlock({ ...bill, parts: [{ ...part, paidAt: BEFORE }] }, false)).toBe("part_paid");
    expect(reliefBlock({ ...bill, paidAt: BEFORE }, false)).toBe("already_paid");
  });

  it("never comes on top of a scholarship or another discount", () => {
    expect(reliefBlock(bill, true)).toBe("has_scholarship");
    expect(reliefBlock({ ...bill, items: [...bill.items, { kind: "discount" }] }, false)).toBe("has_discount");
  });
});
