import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";

import { SCHOLARSHIP } from "./finance";
import type { Random } from "./random";

type Student = { id: string };
type Bill = { id: string; created_at: string; student_id: string; paid_at: string | null };
type BillItem = { bill_id: string; amount: number };
type Status = "submitted" | "approved" | "rejected" | "ended";

type AidInput = {
  random: Random;
  now: Date;
  /** The first day of the active semester, and of the one before it. */
  startsOn: string;
  previousStartsOn: string;
  demoStudent: Student;
  finalStudent: Student;
  /** Active students without another part in the demo. */
  others: readonly Student[];
  gpaOf: (studentId: string) => number | null;
  bills: readonly Bill[];
  billItems: readonly BillItem[];
  /** Bills with parts stay as they are. */
  splitBillIds: ReadonlySet<string>;
};

const DAY = 24 * 60 * 60_000;
const iso = (time: number) => new Date(time).toISOString();
const REASONS = [
  "Saya aktif sebagai pengurus himpunan dan membantu biaya kuliah adik saya.",
  "Orang tua saya baru pensiun, jadi saya mencari bantuan biaya kuliah.",
  "Saya ingin fokus kuliah tanpa bekerja paruh waktu setiap malam.",
  "Penghasilan keluarga saya menurun sejak awal tahun ini.",
];

