import type { Json } from "@/lib/supabase/database.types";

import type { buildAttendance } from "./attendance";
import type { Random } from "./random";

type Attendance = ReturnType<typeof buildAttendance>["attendance"][number];
type Input = {
  random: Random;
  now: Date;
  accounts: { lecturer: string; admin: string };
  demoLecturerId: string;
  demoStudentId: string;
  lecturers: readonly { id: string; profile_id: string }[];
  /** Regular classes of the last semester. Their grades are published. */
  pastClasses: readonly { id: string; lecturer_id: string; grades_published_at: string | null }[];
  /** Classes of this semester. */
  currentClasses: readonly { id: string; lecturer_id: string }[];
  sessions: readonly { id: string; class_id: string; ends_at: string }[];
  enrollments: readonly { id: string; student_id: string; class_id: string }[];
  grades: readonly {
    id: string;
    enrollment_id: string;
    assignment_score: number | null;
    uts_score: number | null;
    uas_score: number | null;
  }[];
  attendance: readonly Attendance[];
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const CORRECTIONS = 4;
const FORGOT = "Lupa membuka aplikasi, tetapi hadir menurut catatan di kelas.";
const ASKED_ADMIN = "Koreksi diminta lewat bagian akademik, bukti kehadiran sudah diperiksa.";
const REOPENED = "Nilai UAS satu mahasiswa salah dimasukkan.";
const RAISED_BY = 12;

/** What the change history shows: a few corrected check-ins, and one class whose grades were opened again. */
export function buildChanges(input: Input) {
  const { random, accounts, grades } = input;
  const now = input.now.getTime();
  const audit_logs: {
    id: string;
    created_at: string;
    actor_id: string;
    action: string;
    entity: string;
    entity_id: string;
    before: Json;
    after: Json;
    reason: string | null;
  }[] = [];
  const add = (
    moment: number,
    actor: string,
    [action, entity, entityId]: readonly [string, string, string],
    values: { before?: Json; after?: Json; reason?: string } = {},
  ) =>
    audit_logs.push({
      id: random.id(),
      created_at: new Date(moment).toISOString(),
      actor_id: actor,
      action,
      entity,
      entity_id: entityId,
      before: values.before ?? null,
      after: values.after ?? null,
      reason: values.reason ?? null,
    });

  // Someone was marked absent by the closing, and corrected soon after.
  const own = new Set(
    input.currentClasses.filter((row) => row.lecturer_id === input.demoLecturerId).map(({ id }) => id),
  );
  const endOf = new Map(
    input.sessions.filter((row) => own.has(row.class_id)).map((row) => [row.id, Date.parse(row.ends_at)]),
  );
  const candidates = input.attendance.filter(
    (row) =>
      row.status === "present" &&
      row.student_id !== input.demoStudentId &&
      // Long enough ago for the correction to lie in the past.
      (endOf.get(row.session_id) ?? Infinity) + DAY < now,
  );
  const corrected = random.shuffle(candidates).slice(0, CORRECTIONS);
  corrected.forEach((row, index) => {
    const byAdmin = index === CORRECTIONS - 1;
    add(
      endOf.get(row.session_id)! + (byAdmin ? 24 : 1 + random.next() * 6) * HOUR,
      byAdmin ? accounts.admin : accounts.lecturer,
      ["attendance_corrected", "attendance", row.id],
      {
        before: { status: "absent", method: "closing" },
        after: { status: "present", session_id: row.session_id, student_id: row.student_id },
        reason: byAdmin ? ASKED_ADMIN : FORGOT,
      },
    );
  });
  const ids = new Set(corrected.map(({ id }) => id));
  const attendance = input.attendance.map((row): Attendance =>
    ids.has(row.id) ? { ...row, method: "manual", checked_in_at: null } : row,
  );

  const profileOf = new Map(input.lecturers.map((row) => [row.id, row.profile_id]));
  const reopened =
    input.pastClasses.find(({ lecturer_id }) => lecturer_id === input.demoLecturerId) ?? input.pastClasses[0]!;
  for (const item of input.pastClasses) {
    const published = Date.parse(item.grades_published_at!);
    const lecturer = profileOf.get(item.lecturer_id)!;
    add(published, lecturer, ["grades_published", "class", item.id]);
    if (item !== reopened) continue;

    add(published - 4 * DAY, lecturer, ["grades_published", "class", item.id]);
    add(published - 2 * DAY, accounts.admin, ["grades_reopened", "class", item.id], {
      before: { grades_published_at: new Date(published - 4 * DAY).toISOString() },
      reason: REOPENED,
    });
    const enrolled = new Set(
      input.enrollments
        .filter((row) => row.class_id === item.id && row.student_id !== input.demoStudentId)
        .map(({ id }) => id),
    );
    const grade = grades.find((row) => enrolled.has(row.enrollment_id) && (row.uas_score ?? 0) >= RAISED_BY)!;
    const values = { assignment: grade.assignment_score, uts: grade.uts_score, uas: grade.uas_score };
    add(published - DAY, lecturer, ["grade_changed", "grade", grade.id], {
      before: { ...values, uas: grade.uas_score! - RAISED_BY },
      after: values,
    });
  }

  return { attendance, audit_logs };
}
