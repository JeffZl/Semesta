import type { BillItem, BillPart } from "./bills";

export type Scholarship = {
  /** Of every new bill. */
  percent: number;
  quota: number;
  taken: number;
  minimumGpa: number;
  /** The first moment that is too late. */
  closesAt: string;
};

export type ScholarshipBlock = "scholarship_closed" | "already_applied" | "scholarship_full" | "gpa_too_low" | null;

/** Why this student cannot apply. The database checks the same, and the quota again with every approval. */
export function scholarshipBlock(
  { quota, taken, minimumGpa, closesAt }: Scholarship,
  student: { gpa: number | null; hasOne: boolean },
  now: Date,
): ScholarshipBlock {
  if (Date.parse(closesAt) <= now.getTime()) return "scholarship_closed";
  if (student.hasOne) return "already_applied";
  if (taken >= quota) return "scholarship_full";
  return (student.gpa ?? 0) < minimumGpa ? "gpa_too_low" : null;
}

/** How much lower a new bill is. */
export const scholarshipDiscount = (amount: number, percent: number): number => Math.round((amount * percent) / 100);

export type ReliefBlock = "already_paid" | "part_paid" | "has_scholarship" | "has_discount" | null;

/** Why a bill cannot get relief. A scholarship and relief never go together, and a bill has one discount at most. */
export function reliefBlock(
  bill: { paidAt: string | null; items: readonly Pick<BillItem, "kind">[]; parts: readonly BillPart[] },
  hasScholarship: boolean,
): ReliefBlock {
  if (bill.paidAt !== null) return "already_paid";
  if (bill.parts.some(({ paidAt }) => paidAt !== null)) return "part_paid";
  if (hasScholarship) return "has_scholarship";
  return bill.items.some(({ kind }) => kind === "discount") ? "has_discount" : null;
}
