import { addDays, atJakarta, daysBetween, isWeekend, jakartaDate, weekdayOf, type IsoDate } from "@/lib/academic/dates";
import { gradeFor } from "@/lib/academic/grades";
import { defenseScore, type DefenseResult, type ThesisStatus } from "@/lib/academic/thesis";

import { SEED_FILES } from "./learning";
import type { Period } from "./periods";
import type { Random } from "./random";

type Lecturer = { id: string; profile_id: string };
type Session = { class_id: string; starts_at: string; ends_at: string };
type Input = {
  random: Random;
  now: Date;
  period: Period;
  /** The first day of the active semester and of the one before it. */
  startsOn: IsoDate;
  previousStartsOn: IsoDate;
  /** In their first semester of work. The first one is the demo account. Empty in the KRS period. */
  starters: readonly { id: string; profile_id: string }[];
  /** They already worked on it last semester, one for each story below. */
  others: readonly { id: string; profile_id: string }[];
  demoLecturer: Lecturer;
  lecturers: readonly Lecturer[];
  sessions: readonly Session[];
  classes: readonly { id: string; lecturer_id: string }[];
  /** Every enrollment in a thesis class, the oldest semester first. */
  enrollments: readonly { id: string; student_id: string }[];
  nameOf: (profileId: string) => string;
};

const DAY = 24 * 60 * 60 * 1000;
const DEFENSE_MINUTES = 90;
/** Between the teaching blocks when the panel is free, and after the last one when it is not. */
const DEFENSE_TIMES = ["10:20", "15:50", "13:10", "07:40", "18:30"] as const;
const FRIDAY = 5;

type Defense = {
  /** Days from today. For a finished thesis days from the last one before this semester. */
  day: number;
  result: DefenseResult | null;
  /** Of the supervisors and of the two examiners. Empty means that nobody has scored yet. */
  scores?: { supervisor: number; examiners: readonly [number, number] };
};
type Story = {
  title: string;
  status: ThesisStatus;
  note?: string;
  /** Supervisors by position. 0 is the demo lecturer. */
  supervisors?: readonly number[];
  examiners?: readonly [number, number];
  confirmed?: number;
  /** A meeting that still waits for the first supervisor, this many days ago. */
  pendingDay?: number;
  isSeminarPassed?: boolean;
  approvals?: "all" | "none";
  defense?: Defense;
  hasFinalFile?: boolean;
};

