import { addDays, atJakarta, jakartaDate, type IsoDate } from "@/lib/academic/dates";

import type { Localized } from "./curriculum";
import type { Period } from "./periods";
import type { Random } from "./random";

/** These files are the same for every class. They are uploaded once, and Reset never removes them. */
export const SEED_FOLDER = "seed/";
export const SEED_FILES = {
  slides: { bucket: "materials", path: `${SEED_FOLDER}materi-contoh.pdf`, title: "Contoh materi kuliah" },
  task: { bucket: "materials", path: `${SEED_FOLDER}soal-contoh.pdf`, title: "Contoh soal tugas" },
  answer: { bucket: "submissions", path: `${SEED_FOLDER}tugas-contoh.pdf`, title: "Contoh jawaban tugas" },
  letter: { bucket: "leave-letters", path: `${SEED_FOLDER}surat-contoh.pdf`, title: "Contoh surat izin" },
  draft: { bucket: "theses", path: `${SEED_FOLDER}draf-contoh.pdf`, title: "Contoh draf skripsi" },
  report: { bucket: "internships", path: `${SEED_FOLDER}laporan-contoh.pdf`, title: "Contoh laporan kegiatan" },
  thesis: { bucket: "theses", path: `${SEED_FOLDER}skripsi-contoh.pdf`, title: "Contoh naskah akhir skripsi" },
  proof: { bucket: "activity-proofs", path: `${SEED_FOLDER}bukti-contoh.pdf`, title: "Contoh bukti kegiatan" },
} as const;

export type LearningClass = {
  id: string;
  name: Localized;
  section: string;
  lecturerId: string;
  studentIds: readonly string[];
  /** Whether its students hand in work. Only classes that the demo accounts can open need it. */
  hasSubmissions: boolean;
};
type Session = {
  id: string;
  class_id: string;
  number: number;
  type: "lecture" | "uts" | "uas";
  topic: string | null;
  starts_at: string;
  status: "scheduled" | "cancelled";
  change_reason: string | null;
};
export type DemoAccounts = Record<
  "student" | "freshman" | "finalStudent" | "graduate" | "lecturer" | "parent" | "admin",
  string
>;

