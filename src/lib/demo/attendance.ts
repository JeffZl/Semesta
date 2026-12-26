import type { AttendanceStatus } from "@/lib/academic/session-strip";

import type { Localized } from "./curriculum";
import { SEED_FILES, type LearningClass } from "./learning";
import type { Period } from "./periods";
import type { Random } from "./random";

type Session = {
  id: string;
  class_id: string;
  number: number;
  type: "lecture" | "uts" | "uas";
  starts_at: string;
  ends_at: string;
  status: "scheduled" | "cancelled";
};
type Input = {
  random: Random;
  now: Date;
  period: Period;
  classes: readonly LearningClass[];
  sessions: readonly Session[];
  mainClassId: string;
  demoStudentId: string;
  demoLecturerId: string;
  accounts: { student: string; lecturer: string };
  studentName: (studentId: string) => string;
};

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** How likely someone is to miss each session. Fewer people come in the middle of each half. */
const ABSENCE = [0.01, 0.02, 0.04, 0.09, 0.12, 0.08, 0.03, 0.01, 0.03, 0.05, 0.09, 0.13, 0.08, 0.04, 0.02, 0.01];
const LATE = 0.07;
const EXCUSED = 0.02;
/** Only the students below get close to the limit of 3. */
const MOST_RANDOM_ABSENCES = 1;
const REASONS = [
  "Demam dan harus istirahat di rumah.",
  "Mewakili kampus dalam lomba antaruniversitas.",
  "Kontrol kesehatan di rumah sakit.",
  "Ada acara keluarga di luar kota.",
] as const;
/** For a class that is still days away, when nobody knows yet that they will be ill. */
const PLANNED_REASONS = [
  "Kontrol kesehatan di rumah sakit.",
  "Ada acara keluarga di luar kota.",
  "Mewakili kampus dalam lomba antaruniversitas.",
] as const;

/** Sessions that some students of the demo lecturer miss, by their place among the classmates. */
const MISSED: Record<number, readonly number[]> = { 2: [2, 3, 5, 9], 4: [4, 5], 6: [3, 5] };
/** The same in a semester antara, which only has had four sessions for sure. */
const SHORT_MISSED: typeof MISSED = { 2: [1, 2, 4, 9], 4: [2, 4], 6: [1, 3] };
/** What the demo student misses in the second class of the demo lecturer, so the warning can be seen. */
const OWN_ABSENCES = { regular: [3, 5], short: [2, 4] };