/** One story for every step. Together with the demo account they fill the pages of all roles. */
export const STORIES = [
  {
    title: "Aplikasi Pencatatan Inventaris Laboratorium Berbasis Web",
    status: "returned",
    note: "Ruang lingkupnya terlalu umum. Pilih satu laboratorium dan jelaskan masalah yang ingin diselesaikan.",
  },
  {
    title: "Deteksi Penyakit Daun Padi dari Foto dengan Jaringan Saraf Konvolusional",
    status: "guidance",
    supervisors: [0],
    confirmed: 5,
    pendingDay: 2,
  },
  {
    title: "Analisis Sentimen Ulasan Transportasi Umum dengan Naive Bayes",
    status: "guidance",
    note: "Perjelas cara mengambil data dan ukuran keberhasilannya, lalu ajukan seminar lagi.",
    supervisors: [2],
    confirmed: 8,
  },
  {
    title: "Penjadwalan Praktikum Otomatis dengan Algoritma Genetika",
    status: "guidance",
    supervisors: [3, 1],
    confirmed: 9,
    isSeminarPassed: true,
    approvals: "all",
  },
  {
    title: "Sistem Peringatan Dini Banjir dengan Sensor Berdaya Rendah",
    status: "defense",
    supervisors: [1],
    confirmed: 8,
    isSeminarPassed: true,
    approvals: "all",
  },
  {
    title: "Rekomendasi Buku Perpustakaan dengan Collaborative Filtering",
    status: "defense",
    supervisors: [2, 4],
    examiners: [0, 3],
    confirmed: 10,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: 3, result: null },
  },
  {
    title: "Perbandingan Metode Kompresi Citra untuk Arsip Dokumen",
    status: "defense",
    supervisors: [4],
    examiners: [1, 5],
    confirmed: 8,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -9, result: "failed", scores: { supervisor: 58, examiners: [49, 51] } },
  },
  {
    title: "Chatbot Layanan Akademik Berbahasa Indonesia",
    status: "revision",
    supervisors: [0],
    examiners: [2, 5],
    confirmed: 9,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -6, result: "revisions", scores: { supervisor: 80, examiners: [74, 77] } },
  },
  {
    title: "Pengenalan Tulisan Tangan Aksara Jawa dengan Transfer Learning",
    status: "final",
    supervisors: [3],
    examiners: [1, 4],
    confirmed: 11,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -13, result: "passed", scores: { supervisor: 86, examiners: [83, 85] } },
    hasFinalFile: true,
  },
  {
    title: "Optimasi Rute Pengiriman dengan Algoritma Koloni Semut",
    status: "finished",
    supervisors: [1],
    examiners: [3, 5],
    confirmed: 10,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: 0, result: "passed", scores: { supervisor: 88, examiners: [82, 86] } },
    hasFinalFile: true,
  },
  {
    title: "Sistem Presensi dengan Pengenalan Wajah pada Perangkat Murah",
    status: "finished",
    supervisors: [4],
    examiners: [2, 3],
    confirmed: 9,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: 0, result: "passed", scores: { supervisor: 82, examiners: [78, 80] } },
    hasFinalFile: true,
  },
  {
    title: "Peramalan Kebutuhan Beras Kabupaten dengan Regresi",
    status: "finished",
    supervisors: [0],
    examiners: [1, 4],
    confirmed: 9,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -1, result: "passed", scores: { supervisor: 90, examiners: [88, 86] } },
    hasFinalFile: true,
  },
  {
    title: "Kamus Isyarat Bahasa Indonesia Berbasis Gambar Bergerak",
    status: "finished",
    supervisors: [2],
    examiners: [0, 5],
    confirmed: 10,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -2, result: "passed", scores: { supervisor: 84, examiners: [80, 83] } },
    hasFinalFile: true,
  },
  {
    title: "Pemetaan Jalan Rusak dari Laporan Warga",
    status: "finished",
    supervisors: [3],
    examiners: [1, 2],
    confirmed: 8,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -3, result: "passed", scores: { supervisor: 79, examiners: [75, 78] } },
    hasFinalFile: true,
  },
  {
    title: "Penghemat Daya untuk Sensor Kelembapan Tanah",
    status: "finished",
    supervisors: [1],
    examiners: [4, 5],
    confirmed: 9,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -6, result: "passed", scores: { supervisor: 92, examiners: [89, 90] } },
    hasFinalFile: true,
  },
  {
    title: "Pencarian Arsip Surat dengan Kata yang Mirip",
    status: "finished",
    supervisors: [5],
    examiners: [0, 3],
    confirmed: 8,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -7, result: "passed", scores: { supervisor: 76, examiners: [73, 71] } },
    hasFinalFile: true,
  },
  {
    title: "Permainan Belajar Berhitung untuk Anak Kelas Satu",
    status: "finished",
    supervisors: [4],
    examiners: [2, 3],
    confirmed: 11,
    isSeminarPassed: true,
    approvals: "all",
    defense: { day: -8, result: "passed", scores: { supervisor: 86, examiners: [84, 82] } },
    hasFinalFile: true,
  },
] as const satisfies readonly Story[];

/** The last ones have their grade: one waits for the yudisium, then the demo account that can register for it. */
export const FINISHED_STORIES = 8;
/** The very last ones have graduated. */
export const GRADUATED_STORIES = 6;

const DEMO_TITLE = "Prediksi Kelulusan Tepat Waktu dengan Random Forest";
const starterStories = (period: Period): Story[] => [
  period === "uas"
    ? {
        title: DEMO_TITLE,
        status: "defense",
        supervisors: [0, 2],
        examiners: [1, 4],
        confirmed: 9,
        isSeminarPassed: true,
        approvals: "all",
        defense: { day: 0, result: null },
      }
    : { title: DEMO_TITLE, status: "guidance", supervisors: [0], confirmed: 6, pendingDay: 0 },
  { title: "Visualisasi Data Kualitas Udara Kota untuk Warga", status: "submitted" },
];

const MEETING_NOTES = [
  "Membahas latar belakang dan batasan masalah.",
  "Memeriksa rumusan masalah dan tujuan penelitian.",
  "Membahas tinjauan pustaka. Perlu tiga sumber baru dari lima tahun terakhir.",
  "Menentukan metode dan data yang dipakai.",
  "Memeriksa rancangan percobaan.",
  "Membahas hasil percobaan pertama dan kesalahan yang ditemukan.",
  "Memperbaiki pembahasan hasil dan grafik.",
  "Memeriksa bab kesimpulan dan saran.",
  "Latihan presentasi untuk sidang.",
  "Memeriksa daftar pustaka dan format penulisan.",
  "Pemeriksaan akhir naskah.",
] as const;

/** The latest sidang of a finished thesis, counted from the start of the active semester. */
const FINISHED_BEFORE_START = 17;

const iso = (time: number) => new Date(time).toISOString();

