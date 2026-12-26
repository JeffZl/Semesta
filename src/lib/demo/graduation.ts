import { addDays, atJakarta, jakartaDate, type IsoDate } from "@/lib/academic/dates";
import { cumulativeGpa, passedSks, type Attempt } from "@/lib/academic/grades";
import {
  ACTIVITY_POINTS,
  predicateOf,
  type ActivityKind,
  type Occupation,
  type Predicate,
  type TogaSize,
  type WaitingTime,
} from "@/lib/academic/graduation";

import { semesterCalendar } from "./calendar";
import { certificateCode } from "./events";
import { SEED_FILES } from "./learning";
import type { Random } from "./random";

type Student = { id: string; profile_id: string };
type Semester = { id: string; starts_on: IsoDate };
type Input = {
  random: Random;
  now: Date;
  activeSemester: Semester;
  previousSemester: Semester;
  /** Of the students who finished last semester. */
  semestersOfStudy: number;
  demoStudent: Student;
  finalStudent: Student;
  /** Another advisee of the demo lecturer. */
  classmate: Student;
  /** Only the grade of the thesis is still missing, and something at the library. */
  almost: Student;
  /** They meet every requirement. The last one is the demo account, who has not registered yet. */
  waiting: readonly Student[];
  graduates: readonly Student[];
  demoLecturer: { profile_id: string };
  courses: readonly { id: string; sks: number }[];
  classes: readonly { id: string; course_id: string; semester_id: string }[];
  enrollments: readonly { id: string; student_id: string; class_id: string }[];
  grades: readonly { enrollment_id: string; points: number | null }[];
  nameOf: (profileId: string) => string;
};

type Claim = readonly [kind: ActivityKind, title: string, daysAgo: number];
const DAY = 24 * 60 * 60 * 1000;

/** Enough for a yudisium even without any event. */
const ENOUGH: readonly Claim[] = [
  ["organization", "Pengurus Himpunan Mahasiswa Informatika", 620],
  ["competition", "Lomba Aplikasi Mahasiswa Tingkat Provinsi", 480],
  ["committee", "Panitia Pekan Orientasi Kampus", 410],
  ["volunteer", "Mengajar Komputer di Panti Asuhan", 330],
  ["committee", "Panitia Seminar Teknologi Daerah", 240],
];
const PLAN = {
  demoStudent: [["committee", "Panitia Pekan Olahraga Kampus", 150]],
  finalStudent: [
    ["organization", "Pengurus UKM Robotika", 400],
    ["committee", "Panitia Bakti Kampus", 210],
  ],
  almost: ENOUGH.slice(0, 4),
} satisfies Record<string, readonly Claim[]>;

const TOGAS: readonly TogaSize[] = ["M", "L", "S"];
const GUESTS = [2, 1, 2] as const;
const ANSWERS: readonly {
  occupation: Occupation;
  waiting: WaitingTime | null;
  relevance: number | null;
  preparation: number;
}[] = [
  { occupation: "working", waiting: "before", relevance: 5, preparation: 4 },
  { occupation: "working", waiting: "within_3", relevance: 4, preparation: 4 },
  { occupation: "business", waiting: "before", relevance: 3, preparation: 3 },
  { occupation: "studying", waiting: null, relevance: null, preparation: 5 },
  { occupation: "searching", waiting: null, relevance: null, preparation: 3 },
];

const iso = (time: number) => new Date(time).toISOString();

