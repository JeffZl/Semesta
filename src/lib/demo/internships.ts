import { addDays, atJakarta, isWeekend, jakartaDate, type IsoDate } from "@/lib/academic/dates";
import { gradeFor } from "@/lib/academic/grades";
import {
  internshipScore,
  LOGBOOK_MIN_ENTRIES,
  type InternshipKind,
  type InternshipStatus,
} from "@/lib/academic/internship";

import type { Localized } from "./curriculum";
import { SEED_FILES } from "./learning";
import type { Period } from "./periods";
import type { Random } from "./random";

type Lecturer = { id: string; profile_id: string };
type Taken = {
  student: { id: string; profile_id: string };
  enrollmentId: string;
  kind: InternshipKind;
  /** The first day of the semester it was taken in. */
  semesterStartsOn: IsoDate;
};
type Input = {
  random: Random;
  now: Date;
  period: Period;
  /** Taken this semester, one for each story below. Nobody has a place yet in the KRS period. */
  community: readonly Taken[];
  internship: readonly Taken[];
  /** Taken last semester and not finished, one for each story below. */
  late: readonly Taken[];
  /** Everyone else, with a grade. */
  finished: readonly Taken[];
  demoLecturer: Lecturer;
  coordinators: Record<InternshipKind, Lecturer>;
  lecturers: readonly Lecturer[];
  courseNames: Record<InternshipKind, Localized>;
  nameOf: (profileId: string) => string;
};

type Story = {
  status: Exclude<InternshipStatus, "finished">;
  note?: string;
  /** Supervisor by position. 0 is the demo lecturer. */
  supervisor?: number;
  confirmed?: number;
  pending?: number;
  /** One entry that has to be written again. */
  isReturned?: boolean;
};

const DAY = 24 * 60 * 60 * 1000;
/** After the start of the semester. */
const FIRST_DAY = 9;
const LAST_DAY = 95;

/** The demo account comes first. Its supervisor is the demo lecturer. */
const communityStories = (period: Period): Story[] => [
  { status: "active", supervisor: 0, confirmed: period === "uas" ? LOGBOOK_MIN_ENTRIES : 4, pending: 2 },
  { status: "submitted" },
];
const INTERNSHIP_STORIES: readonly Story[] = [
  { status: "submitted" },
  { status: "returned", note: "Rencananya masih umum. Sebutkan aplikasi yang dibuat dan bagian yang Anda kerjakan." },
  { status: "active", supervisor: 0, confirmed: 3, pending: 3 },
  { status: "active", supervisor: 3, confirmed: 4, isReturned: true },
];
const LATE_STORIES: readonly Story[] = [
  { status: "report", supervisor: 0, confirmed: 10 },
  { status: "active", supervisor: 2, confirmed: 9 },
];
export const STORY_COUNT = { internship: INTERNSHIP_STORIES.length, late: LATE_STORIES.length };

