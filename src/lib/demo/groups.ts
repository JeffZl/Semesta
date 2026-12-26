import { addDays, atJakarta, jakartaDate } from "@/lib/academic/dates";
import type { GroupMode } from "@/lib/academic/groups";

import type { Localized } from "./curriculum";
import { SEED_FILES } from "./learning";
import type { Period } from "./periods";
import type { Random } from "./random";

type ProjectClass = { id: string; name: Localized; section: string; lecturerId: string; studentIds: readonly string[] };
type Input = {
  random: Random;
  now: Date;
  period: Period;
  /** Two classes that the demo lecturer teaches and the demo student takes. */
  mainClass: ProjectClass;
  secondClass: ProjectClass;
  sessions: readonly {
    id: string;
    class_id: string;
    number: number;
    type: string;
    starts_at: string;
    status: string;
  }[];
  demoStudentId: string;
  demoStudentProfileId: string;
};

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const LAST_SECOND = 59_000;
const PACE = { daysToWork: 14, daysToGrade: 5 };
const SHORT_PACE = { daysToWork: 6, daysToGrade: 2 };

const TASKS = [
  "Kumpulkan referensi dan data",
  "Susun kerangka laporan",
  "Tulis bagian analisis",
  "Buat diagram dan tabel",
  "Periksa ejaan dan daftar pustaka",
] as const;

/**
 * Three group projects of the demo lecturer, one for each stage: still forming groups, in progress, and graded.
 * The KRS period comes before any class.
 */