/** Activity points, clearance, the yudisium of last semester and of now, the next wisuda, and the tracer study. */
export function buildGraduation(input: Input) {
  const { random, now, activeSemester, previousSemester, waiting, graduates, demoLecturer, nameOf } = input;
  const time = now.getTime();
  const today = jakartaDate(now);
  const midnight = (date: IsoDate) => atJakarta(date, "00:00").getTime();
  const [firstInLine, candidate] = waiting as [Student, Student];

  // Activity points --------------------------------------------------------------------------------

  const activity_claims: {
    id: string;
    created_at: string;
    student_id: string;
    kind: ActivityKind;
    title: string;
    held_on: IsoDate;
    points: number;
    file_path: string;
    status: "pending" | "approved" | "rejected";
    note: string | null;
    decided_at: string | null;
  }[] = [];
  const claim = (
    student: Student,
    [kind, title, daysAgo]: Claim,
    status: "pending" | "approved" | "rejected" = "approved",
    note: string | null = null,
  ) => {
    // Sent a few days after the activity, and decided two days later.
    const sentAt = Math.min(time - DAY, atJakarta(addDays(today, 4 - daysAgo), "14:00").getTime());
    activity_claims.push({
      id: random.id(),
      created_at: iso(sentAt),
      student_id: student.id,
      kind,
      title,
      held_on: addDays(today, -daysAgo),
      points: ACTIVITY_POINTS[kind],
      file_path: SEED_FILES.proof.path,
      status,
      note,
      decided_at: status === "pending" ? null : iso(sentAt + 2 * DAY),
    });
    return sentAt;
  };
  for (const student of [...waiting, ...graduates]) for (const item of ENOUGH) claim(student, item);
  for (const item of PLAN.almost) claim(input.almost, item);
  for (const item of PLAN.demoStudent) claim(input.demoStudent, item);
  for (const item of PLAN.finalStudent) claim(input.finalStudent, item);
  claim(
    input.finalStudent,
    ["training", "Pelatihan Dasar Fotografi", 90],
    "rejected",
    "Sertifikatnya belum memuat nama Anda. Minta versi yang lengkap, lalu kirim lagi.",
  );

  const notifications: {
    id: string;
    created_at: string;
    profile_id: string;
    message_key: string;
    params: Record<string, string | number>;
    href: string;
    read_at: null;
  }[] = [];
  const tell = (profileId: string, key: string, params: Record<string, string | number>, href: string, at: number) =>
    notifications.push({
      id: random.id(),
      created_at: iso(at),
      profile_id: profileId,
      message_key: key,
      params,
      href,
      read_at: null,
    });
  // Three proofs wait for the demo lecturer.
  const pending: readonly (readonly [Student, Claim])[] = [
    [input.finalStudent, ["volunteer", "Relawan Perpustakaan Keliling", 9]],
    [input.demoStudent, ["training", "Pelatihan Keamanan Aplikasi Web", 7]],
    [input.classmate, ["competition", "Lomba Desain Poster Antarkampus", 6]],
  ];
  for (const [student, item] of pending) {
    const sentAt = claim(student, item, "pending");
    tell(
      demoLecturer.profile_id,
      "activity_waiting",
      { student: nameOf(student.profile_id) },
      `/lecturer/guidance/${student.id}/graduation?view=points`,
      sentAt,
    );
  }

  // Yudisium ---------------------------------------------------------------------------------------

  const previousStart = midnight(activeSemester.starts_on);
  const checkedAt = previousStart - 12 * DAY + 10 * 60 * 60 * 1000;
  const graduation_clearances: {
    id: string;
    created_at: string;
    student_id: string;
    kind: "library" | "lab";
    is_cleared: boolean;
    note: string | null;
    decided_at: string;
  }[] = [];
  const clear = (student: Student, kind: "library" | "lab", at: number, note: string | null = null) =>
    graduation_clearances.push({
      id: random.id(),
      created_at: iso(at),
      student_id: student.id,
      kind,
      is_cleared: note === null,
      note,
      decided_at: iso(at),
    });
  for (const student of graduates) for (const kind of ["library", "lab"] as const) clear(student, kind, checkedAt);
  for (const student of waiting) for (const kind of ["library", "lab"] as const) clear(student, kind, time - 3 * DAY);
  clear(input.almost, "lab", time - 4 * DAY);
  clear(input.almost, "library", time - 4 * DAY, "Buku “Pengantar Sistem Cerdas” belum dikembalikan.");
  tell(candidate.profile_id, "clearance_done", { kind: "library" }, "/student/graduation", time - 3 * DAY);
  tell(candidate.profile_id, "clearance_done", { kind: "lab" }, "/student/graduation", time - 3 * DAY);

  // The one of last semester ended a week before this semester. The one of now is always open.
  const graduation_periods = [
    {
      id: random.id(),
      semester_id: previousSemester.id,
      opens_at: iso(previousStart - 21 * DAY),
      closes_at: iso(previousStart - 8 * DAY),
    },
    {
      id: random.id(),
      semester_id: activeSemester.id,
      opens_at: iso(midnight(addDays(today, -7))),
      closes_at: iso(midnight(addDays(today, 15))),
    },
  ];

  const courseOf = new Map(input.courses.map((row) => [row.id, row]));
  const classOf = new Map(input.classes.map((row) => [row.id, row]));
  const pointsOf = new Map(input.grades.map((row) => [row.enrollment_id, row.points]));
  const attemptsOf = (student: Student) =>
    input.enrollments
      .filter(({ student_id }) => student_id === student.id)
      .flatMap(({ id, class_id }): Attempt[] => {
        const { course_id, semester_id } = classOf.get(class_id)!;
        const points = pointsOf.get(id);
        return points === null || points === undefined
          ? []
          : [{ courseId: course_id, sks: courseOf.get(course_id)!.sks, points, semesterStartsOn: semester_id }];
      });

  const graduation_registrations: {
    id: string;
    created_at: string;
    period_id: string;
    student_id: string;
    status: "submitted" | "approved";
    note: null;
    decided_at: string | null;
    passed_sks: number | null;
    gpa: number | null;
    semesters: number | null;
    predicate: Predicate | null;
    code: string | null;
  }[] = graduates.map((student) => {
    const attempts = attemptsOf(student);
    const gpa = cumulativeGpa(attempts)!;
    const semesters = input.semestersOfStudy;
    return {
      id: random.id(),
      created_at: iso(checkedAt + DAY),
      period_id: graduation_periods[0]!.id,
      student_id: student.id,
      status: "approved",
      note: null,
      decided_at: iso(checkedAt + 3 * DAY),
      passed_sks: passedSks(attempts),
      gpa,
      semesters,
      predicate: predicateOf({ gpa, semesters, hasFailed: attempts.some(({ points }) => points < 2) }),
      code: certificateCode(random),
    };
  });
  graduation_registrations.push({
    id: random.id(),
    created_at: iso(time - 2 * DAY),
    period_id: graduation_periods[1]!.id,
    student_id: firstInLine.id,
    status: "submitted",
    note: null,
    decided_at: null,
    passed_sks: null,
    gpa: null,
    semesters: null,
    predicate: null,
    code: null,
  });

  // Wisuda -----------------------------------------------------------------------------------------

  const day = semesterCalendar(activeSemester.starts_on).find(({ kind }) => kind === "graduation")!.startsOn;
  const ceremonies = [
    {
      id: random.id(),
      created_at: iso(previousStart - 5 * DAY),
      starts_at: atJakarta(day, "09:00").toISOString(),
      ends_at: atJakarta(day, "12:00").toISOString(),
      location: "Auditorium Utama, Gedung A",
      quota: 40,
      registration_closes_at: iso(midnight(addDays(day, -10))),
    },
  ];
  const ceremony_registrations = TOGAS.map((toga_size, index) => ({
    id: random.id(),
    created_at: iso(Math.min(time, previousStart) - (4 - index) * DAY),
    ceremony_id: ceremonies[0]!.id,
    student_id: graduates[index]!.id,
    toga_size,
    guests: GUESTS[index]!,
    seat_number: index + 1,
    checked_in_at: null,
  }));

  // Tracer study -----------------------------------------------------------------------------------

  const tracer_receipts = graduates
    .slice(0, ANSWERS.length)
    .map((student) => ({ id: random.id(), student_id: student.id }));
  // In an order of its own, so nothing connects an answer to a person.
  const tracer_responses = random.shuffle(ANSWERS).map((answer) => ({ id: random.id(), ...answer }));

  return {
    activity_claims,
    graduation_clearances,
    graduation_periods,
    graduation_registrations,
    ceremonies,
    ceremony_registrations,
    tracer_receipts,
    tracer_responses,
    notifications,
  };
}