/** A thesis for every step, always relative to today. */
export function buildTheses(input: Input) {
  const { random, now, lecturers, demoLecturer, nameOf } = input;
  const today = jakartaDate(now);
  const time = now.getTime();

  const theses: {
    id: string;
    created_at: string;
    student_id: string;
    title: string;
    abstract: string;
    preferred_supervisor_id: string;
    status: ThesisStatus;
    seminar_passed_at: string | null;
    final_file_path: string | null;
    note: string | null;
  }[] = [];
  const thesis_enrollments: { id: string; thesis_id: string; enrollment_id: string }[] = [];
  const thesis_supervisors: {
    id: string;
    thesis_id: string;
    lecturer_id: string;
    defense_approved_at: string | null;
  }[] = [];
  const thesis_guidance_logs: {
    id: string;
    created_at: string;
    thesis_id: string;
    supervisor_id: string;
    met_on: IsoDate;
    notes: string;
    file_path: string | null;
    status: "pending" | "confirmed" | "returned";
    feedback: string | null;
  }[] = [];
  const thesis_defenses: {
    id: string;
    thesis_id: string;
    attempt: number;
    starts_at: string;
    ends_at: string;
    room: string | null;
    meeting_url: string | null;
    result: DefenseResult | null;
    revision_notes: string | null;
  }[] = [];
  const thesis_scores: {
    id: string;
    defense_id: string;
    lecturer_id: string;
    role: "supervisor" | "examiner";
    score: number | null;
  }[] = [];
  const grades: {
    id: string;
    enrollment_id: string;
    assignment_score: null;
    uts_score: null;
    uas_score: null;
    final_score: number;
    letter: string;
    points: number;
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

  const lecturerOf = new Map(input.classes.map((row) => [row.id, row.lecturer_id]));
  const isBusy = (people: readonly string[], start: number, end: number) =>
    input.sessions.some(
      (session) =>
        people.includes(lecturerOf.get(session.class_id) ?? "") &&
        Date.parse(session.starts_at) < end &&
        Date.parse(session.ends_at) > start,
    ) ||
    thesis_defenses.some(
      (defense) =>
        Date.parse(defense.starts_at) < end &&
        Date.parse(defense.ends_at) > start &&
        thesis_scores.some((row) => row.defense_id === defense.id && people.includes(row.lecturer_id)),
    );
  /** When everyone on the panel is free. Only a sidang planned for today falls on a weekend. */
  const freeTime = (day: number, people: readonly string[]) => {
    let date = addDays(today, day);
    while (day !== 0 && isWeekend(date)) date = addDays(date, day > 0 ? 1 : -1);
    const times = DEFENSE_TIMES.filter((_, index) => index !== 0 || weekdayOf(date) !== FRIDAY);
    const starts = times.map((clock) => atJakarta(date, clock).getTime());
    const free = starts.find((start) => !isBusy(people, start, start + DEFENSE_MINUTES * 60_000));
    if (free === undefined) throw new Error("No free time for a sidang");
    return free;
  };

  const add = (student: Input["starters"][number], story: Story, firstDay: IsoDate) => {
    const enrolled = input.enrollments.filter(({ student_id }) => student_id === student.id);
    if (enrolled.length === 0) throw new Error("A thesis needs a semester");
    const id = random.id();
    const day =
      story.status === "finished"
        ? daysBetween(today, input.startsOn) - FINISHED_BEFORE_START + (story.defense?.day ?? 0)
        : (story.defense?.day ?? 0);
    /** Everything before the sidang is counted back from it, or from today. */
    const until = time + Math.min(0, day) * DAY;
    const createdAt = atJakarta(addDays(firstDay, 2), "09:00").getTime();
    const supervisors = (story.supervisors ?? []).map((position) => lecturers[position]!.id);
    const name = nameOf(student.profile_id);
    theses.push({
      id,
      created_at: iso(createdAt),
      student_id: student.id,
      title: story.title,
      abstract:
        "Penelitian ini membahas masalah yang disebut pada judul, memakai data contoh, dan mengukur hasilnya dengan percobaan berulang. Hasilnya diharapkan menjadi acuan bagi penelitian berikutnya.",
      preferred_supervisor_id: supervisors[0] ?? lecturers[2]!.id,
      status: story.status,
      seminar_passed_at: story.isSeminarPassed ? iso(Math.max(createdAt + DAY, until - 21 * DAY)) : null,
      final_file_path: story.hasFinalFile ? SEED_FILES.thesis.path : null,
      note: story.note ?? null,
    });
    for (const row of enrolled) thesis_enrollments.push({ id: random.id(), thesis_id: id, enrollment_id: row.id });
    for (const lecturerId of supervisors) {
      thesis_supervisors.push({
        id: random.id(),
        thesis_id: id,
        lecturer_id: lecturerId,
        defense_approved_at: story.approvals === "all" ? iso(Math.max(createdAt + DAY, until - 15 * DAY)) : null,
      });
    }

    // One meeting a week, the latest one a week before the sidang or today.
    const last = addDays(today, Math.min(0, day) - 7);
    const dates = Array.from({ length: story.confirmed ?? 0 }, (_, index) => addDays(last, -7 * index))
      .filter((date) => date > addDays(firstDay, 2))
      .toReversed();
    dates.forEach((date, index) => {
      thesis_guidance_logs.push({
        id: random.id(),
        created_at: iso(atJakarta(date, "16:00").getTime()),
        thesis_id: id,
        supervisor_id: supervisors[index % supervisors.length]!,
        met_on: date,
        notes: MEETING_NOTES[index % MEETING_NOTES.length]!,
        file_path: index % 3 === 2 ? SEED_FILES.draft.path : null,
        status: "confirmed",
        feedback: index % 4 === 1 ? "Sudah ada kemajuan. Lanjutkan ke bab berikutnya." : null,
      });
    });
    if (story.pendingDay !== undefined) {
      const date = addDays(today, -story.pendingDay);
      const sentAt = Math.min(time, atJakarta(date, "09:30").getTime());
      thesis_guidance_logs.push({
        id: random.id(),
        created_at: iso(sentAt),
        thesis_id: id,
        supervisor_id: supervisors[0]!,
        met_on: date,
        notes: "Membahas hasil percobaan dan rencana seminar proposal.",
        file_path: SEED_FILES.draft.path,
        status: "pending",
        feedback: null,
      });
      notifications.push({
        id: random.id(),
        created_at: iso(sentAt),
        profile_id: demoLecturer.profile_id,
        message_key: "guidance_logged",
        params: { student: name },
        href: `/lecturer/thesis/${id}`,
        read_at: null,
      });
    }

    if (story.defense && story.examiners) {
      const { result, scores } = story.defense;
      const examiners = story.examiners.map((position) => lecturers[position]!.id);
      const start = freeTime(day, [...supervisors, ...examiners]);
      const defenseId = random.id();
      thesis_defenses.push({
        id: defenseId,
        thesis_id: id,
        attempt: 1,
        starts_at: iso(start),
        ends_at: iso(start + DEFENSE_MINUTES * 60_000),
        room: `Ruang Sidang ${thesis_defenses.length + 1}`,
        meeting_url: null,
        result,
        revision_notes:
          result === "revisions" ? "Lengkapi pembahasan kesalahan model dan rapikan daftar pustaka." : null,
      });
      const score = (lecturerId: string, role: "supervisor" | "examiner", value: number | undefined) =>
        thesis_scores.push({
          id: random.id(),
          defense_id: defenseId,
          lecturer_id: lecturerId,
          role,
          score: value ?? null,
        });
      for (const lecturerId of supervisors) score(lecturerId, "supervisor", scores?.supervisor);
      examiners.forEach((lecturerId, index) => score(lecturerId, "examiner", scores?.examiners[index]));

      if (story.status === "finished" && scores) {
        const final = defenseScore([scores.supervisor], scores.examiners)!;
        const { letter, points } = gradeFor(final);
        grades.push({
          id: random.id(),
          enrollment_id: enrolled.at(-1)!.id,
          assignment_score: null,
          uts_score: null,
          uas_score: null,
          final_score: final,
          letter,
          points,
        });
      }
      const panel = [...supervisors, ...examiners];
      if (result === null) {
        const people = [student.profile_id, ...(panel.includes(demoLecturer.id) ? [demoLecturer.profile_id] : [])];
        for (const profileId of people) {
          notifications.push({
            id: random.id(),
            created_at: iso(time - 4 * DAY),
            profile_id: profileId,
            message_key: "defense_scheduled",
            params: { student: name, to: iso(start) },
            href: profileId === student.profile_id ? "/student/thesis" : `/lecturer/thesis/${id}`,
            read_at: null,
          });
        }
      }
    }
    if (story.status === "submitted") {
      notifications.push({
        id: random.id(),
        created_at: iso(time - 2 * DAY),
        profile_id: demoLecturer.profile_id,
        message_key: "thesis_submitted",
        params: { student: name, title: story.title },
        href: `/lecturer/thesis/${id}`,
        read_at: null,
      });
    }
  };

  // The demo account's own sidang comes first, so it gets the best time.
  const stories = starterStories(input.period);
  input.starters.forEach((student, index) => add(student, stories[index]!, input.startsOn));
  input.others.forEach((student, index) => add(student, STORIES[index]!, input.previousStartsOn));

  return {
    theses,
    thesis_enrollments,
    thesis_supervisors,
    thesis_guidance_logs,
    thesis_defenses,
    thesis_scores,
    grades,
    notifications,
  };
}