/** Attendance of every session that is over. The one running now is left for the visitor to open. */
export function buildAttendance(input: Input) {
  const { random, now, accounts } = input;
  const time = now.getTime();
  const isShort = input.period === "antara";
  const missedBy = isShort ? SHORT_MISSED : MISSED;
  const ownAbsences = OWN_ABSENCES[isShort ? "short" : "regular"];
  const iso = (value: number) => new Date(value).toISOString();

  const attendance_windows: {
    id: string;
    session_id: string;
    opened_at: string;
    late_after: string;
    closed_at: string;
  }[] = [];
  const attendance: {
    id: string;
    session_id: string;
    student_id: string;
    status: AttendanceStatus;
    checked_in_at: string | null;
    method: "qr" | "manual" | "leave" | "closing";
  }[] = [];
  const leave_requests: {
    id: string;
    created_at: string;
    session_id: string;
    student_id: string;
    reason: string;
    file_path: string;
    status: "pending" | "approved" | "rejected";
    reviewed_by: string | null;
    reviewed_at: string | null;
    note: string | null;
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

  const askForLeave = (session: Session, studentId: string, lecturerId: string | null, createdAt: number) => {
    leave_requests.push({
      id: random.id(),
      created_at: iso(createdAt),
      session_id: session.id,
      student_id: studentId,
      reason: random.pick(lecturerId ? REASONS : PLANNED_REASONS),
      file_path: SEED_FILES.letter.path,
      status: lecturerId ? "approved" : "pending",
      reviewed_by: lecturerId,
      reviewed_at: lecturerId ? iso(createdAt + 5 * HOUR) : null,
      note: null,
    });
  };

  for (const item of input.period === "krs" ? [] : input.classes) {
    const own = input.sessions
      .filter(({ class_id, status }) => class_id === item.id && status === "scheduled")
      .sort((a, b) => a.number - b.number);
    const held = own.filter(({ ends_at }) => Date.parse(ends_at) <= time);
    const isMain = item.id === input.mainClassId;
    const teachesHere = item.lecturerId === input.demoLecturerId;
    const others = item.studentIds.filter((id) => id !== input.demoStudentId);
    const absences = new Map<string, number>();
    const about = { course: item.name, section: item.section };

    // A request that waits for the demo lecturer: for the next lecture, or for the last one of the semester.
    const next = own.find(({ type, starts_at }) => type === "lecture" && Date.parse(starts_at) > time);
    const lastLecture = held.filter(({ type }) => type === "lecture").at(-1);
    const requested = teachesHere && item.studentIds.includes(input.demoStudentId) ? (next ?? lastLecture) : undefined;
    const waiting = requested && others[1] ? { session: requested, studentId: others[1] } : undefined;

    const statusOf = (session: Session, studentId: string): AttendanceStatus => {
      if (waiting?.session === session && waiting.studentId === studentId) return "absent";
      if (studentId === input.demoStudentId) {
        if (isMain) return session.number === 3 ? "late" : session.number === 4 ? "excused" : "present";
        return teachesHere && ownAbsences.includes(session.number) ? "absent" : "present";
      }
      const missed = teachesHere ? missedBy[others.indexOf(studentId)] : undefined;
      if (missed) return missed.includes(session.number) ? "absent" : "present";
      const chance = random.next();
      if (chance < EXCUSED && session.type === "lecture") return "excused";
      const count = absences.get(studentId) ?? 0;
      if (chance > 1 - ABSENCE[session.number - 1]! && count < MOST_RANDOM_ABSENCES) return "absent";
      return chance < EXCUSED + LATE ? "late" : "present";
    };

    for (const session of held) {
      const start = Date.parse(session.starts_at);
      attendance_windows.push({
        id: random.id(),
        session_id: session.id,
        opened_at: iso(start - 5 * MINUTE),
        late_after: iso(start + 15 * MINUTE),
        closed_at: iso(start + 60 * MINUTE),
      });
      for (const studentId of item.studentIds) {
        const status = statusOf(session, studentId);
        if (status === "absent") absences.set(studentId, (absences.get(studentId) ?? 0) + 1);
        const minutes = status === "late" ? 16 + random.next() * 25 : -4 + random.next() * 18;
        const isThere = status === "present" || status === "late";
        attendance.push({
          id: random.id(),
          session_id: session.id,
          student_id: studentId,
          status,
          checked_in_at: isThere ? iso(start + minutes * MINUTE) : null,
          method: isThere ? "qr" : status === "excused" ? "leave" : "closing",
        });
        if (status !== "excused") continue;
        const askedAt = start - (12 + random.next() * 24) * HOUR;
        askForLeave(session, studentId, item.lecturerId, askedAt);
        if (studentId !== input.demoStudentId) continue;
        notifications.push({
          id: random.id(),
          created_at: iso(askedAt + 5 * HOUR),
          profile_id: accounts.student,
          message_key: "leave_approved",
          params: { ...about, number: session.number, note: "" },
          href: `/student/classes/${item.id}?tab=attendance`,
          read_at: iso(askedAt + 6 * HOUR),
        });
      }
    }

    if (!waiting) continue;
    const askedAt = time - (2 + random.next() * 20) * HOUR;
    askForLeave(waiting.session, waiting.studentId, null, askedAt);
    notifications.push({
      id: random.id(),
      created_at: iso(askedAt),
      profile_id: accounts.lecturer,
      message_key: "leave_requested",
      params: { ...about, number: waiting.session.number, student: input.studentName(waiting.studentId) },
      href: "/lecturer/leave",
      read_at: null,
    });
  }

  return { attendance_windows, attendance, leave_requests, notifications };
}