type Input = {
  random: Random;
  now: Date;
  period: Period;
  classes: readonly LearningClass[];
  sessions: readonly Session[];
  mainClassId: string;
  demoStudentId: string;
  freshmanId: string;
  demoLecturerId: string;
  /** The study program of the demo student. */
  programId: string;
  accounts: DemoAccounts;
  /** KRS that wait for the demo lecturer. */
  waitingKrs: readonly { studentId: string; name: string; sks: number; submittedAt: string }[];
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const PACE = { daysToWork: 7, daysToGrade: 5 };
const SHORT_PACE = { daysToWork: 4, daysToGrade: 2 };
/** A deadline of 23:59 lasts until the day is over. */
const LAST_SECOND = 59_000;

/** Given out in the session with this number, and due a week later. In a semester antara it goes faster. */
const ASSIGNMENTS = [
  { session: 2, title: "Tugas 1: Ringkasan konsep dasar", isHard: false, allowLate: true },
  { session: 4, title: "Tugas 2: Analisis studi kasus", isHard: true, allowLate: false },
  { session: 5, title: "Tugas 3: Latihan mandiri", isHard: false, allowLate: true },
  { session: 10, title: "Tugas 4: Penerapan di industri", isHard: false, allowLate: false },
  { session: 13, title: "Tugas 5: Laporan akhir", isHard: false, allowLate: true },
] as const;
/** In a semester antara everything goes twice as fast. */
const SHORT_SESSIONS = [1, 2, 4, 10, 13] as const;
const INSTRUCTIONS =
  "Kerjakan sesuai soal pada lampiran. Tulis sumber yang dipakai, lalu kumpulkan satu berkas PDF, paling banyak 20 MB.";

const FEEDBACK = {
  high: ["Penjelasan runtut dan contohnya tepat.", "Kerja bagus. Pertahankan cara Anda menyusun argumen."],
  middle: [
    "Sudah benar, tetapi bagian analisis masih bisa diperdalam.",
    "Cukup baik. Lengkapi dengan sumber yang jelas.",
  ],
  low: [
    "Beberapa langkah belum tepat. Baca lagi materi sebelum tugas berikutnya.",
    "Jawaban belum lengkap. Temui saya jika ada bagian yang sulit.",
  ],
} as const;

/** Materials, assignments, announcements, and notifications. The KRS period comes before any class. */
export function buildLearning(input: Input) {
  const { random, now, period, accounts } = input;
  const time = now.getTime();
  const iso = (value: number) => new Date(value).toISOString();
  const today = jakartaDate(now);
  const hasClasses = period !== "krs";
  const isShort = period === "antara";
  const { daysToWork, daysToGrade } = isShort ? SHORT_PACE : PACE;
  const plans = ASSIGNMENTS.map((plan, index) => (isShort ? { ...plan, session: SHORT_SESSIONS[index]! } : plan));

  const materials: {
    id: string;
    created_at: string;
    session_id: string;
    title: string;
    file_path: string | null;
    url: string | null;
    is_published: boolean;
  }[] = [];
  const material_views: { id: string; material_id: string; student_id: string; first_opened_at: string }[] = [];
  const assignments: {
    id: string;
    created_at: string;
    class_id: string;
    session_id: string;
    title: string;
    instructions: string;
    due_at: string;
    allow_late: boolean;
    attachment_path: string | null;
    scores_published_at: string | null;
  }[] = [];
  const submissions: {
    id: string;
    assignment_id: string;
    student_id: string;
    file_path: string;
    submitted_at: string;
  }[] = [];
  const submission_reviews: {
    id: string;
    submission_id: string;
    score: number;
    feedback: string;
    reviewed_by: string;
  }[] = [];

  for (const item of hasClasses ? input.classes : []) {
    const lectures = input.sessions
      .filter(({ class_id, type, status }) => class_id === item.id && type === "lecture" && status === "scheduled")
      .sort((a, b) => a.number - b.number);
    const held = lectures.filter(({ starts_at }) => Date.parse(starts_at) < time);
    const isMain = item.id === input.mainClassId;
    const teachesHere = item.lecturerId === input.demoLecturerId;
    // Two students in each class often miss their work. Never the two demo students.
    const demoIds = [input.demoStudentId, input.freshmanId];
    const others = item.studentIds.filter((id) => !demoIds.includes(id));
    const struggling = new Set([others[2], others[6]]);
    const ability = new Map(item.studentIds.map((id) => [id, struggling.has(id) ? 52 : 68 + random.next() * 24]));

    const addMaterial = (session: Session, title: string, url: string | null, isPublished = true) => {
      const id = random.id();
      const addedAt = Math.min(Date.parse(session.starts_at) - DAY, time - HOUR);
      materials.push({
        id,
        created_at: iso(addedAt),
        session_id: session.id,
        title,
        file_path: url ? null : SEED_FILES.slides.path,
        url,
        is_published: isPublished,
      });
      if (!teachesHere || !isPublished) return;
      for (const studentId of item.studentIds) {
        // The demo student still has the newest material to open.
        const opens =
          studentId === input.demoStudentId
            ? session !== held.at(-1)
            : random.next() < (struggling.has(studentId) ? 0.35 : 0.88);
        if (!opens) continue;
        const openedAt = iso(addedAt + random.next() * (time - addedAt));
        material_views.push({ id: random.id(), material_id: id, student_id: studentId, first_opened_at: openedAt });
      }
    };
    for (const session of held) {
      addMaterial(session, `Slide: ${session.topic}`, null);
      if (session.number % 3 === 0) {
        addMaterial(session, "Bacaan tambahan", `https://example.com/bacaan/pertemuan-${session.number}`);
      }
    }
    const upcoming = lectures.find(({ starts_at }) => Date.parse(starts_at) >= time);
    if (teachesHere && upcoming) addMaterial(upcoming, `Slide: ${upcoming.topic}`, null, false);

    const given = plans.flatMap((plan) => {
      const session = held.find(({ number }) => number === plan.session);
      return session ? [{ ...plan, sessionRow: session }] : [];
    });
    given.forEach((plan, index) => {
      const createdAt = Date.parse(plan.sessionRow.starts_at);
      const isLast = index === given.length - 1;
      const givenOn = jakartaDate(new Date(createdAt));
      // The main class always has one assignment due today, and one that waits to be graded.
      const dueOn: IsoDate = isMain && isLast ? today : addDays(givenOn, daysToWork);
      const isToGrade = isMain && index === given.length - 2;
      const dueAt = atJakarta(dueOn, "23:59").getTime() + LAST_SECOND;
      const isOver = dueAt < time;
      const isGraded = isOver && !isToGrade && time - dueAt > daysToGrade * DAY;
      const id = random.id();
      assignments.push({
        id,
        created_at: iso(createdAt),
        class_id: item.id,
        session_id: plan.sessionRow.id,
        title: plan.title,
        instructions: INSTRUCTIONS,
        due_at: iso(dueAt),
        allow_late: plan.allowLate,
        attachment_path: SEED_FILES.task.path,
        scores_published_at: item.hasSubmissions && isGraded ? iso(dueAt + daysToGrade * DAY) : null,
      });
      if (!item.hasSubmissions) return;

      item.studentIds.forEach((studentId, position) => {
        const isDemo = demoIds.includes(studentId);
        const chance = struggling.has(studentId) ? 0.2 : isOver ? 0.95 : 0.45;
        if (isDemo ? !isOver : random.next() >= chance) return;
        const isLate = isOver && plan.allowLate && !isDemo && random.next() < 0.06;
        const latest = Math.min(dueAt, time);
        const submittedAt = isLate
          ? Math.min(dueAt + (1 + random.next() * 20) * HOUR, time - HOUR)
          : latest - random.next() * Math.min(3 * DAY, (latest - createdAt) * 0.8);
        const submissionId = random.id();
        submissions.push({
          id: submissionId,
          assignment_id: id,
          student_id: studentId,
          file_path: SEED_FILES.answer.path,
          submitted_at: iso(submittedAt),
        });
        if (!isGraded && !(isToGrade && !isDemo && position % 3 === 0)) return;
        const wished = ability.get(studentId)! + (random.next() - 0.4) * 16 - (plan.isHard ? 17 : 0);
        const score = Math.round(Math.min(100, Math.max(20, wished)));
        submission_reviews.push({
          id: random.id(),
          submission_id: submissionId,
          score,
          feedback: random.pick(FEEDBACK[score >= 80 ? "high" : score >= 60 ? "middle" : "low"]),
          reviewed_by: item.lecturerId,
        });
      });
    });
  }

  // Announcements and notifications -------------------------------------------------------------------

  const announcements: {
    id: string;
    created_at: string;
    author_id: string;
    scope: "class" | "program" | "all";
    class_id: string | null;
    study_program_id: string | null;
    title: string;
    body: string;
  }[] = [];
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
    profileId: string,
    key: string,
    params: Record<string, string | number | Localized>,
    href: string,
    moment: number,
    isRead = false,
  ) =>
    notifications.push({
      id: random.id(),
      created_at: iso(Math.min(moment, time)),
      profile_id: profileId,
      message_key: key,
      params,
      href,
      read_at: isRead ? iso(Math.min(moment + HOUR, time)) : null,
    });
  const announce = (row: Pick<(typeof announcements)[number], "scope" | "title" | "body" | "author_id">, ago: number) =>
    announcements.push({
      id: random.id(),
      created_at: iso(time - ago),
      class_id: row.scope === "class" ? input.mainClassId : null,
      study_program_id: row.scope === "program" ? input.programId : null,
      ...row,
    });

  const office = "Jam layanan bagian akademik";
  announce(
    {
      scope: "all",
      author_id: accounts.admin,
      title: office,
      body: "Bagian akademik melayani mahasiswa pada hari kerja, pukul 08.00 sampai 15.00. Bawa kartu mahasiswa saat datang.",
    },
    2 * DAY,
  );
  for (const [role, profileId] of [
    ["student", accounts.student],
    ["student", accounts.finalStudent],
    ["lecturer", accounts.lecturer],
    ["parent", accounts.parent],
  ] as const) {
    notify(profileId, "announcement", { title: office }, `/${role}`, time - 2 * DAY, role === "student");
  }
  announce(
    {
      scope: "program",
      author_id: accounts.admin,
      title: "Kelompok belajar pemrograman",
      body: "Kelompok belajar terbuka untuk semua angkatan. Pertemuan pertama membahas cara membaca kode orang lain.",
    },
    4 * DAY,
  );

  if (!hasClasses) {
    for (const { studentId, name, sks, submittedAt } of input.waitingKrs) {
      const href = `/lecturer/guidance/${studentId}`;
      notify(accounts.lecturer, "krs_submitted", { student: name, sks }, href, Date.parse(submittedAt));
    }
  } else {
    const main = input.classes.find(({ id }) => id === input.mainClassId)!;
    const about = { course: main.name, section: main.section };
    const page = `/student/classes/${main.id}`;
    const note = "Bahan untuk pertemuan berikutnya";
    announce(
      {
        scope: "class",
        author_id: accounts.lecturer,
        title: note,
        body: "Baca slide terakhir sebelum kelas. Kita mulai dengan tanya jawab, lalu latihan berpasangan.",
      },
      DAY,
    );
    notify(accounts.student, "announcement_class", { ...about, title: note }, `${page}?tab=announcements`, time - DAY);
    for (const row of assignments.filter(({ class_id }) => class_id === main.id)) {
      const href = `${page}/assignments/${row.id}`;
      const params = { ...about, title: row.title };
      const isOpen = Date.parse(row.due_at) > time;
      notify(
        accounts.student,
        "assignment_posted",
        { ...params, due: row.due_at },
        href,
        Date.parse(row.created_at),
        !isOpen,
      );
      if (row.scores_published_at) {
        notify(accounts.student, "scores_published", params, href, Date.parse(row.scores_published_at), true);
      }
    }
  }

  return {
    materials,
    material_views,
    assignments,
    submissions,
    submission_reviews,
    announcements,
    notifications,
  };
}
