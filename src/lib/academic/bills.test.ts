import { describe, expect, it } from "vitest";

import {
  billStatus,
  billTotal,
  canSplit,
  groupDigits,
  isUsable,
  krsBlock,
  lastDayToPay,
  needsAttention,
  nextPart,
  sortBills,
  splitBill,
  timeLeft,
} from "./bills";

const now = new Date("2026-08-20T10:00:00+07:00");
const DUE = "2026-08-24T00:00:00+07:00";
const PAST = "2026-08-20T10:00:00+07:00";

const semester = { id: "now", term: "ganjil" } as const;

describe("the state of a bill", () => {
  it("is overdue from the due moment on, and paid wins", () => {
    expect(billStatus({ dueAt: DUE, paidAt: null }, now)).toBe("unpaid");
    expect(billStatus({ dueAt: "2026-08-20T10:00:01+07:00", paidAt: null }, now)).toBe("unpaid");
    expect(billStatus({ dueAt: PAST, paidAt: null }, now)).toBe("overdue");
    expect(billStatus({ dueAt: PAST, paidAt: PAST }, now)).toBe("paid");
  });

  it("needs attention within a week, and when it is overdue", () => {
    expect(needsAttention({ dueAt: DUE, paidAt: null }, now)).toBe(true);
    expect(needsAttention({ dueAt: PAST, paidAt: null }, now)).toBe(true);
    expect(needsAttention({ dueAt: "2026-08-27T10:00:00+07:00", paidAt: null }, now)).toBe(false);
    expect(needsAttention({ dueAt: DUE, paidAt: PAST }, now)).toBe(false);
  });

  it("can be paid on the day before midnight", () => {
    expect(lastDayToPay(DUE).toISOString()).toBe("2026-08-23T16:59:59.999Z");
  });

  it("adds up the lines, and a discount makes it less", () => {
    expect(billTotal([{ amount: 5_000_000 }, { amount: -1_250_000 }])).toBe(3_750_000);
    expect(billTotal([])).toBe(0);
  });

  it("puts the most urgent first and the oldest payment last", () => {
    const bills = [
      { id: "old", dueAt: "2025-02-01T00:00:00Z", paidAt: PAST },
      { id: "later", dueAt: "2026-09-01T00:00:00Z", paidAt: null },
      { id: "recent", dueAt: "2026-02-01T00:00:00Z", paidAt: PAST },
      { id: "first", dueAt: DUE, paidAt: null },
    ];
    expect(sortBills(bills).map(({ id }) => id)).toEqual(["first", "later", "recent", "old"]);
  });
});

describe("KRS and bills", () => {
  const registration = { semesterId: "now", kind: "registration" as const, dueAt: DUE };
  const earlier = { semesterId: "before", kind: "sks" as const, dueAt: PAST };

  it("needs the registration fee of this semester", () => {
    expect(krsBlock([], semester, now)).toBe("registration_unpaid");
    expect(krsBlock([], { ...semester, term: "antara" }, now)).toBeNull();
    expect(krsBlock([{ ...registration, paidAt: null }], semester, now)).toBe("registration_unpaid");
    expect(krsBlock([{ ...registration, paidAt: PAST }], semester, now)).toBeNull();
    expect(krsBlock([{ ...registration, kind: "sks", paidAt: PAST }], semester, now)).toBe("registration_unpaid");
  });

  it("is blocked by an overdue bill from before, and only by that", () => {
    const paid = { ...registration, paidAt: PAST };
    expect(krsBlock([paid, { ...earlier, paidAt: null }], semester, now)).toBe("bill_overdue");
    expect(krsBlock([{ ...earlier, paidAt: null }], { ...semester, term: "antara" }, now)).toBe("bill_overdue");
    expect(krsBlock([paid, { ...earlier, paidAt: PAST }], semester, now)).toBeNull();
    expect(krsBlock([paid, { ...earlier, dueAt: DUE, paidAt: null }], semester, now)).toBeNull();
    // The SKS fee of this semester comes after the KRS, so it cannot block it.
    expect(krsBlock([paid, { ...earlier, semesterId: "now", paidAt: null }], semester, now)).toBeNull();
  });
});

describe("paying in parts", () => {
  it("adds up to the bill, in whole thousands, a month apart", () => {
    expect(splitBill(2_500_000, 3, DUE)!.map(({ amount, dueAt }) => [amount, dueAt])).toEqual([
      [834_000, "2026-08-23T17:00:00.000Z"],
      [833_000, "2026-09-22T17:00:00.000Z"],
      [833_000, "2026-10-22T17:00:00.000Z"],
    ]);
    for (const total of [200_000, 1_234_567, 9_999_999]) expect(billTotal(splitBill(total, 2, DUE)!)).toBe(total);
  });

  it("is not for a small bill", () => {
    expect(splitBill(299_999, 3, DUE)).toBeNull();
    expect(splitBill(300_000, 3, DUE)).toHaveLength(3);
  });

  it("goes from the first part to the last", () => {
    const [first, second] = splitBill(2_000_000, 2, DUE)!;
    expect(nextPart([second!, first!])).toBe(first);
    expect(nextPart([{ ...first!, paidAt: PAST }, second!])).toBe(second);
    expect(nextPart([])).toBeNull();
  });

  it("can be chosen until something is paid or late", () => {
    const parts = splitBill(2_000_000, 2, DUE)!;
    const open = { dueAt: DUE, paidAt: null, parts };
    expect(canSplit(open, now)).toBe(true);
    expect(canSplit({ ...open, dueAt: PAST }, now)).toBe(false);
    expect(canSplit({ ...open, paidAt: PAST }, now)).toBe(false);
    expect(canSplit({ ...open, parts: [{ ...parts[0]!, paidAt: PAST }, parts[1]!] }, now)).toBe(false);
  });

  it("opens the KRS after the first part of the registration fee", () => {
    const [first, second] = splitBill(2_000_000, 2, DUE)!;
    const bill = { semesterId: "now", kind: "registration" as const, dueAt: DUE, paidAt: null };
    expect(krsBlock([{ ...bill, parts: [first!, second!] }], semester, now)).toBe("registration_unpaid");
    expect(krsBlock([{ ...bill, parts: [{ ...first!, paidAt: PAST }, second!] }], semester, now)).toBeNull();
    // A part that is late blocks the KRS of the next semester.
    expect(krsBlock([{ ...bill, semesterId: "before", dueAt: PAST }], semester, now)).toBe("bill_overdue");
  });
});

describe("a dummy number", () => {
  it("stops working when it expires or is replaced", () => {
    expect(isUsable({ expiresAt: DUE, replacedAt: null }, now)).toBe(true);
    expect(isUsable({ expiresAt: PAST, replacedAt: null }, now)).toBe(false);
    expect(isUsable({ expiresAt: DUE, replacedAt: PAST }, now)).toBe(false);
  });

  it("counts down to zero and not below", () => {
    expect(timeLeft("2026-08-21T10:00:00+07:00", now)).toBe("24:00:00");
    expect(timeLeft("2026-08-20T11:02:03+07:00", now)).toBe("01:02:03");
    expect(timeLeft(PAST, now)).toBe("00:00:00");
    expect(timeLeft("2026-08-19T10:00:00+07:00", now)).toBe("00:00:00");
  });

  it("is written in groups of four", () => {
    expect(groupDigits("0000123456789012")).toBe("0000 1234 5678 9012");
  });
});