const PLACES: Record<InternshipKind, readonly { place: string; location: string; plan: string }[]> = {
  internship: [
    {
      place: "PT Contoh Teknologi Nusantara",
      location: "Bandung",
      plan: "Membuat halaman laporan penjualan untuk aplikasi kasir, dari rancangan sampai pengujian.",
    },
    {
      place: "Koperasi Contoh Makmur",
      location: "Bogor",
      plan: "Membantu bagian teknologi informasi dan membuat aplikasi sederhana.",
    },
    {
      place: "Rumah Sakit Contoh Sehat",
      location: "Depok",
      plan: "Merapikan data antrean dan membuat ringkasan mingguan untuk bagian pendaftaran.",
    },
    {
      place: "CV Contoh Kreatif Digital",
      location: "Yogyakarta",
      plan: "Memperbaiki tampilan situs pelanggan agar mudah dipakai di ponsel.",
    },
  ],
  community: [
    {
      place: "Digitalisasi UMKM Desa Contoh Sukamaju",
      location: "Desa Contoh Sukamaju",
      plan: "Mendata usaha kecil di desa, membuat katalog daring, dan melatih pemiliknya memakai katalog itu.",
    },
    {
      place: "Kelas Komputer Desa Contoh Mekarsari",
      location: "Desa Contoh Mekarsari",
      plan: "Mengajar dasar komputer untuk siswa SMP setiap akhir pekan dan menyiapkan modulnya.",
    },
  ],
};
const MENTORS = ["Yusuf Hidayat", "Lestari Handayani", "Taufik Ramadhan", "Mega Anggraini", "Surya Atmaja"] as const;
const ACTIVITIES: Record<InternshipKind, readonly string[]> = {
  internship: [
    "Perkenalan dengan tim dan memasang alat kerja di laptop.",
    "Membaca kode yang sudah ada dan mencatat bagian yang akan diubah.",
    "Rapat dengan pengguna untuk memahami laporan yang mereka butuhkan.",
    "Membuat rancangan halaman dan membahasnya dengan pembimbing lapangan.",
    "Menulis bagian pertama halaman dan mencobanya dengan data contoh.",
    "Memperbaiki kesalahan hitung yang ditemukan saat uji coba.",
    "Menambahkan saringan tanggal dan tombol unduh.",
    "Mencoba halaman di ponsel dan merapikan tampilannya.",
    "Menulis panduan singkat untuk pengguna.",
    "Presentasi hasil kerja di depan tim.",
  ],
  community: [
    "Bertemu perangkat desa dan menyepakati jadwal kegiatan.",
    "Mendata 12 usaha kecil di dua dusun.",
    "Memotret produk dan menulis keterangannya bersama pemilik usaha.",
    "Menyiapkan katalog daring dan memasukkan data pertama.",
    "Pelatihan pertama untuk delapan pemilik usaha.",
    "Mendampingi pemilik usaha yang belum lancar memakai katalog.",
    "Memperbaiki data yang keliru setelah pelatihan.",
    "Menyusun panduan bergambar untuk perangkat desa.",
    "Evaluasi bersama perangkat desa.",
    "Menyerahkan katalog dan panduannya kepada desa.",
  ],
};

const iso = (time: number) => new Date(time).toISOString();

