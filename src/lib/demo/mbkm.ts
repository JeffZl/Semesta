import type { MbkmKind, MbkmStatus } from "@/lib/academic/mbkm";

import type { Random } from "./random";

type Student = { id: string; profile_id: string };
type Lecturer = { id: string; profile_id: string };
type Semester = { id: string; krs_closes_at: string };
type Course = { courseId: string; score: number | null; letter: string | null; points: number | null };
type Application = { student: Student; semester: Semester; courses: readonly Course[] };
type Input = {
  random: Random;
  now: Date;
  /** One for each story below. In a semester antara all of them were approved for the genap before it. */
  current: readonly Application[];
  areApproved: boolean;
  /** Done and graded in an earlier semester. */
  finished: Application;
  /** Refused in an earlier semester. */
  rejected: Application;
  demoLecturer: Lecturer;
  colleague: Lecturer;
  nameOf: (profileId: string) => string;
};
type Activity = { kind: MbkmKind; place: string; location: string; plan: string };

const HOUR = 60 * 60 * 1000;

const CURRENT: readonly (Activity & { status: MbkmStatus; advisorNote?: string })[] = [
  {
    status: "advisor",
    kind: "exchange",
    place: "Universitas Contoh Nusantara",
    location: "Makassar",
    plan: "Mengikuti enam mata kuliah di program studi Informatika kampus tujuan, dan tinggal di asrama mahasiswa selama satu semester.",
  },
  {
    status: "admin",
    kind: "teaching",
    place: "SD Contoh Bangsa",
    location: "Kabupaten Contoh",
    plan: "Membantu guru mengajar berhitung dan membaca, lalu mengenalkan dasar komputer kepada siswa kelas 4 sampai 6.",
    advisorNote: "Rencananya jelas dan semua mata kuliahnya sesuai.",
  },
  {
    status: "active",
    kind: "internship",
    place: "PT Contoh Energi Hijau",
    location: "Surabaya",
    plan: "Bekerja di tim data. Membuat laporan pemakaian listrik otomatis dan halaman untuk melihat hasilnya.",
    advisorNote: "Kegiatannya dekat dengan mata kuliah yang digantikan.",
  },
];
const FINISHED: Activity = {
  kind: "independent_study",
  place: "Akademi Data Contoh",
  location: "Bandung",
  plan: "Belajar mengolah data dalam kelompok kecil, dengan satu proyek besar untuk sebuah koperasi.",
};
const REJECTED: Activity = {
  kind: "entrepreneurship",
  place: "Kedai Kopi Contoh",
  location: "Bandung",
  plan: "Membuka kedai kopi bersama teman.",
};
const REJECT_NOTE =
  "Rencananya belum menunjukkan apa yang dipelajari untuk mata kuliah yang digantikan. Tambahkan target setiap bulan.";

/** MBKM at every step: with the dosen wali, with the admin, running, finished, and refused. */
export function buildMbkm(input: Input) {
  const { random, now, demoLecturer, colleague, nameOf } = input;
  const iso = (time: number) => new Date(time).toISOString();
  const mbkm: {
    id: string;
    created_at: string;
    student_id: string;
    semester_id: string;
    kind: MbkmKind;
    place: string;
    location: string;
    plan: string;
    status: MbkmStatus;
    supervisor_id: string | null;
    advisor_note: string | null;
    note: string | null;
    decided_at: string | null;
  }[] = [];
  const mbkm_courses: {
    id: string;
    mbkm_id: string;
    course_id: string;
    score: number | null;
    letter: string | null;
    points: number | null;
  }[] = [];
  const notifications: {
    id: string;
    created_at: string;
    profile_id: string;
    message_key: string;
    params: Record<string, string>;
    href: string;
    read_at: null;
  }[] = [];

  const add = (
    { student, semester, courses }: Application,
    { kind, place, location, plan }: Activity,
    status: MbkmStatus,
    more: { supervisor?: Lecturer; advisorNote?: string; note?: string } = {},
  ) => {
    const id = random.id();
    // Sent a few days before the KRS closes, and never in the future.
    const latest = Math.min(now.getTime(), Date.parse(semester.krs_closes_at));
    const sentAt = latest - (80 + Math.floor(random.next() * 40)) * HOUR;
    const decidedAt = status === "advisor" || status === "admin" ? null : sentAt + 50 * HOUR;
    mbkm.push({
      id,
      created_at: iso(sentAt),
      student_id: student.id,
      semester_id: semester.id,
      kind,
      place,
      location,
      plan,
      status,
      supervisor_id: more.supervisor?.id ?? null,
      advisor_note: more.advisorNote ?? null,
      note: more.note ?? null,
      decided_at: decidedAt === null ? null : iso(decidedAt),
    });
    for (const { courseId, score, letter, points } of courses) {
      mbkm_courses.push({ id: random.id(), mbkm_id: id, course_id: courseId, score, letter, points });
    }
    const isSupervised = status === "active" && more.supervisor === demoLecturer;
    if (status !== "advisor" && !isSupervised) return;
    notifications.push({
      id: random.id(),
      created_at: iso(decidedAt ?? sentAt),
      profile_id: demoLecturer.profile_id,
      message_key: isSupervised ? "mbkm_supervisor" : "mbkm_submitted",
      params: { student: nameOf(student.profile_id), place },
      href: "/lecturer/internship?course=mbkm",
      read_at: null,
    });
  };

  input.current.forEach((application, index) => {
    const { status: planned, advisorNote, ...activity } = CURRENT[index]!;
    const status = input.areApproved ? "active" : planned;
    // The demo lecturer has grades to enter.
    const supervisor = status === "active" ? (index === 1 ? colleague : demoLecturer) : undefined;
    add(application, activity, status, { supervisor, advisorNote });
  });
  add(input.finished, FINISHED, "finished", { supervisor: colleague });
  add(input.rejected, REJECTED, "rejected", { note: REJECT_NOTE });
  return { mbkm, mbkm_courses, notifications };
}