export function buildGroupProjects(input: Input) {
  const { random, now, mainClass, secondClass, demoStudentId } = input;
  const time = now.getTime();
  const iso = (value: number) => new Date(value).toISOString();
  const today = jakartaDate(now);
  const endOf = (days: number) => atJakarta(addDays(today, days), "23:59").getTime() + LAST_SECOND;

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
    group_mode: GroupMode;
    group_min: number;
    group_max: number;
    groups_close_at: string | null;
  }[] = [];
  const project_groups: {
    id: string;
    assignment_id: string;
    number: number;
    file_path: string | null;
    submitted_at: string | null;
    submitted_by: string | null;
  }[] = [];
  const project_group_members: { id: string; group_id: string; assignment_id: string; student_id: string }[] = [];
  const group_tasks: {
    id: string;
    created_at: string;
    group_id: string;
    title: string;
    assignee_id: string | null;
    done_at: string | null;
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
  const notifications: {
    id: string;
    created_at: string;
    profile_id: string;
    message_key: string;
    params: Record<string, string | number | Localized>;
    href: string;
    read_at: string | null;
  }[] = [];
  const result = {
    assignments,
    project_groups,
    project_group_members,
    group_tasks,
    submissions,
    submission_reviews,
    notifications,
  };
  if (input.period === "krs") return result;

  const lecturesOf = (classId: string) =>
    input.sessions
      .filter(
        (row) =>
          row.class_id === classId &&
          row.type === "lecture" &&
          row.status === "scheduled" &&
          Date.parse(row.starts_at) < time,
      )
      .sort((a, b) => a.number - b.number);

  type Plan = Pick<
    (typeof assignments)[number],
    "title" | "instructions" | "group_mode" | "group_min" | "group_max" | "groups_close_at" | "scores_published_at"
  >;
  const addProject = (item: ProjectClass, session: { id: string; starts_at: string }, dueAt: number, plan: Plan) => {
    const id = random.id();
    assignments.push({
      id,
      created_at: session.starts_at,
      class_id: item.id,
      session_id: session.id,
      due_at: iso(dueAt),
      allow_late: false,
      attachment_path: SEED_FILES.task.path,
      ...plan,
    });
    notifications.push({
      id: random.id(),
      created_at: session.starts_at,
      profile_id: input.demoStudentProfileId,
      message_key: "assignment_posted",
      params: { course: item.name, section: item.section, title: plan.title, due: iso(dueAt) },
      href: `/student/classes/${item.id}/assignments/${id}`,
      read_at: dueAt < time || plan.groups_close_at === null ? iso(Date.parse(session.starts_at) + HOUR) : null,
    });
    return id;
  };
  const addGroup = (assignmentId: string, number: number, studentIds: readonly string[]) => {
    const group: (typeof project_groups)[number] = {
      id: random.id(),
      assignment_id: assignmentId,
      number,
      file_path: null,
      submitted_at: null,
      submitted_by: null,
    };
    project_groups.push(group);
    for (const student_id of studentIds) {
      project_group_members.push({ id: random.id(), group_id: group.id, assignment_id: assignmentId, student_id });
    }
    return group;
  };
  /** Hands in for every member. Returns the submissions. */
  const handIn = (group: (typeof project_groups)[number], studentIds: readonly string[], moment: number) => {
    group.file_path = SEED_FILES.answer.path;
    group.submitted_at = iso(moment);
    group.submitted_by = studentIds[0]!;
    const rows = studentIds.map((student_id) => ({
      id: random.id(),
      assignment_id: group.assignment_id,
      student_id,
      file_path: SEED_FILES.answer.path,
      submitted_at: iso(moment),
    }));
    submissions.push(...rows);
    return rows;
  };
  const addTasks = (groupId: string, studentIds: readonly string[], from: number, done: number) =>
    TASKS.forEach((title, index) => {
      const createdAt = from + index * 60_000;
      group_tasks.push({
        id: random.id(),
        created_at: iso(createdAt),
        group_id: groupId,
        title,
        // The last one still needs someone.
        assignee_id: index === TASKS.length - 1 ? null : studentIds[index % studentIds.length]!,
        done_at: index < done ? iso(Math.min(createdAt + (index + 1) * 5 * HOUR, time - HOUR)) : null,
      });
    });
  const split = (studentIds: readonly string[], size: number) =>
    Array.from({ length: Math.ceil(studentIds.length / size) }, (_, index) =>
      studentIds.slice(index * size, (index + 1) * size),
    );

  // Graded: everyone handed in, and one person has another score than their group.
  const mainLectures = lecturesOf(mainClass.id);
  const first = mainLectures[0]!;
  const { daysToWork, daysToGrade } = input.period === "antara" ? SHORT_PACE : PACE;
  const gradedDue =
    atJakarta(addDays(jakartaDate(new Date(first.starts_at)), daysToWork), "23:59").getTime() + LAST_SECOND;
  const others = random.shuffle(mainClass.studentIds.filter((id) => id !== demoStudentId));
  const graded = addProject(mainClass, first, gradedDue, {
    title: "Proyek 1: Presentasi konsep",
    instructions:
      "Pilih satu konsep dari pertemuan awal, lalu jelaskan dengan contoh nyata. Satu berkas untuk satu kelompok.",
    group_mode: "lecturer",
    group_min: 3,
    group_max: 5,
    groups_close_at: null,
    scores_published_at: iso(gradedDue + daysToGrade * DAY),
  });
  const teams = split([demoStudentId, ...others], 4);
  // Nobody works alone.
  if (teams.at(-1)!.length < 3)
    for (const id of teams.pop()!) teams.toSorted((a, b) => a.length - b.length)[0]!.push(id);
  teams.forEach((members, index) => {
    const group = addGroup(graded, index + 1, members);
    addTasks(group.id, members, Date.parse(first.starts_at) + DAY, TASKS.length);
    const rows = handIn(group, members, gradedDue - (3 + random.next() * 40) * HOUR);
    const score = 74 + Math.round(random.next() * 16);
    rows.forEach((row, position) =>
      submission_reviews.push({
        id: random.id(),
        submission_id: row.id,
        score: index === 1 && position === rows.length - 1 ? score - 12 : score,
        feedback: "Pembagian tugas jelas dan contohnya tepat. Perkuat bagian penutup.",
        reviewed_by: mainClass.lecturerId,
      }),
    );
  });

  // In progress: one group has handed in, the demo student's has not, and the others have no group.
  const started = mainLectures.at(-2)!;
  const inProgress = addProject(mainClass, started, endOf(4), {
    title: "Proyek 2: Studi kasus kelompok",
    instructions: "Analisis satu kasus nyata dan usulkan perbaikannya. Bagi pekerjaan lewat daftar tugas kelompok.",
    group_mode: "students",
    group_min: 3,
    group_max: 4,
    groups_close_at: iso(Math.min(Date.parse(started.starts_at) + 3 * DAY, time - 2 * HOUR)),
    scores_published_at: null,
  });
  const shuffled = random.shuffle(others);
  const from = Date.parse(started.starts_at) + HOUR;
  const ownTeam = [demoStudentId, ...shuffled.slice(0, 3)];
  addTasks(addGroup(inProgress, 1, ownTeam).id, ownTeam, Math.min(from, time - 30 * HOUR), 2);
  const readyTeam = shuffled.slice(3, 6);
  handIn(addGroup(inProgress, 2, readyTeam), readyTeam, Math.max(from, time - 5 * HOUR));

  // Still forming: the demo student has no group yet, and two groups have a free place.
  const newest = lecturesOf(secondClass.id).at(-1)!;
  const forming = addProject(secondClass, newest, endOf(6), {
    title: "Proyek kelompok: Rancangan solusi",
    instructions: "Bentuk kelompok, lalu rancang solusi untuk satu masalah di lingkungan kampus.",
    group_mode: "students",
    group_min: 3,
    group_max: 5,
    groups_close_at: iso(endOf(2)),
    scores_published_at: null,
  });
  const early = random.shuffle(secondClass.studentIds.filter((id) => id !== demoStudentId));
  let next = 0;
  [5, 4, 2].forEach((size, index) => {
    addGroup(forming, index + 1, early.slice(next, next + size));
    next += size;
  });

  return result;
}
