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
};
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

export type KrsBlock = "bill_overdue" | "registration_unpaid" | null;

/** Why this student cannot submit a KRS yet. The database checks the same. */
export function krsBlock(
  bills: readonly (BillDates & { semesterId: string; kind: BillKind })[],
  semesterId: string,
  now: Date,
): KrsBlock {
  if (bills.some((bill) => bill.semesterId !== semesterId && billStatus(bill, now) === "overdue")) {
    return "bill_overdue";
  }
  const isRegistered = bills.some(
    (bill) => bill.semesterId === semesterId && bill.kind === "registration" && bill.paidAt !== null,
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
