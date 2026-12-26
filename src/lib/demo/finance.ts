import { splitBill, type BillKind } from "@/lib/academic/bills";
import { countAbsences } from "@/lib/academic/attendance";
import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";
import type { StudentStatus } from "@/lib/academic/status";

import type { Localized } from "./curriculum";
import type { DemoAccounts } from "./learning";
import type { Period } from "./periods";
import type { Random } from "./random";
import { LEAVE_REASON } from "./services";

type Student = { id: string; profile_id: string; study_program_id: string; entry_year: number; status: StudentStatus };
type Semester = { id: string; academic_year: string; starts_on: string; krs_closes_at: string };

type FinanceInput = {
  random: Random;
  now: Date;
  period: Period;
  accounts: DemoAccounts;
  /** The oldest first. Everything after the active one is in the future. */
  semesters: readonly Semester[];
  activeSemester: Semester;
  programs: readonly { id: string; registration_fee: number; fee_per_sks: number }[];
  courses: readonly { id: string; name: Localized; sks: number }[];
  classes: readonly { id: string; course_id: string; semester_id: string }[];
  sessions: readonly { id: string; class_id: string; type: "lecture" | "uts" | "uas" }[];
  enrollments: readonly { student_id: string; class_id: string }[];
  attendance: readonly { session_id: string; student_id: string; status: "present" | "late" | "excused" | "absent" }[];
  krs: readonly { student_id: string; status: string; submitted_at: string | null; reviewed_at: string | null }[];
  students: readonly Student[];
  demoStudent: Student;
  /** In their first year. */
  freshman: Student;
  finalStudent: Student;
  /** The younger child of the demo parent. */
  sibling: Student;
  /** Has an overdue bill. */
  debtor: Student;
  /** Finished the thesis last semester, and only wait for the yudisium. The last one is the demo account. */
  waiting: readonly Student[];
  /** Applications for this semester. An active one takes the place of a KRS. */
  mbkms: readonly { student_id: string; status: string; created_at: string; decided_at: string | null; sks: number }[];
  nameOf: (profileId: string) => string;
  addParent: (fullName: string, emailName: string) => string;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DUE_IN_DAYS = 5;
/** How many have paid their SKS already. There are fewer bills in a semester antara, so more of them are open. */
const PAID = 0.8;
const PAID_SHORT = 0.45;
const SKS_DUE_AFTER_DAYS = 28;
const REGISTRATION_OPENS_DAYS_BEFORE = 21;
export const SCHOLARSHIP = { description: "Beasiswa Prestasi Akademik", percent: 20 };
const PARENTS = [
  ["Agus", "father"],
  ["Rini", "mother"],
  ["Budi", "father"],
  ["Sri", "mother"],
  ["Hadi", "guardian"],
  ["Wati", "mother"],
] as const;

const iso = (time: number) => new Date(time).toISOString();

/** Status per semester, bills with their payments, and parents. */
export function buildFinance(input: FinanceInput) {
  const { random, period, accounts, activeSemester, demoStudent, freshman, finalStudent, sibling, debtor, waiting } =
    input;
  const time = input.now.getTime();
  const student_semesters: {
    id: string;
    student_id: string;
    semester_id: string;
    status: StudentStatus;
    reason: string | null;
  }[] = [];
  const bills: {
    id: string;
    created_at: string;
    student_id: string;
    semester_id: string;
    kind: BillKind;
    due_at: string;
    paid_at: string | null;
  }[] = [];
  const bill_items: {
    id: string;
    bill_id: string;
    kind: BillKind | "discount";
    quantity: number;
    description: string | null;
    amount: number;
    source: "scholarship" | null;
  }[] = [];
  const bill_installments: {
    id: string;
    bill_id: string;
    number: number;
    amount: number;
    due_at: string;
    paid_at: string | null;
  }[] = [];
  const virtual_accounts: {
    id: string;
    created_at: string;
    bill_id: string;
    bank_code: "A" | "B";
    number: string;
    expires_at: string;
    replaced_at: string | null;
    installment_id: string | null;
  }[] = [];
  const payments: {
    id: string;
    bill_id: string;
    virtual_account_id: string;
    amount: number;
    paid_by: string;
    paid_at: string;
    receipt_number: string;
    installment_id: string | null;
  }[] = [];
  const parent_links: { id: string; parent_profile_id: string; student_id: string; relationship: string }[] = [];
  const notifications: {
    id: string;
    created_at: string;
    profile_id: string;
    message_key: string;
    params: Record<string, string | number | Localized>;
    href: string;
    read_at: string | null;
  }[] = [];

  const isShort = period === "antara";
  const activeIndex = input.semesters.indexOf(activeSemester);
  const past = input.semesters.slice(0, activeIndex);
  const krsOf = new Map(input.krs.map((row) => [row.student_id, row]));
  const classOf = new Map(input.classes.map((row) => [row.id, row]));
  const courseOf = new Map(input.courses.map((row) => [row.id, row]));
  const programOf = new Map(input.programs.map((row) => [row.id, row]));
  const sksOf = new Map<string, number>();
  for (const { student_id, class_id } of input.enrollments) {
    const { semester_id, course_id } = classOf.get(class_id)!;
    const key = `${student_id} ${semester_id}`;
    sksOf.set(key, (sksOf.get(key) ?? 0) + courseOf.get(course_id)!.sks);
  }
  const mbkmOf = new Map(input.mbkms.map((row) => [row.student_id, row]));
  for (const { student_id, status, sks } of input.mbkms) {
    if (status === "active") sksOf.set(`${student_id} ${activeSemester.id}`, sks);
  }
  const semestersOf = (student: Student) =>
    past.filter(({ academic_year }) => Number(academic_year.slice(0, 4)) >= student.entry_year);

  // Status -----------------------------------------------------------------------------------------

  for (const student of input.students) {
    const add = (semester: Semester, status: StudentStatus, reason: string | null = null) =>
      student_semesters.push({ id: random.id(), student_id: student.id, semester_id: semester.id, status, reason });
    const earlier = semestersOf(student);
    // Cuti and Non-Aktif belong to a semester of study, so in a semester antara to the one before it.
    const isAway = student.status === "on_leave" || student.status === "inactive";
    const awaySemester = isShort ? past.at(-1)! : activeSemester;
    earlier.forEach((semester, index) => {
      if (isAway && semester === awaySemester) return;
      // The graduate finished in the latest one.
      add(semester, student.status === "graduated" && index === earlier.length - 1 ? "graduated" : "active");
    });
    if (krsOf.get(student.id)?.status === "approved" || mbkmOf.get(student.id)?.status === "active") {
      add(activeSemester, "active");
    }
    if (student.status === "on_leave") add(awaySemester, "on_leave", LEAVE_REASON);
    // During KRS nobody is Non-Aktif by itself, so an admin did it.
    if (student.status === "inactive") {
      add(awaySemester, "inactive", period === "krs" ? "Tidak melapor sampai batas registrasi" : null);
    }
  }

  // Bills ------------------------------------------------------------------------------------------

  type Plan = {
    student: Student;
    semester: Semester;
    kind: BillKind;
    issuedAt: number;
    dueAt: number;
    /** Null when it is not paid. */
    paidAt: number | null;
    hasScholarship?: boolean;
    /** In two parts. Only the first one is paid, at that moment. */
    isSplit?: boolean;
  };
  const addBill = ({
    student,
    semester,
    kind,
    issuedAt,
    dueAt,
    paidAt,
    hasScholarship = false,
    isSplit = false,
  }: Plan) => {
    const id = random.id();
    const program = programOf.get(student.study_program_id)!;
    const quantity = kind === "sks" ? (sksOf.get(`${student.id} ${semester.id}`) ?? 0) : 1;
    if (quantity === 0) return null;
    const amount = kind === "sks" ? quantity * program.fee_per_sks : program.registration_fee;
    const discount = hasScholarship ? Math.round((amount * SCHOLARSHIP.percent) / 100) : 0;
    const parts = isSplit
      ? splitBill(amount - discount, 2, iso(dueAt))!.map((part) => ({ ...part, id: random.id() }))
      : [];
    bills.push({
      id,
      created_at: iso(issuedAt),
      student_id: student.id,
      semester_id: semester.id,
      kind,
      // The next unpaid part.
      due_at: parts[1]?.dueAt ?? iso(dueAt),
      paid_at: paidAt === null || isSplit ? null : iso(paidAt),
    });
    bill_items.push({ id: random.id(), bill_id: id, kind, quantity, description: null, amount, source: null });
    for (const { id: partId, number, amount: part, dueAt: partDue } of parts) {
      bill_installments.push({
        id: partId,
        bill_id: id,
        number,
        amount: part,
        due_at: partDue,
        paid_at: number === 1 && paidAt !== null ? iso(paidAt) : null,
      });
    }
    if (discount > 0) {
      bill_items.push({
        id: random.id(),
        bill_id: id,
        kind: "discount",
        quantity: 1,
        description: SCHOLARSHIP.description,
        amount: -discount,
        source: "scholarship",
      });
    }
    if (paidAt !== null) {
      const accountId = random.id();
      const createdAt = paidAt - 10 * MINUTE;
      virtual_accounts.push({
        id: accountId,
        created_at: iso(createdAt),
        bill_id: id,
        bank_code: random.pick(["A", "B"] as const),
        // Every bill has its own number, so two can never be the same.
        number: `0000${String(bills.length).padStart(6, "0")}${String(Math.floor(random.next() * 1e6)).padStart(6, "0")}`,
        expires_at: iso(createdAt + DAY),
        // Someone who pays the next part gets a new number.
        replaced_at: isSplit ? iso(paidAt) : null,
        installment_id: parts[0]?.id ?? null,
      });
      const isChild = student === demoStudent || student === sibling;
      payments.push({
        id: random.id(),
        bill_id: id,
        virtual_account_id: accountId,
        amount: parts[0]?.amount ?? amount - discount,
        installment_id: parts[0]?.id ?? null,
        paid_by: isChild ? accounts.parent : student.profile_id,
        paid_at: iso(paidAt),
        receipt_number: `KW-${jakartaDate(new Date(paidAt)).replaceAll("-", "")}-${random.id().slice(0, 8).toUpperCase()}`,
      });
    }
    return id;
  };

  const midnight = (date: string) => atJakarta(date, "00:00").getTime();
  const sksDue = (semester: Semester) => midnight(addDays(semester.starts_on, SKS_DUE_AFTER_DAYS));
  const registrationOpens = (semester: Semester) =>
    midnight(addDays(semester.starts_on, -REGISTRATION_OPENS_DAYS_BEFORE));
  /** Some moment between two others, in the daytime when there is room for it. */
  const between = (from: number, to: number) => {
    const moment = Math.floor(from + (to - from) * (0.2 + 0.6 * random.next()));
    const daytime = midnight(jakartaDate(new Date(moment))) + 9 * HOUR + (moment % (8 * HOUR));
    return daytime > from && daytime < to ? daytime : moment;
  };

  // Earlier semesters, only for the people whose pages visitors open. All of them are paid.
  for (const student of [demoStudent, freshman, finalStudent, sibling, waiting.at(-1)!]) {
    const earlier = semestersOf(student);
    earlier.forEach((semester, index) => {
      const hasScholarship = student === demoStudent && index === earlier.length - 1;
      const opens = registrationOpens(semester);
      const start = midnight(semester.starts_on);
      addBill({
        student,
        semester,
        kind: "registration",
        issuedAt: opens,
        dueAt: start,
        paidAt: between(opens, start - 7 * DAY),
        hasScholarship,
      });
      addBill({
        student,
        semester,
        kind: "sks",
        issuedAt: start - 2 * DAY,
        dueAt: sksDue(semester),
        paidAt: between(start, sksDue(semester)),
        hasScholarship,
      });
    });
  }
  const previous = past.at(-1)!;
  if (period === "krs" || isShort) {
    addBill({
      student: debtor,
      semester: previous,
      kind: "sks",
      issuedAt: midnight(previous.starts_on) - 2 * DAY,
      dueAt: sksDue(previous),
      paidAt: null,
    });
  }

  let demoBill: { id: string; kind: BillKind; issuedAt: number; dueAt: number } | undefined;
  for (const student of input.students) {
    if (student.status !== "active" || waiting.includes(student)) continue;
    const krs = krsOf.get(student.id);
    const mbkm = mbkmOf.get(student.id);
    const opens = registrationOpens(activeSemester);
    const closes = Date.parse(activeSemester.krs_closes_at);
    // A KRS or an MBKM can only be sent after paying, and the final-year student has paid too.
    const sent = krs?.submitted_at ?? mbkm?.created_at;
    const sentAt = sent ? Date.parse(sent) : null;
    const hasPaid =
      sentAt !== null ||
      student === finalStudent ||
      student === sibling ||
      (![demoStudent, freshman, debtor].includes(student) && random.next() < 0.5);
    const registration = {
      student,
      semester: activeSemester,
      kind: "registration" as const,
      issuedAt: opens,
      dueAt: closes,
      paidAt: hasPaid ? between(opens, sentAt ?? time) : null,
      hasScholarship: student === finalStudent,
      // The parent of the demo has one bill in parts. The first part is enough for a KRS.
      isSplit: period === "krs" && student === sibling,
    };
    // A semester antara has no registration fee.
    const registrationId = isShort ? null : addBill(registration);
    if (student === demoStudent && registrationId && !hasPaid) demoBill = { id: registrationId, ...registration };

    const approvedAt =
      krs?.status === "approved" ? krs.reviewed_at : mbkm?.status === "active" ? mbkm.decided_at : null;
    if (!approvedAt) continue;
    const issuedAt = Date.parse(approvedAt);
    const dueAt =
      period === "krs" || student === debtor
        ? sksDue(activeSemester)
        : midnight(addDays(jakartaDate(input.now), DUE_IN_DAYS + 1));
    const isPaid =
      period !== "krs" &&
      student !== demoStudent &&
      student !== debtor &&
      ([freshman, finalStudent, sibling].includes(student) || random.next() < (isShort ? PAID_SHORT : PAID));
    const sks = {
      student,
      semester: activeSemester,
      kind: "sks" as const,
      issuedAt,
      dueAt,
      paidAt: isPaid ? between(issuedAt, time) : null,
      hasScholarship: student === finalStudent,
      isSplit: student === sibling && isPaid,
    };
    const sksId = addBill(sks);
    if (student === demoStudent && sksId) demoBill = { id: sksId, ...sks };
  }

  // Parents ----------------------------------------------------------------------------------------

  const link = (parentId: string, student: Student, relationship: string) =>
    parent_links.push({ id: random.id(), parent_profile_id: parentId, student_id: student.id, relationship });
  link(accounts.parent, demoStudent, "father");
  link(accounts.parent, sibling, "father");
  const others = random.shuffle(
    input.students.filter(
      (student) => student.status === "active" && ![demoStudent, finalStudent, sibling].includes(student),
    ),
  );
  PARENTS.forEach(([name, relationship], index) => {
    const student = others[index]!;
    const family = input.nameOf(student.profile_id).split(" ").at(-1)!;
    link(input.addParent(`${name} ${family}`, `ortu-${index + 1}`), student, relationship);
  });

  // Notifications ----------------------------------------------------------------------------------

  const tell = (
    profileId: string,
    key: string,
    params: Record<string, string | number | Localized>,
    href: string,
    at: number,
  ) =>
    notifications.push({
      id: random.id(),
      created_at: iso(at),
      profile_id: profileId,
      message_key: key,
      params,
      href,
      read_at: null,
    });
  const demoName = input.nameOf(demoStudent.profile_id);
  if (demoBill) {
    const params = { kind: demoBill.kind, due: iso(demoBill.dueAt) };
    const at = Math.max(demoBill.issuedAt, time - 20 * HOUR);
    tell(demoStudent.profile_id, "bill_due", params, `/student/payments/${demoBill.id}`, at);
    tell(
      accounts.parent,
      "child_bill_due",
      { ...params, student: demoName },
      `/parent/payments/${demoBill.id}?child=${demoStudent.id}`,
      at,
    );
  }
  const sessionOf = new Map(input.sessions.map((row) => [row.id, row]));
  for (const child of [demoStudent, sibling]) {
    const marks = input.attendance.filter(({ student_id }) => student_id === child.id);
    const classIds = [...new Set(marks.map(({ session_id }) => sessionOf.get(session_id)!.class_id))];
    for (const classId of classIds) {
      const absences = countAbsences(
        marks.flatMap(({ session_id, status }) => {
          const session = sessionOf.get(session_id)!;
          return session.class_id === classId ? [{ type: session.type, status }] : [];
        }),
      );
      if (absences < 2) continue;
      const course = courseOf.get(classOf.get(classId)!.course_id)!.name;
      const params = { student: input.nameOf(child.profile_id), course, number: absences };
      tell(accounts.parent, "child_absences", params, `/parent/attendance?child=${child.id}`, time - 2 * DAY);
    }
  }

  return {
    student_semesters,
    bills,
    bill_items,
    bill_installments,
    virtual_accounts,
    payments,
    parent_links,
    notifications,
  };
}
