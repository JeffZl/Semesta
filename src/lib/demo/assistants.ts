import type { ApplicationStatus } from "@/lib/academic/assistants";
import { addDays, atJakarta, daysBetween, jakartaDate, type IsoDate } from "@/lib/academic/dates";

import type { Localized } from "./curriculum";
import { certificateCode } from "./events";
import type { DemoAccounts } from "./learning";
import type { Random } from "./random";

type Student = { id: string; profile_id: string };
type Semester = { id: string; starts_on: IsoDate; ends_on: IsoDate };
type Class = { id: string; name: Localized; section: string };
type Input = {
  random: Random;
  now: Date;
  accounts: DemoAccounts;
  /** Before the classes start nobody has a status for this semester, and no hours to write down. */
  isKrs: boolean;
  semester: Semester;
  previousSemester: Semester;
  /** Both of the demo lecturer. The others of that lecturer have no vacancy, so visitors can open one. */
  mainClass: Class;
  otherSection: Class;
  /** Of a colleague. Its deadline is over. */
  closedClass: Class;
  /** A class of last semester that the final-year demo student did not take. */
  pastClass: Class;
  demoStudent: Student;
  finalStudent: Student;
  /** They meet the rules for the classes above, and those below the rules for a unit. */
  forClasses: readonly Student[];
  forUnits: readonly Student[];
  nameOf: (profileId: string) => string;
};

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
/** The rest of these days ago were confirmed long ago. */
const WORKED_DAYS_AGO = [1, 4, 8, 11, 15, 19, 24, 29, 36, 43, 50, 60, 72, 85, 97];
const PAST_WEEKS = [1, 2, 4, 6, 9, 11, 13, 14];
/** The second day of the semester, so everything an assistant did comes later. */
const STARTS_AFTER_DAYS = 2;

const CLASS_WORK = [
  "Menjaga presensi dan menjawab pertanyaan saat latihan",
  "Menyiapkan slide untuk pertemuan berikutnya",
  "Memeriksa tugas dan menulis catatan untuk setiap mahasiswa",
  "Menjawab diskusi kelas dan memeriksa latihan mandiri",
];
const UNIT_WORK = [
  "Melayani peminjaman dan pengembalian buku",
  "Menata buku di rak lantai 2",
  "Membantu mahasiswa baru mencari buku di katalog",
  "Mendata buku yang rusak",
];