/** Scholarships with applications in every state, and relief for single bills. */
export function buildAid(input: AidInput) {
  const { random, gpaOf, demoStudent, finalStudent } = input;
  const time = input.now.getTime();
  const today = jakartaDate(input.now);
  const midnight = (date: string) => atJakarta(date, "00:00").getTime();
  const before = midnight(input.previousStartsOn);

  const scholarships: {
    id: string;
    created_at: string;
    title: string;
    description: string;
    percent: number;
    quota: number;
    minimum_gpa: number;
    closes_at: string;
  }[] = [];
  const scholarship_applications: {
    id: string;
    created_at: string;
    scholarship_id: string;
    student_id: string;
    reason: string;
    status: Status;
    note: string | null;
    decided_at: string | null;
  }[] = [];
  const relief_requests: {
    id: string;
    created_at: string;
    bill_id: string;
    student_id: string;
    reason: string;
    status: Exclude<Status, "ended">;
    amount: number | null;
    note: string | null;
    decided_at: string | null;
  }[] = [];
  const bill_items: {
    id: string;
    bill_id: string;
    kind: "discount";
    quantity: number;
    description: string;
    amount: number;
    source: "relief";
  }[] = [];

  const program = (
    title: string,
    description: string,
    [percent, quota, minimum_gpa]: [number, number, number],
    createdAt: number,
    closesOn: string,
  ) => {
    const row = {
      id: random.id(),
      created_at: iso(createdAt),
      title,
      description,
      percent,
      quota,
      minimum_gpa,
      closes_at: iso(midnight(closesOn)),
    };
    scholarships.push(row);
    return row;
  };
  const apply = (
    scholarship: { id: string },
    student: Student,
    status: Status,
    sentAt: number,
    decidedAt: number | null,
    note: string | null = null,
  ) =>
    scholarship_applications.push({
      id: random.id(),
      created_at: iso(sentAt),
      scholarship_id: scholarship.id,
      student_id: student.id,
      reason: REASONS[scholarship_applications.length % REASONS.length]!,
      status,
      note,
      decided_at: decidedAt === null ? null : iso(decidedAt),
    });

  // Scholarships -------------------------------------------------------------------------------------

  // From last semester. The demo student had it, so they can apply for another one, and one bill still shows it.
  const merit = program(
    SCHOLARSHIP.description,
    "Untuk mahasiswa dengan hasil studi yang baik.",
    [SCHOLARSHIP.percent, 10, 2.5],
    before - 60 * DAY,
    addDays(input.previousStartsOn, 90),
  );
  apply(
    merit,
    demoStudent,
    "ended",
    before - 40 * DAY,
    midnight(input.startsOn) - 30 * DAY,
    "Masa beasiswa satu semester sudah selesai.",
  );
  apply(merit, finalStudent, "approved", before + 60 * DAY, before + 70 * DAY);

  const people = random.shuffle([...input.others]);
  const take = (minimum: number): Student => {
    const index = people.findIndex(({ id }) => (gpaOf(id) ?? 0) >= minimum);
    if (index < 0) throw new Error(`No student with an IPK of ${minimum}`);
    return people.splice(index, 1)[0]!;
  };
  // One place, and it is taken.
  const alumni = program(
    "Beasiswa Alumni",
    "Dari para alumni, untuk satu mahasiswa setiap semester.",
    [50, 1, 3],
    time - 25 * DAY,
    addDays(today, 6),
  );
  apply(alumni, take(3), "approved", time - 12 * DAY, time - 3 * DAY);
  // Two people wait for the last place.
  const active = program(
    "Beasiswa Aktivis Kampus",
    "Untuk mahasiswa yang aktif di organisasi atau kegiatan kampus.",
    [15, 3, 2.75],
    time - 25 * DAY,
    addDays(today, 13),
  );
  apply(active, take(2.75), "approved", time - 14 * DAY, time - 5 * DAY);
  apply(active, take(2.75), "approved", time - 13 * DAY, time - 5 * DAY);
  apply(active, take(2.75), "submitted", time - 4 * DAY, null);
  apply(active, take(2.75), "submitted", time - 2 * DAY, null);
  const excellent = program(
    "Beasiswa Unggulan Fakultas",
    "Untuk mahasiswa dengan IPK tertinggi di fakultasnya.",
    [30, 5, 3.65],
    time - 25 * DAY,
    addDays(today, 21),
  );
  apply(
    excellent,
    take(3.65),
    "rejected",
    time - 11 * DAY,
    time - 6 * DAY,
    "Alasannya belum cukup jelas. Silakan ajukan lagi dengan penjelasan yang lebih lengkap.",
  );

  // Relief -------------------------------------------------------------------------------------------

  const free = new Set(people.map(({ id }) => id));
  const open = input.bills.filter(
    (bill) =>
      bill.paid_at === null &&
      free.has(bill.student_id) &&
      !input.splitBillIds.has(bill.id) &&
      Date.parse(bill.created_at) < time,
  );
  // One request for each student.
  const firsts = open.filter((bill, index) => open.findIndex((row) => row.student_id === bill.student_id) === index);
  const [waiting, granted, refused] = firsts;
  if (!waiting || !granted || !refused) throw new Error("Not enough unpaid bills for relief");
  const ask = (
    bill: Bill,
    reason: string,
    status: Exclude<Status, "ended">,
    amount: number | null,
    note: string | null,
  ) => {
    // Some bills are only hours old in the KRS period, so the request fits between the bill and now.
    const issuedAt = Date.parse(bill.created_at);
    const span = Math.min(time - issuedAt, 6 * DAY);
    relief_requests.push({
      id: random.id(),
      created_at: iso(time - span * 0.6),
      bill_id: bill.id,
      student_id: bill.student_id,
      reason,
      status,
      amount,
      note,
      decided_at: status === "submitted" ? null : iso(time - span * 0.3),
    });
  };
  ask(
    waiting,
    "Usaha orang tua saya terkena banjir, jadi semester ini pemasukan kami berkurang.",
    "submitted",
    null,
    null,
  );
  const cost = input.billItems
    .filter(({ bill_id }) => bill_id === granted.id)
    .reduce((sum, row) => sum + row.amount, 0);
  const lower = Math.floor(cost / 4 / 1000) * 1000;
  ask(
    granted,
    "Ayah saya sakit sejak bulan lalu dan belum bisa bekerja.",
    "approved",
    lower,
    "Berlaku untuk tagihan ini saja.",
  );
  bill_items.push({
    id: random.id(),
    bill_id: granted.id,
    kind: "discount",
    quantity: 1,
    description: "Keringanan",
    amount: -lower,
    source: "relief",
  });
  ask(
    refused,
    "Saya ingin membeli laptop baru semester ini.",
    "rejected",
    null,
    "Keringanan hanya untuk kesulitan biaya. Anda tetap bisa membayar dengan cicilan.",
  );

  return { scholarships, scholarship_applications, relief_requests, bill_items };
}