/** Kerja Praktik and Kuliah Kerja Nyata at every step, always relative to today. */
export function buildInternships(input: Input) {
  const { random, now, period, lecturers, demoLecturer, coordinators, courseNames, nameOf } = input;
  const today = jakartaDate(now);
  const time = now.getTime();
  const upTo = (count: number) => Math.floor(random.next() * count);

  const internships: {
    id: string;
    created_at: string;
    student_id: string;
    enrollment_id: string;
    place: string;
    location: string;
    plan: string;
    mentor_name: string;
    starts_on: IsoDate;
    ends_on: IsoDate;
    status: InternshipStatus;
    supervisor_id: string | null;
    note: string | null;
    report_path: string | null;
    field_score: number | null;
    supervisor_score: number | null;
  }[] = [];
  const internship_logs: {
    id: string;
    created_at: string;
    internship_id: string;
    worked_on: IsoDate;
    activity: string;
    status: "pending" | "confirmed" | "returned";
    feedback: string | null;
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
    params: Record<string, string | number | Localized>;
    href: string;
    read_at: null;
  }[] = [];
  const tell = (
    profileId: string,
    key: string,
    params: Record<string, string | number>,
    { kind, student }: Taken,
    href: string,
    at: number,
  ) =>
    notifications.push({
      id: random.id(),
      created_at: iso(at),
      profile_id: profileId,
      message_key: key,
      params: { ...params, student: nameOf(student.profile_id), course: courseNames[kind] },
      href,
      read_at: null,
    });

  const placeCount: Record<InternshipKind, number> = { internship: 0, community: 0 };
  const add = (taken: Taken, story: Story | null) => {
    const { kind, student, semesterStartsOn } = taken;
    const id = random.id();
    const status = story?.status ?? "finished";
    const isApproved = status !== "submitted" && status !== "returned";
    // Someone without a place yet starts in a week. Everyone else began early in the semester.
    const startsOn = isApproved ? addDays(semesterStartsOn, FIRST_DAY) : addDays(today, 7);
    const endsOn = isApproved ? addDays(semesterStartsOn, LAST_DAY) : addDays(today, 7 + LAST_DAY - FIRST_DAY);
    const createdAt = isApproved ? atJakarta(addDays(startsOn, -7), "09:00").getTime() : time - 2 * DAY;
    // The finished ones were supervised by the others, so the demo lecturer's list stays short.
    const supervisor = !isApproved
      ? null
      : lecturers[story?.supervisor ?? 2 + (internships.length % (lecturers.length - 2))]!;
    const place = PLACES[kind][placeCount[kind]++ % PLACES[kind].length]!;
    const scores = story ? null : { field: 78 + upTo(15), supervisor: 76 + upTo(16) };
    internships.push({
      id,
      created_at: iso(createdAt),
      student_id: student.id,
      enrollment_id: taken.enrollmentId,
      ...place,
      mentor_name: MENTORS[internships.length % MENTORS.length]!,
      starts_on: startsOn,
      ends_on: endsOn,
      status,
      supervisor_id: supervisor?.id ?? null,
      note: story?.note ?? null,
      report_path: status === "report" || status === "finished" ? SEED_FILES.report.path : null,
      field_score: scores?.field ?? null,
      supervisor_score: scores?.supervisor ?? null,
    });

    // Every second working day, back from yesterday or from the last day.
    const confirmed = story ? (story.confirmed ?? 0) : LOGBOOK_MIN_ENTRIES;
    const waiting = story?.pending ?? 0;
    const states = [
      ...Array.from({ length: confirmed }, () => "confirmed" as const),
      ...(story?.isReturned ? (["returned"] as const) : []),
      ...Array.from({ length: waiting }, () => "pending" as const),
    ];
    const yesterday = addDays(today, -1);
    const last = endsOn < yesterday ? endsOn : yesterday;
    const workdays: IsoDate[] = [];
    for (let date = last; date >= startsOn && workdays.length < states.length * 2; date = addDays(date, -1)) {
      if (!isWeekend(date)) workdays.push(date);
    }
    const dates = workdays.filter((_, index) => index % 2 === 0).toReversed();
    if (isApproved && dates.length < states.length) throw new Error("Not enough days for the logbook");
    states.forEach((state, index) => {
      internship_logs.push({
        id: random.id(),
        created_at: iso(atJakarta(dates[index]!, "17:30").getTime()),
        internship_id: id,
        worked_on: dates[index]!,
        activity: ACTIVITIES[kind][index % ACTIVITIES[kind].length]!,
        status: state,
        feedback:
          state === "returned"
            ? "Tulis juga hasilnya, bukan hanya kegiatannya."
            : state === "confirmed" && index % 4 === 1
              ? "Bagus. Simpan contoh hasilnya untuk laporan."
              : null,
      });
    });

    if (scores) {
      const final = internshipScore(scores.field, scores.supervisor);
      const { letter, points } = gradeFor(final);
      grades.push({
        id: random.id(),
        enrollment_id: taken.enrollmentId,
        assignment_score: null,
        uts_score: null,
        uas_score: null,
        final_score: final,
        letter,
        points,
      });
    }

    const page = `/lecturer/internship/${id}`;
    if (status === "submitted" && coordinators[kind] === demoLecturer) {
      tell(demoLecturer.profile_id, "internship_submitted", { title: place.place }, taken, page, createdAt);
    }
    if (supervisor === demoLecturer && waiting > 0) {
      tell(demoLecturer.profile_id, "logbook_written", {}, taken, page, time - DAY);
    }
    if (supervisor === demoLecturer && status === "report") {
      tell(demoLecturer.profile_id, "internship_report", {}, taken, page, time - 3 * DAY);
    }
    if (story && taken === input.community[0]) {
      const own = `/student/internship?course=${kind}`;
      tell(student.profile_id, "logbook_confirmed", { number: 2 }, taken, own, time - 2 * DAY);
    }
  };

  if (period !== "krs") {
    const stories = communityStories(period);
    input.community.forEach((taken, index) => add(taken, stories[index]!));
    input.internship.forEach((taken, index) => add(taken, INTERNSHIP_STORIES[index]!));
  }
  input.late.forEach((taken, index) => add(taken, LATE_STORIES[index]!));
  input.finished.forEach((taken) => add(taken, null));

  return { internships, internship_logs, grades, notifications };
}