/** Vacancies of both kinds, applications at every step, and the hours. */
export function buildAssistants(input: Input) {
  const { random, now, accounts, isKrs, semester, previousSemester, demoStudent, finalStudent, nameOf } = input;
  const { mainClass, otherSection, closedClass, pastClass } = input;
  const [applicant, chosen, stopped] = input.forClasses as readonly [Student, Student, Student];
  const [librarian, technician, hopeful, refused] = input.forUnits as readonly [Student, Student, Student, Student];
  const time = now.getTime();
  const today = jakartaDate(now);
  const iso = (value: number) => new Date(value).toISOString();
  const hoursAgo = (hours: number) => time - hours * HOUR;

  const assistant_vacancies: {
    id: string;
    created_at: string;
    semester_id: string;
    class_id: string | null;
    unit: string | null;
    location: string | null;
    shifts: string | null;
    description: string;
    places: number;
    closes_at: string;
  }[] = [];
  const assistant_applications: {
    id: string;
    created_at: string;
    vacancy_id: string;
    student_id: string;
    semester_id: string;
    reason: string;
    status: ApplicationStatus;
    note: string | null;
    decided_at: string | null;
    code: string | null;
  }[] = [];
  const assistant_hours: {
    id: string;
    created_at: string;
    application_id: string;
    worked_on: IsoDate;
    hours: number;
    activity: string;
    status: "pending" | "confirmed" | "returned";
    feedback: string | null;
  }[] = [];

  type Place = { class: Class } | { unit: string; location: string; shifts: string };
  /** `lastDay` is the last day to apply. Without one it was the first day of that semester. */
  const open = (place: Place, description: string, places: number, lastDay: IsoDate, of: Semester = semester) => {
    const id = random.id();
    const isClass = "class" in place;
    assistant_vacancies.push({
      id,
      created_at: iso(Math.min(atJakarta(addDays(of.starts_on, -5), "09:00").getTime(), hoursAgo(12))),
      semester_id: of.id,
      class_id: isClass ? place.class.id : null,
      unit: isClass ? null : place.unit,
      location: isClass ? null : place.location,
      shifts: isClass ? null : place.shifts,
      description,
      places,
      closes_at: atJakarta(addDays(lastDay, 1), "00:00").toISOString(),
    });
    return { id, semesterId: of.id };
  };
  const apply = (
    vacancy: { id: string; semesterId: string },
    student: Student,
    reason: string,
    status: ApplicationStatus,
    { sentAt, decidedAt = null, note = null }: { sentAt: number; decidedAt?: number | null; note?: string | null },
  ) => {
    const id = random.id();
    assistant_applications.push({
      id,
      created_at: iso(sentAt),
      vacancy_id: vacancy.id,
      student_id: student.id,
      semester_id: vacancy.semesterId,
      reason,
      status,
      note,
      decided_at: decidedAt === null ? null : iso(decidedAt),
      code: status === "approved" ? certificateCode(random) : null,
    });
    return id;
  };
  type Entry = (typeof assistant_hours)[number];
  const work = (
    applicationId: string,
    day: IsoDate,
    activity: string,
    status: Entry["status"],
    feedback: string | null = null,
  ) =>
    assistant_hours.push({
      id: random.id(),
      created_at: iso(Math.min(atJakarta(day, "17:30").getTime(), time)),
      application_id: applicationId,
      worked_on: day,
      hours: random.pick([1.5, 2, 2.5, 3]),
      activity,
      status,
      feedback,
    });

  // Still open for a few days, but never past the semester.
  const openUntil = (days: number) => {
    const day = addDays(today, days);
    const last = addDays(semester.ends_on, -1);
    return day < last ? day : last;
  };
  const startedOn = addDays(semester.starts_on, STARTS_AFTER_DAYS);
  const sentEarly = atJakarta(addDays(semester.starts_on, 1), "08:30").getTime();
  const startedAt = atJakarta(startedOn, "10:00").getTime();
  // In the KRS period all of this happened in the last hours instead.
  const early = isKrs ? { sentAt: hoursAgo(8), decidedAt: hoursAgo(5) } : { sentAt: sentEarly, decidedAt: startedAt };

  // Now --------------------------------------------------------------------------------------------

  const main = open(
    { class: mainClass },
    "Menjaga presensi, menyiapkan slide, memeriksa tugas, dan menjawab diskusi. Sekitar 4 jam dalam seminggu.",
    2,
    openUntil(6),
  );
  const own = isKrs
    ? null
    : apply(
        main,
        finalStudent,
        "Saya mendapat nilai baik di mata kuliah ini dan ingin membantu adik tingkat.",
        "approved",
        {
          ...early,
          note: "Selamat bergabung. Mulai dari presensi, lalu materi pertemuan berikutnya.",
        },
      );
  apply(
    main,
    applicant,
    "Saya pernah menjadi tutor di kelompok belajar dan punya waktu kosong pada hari kelas ini.",
    "submitted",
    { sentAt: hoursAgo(6) },
  );
  const second = open(
    { class: otherSection },
    "Memeriksa latihan mingguan dan membantu mahasiswa yang tertinggal.",
    1,
    openUntil(4),
  );
  apply(second, chosen, "Saya senang menjelaskan materi yang sulit dengan contoh sederhana.", "chosen", {
    sentAt: hoursAgo(7),
  });
  const closed = open({ class: closedClass }, "Menjaga presensi dan menyiapkan alat praktikum.", 1, addDays(today, -1));
  apply(closed, stopped, "Saya terbiasa menyiapkan komputer untuk praktikum.", "ended", {
    ...early,
    note: "Berhenti atas permintaan sendiri, karena harus menyelesaikan skripsi.",
  });

  const library = open(
    {
      unit: "Perpustakaan Pusat",
      location: "Gedung C lantai 1",
      shifts: "Senin sampai Jumat, pilih dua shift: 08.00 sampai 11.00 atau 13.00 sampai 16.00",
    },
    "Melayani peminjaman, menata buku, dan membantu pengunjung mencari buku di katalog.",
    3,
    openUntil(8),
  );
  const libraryJob = apply(
    library,
    librarian,
    "Saya sering belajar di perpustakaan dan hafal letak raknya.",
    "approved",
    {
      ...early,
    },
  );
  apply(library, hopeful, "Saya ingin belajar melayani orang, dan jadwal saya kosong setiap sore.", "submitted", {
    sentAt: hoursAgo(5),
  });
  apply(library, refused, "Saya butuh kegiatan di luar kuliah.", "rejected", {
    ...early,
    note: "Jadwal kuliah Anda penuh pada semua shift. Coba lagi semester depan.",
  });
  const lab = open(
    { unit: "Lab Komputer 1", location: "Gedung A lantai 2", shifts: "Selasa dan Kamis, 15.00 sampai 18.00" },
    "Membuka lab, memeriksa komputer, dan mencatat alat yang rusak.",
    1,
    openUntil(5),
  );
  apply(lab, technician, "Saya bisa merawat komputer dan memasang perangkat lunak.", "approved", { ...early });

  const logged = (applicationId: string, activities: readonly string[], hasReturned: boolean) => {
    const days = WORKED_DAYS_AGO.filter((ago) => ago <= daysBetween(startedOn, today));
    days.forEach((ago, index) => {
      const status = index < 2 ? "pending" : index === 2 && hasReturned ? "returned" : "confirmed";
      work(
        applicationId,
        addDays(today, -ago),
        activities[index % activities.length]!,
        status,
        status === "returned" ? "Tulis tugas mana yang diperiksa dan berapa banyak." : null,
      );
    });
  };
  if (own) {
    logged(own, CLASS_WORK, true);
    logged(libraryJob, UNIT_WORK, false);
  }

  // Last semester: finished, with a certificate ----------------------------------------------------

  const pastStart = addDays(previousSemester.starts_on, STARTS_AFTER_DAYS);
  const past = {
    sentAt: atJakarta(addDays(previousSemester.starts_on, 1), "08:30").getTime(),
    decidedAt: atJakarta(pastStart, "10:00").getTime(),
  };
  const finished = [
    {
      student: finalStudent,
      place: { class: pastClass },
      description: "Menjaga presensi dan memeriksa tugas mingguan.",
      reason: "Saya ingin mencoba mengajar.",
      activities: CLASS_WORK,
    },
    {
      student: demoStudent,
      place: {
        unit: "Perpustakaan Pusat",
        location: "Gedung C lantai 1",
        shifts: "Senin dan Rabu, 13.00 sampai 16.00",
      },
      description: "Melayani peminjaman dan menata buku.",
      reason: "Saya suka membaca dan punya waktu setelah kelas.",
      activities: UNIT_WORK,
    },
  ];
  for (const { student, place, description, reason, activities } of finished) {
    const vacancy = open(place, description, 1, pastStart, previousSemester);
    const id = apply(vacancy, student, reason, "approved", past);
    PAST_WEEKS.forEach((week, index) =>
      work(id, addDays(pastStart, week * 7), activities[index % activities.length]!, "confirmed"),
    );
  }

  // Notifications ----------------------------------------------------------------------------------

  const notifications: {
    id: string;
    created_at: string;
    profile_id: string;
    message_key: string;
    params: Record<string, string | number | Localized>;
    href: string;
    read_at: string | null;
  }[] = [];
  const notify = (
    profile_id: string,
    at: number,
    message_key: string,
    params: (typeof notifications)[number]["params"],
    href: string,
  ) =>
    notifications.push({ id: random.id(), created_at: iso(at), profile_id, message_key, params, href, read_at: null });
  const about = { course: mainClass.name, section: mainClass.section };
  notify(
    accounts.lecturer,
    hoursAgo(6),
    "assistant_applied",
    { ...about, student: nameOf(applicant.profile_id) },
    "/lecturer/assistants",
  );
  if (own) {
    const student = nameOf(finalStudent.profile_id);
    const sentAt = Math.min(atJakarta(addDays(today, -1), "17:30").getTime(), time);
    notify(accounts.lecturer, sentAt, "assistant_hours", { ...about, student }, "/lecturer/assistants?view=hours");
    notify(
      accounts.finalStudent,
      time - DAY,
      "assistant_hours_returned",
      { ...about, number: 1 },
      "/student/assistants?view=hours",
    );
  }

  return { assistant_vacancies, assistant_applications, assistant_hours, notifications, isHelping: own !== null };
}
