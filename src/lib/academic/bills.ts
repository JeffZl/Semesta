import type { Term } from "./semester";

export type BillStatus = "unpaid" | "overdue" | "paid";
export type BillKind = "registration" | "sks";
export type BillItem = {
  kind: BillKind | "discount";
  /** The number of SKS, or 1. */
  quantity: number;
  /** Only for a discount, in the words of the admin. */
  description: string | null;
  /** Whole rupiah. Negative for a discount. */
  amount: number;
  /** Only for a discount: where it comes from. */
  source?: DiscountSource | null;
};
export type DiscountSource = "manual" | "scholarship" | "relief";
/** One part of a bill, with its own last day. */
export type BillPart = { number: number; amount: number; dueAt: string; paidAt: string | null };
/** `dueAt` is the first moment that is too late. */
export type BillDates = { dueAt: string; paidAt: string | null };

const DAY_MS = 24 * 60 * 60 * 1000;
const DUE_SOON_DAYS = 7;

/** The two pretend banks. */
export const BANKS = ["A", "B"] as const;
export type Bank = (typeof BANKS)[number];

export const billTotal = (items: readonly Pick<BillItem, "amount">[]): number =>
  items.reduce((sum, { amount }) => sum + amount, 0);

/** Overdue is never stored, so it is always right. */
export function billStatus({ dueAt, paidAt }: BillDates, now: Date): BillStatus {
  if (paidAt !== null) return "paid";
  return Date.parse(dueAt) <= now.getTime() ? "overdue" : "unpaid";
}

/** Not paid, and overdue or due within a week. */
export const needsAttention = ({ dueAt, paidAt }: BillDates, now: Date): boolean =>
  paidAt === null && Date.parse(dueAt) - now.getTime() < DUE_SOON_DAYS * DAY_MS;

/** The last day someone can pay on time. A bill that is due at midnight belongs to the day before. */
export const lastDayToPay = (dueAt: string): Date => new Date(Date.parse(dueAt) - 1);

/** What has to be paid first comes first, and then the newest bills that are paid. */
export const sortBills = <T extends BillDates>(bills: readonly T[]): T[] =>
  bills.toSorted((a, b) => {
    if ((a.paidAt === null) !== (b.paidAt === null)) return a.paidAt === null ? -1 : 1;
    const order = Date.parse(a.dueAt) - Date.parse(b.dueAt);
    return a.paidAt === null ? order : -order;
  });

/** 1 means at once. */
export const PART_COUNTS = [1, 2, 3] as const;
export type PartCount = (typeof PART_COUNTS)[number];
/** Below this a part is not worth its own payment. */
export const MIN_PART = 100_000;
const PART_DAYS = 30;

/** Whole thousands, and the first part takes the rest. A month apart. Null when the parts would be too small. */
export function splitBill(total: number, count: 2 | 3, dueAt: string): BillPart[] | null {
  const amount = Math.floor(total / count / 1000) * 1000;
  if (amount < MIN_PART) return null;
  return Array.from({ length: count }, (_, index) => ({
    number: index + 1,
    amount: index === 0 ? total - amount * (count - 1) : amount,
    dueAt: new Date(Date.parse(dueAt) + index * PART_DAYS * DAY_MS).toISOString(),
    paidAt: null,
  }));
}

/** The part that comes next, if the bill has parts and is not paid. */
export const nextPart = (parts: readonly BillPart[]): BillPart | null =>
  parts.toSorted((a, b) => a.number - b.number).find(({ paidAt }) => paidAt === null) ?? null;

/** How to pay can be chosen until something is paid, and not when the bill is late. */
export const canSplit = (bill: BillDates & { parts: readonly BillPart[] }, now: Date): boolean =>
  billStatus(bill, now) === "unpaid" && bill.parts.every(({ paidAt }) => paidAt === null);

export type KrsBlock = "bill_overdue" | "registration_unpaid" | null;

/** Why this student cannot submit a KRS yet. The database checks the same. */
export function krsBlock(
  bills: readonly (BillDates & { semesterId: string; kind: BillKind; parts?: readonly BillPart[] })[],
  semester: { id: string; term: Term },
  now: Date,
): KrsBlock {
  const semesterId = semester.id;
  if (bills.some((bill) => bill.semesterId !== semesterId && billStatus(bill, now) === "overdue")) {
    return "bill_overdue";
  }
  // A semester antara has no registration fee.
  if (semester.term === "antara") return null;
  const isRegistered = bills.some(
    (bill) =>
      bill.semesterId === semesterId &&
      bill.kind === "registration" &&
      // The first part is enough.
      (bill.paidAt !== null || bill.parts?.some(({ number, paidAt }) => number === 1 && paidAt !== null)),
  );
  return isRegistered ? null : "registration_unpaid";
}

/** Whether a dummy number can still be paid. A new number replaces the old one. */
export const isUsable = (account: { expiresAt: string; replacedAt: string | null }, now: Date): boolean =>
  account.replacedAt === null && Date.parse(account.expiresAt) > now.getTime();

/** 23:59:59 for the countdown. Never below zero. */
export function timeLeft(expiresAt: string, now: Date): string {
  const seconds = Math.max(0, Math.floor((Date.parse(expiresAt) - now.getTime()) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

/** 0000 1234 5678 9012, which is easier to read. */
export const groupDigits = (number: string): string => number.replace(/(.{4})(?=.)/g, "$1 ");
