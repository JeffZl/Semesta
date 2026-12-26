import { addDays, atJakarta, isWeekend, jakartaDate, type IsoDate } from "@/lib/academic/dates";
import { DEFAULT_WEIGHTS, finalScore, gradeFor } from "@/lib/academic/grades";

import type { Localized } from "./curriculum";
import type { DemoAccounts } from "./learning";
import type { Period } from "./periods";
import type { Random } from "./random";

type Student = { id: string; profile_id: string };
type Grade = {
  id: string;
  enrollment_id: string;
  assignment_score: number;
  uts_score: number;
  uas_score: number;
  final_score: number;
  letter: string;
};
type ServicesInput = {
  random: Random;
  now: Date;
  period: Period;
  accounts: DemoAccounts;
  demoLecturerId: string;
  demoStudent: Student;
  /** Active this semester, and still waiting for a letter. */
  letterStudent: Student;
  /** Asks for a letter to the place of their internship. */
  intern: Student;
  internPlace: { place: string; location: string };
  /** Has a letter to collect data for the thesis. */
  researcher: Student;
  /** An advisee of the demo lecturer without a KRS, who asks for cuti. */
  leaver: Student;
  /** Their dosen wali has agreed to the cuti, and the admin has not decided yet. */
  waitingLeaver: Student;
  /** On Cuti now. */
  onLeave: Student;
  /** Other advisees of the demo lecturer. */
  advisees: readonly Student[];
  activeSemesterId: string;
  /** The semester of the cuti that was approved, and when it was asked for. */
  leave: { semesterId: string; decidedAt: Date };
  previousSemester: { id: string; starts_on: string };
  /** The one with grades from a few days ago. */
  recentClass: { id: string; course: Localized; section: string; grades_published_at: string };
  /** Classes of last semester, of other lecturers. */
  otherClasses: readonly { id: string; grades_published_at: string }[];
  enrollments: readonly { id: string; student_id: string; class_id: string }[];
  grades: readonly Grade[];
  /** Grades that already have a story in the change history. */
  usedGradeIds: ReadonlySet<string>;
  sessions: readonly { class_id: string; status: string; starts_at: string; ends_at: string }[];
  lecturerClassIds: ReadonlySet<string>;
  /** Sidang of the demo lecturer. */
  defenses: readonly { starts_at: string; ends_at: string }[];
  nameOf: (profileId: string) => string;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const SLOT = 30 * MINUTE;
const OFFICE = "Ruang Dosen 204";
const MEETING = "https://meet.example.com/konsultasi-wali";
/** Without 0, 1, I, and O, like the codes that the database makes. */
const CODE_LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
/** What everyone who follows the student may read in Status Kuliah. */
export const LEAVE_REASON = "Magang penuh waktu di luar kota";

const partsOf = (grade: Grade) => ({
  assignment: grade.assignment_score,
  uts: grade.uts_score,
  uas: grade.uas_score,
  final: grade.final_score,
  letter: grade.letter,
});
type Parts = ReturnType<typeof partsOf>;
/** The same grade with another UAS score. */
function withUas({ assignment, uts }: Parts, uas: number): Parts {
  const final = finalScore({ assignment, uts, uas }, DEFAULT_WEIGHTS)!;
  return { assignment, uts, uas, final, letter: gradeFor(final).letter };
}

/** Letters, cuti, grade appeals, and consultations: something at every step, for each of the demo accounts. */
export function buildServices(input: ServicesInput) {
  const { random, period, accounts, demoStudent, recentClass, enrollments } = input;
  const now = input.now.getTime();
  const iso = (time: number) => new Date(time).toISOString();
  const ago = (days: number) => iso(now - days * DAY);

  // Letters and cuti -------------------------------------------------------------------------------

  type Request = {
    id: string;
    created_at: string;
    student_id: string;
    semester_id: string;
    kind: "active_letter" | "internship_letter" | "research_letter" | "study_leave";
    reason: string;
    recipient: string | null;
    recipient_city: string | null;
    status: "advisor" | "admin" | "approved" | "rejected";
    advisor_note: string | null;
    advisor_decided_at: string | null;
    note: string | null;
    decided_at: string | null;
    code: string | null;
  };
  const request = (
    student: Student,
    row: Pick<Request, "created_at" | "kind" | "reason" | "status"> & Partial<Request>,
  ): Request => ({
    id: random.id(),
    student_id: student.id,
    semester_id: input.activeSemesterId,
    recipient: null,
    recipient_city: null,
    advisor_note: null,
    advisor_decided_at: null,
    note: null,
    decided_at: null,
    code: null,
    ...row,
  });
  const letterCode = () => Array.from({ length: 12 }, () => random.pick([...CODE_LETTERS])).join("");
  // Before the KRS nobody is active yet, so that letter is from last semester.
  const letterSentAt =
    period === "krs" ? atJakarta(addDays(input.previousSemester.starts_on, 30), "09:00").getTime() : now - 9 * DAY;
  const isShort = period === "antara";
  const leaveDecidedAt = input.leave.decidedAt.getTime();
  // Nobody has to take a semester antara, so nobody asks for cuti in it.
  const waitingLeaves = isShort
    ? []
    : [
        request(input.leaver, {
          created_at: ago(1.5),
          kind: "study_leave",
          reason: "Saya perlu membantu usaha keluarga selama satu semester. Saya berencana kembali semester depan.",
          status: "advisor",
        }),
        request(input.waitingLeaver, {
          created_at: ago(4),
          kind: "study_leave",
          reason: "Saya sedang memulihkan diri setelah operasi, dan dokter menyarankan istirahat beberapa bulan.",
          status: "admin",
          advisor_note: "Sudah berbicara dengan mahasiswa. Rencana kembali semester depan jelas.",
          advisor_decided_at: ago(2),
        }),
      ];
  const service_requests = [
    request(demoStudent, {
      created_at: iso(letterSentAt),
      semester_id: period === "krs" ? input.previousSemester.id : input.activeSemesterId,
      kind: "active_letter",
      reason: "Pengajuan Beasiswa Prestasi Akademik",
      status: "approved",
      decided_at: iso(letterSentAt + 20 * HOUR),
      code: letterCode(),
    }),
    request(input.letterStudent, {
      created_at: ago(1),
      kind: "active_letter",
      reason: "Perpanjangan kartu BPJS Kesehatan",
      status: "admin",
    }),
    ...waitingLeaves,
    request(input.onLeave, {
      created_at: iso(leaveDecidedAt - 2 * DAY),
      semester_id: input.leave.semesterId,
      kind: "study_leave",
      reason: "Saya diterima magang penuh waktu di Surabaya selama enam bulan, jadi tidak bisa mengikuti kelas.",
      status: "approved",
      advisor_note: "Saya mendukung, magangnya sesuai dengan bidang studi.",
      advisor_decided_at: iso(leaveDecidedAt - DAY),
      note: LEAVE_REASON,
      decided_at: iso(leaveDecidedAt),
    }),
    request(input.intern, {
      created_at: ago(0.5),
      kind: "internship_letter",
      reason: "Magang selama dua bulan di bagian pengolahan data",
      recipient: input.internPlace.place,
      recipient_city: input.internPlace.location,
      status: "admin",
    }),
    request(input.researcher, {
      created_at: ago(3),
      kind: "research_letter",
      reason: "Wawancara dan data kunjungan untuk skripsi tentang antrean pasien",
      recipient: "Klinik Contoh Sehat",
      recipient_city: "Bandung",
      status: "approved",
      decided_at: ago(2),
      code: letterCode(),
    }),
  ];

  // Grade appeals ----------------------------------------------------------------------------------

  const gradeOf = new Map(input.grades.map((row) => [row.enrollment_id, row]));
  const candidates = (classId: string) =>
    enrollments.flatMap((row) => {
      const grade = gradeOf.get(row.id);
      const isFree = row.class_id === classId && row.student_id !== demoStudent.id;
      return isFree && grade && !input.usedGradeIds.has(grade.id) ? [{ enrollment: row, grade }] : [];
    });
  // A higher UAS should also give another letter, or the correction would be hard to see.
  const raised = (grade: Grade) => withUas(partsOf(grade), grade.uas_score + 8);
  const recent = candidates(recentClass.id).filter(({ grade }) => grade.final_score >= 60);
  const waitingForAdmin =
    recent.find(({ grade }) => grade.uas_score <= 92 && raised(grade).letter !== grade.letter) ?? recent[0]!;
  const [waitingForLecturer, kept] = recent.filter((item) => item !== waitingForAdmin) as [
    (typeof recent)[number],
    (typeof recent)[number],
  ];
  const lowered = (grade: Grade) => withUas(partsOf(grade), grade.uas_score - 9);
  const corrected = input.otherClasses
    .flatMap(({ id, grades_published_at }) => candidates(id).map((item) => ({ ...item, grades_published_at })))
    .find(({ grade }) => grade.final_score >= 70 && lowered(grade).letter !== grade.letter)!;

  const published = Date.parse(recentClass.grades_published_at);
  const correctedFrom = Date.parse(corrected.grades_published_at);
  const correctionNote = "Dua jawaban esai UAS belum masuk ke jumlah skor. Skornya sudah saya hitung ulang.";
  /** Between the publishing and now, so it is never in the future. */
  const since = (part: number) => iso(published + (now - published) * part);
  const grade_appeals = [
    {
      id: random.id(),
      created_at: since(0.8),
      enrollment_id: waitingForLecturer.enrollment.id,
      reason: "Jawaban saya untuk soal UAS nomor 4 sepertinya belum dinilai. Mohon diperiksa lagi.",
      status: "lecturer",
      before: partsOf(waitingForLecturer.grade),
      after: null,
      lecturer_note: null,
      lecturer_decided_at: null,
      admin_note: null,
      decided_at: null,
    },
    {
      id: random.id(),
      created_at: since(0.2),
      enrollment_id: waitingForAdmin.enrollment.id,
      reason: "Jumlah skor UAS di lembar jawaban berbeda dengan yang tercatat di sini.",
      status: "admin",
      before: partsOf(waitingForAdmin.grade),
      after: raised(waitingForAdmin.grade),
      lecturer_note: "Benar, ada satu soal yang terlewat saat menjumlahkan. Skor UAS naik 8.",
      lecturer_decided_at: since(0.6),
      admin_note: null,
      decided_at: null,
    },
    {
      id: random.id(),
      created_at: since(0.1),
      enrollment_id: kept.enrollment.id,
      reason: "Saya berharap nilai UTS saya bisa ditinjau kembali.",
      status: "kept",
      before: partsOf(kept.grade),
      after: null,
      lecturer_note:
        "Sudah saya periksa ulang dan skornya sesuai dengan rubrik. Silakan lihat lembar jawaban di kantor.",
      lecturer_decided_at: since(0.5),
      admin_note: null,
      decided_at: since(0.5),
    },
    {
      id: random.id(),
      created_at: iso(correctedFrom + 2 * DAY),
      enrollment_id: corrected.enrollment.id,
      reason: "Skor UAS saya lebih rendah dari yang diumumkan di kelas.",
      status: "corrected",
      before: lowered(corrected.grade),
      after: partsOf(corrected.grade),
      lecturer_note: correctionNote,
      lecturer_decided_at: iso(correctedFrom + 3 * DAY),
      admin_note: null,
      decided_at: iso(correctedFrom + 4 * DAY),
    },
  ];
  const scoresOf = ({ assignment, uts, uas }: Parts) => ({ assignment, uts, uas });
  const audit_logs = [
    {
      id: random.id(),
      created_at: iso(correctedFrom + 4 * DAY),
      actor_id: accounts.admin,
      action: "grade_changed",
      entity: "grade",
      entity_id: corrected.grade.id,
      before: scoresOf(lowered(corrected.grade)),
      after: scoresOf(partsOf(corrected.grade)),
      reason: correctionNote,
    },
  ];

  // Consultations ----------------------------------------------------------------------------------

  type Slot = {
    id: string;
    created_at: string;
    lecturer_id: string;
    starts_at: string;
    ends_at: string;
    mode: "onsite" | "online";
    room: string | null;
    meeting_url: string | null;
    student_id: string | null;
    topic: string | null;
    booked_at: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    note: string | null;
  };
  const consultation_slots: Slot[] = [];
  const classIdsOf = (student: Student) =>
    new Set(enrollments.filter(({ student_id }) => student_id === student.id).map(({ class_id }) => class_id));
  const studentClasses = new Map([demoStudent, ...input.advisees].map((student) => [student, classIdsOf(student)]));
  const isFree = (from: number, to: number, students: readonly Student[]) => {
    const overlaps = (row: { starts_at: string; ends_at: string }) =>
      Date.parse(row.starts_at) < to && Date.parse(row.ends_at) > from;
    return (
      !input.sessions.some(
        (row) =>
          row.status === "scheduled" &&
          overlaps(row) &&
          (input.lecturerClassIds.has(row.class_id) ||
            students.some((student) => studentClasses.get(student)!.has(row.class_id))),
      ) &&
      !input.defenses.some(overlaps) &&
      !consultation_slots.some(overlaps)
    );
  };
  /** Slots in a row in office hours, on this day or the next ones that have room. Backwards for the past. */
  const place = (
    firstDay: IsoDate,
    step: 1 | -1,
    count: number,
    students: readonly Student[],
    row: (index: number, startsAt: number) => Partial<Slot>,
  ) => {
    for (let date = firstDay; ; date = addDays(date, step)) {
      if (isWeekend(date)) continue;
      const opens = atJakarta(date, "08:00").getTime();
      const closes = atJakarta(date, "17:00").getTime();
      for (let start = opens; start + count * SLOT <= closes; start += SLOT) {
        // Far enough from now, so nothing starts while the data is written.
        if (step === 1 && start < now + 30 * MINUTE) continue;
        if (!isFree(start, start + count * SLOT, students)) continue;
        for (let index = 0; index < count; index += 1) {
          const startsAt = start + index * SLOT;
          consultation_slots.push({
            id: random.id(),
            created_at: iso(Math.min(now, startsAt) - 6 * DAY),
            lecturer_id: input.demoLecturerId,
            starts_at: iso(startsAt),
            ends_at: iso(startsAt + SLOT),
            mode: "onsite",
            room: OFFICE,
            meeting_url: null,
            student_id: null,
            topic: null,
            booked_at: null,
            cancelled_at: null,
            cancel_reason: null,
            note: null,
            ...row(index, startsAt),
          });
        }
        return date;
      }
    }
  };
  const online = { mode: "online" as const, room: null, meeting_url: MEETING };
  const booking = (student: Student, topic: string, daysBefore: number) => (_: number, startsAt: number) => ({
    student_id: student.id,
    topic,
    booked_at: iso(Math.min(now, startsAt) - daysBefore * DAY),
  });
  const today = jakartaDate(input.now);
  const [first, second, third] = input.advisees as [Student, Student, Student];

  const bookedDay = place(today, 1, 1, [first], booking(first, "Pilihan mata kuliah untuk semester depan", 1));
  // Free for the demo student too, so there is always something to book.
  const freeDay = place(addDays(bookedDay, 1), 1, 3, [demoStudent], () => ({}));
  const onlineDay = place(addDays(freeDay, 1), 1, 1, [second], (index, startsAt) => ({
    ...online,
    ...booking(second, "IPS saya semester lalu turun. Bagaimana mengatur beban kuliah?", 2)(index, startsAt),
  }));
  place(onlineDay, 1, 2, [demoStudent], () => online);
  place(addDays(today, -12), -1, 1, [demoStudent], (index, startsAt) => ({
    ...booking(demoStudent, "Mengulang mata kuliah yang belum lulus", 3)(index, startsAt),
    note: isShort
      ? "Ulangi dua mata kuliah di semester antara, paling banyak 9 SKS. Kita lihat hasilnya setelah UTS."
      : "Ambil kelas ulangan semester ini dan jaga beban paling banyak 24 SKS. Kita lihat hasilnya setelah UTS.",
  }));
  place(addDays(today, -5), -1, 1, [third], (index, startsAt) => ({
    ...booking(third, "Rencana mengikuti program pertukaran pelajar", 3)(index, startsAt),
    cancelled_at: iso(startsAt - DAY),
    cancel_reason: "Ada rapat fakultas mendadak. Silakan pilih waktu lain.",
  }));

  // Notifications ----------------------------------------------------------------------------------

  const tell = (
    profileId: string,
    key: string,
    params: Record<string, string | number | Localized>,
    href: string,
    at: string,
  ) => ({
    id: random.id(),
    created_at: at,
    profile_id: profileId,
    message_key: key,
    params,
    href,
    read_at: null,
  });
  const booked = consultation_slots[0]!;
  const notifications = [
    ...waitingLeaves
      .slice(0, 1)
      .map((row) =>
        tell(
          accounts.lecturer,
          "leave_of_absence_requested",
          { student: input.nameOf(input.leaver.profile_id) },
          "/lecturer/services",
          row.created_at,
        ),
      ),
    tell(
      accounts.lecturer,
      "consultation_booked",
      { student: input.nameOf(first.profile_id), to: booked.starts_at },
      "/lecturer/consultations",
      booked.booked_at!,
    ),
  ];
  return { service_requests, grade_appeals, consultation_slots, audit_logs, notifications };
}
