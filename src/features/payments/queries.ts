import "server-only";

import { cache } from "react";
import { z } from "zod";

import { rows } from "@/features/admin/queries";
import { getActiveSemester } from "@/features/schedule/queries";
import {
  billStatus,
  billTotal,
  nextPart,
  type Bank,
  type BillItem,
  type BillKind,
  type DiscountSource,
} from "@/lib/academic/bills";
import type { Term } from "@/lib/academic/semester";
import { createServerSupabase } from "@/lib/supabase/server";

const COLUMNS = `
  id, student_id, semester_id, kind, due_at, paid_at,
  semesters!inner(term, academic_year, starts_on), bill_items(kind, quantity, description, amount, source),
  bill_installments(number, amount, due_at, paid_at)
` as const;

type Row = {
  id: string;
  student_id: string;
  semester_id: string;
  kind: BillKind;
  due_at: string;
  paid_at: string | null;
  semesters: { term: Term; academic_year: string; starts_on: string };
  bill_items: { kind: string; quantity: number; description: string | null; amount: number; source: string | null }[];
  bill_installments: { number: number; amount: number; due_at: string; paid_at: string | null }[];
};
const ORDER = ["registration", "sks", "discount"];

function toBill(row: Row, now: Date) {
  const items = row.bill_items
    .toSorted((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))
    .map((item): BillItem => ({
      ...item,
      kind: item.kind as BillItem["kind"],
      source: item.source as DiscountSource | null,
    }));
  const parts = row.bill_installments
    .map((part) => ({ number: part.number, amount: part.amount, dueAt: part.due_at, paidAt: part.paid_at }))
    .toSorted((a, b) => a.number - b.number);
  const total = billTotal(items);
  const next = nextPart(parts);
  const dates = { dueAt: row.due_at, paidAt: row.paid_at };
  return {
    ...dates,
    id: row.id,
    studentId: row.student_id,
    semesterId: row.semester_id,
    term: row.semesters.term,
    year: row.semesters.academic_year,
    kind: row.kind,
    items,
    total,
    /** Empty when the bill is paid at once. */
    parts,
    next,
    /** What someone pays now: the next part, or everything. */
    toPay: next?.amount ?? total,
    status: billStatus(dates, now),
  };
}
export type Bill = ReturnType<typeof toBill>;

/** The bills of one student. Row Level Security hides them from everyone but the family and admins. */
export const getBills = cache(async (studentId: string): Promise<Bill[]> => {
  const supabase = await createServerSupabase();
  const now = new Date();
  return rows(await supabase.from("bills").select(COLUMNS).eq("student_id", studentId)).map((row) => toBill(row, now));
});

/** One bill with its newest dummy number and its payments. */
export const getBill = cache(async (billId: string) => {
  if (!z.uuid().safeParse(billId).success) return null;
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("bills")
    .select(
      `${COLUMNS}, virtual_accounts(id, bank_code, number, expires_at, replaced_at),
       payments(amount, paid_at, receipt_number, virtual_account_id, bill_installments(number))`,
    )
    .eq("id", billId)
    .maybeSingle();
  if (error) throw new Error(`Could not read the bill: ${error.code}`);
  if (!data) return null;
  const toAccount = (row: (typeof data.virtual_accounts)[number]) => ({
    id: row.id,
    bank: row.bank_code as Bank,
    number: row.number,
    expiresAt: row.expires_at,
    replacedAt: row.replaced_at,
  });
  const current = data.virtual_accounts.find((row) => row.replaced_at === null);
  const payments = data.payments
    .flatMap((row) => {
      const used = data.virtual_accounts.find(({ id }) => id === row.virtual_account_id);
      return used
        ? [
            {
              /** Null for a bill that was paid at once. */
              part: row.bill_installments?.number ?? null,
              amount: row.amount,
              paidAt: row.paid_at,
              receiptNumber: row.receipt_number,
              account: toAccount(used),
            },
          ]
        : [];
    })
    .toSorted((a, b) => (a.part ?? 0) - (b.part ?? 0));
  return {
    ...toBill(data, new Date()),
    account: current ? toAccount(current) : null,
    // A bill of nothing, after a full scholarship, is paid without a payment.
    payments,
  };
});
export type Payment = BillDetail["payments"][number];
export type BillDetail = NonNullable<Awaited<ReturnType<typeof getBill>>>;

/** For admins: the bills of the active semester, and older ones that are still open. */
export async function getAllBills() {
  const semester = await getActiveSemester();
  const supabase = await createServerSupabase();
  const now = new Date();
  const query = supabase
    .from("bills")
    .select(`${COLUMNS}, students!inner(nim, profiles!inner(full_name))`)
    .order("due_at")
    .order("id");
  const found = rows(
    await (semester ? query.or(`semester_id.eq.${semester.id},paid_at.is.null`) : query.is("paid_at", null)),
  );
  return found.map((row) => ({
    ...toBill(row, now),
    name: row.students.profiles.full_name,
    nim: row.students.nim,
  }));
}
