import { describe, expect, it } from "vitest";

import { scholarshipBlock } from "@/lib/academic/aid";
import { ASSISTANT_MIN_GPA } from "@/lib/academic/assistants";
import { MIN_EVALUATION_RESPONSES } from "@/lib/academic/evaluation";
import { eventState, hasCertificate } from "@/lib/academic/events";
import { billStatus, billTotal, krsBlock, needsAttention } from "@/lib/academic/bills";
import { daysBetween, jakartaDate, weekdayOf } from "@/lib/academic/dates";
import {
  bestAttempts,
  blockedCourses,
  cumulativeGpa,
  isLowGpa,
  isPassed,
  passedSks,
  previousGpa,
  repeatedCourses,
  semesterSummaries,
  type Attempt,
} from "@/lib/academic/grades";
import { canWait, courseStanding, krsProblems, SHORT_SEMESTER_SKS, sksLimit, type KrsClass } from "@/lib/academic/krs";
import { currentPlan, projectPlan } from "@/lib/academic/planner";
import { MBKM_FROM_SEMESTER, MBKM_MAX_SKS, mbkmCourses } from "@/lib/academic/mbkm";
import { studentSemester, weekNumber } from "@/lib/academic/semester";
import {
  EVENT_POINTS,
  isReadyToGraduate,
  MIN_TRACER_RESPONSES,
  periodState,
  predicateOf,
} from "@/lib/academic/graduation";
import { dayState, isOrientationDone, openSteps, type FirstYearFacts } from "@/lib/academic/first-year";
import { defenseScore, possibleResults, THESIS_STATUSES } from "@/lib/academic/thesis";

import { buildDemoData, type DemoData } from "./build";
import { COURSES } from "./curriculum";
import { PERIODS, PERIOD_WEEK, type Period } from "./periods";
import { splitScore } from "./rubrics";

const accounts = {
  student: "00000000-0000-4000-a000-000000000001",
  finalStudent: "00000000-0000-4000-a000-000000000002",
  lecturer: "00000000-0000-4000-a000-000000000003",
  parent: "00000000-0000-4000-a000-000000000004",
  admin: "00000000-0000-4000-a000-000000000005",
  graduate: "00000000-0000-4000-a000-000000000006",
  freshman: "00000000-0000-4000-a000-000000000007",
};

const MOMENTS = {
  "a weekday": "2026-12-24T10:00:00+07:00",
  "a Friday": "2026-10-09T08:00:00+07:00",
  "a Saturday": "2026-12-26T09:00:00+07:00",
  "a Sunday just before midnight": "2026-12-27T23:59:00+07:00",
  "New Year's Eve": "2026-12-31T23:30:00+07:00",
  "New Year's Day": "2027-01-01T00:10:00+07:00",
  "a day in genap": "2027-04-14T15:00:00+07:00",
  "a leap day": "2028-02-29T12:00:00+07:00",
};

const build = (moment: string, period: Period, seed = 1) =>
  buildDemoData({ now: new Date(moment), period, seed, accounts });
const cases = Object.entries(MOMENTS).flatMap(([name, moment]) => PERIODS.map((period) => ({ name, moment, period })));

const studentOf = (data: DemoData, profile: string) => data.students.find((row) => row.profile_id === profile)!;
const lecturerOf = (data: DemoData) => data.lecturers.find((row) => row.profile_id === accounts.lecturer)!;
const sessionsOfStudent = (data: DemoData, studentId: string) => {
  const ids = new Set(data.enrollments.filter((row) => row.student_id === studentId).map((row) => row.class_id));
  return data.class_sessions.filter((row) => ids.has(row.class_id));
};
const sessionsOfLecturer = (data: DemoData, lecturerId: string) => {
  const ids = new Set(data.classes.filter((row) => row.lecturer_id === lecturerId).map((row) => row.id));
  return data.class_sessions.filter((row) => ids.has(row.class_id));
};

const activeOf = (data: DemoData) => data.semesters.find((row) => row.is_active)!;
const currentClasses = (data: DemoData) => data.classes.filter((row) => row.semester_id === activeOf(data).id);
const currentEnrollments = (data: DemoData) => {
  const ids = new Set(currentClasses(data).map((row) => row.id));
  return data.enrollments.filter((row) => ids.has(row.class_id));
};

/** Every graded result per student, as the app sees them. */
const attemptsOf = (data: DemoData) => {
  const classes = new Map(data.classes.map((row) => [row.id, row]));
  const courses = new Map(data.courses.map((row) => [row.id, row]));
  const semesters = new Map(data.semesters.map((row) => [row.id, row]));
  const grades = new Map(data.grades.map((row) => [row.enrollment_id, row]));
  const attempts = new Map<string, Attempt[]>(data.students.map((row) => [row.id, []]));
  for (const { id, student_id, class_id } of data.enrollments) {
    const grade = grades.get(id);
    if (!grade || grade.points === null) continue;
    const { course_id, semester_id } = classes.get(class_id)!;
    attempts.get(student_id)!.push({
      courseId: course_id,
      sks: courses.get(course_id)!.sks,
      points: grade.points,
      semesterStartsOn: semesters.get(semester_id)!.starts_on,
    });
  }
  // An MBKM gives its grades to the courses it replaced.
  const mbkm = new Map(data.mbkm.map((row) => [row.id, row]));
  for (const { mbkm_id, course_id, points } of data.mbkm_courses) {
    if (points === null) continue;
    const { student_id, semester_id } = mbkm.get(mbkm_id)!;
    attempts.get(student_id)!.push({
      courseId: course_id,
      sks: courses.get(course_id)!.sks,
      points,
      semesterStartsOn: semesters.get(semester_id)!.starts_on,
    });
  }
  return attempts;
};
const krsClassesOf = (data: DemoData) =>
  new Map(
    currentClasses(data).map((row): [string, KrsClass] => {
      const course = data.courses.find(({ id }) => id === row.course_id)!;
      return [
        row.id,
        {
          id: row.id,
          courseId: course.id,
          sks: course.sks,
          isRequired: course.is_required,
          kind: course.kind,
          requires: data.course_prerequisites.flatMap((p) => (p.course_id === course.id ? [p.required_course_id] : [])),
          meetings: data.class_meetings
            .filter(({ class_id }) => class_id === row.id)
            .map((meeting) => ({ weekday: meeting.weekday, startTime: meeting.start_time, endTime: meeting.end_time })),
          capacity: row.capacity,
          taken: 0,
        },
      ];
    }),
  );

const today = (moment: string) => jakartaDate(new Date(moment));

type Timed = DemoData["class_sessions"][number];
const clashes = (sessions: Timed[]) => {
  const sorted = sessions
    .filter((row) => row.status === "scheduled")
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  return sorted.filter((row, index) => index > 0 && row.starts_at < sorted[index - 1]!.ends_at);
};

describe.each(cases)("on $name, period $period", ({ moment, period }) => {
  const data = build(moment, period);
  const today = jakartaDate(new Date(moment));
  const active = data.semesters.find((row) => row.is_active)!;

  it("has the planned size", () => {
    expect(data.faculties).toHaveLength(2);
    expect(data.study_programs).toHaveLength(4);
    expect(data.lecturers).toHaveLength(12);
    expect(data.students).toHaveLength(99);
    // 24 with the thesis, and one each for Kerja Praktik and KKN. A semester antara only has a few retakes.
    expect(currentClasses(data)).toHaveLength(
      // In a ganjil the newest students have seven classes of their own.
      period === "antara" ? 7 : activeOf(data).term === "ganjil" ? 33 : 26,
    );
  });

  it("puts today in the right week of a semester that starts on a Monday", () => {
    expect(weekdayOf(active.starts_on)).toBe(1);
    expect(weekNumber(active.starts_on, today)).toBe(PERIOD_WEEK[period]);
    if (period === "antara") {
      const [ganjil, genap, antara] = data.semesters.slice(-3);
      expect([ganjil, genap, antara].map((row) => row!.term)).toEqual(["ganjil", "genap", "antara"]);
      expect(new Set([ganjil, genap, antara].map((row) => row!.academic_year)).size).toBe(1);
      expect(antara!.is_active).toBe(true);
      expect(daysBetween(genap!.ends_on, antara!.starts_on)).toBe(1);
    } else {
      expect(active.term).toBe(Number(active.starts_on.slice(5, 7)) >= 7 ? "ganjil" : "genap");
      expect(data.semesters.slice(-2).map((row) => row.term)).toEqual(["ganjil", "genap"]);
      expect(new Set(data.semesters.slice(-2).map((row) => row.academic_year)).size).toBe(1);
    }
    expect(new Set(data.semesters.map((row) => `${row.academic_year} ${row.term}`)).size).toBe(data.semesters.length);
    const starts = data.semesters.map((row) => row.starts_on);
    expect(starts).toEqual([...starts].sort());
  });

  it("has the KRS window open only in the KRS period", () => {
    const now = new Date(moment).toISOString();
    expect(active.krs_opens_at <= now && now < active.krs_closes_at).toBe(period === "krs");
  });

  it("gives the demo student and lecturer something today", () => {
    const student = studentOf(data, accounts.student);
    const isToday = (row: Timed) => row.status === "scheduled" && jakartaDate(new Date(row.starts_at)) === today;
    if (period === "krs") {
      expect(currentEnrollments(data).some((row) => row.student_id === student.id)).toBe(false);
      expect(data.class_sessions.every((row) => row.starts_at > new Date(moment).toISOString())).toBe(true);
      return;
    }
    const type = { normal: "lecture", uts: "uts", uas: "uas", antara: "lecture" }[period];
    const forStudent = sessionsOfStudent(data, student.id).filter(isToday);
    const forLecturer = sessionsOfLecturer(data, lecturerOf(data).id).filter(isToday);
    expect(forStudent.length).toBeGreaterThan(0);
    expect(forLecturer.length).toBeGreaterThan(0);
    expect([...forStudent, ...forLecturer].every((row) => row.type === type)).toBe(true);
    expect(forStudent.some((row) => forLecturer.includes(row))).toBe(true);
  });

  it("never puts a student, lecturer, or room in two places at once", () => {
    for (const student of data.students) expect(clashes(sessionsOfStudent(data, student.id))).toEqual([]);
    for (const lecturer of data.lecturers) expect(clashes(sessionsOfLecturer(data, lecturer.id))).toEqual([]);
    for (const room of new Set(data.class_sessions.map((row) => row.room))) {
      if (room) expect(clashes(data.class_sessions.filter((row) => row.room === room))).toEqual([]);
    }
  });

  it("gives every regular class 16 sessions with UTS at 8 and UAS at 16, and the others none", () => {
    for (const row of currentClasses(data)) {
      const course = data.courses.find(({ id }) => id === row.course_id)!;
      const sessions = data.class_sessions.filter((session) => session.class_id === row.id);
      expect(sessions.map(({ number }) => number)).toEqual(
        course.kind !== "regular" ? [] : Array.from({ length: 16 }, (_, index) => index + 1),
      );
      expect(sessions.filter(({ type }) => type === "uts").map(({ number }) => number)).toEqual(
        sessions.length ? [8] : [],
      );
      expect(sessions.every(({ mode, room, meeting_url }) => (mode === "online" ? meeting_url : room))).toBe(true);
    }
  });

  it("puts the demo students in the right semester", () => {
    const year = Number(active.academic_year.slice(0, 4));
    const semesterOf = (profile: string) => studentSemester(studentOf(data, profile).entry_year, year, active.term);
    expect(semesterOf(accounts.student)).toBe(active.term === "ganjil" ? 5 : 4);
    expect(semesterOf(accounts.finalStudent)).toBe({ ganjil: 7, genap: 8, antara: 6 }[active.term]);
    expect(studentOf(data, accounts.student).advisor_id).toBe(lecturerOf(data).id);
  });

  it("covers the academic year around today in the calendar", () => {
    const days = data.calendar_items.flatMap((item) => [item.starts_on, item.ends_on]).sort();
    expect(days[0]! <= today && today <= days.at(-1)!).toBe(true);
    expect(new Set(data.calendar_items.map((item) => item.kind)).size).toBe(9);
    expect(data.calendar_items.every((item) => item.starts_on <= item.ends_on)).toBe(true);
    const holidays = data.calendar_items.filter((item) => item.kind === "holiday").map((item) => item.starts_on);
    expect(new Set(holidays).size).toBe(holidays.length);
  });

  it("has finished and graded every earlier semester", () => {
    const attempts = attemptsOf(data);
    const now = new Date(moment).toISOString();
    // A thesis or an internship is graded on its own, and may take more than one semester.
    const regular = new Set(data.courses.filter(({ kind }) => kind === "regular").map(({ id }) => id));
    const past = data.classes.filter((row) => row.semester_id !== active.id && regular.has(row.course_id));
    expect(past.every((row) => row.grades_published_at! < now)).toBe(true);
    expect(currentClasses(data).every((row) => row.grades_published_at === null)).toBe(true);
    const pastIds = new Set(past.map(({ id }) => id));
    const finished = data.theses.filter(({ status }) => status === "finished").map((row) => row.student_id);
    expect(data.grades.filter(({ final_score }) => final_score !== null)).toHaveLength(
      data.enrollments.filter((row) => pastIds.has(row.class_id)).length +
        finished.length +
        data.internships.filter(({ status }) => status === "finished").length,
    );

    const year = Number(active.academic_year.slice(0, 4));
    for (const student of data.students) {
      const semesters = new Set(attempts.get(student.id)!.map((row) => row.semesterStartsOn));
      // A semester antara comes after a genap that is over, except for who was away or has no MBKM grades yet.
      const isShort = active.term === "antara";
      const isAway = isShort && ["on_leave", "inactive"].includes(student.status);
      const isUngraded = isShort && data.mbkm.some((row) => row.student_id === student.id && row.status === "active");
      const over = studentSemester(student.entry_year, year, active.term) - (isShort ? 0 : 1);
      const planned = Math.min(over, 7) - (isAway || isUngraded ? 1 : 0);
      expect(semesters.size).toBe(planned + (finished.includes(student.id) ? 1 : 0));
    }
  });

  it("gives the demo student a failed course, a C to improve, and room to take both", () => {
    if (period === "antara") return;
    const student = studentOf(data, accounts.student);
    const attempts = attemptsOf(data).get(student.id)!;
    const standings = [...krsClassesOf(data).values()].map((row) => courseStanding(row, attempts));
    expect(standings.filter((standing) => standing === "must_retake")).toHaveLength(1);
    expect(standings.filter((standing) => standing === "can_improve").length).toBeGreaterThanOrEqual(1);
    expect(sksLimit(previousGpa(attempts, active.starts_on))).toBe(24);

    // Improving the C clashes with the main class, which the student already chose. Retaking is always possible.
    const classes = krsClassesOf(data);
    const krsId = data.krs.find((row) => row.student_id === student.id)!.id;
    const chosen = data.krs_items.filter((row) => row.krs_id === krsId).map((row) => classes.get(row.class_id)!);
    const improvable = [...classes.values()].filter((row) => courseStanding(row, attempts) === "can_improve");
    const problems = improvable.flatMap((row) => krsProblems(row, { attempts, chosen, limit: 30 }));
    expect(problems.some(({ code }) => code === "clash")).toBe(true);
    const retake = [...classes.values()].find((row) => courseStanding(row, attempts) === "must_retake")!;
    expect(krsProblems(retake, { attempts, chosen, limit: 24 })).toEqual([]);
  });

  it("has a thesis for every step, with rows that the database accepts", () => {
    const studentOfThesis = new Map(data.theses.map((row) => [row.id, row.student_id]));
    const enrollments = new Map(data.enrollments.map((row) => [row.id, row]));
    for (const row of data.thesis_enrollments) {
      expect(enrollments.get(row.enrollment_id)!.student_id).toBe(studentOfThesis.get(row.thesis_id));
    }
    for (const thesis of data.theses) {
      const supervisors = data.thesis_supervisors.filter((row) => row.thesis_id === thesis.id);
      const logs = data.thesis_guidance_logs.filter((row) => row.thesis_id === thesis.id);
      const confirmed = logs.filter(({ status }) => status === "confirmed").length;
      expect(supervisors.length > 0).toBe(!["submitted", "returned"].includes(thesis.status));
      expect(new Set(logs.map((row) => `${row.supervisor_id} ${row.met_on}`)).size).toBe(logs.length);
      for (const { met_on } of logs) {
        expect(met_on >= jakartaDate(new Date(thesis.created_at)) && met_on <= today).toBe(true);
      }
      if (["submitted", "returned", "guidance"].includes(thesis.status)) continue;
      // Nobody skipped a step to get to the sidang.
      expect(confirmed).toBeGreaterThanOrEqual(8);
      expect(thesis.seminar_passed_at).not.toBeNull();
      expect(supervisors.every((row) => row.defense_approved_at !== null)).toBe(true);
    }

    const steps = new Set(data.theses.map(({ status }) => status));
    const hasStarters = period !== "krs" && period !== "antara";
    expect(THESIS_STATUSES.filter((status) => !steps.has(status))).toEqual(hasStarters ? [] : ["submitted"]);
    const waiting = data.theses.filter(({ status }) => status === "defense").map(({ id }) => id);
    const resultsOf = (id: string) =>
      data.thesis_defenses.filter((row) => row.thesis_id === id).map((row) => row.result);
    const results = waiting.map(resultsOf);
    expect(results).toContainEqual([]);
    expect(results).toContainEqual([null]);
    expect(results).toContainEqual(["failed"]);
  });

  it("never puts someone in two places during a sidang", () => {
    const classes = new Map(data.classes.map((row) => [row.id, row]));
    for (const defense of data.thesis_defenses) {
      const overlaps = (other: { starts_at: string; ends_at: string }) =>
        other.starts_at < defense.ends_at && other.ends_at > defense.starts_at;
      const panelOf = (id: string) =>
        data.thesis_scores.filter((row) => row.defense_id === id).map((row) => row.lecturer_id);
      const panel = panelOf(defense.id);
      expect(new Set(panel).size).toBe(panel.length);
      const others = data.thesis_defenses.filter((other) => other !== defense && overlaps(other));
      expect(others.flatMap(({ id }) => panelOf(id)).filter((id) => panel.includes(id))).toEqual([]);
      const sessions = data.class_sessions.filter(overlaps);
      expect(sessions.filter((row) => panel.includes(classes.get(row.class_id)!.lecturer_id))).toEqual([]);
    }
  });

  it("gives results that match the scores, and grades only a finished thesis", () => {
    const thesisCourse = data.courses.find(({ kind }) => kind === "thesis")!.id;
    const thesisClasses = new Set(data.classes.filter((row) => row.course_id === thesisCourse).map(({ id }) => id));
    const enrollments = new Set(data.enrollments.filter((row) => thesisClasses.has(row.class_id)).map(({ id }) => id));
    for (const defense of data.thesis_defenses.filter(({ result }) => result !== null)) {
      const scores = (role: string) =>
        data.thesis_scores.filter((row) => row.defense_id === defense.id && row.role === role).map((row) => row.score);
      const total = defenseScore(scores("supervisor"), scores("examiner"))!;
      expect(possibleResults(total)).toContain(defense.result);
    }
    const graded = data.grades.filter((row) => enrollments.has(row.enrollment_id));
    expect(graded).toHaveLength(data.theses.filter(({ status }) => status === "finished").length);
  });

  const now = new Date(moment);
  const factsOf = (student: DemoData["students"][number]) => {
    const attempts = attemptsOf(data).get(student.id) ?? [];
    const best = bestAttempts(attempts);
    const thesis = data.theses.find((row) => row.student_id === student.id);
    const isClear = (kind: string) =>
      data.graduation_clearances.some((row) => row.student_id === student.id && row.kind === kind && row.is_cleared);
    const events = data.event_registrations.filter(
      (row) => row.profile_id === student.profile_id && row.checked_in_at !== null,
    ).length;
    const claims = data.activity_claims.filter((row) => row.student_id === student.id && row.status === "approved");
    return {
      passedSks: passedSks(attempts),
      gpa: cumulativeGpa(attempts),
      missing: data.courses
        .filter((row) => row.study_program_id === student.study_program_id)
        .filter(({ id }) => !isPassed(best.get(id)?.points ?? 0)).length,
      thesis: thesis?.status ?? null,
      points: events * EVENT_POINTS + claims.reduce((sum, { points }) => sum + points, 0),
      billsPaid: data.bills.every((row) => row.student_id !== student.id || row.paid_at !== null),
      hasThesisFile: thesis?.final_file_path != null,
      library: isClear("library"),
      lab: isClear("lab"),
    };
  };

  it("has a demo account and one more who can graduate, and six who have", () => {
    const ready = data.students.filter((student) => isReadyToGraduate(factsOf(student)));
    expect(ready.map(({ status }) => status).sort()).toEqual([
      ...Array.from({ length: 2 }, () => "active"),
      ...Array.from({ length: 6 }, () => "graduated"),
    ]);
    const candidate = studentOf(data, accounts.graduate);
    expect(ready).toContain(candidate);
    expect(data.graduation_registrations.some((row) => row.student_id === candidate.id)).toBe(false);
    const waiting = data.graduation_registrations.filter(({ status }) => status === "submitted");
    expect(waiting.map(({ student_id }) => student_id)).toEqual([
      ready.find((row) => row.status === "active" && row !== candidate)!.id,
    ]);
    // Someone else meets everything except the thesis and one clearance.
    const almost = data.graduation_clearances.find((row) => !row.is_cleared)!;
    const facts = factsOf(data.students.find(({ id }) => id === almost.student_id)!);
    expect(facts).toMatchObject({ thesis: "final", library: false, lab: true });
  });

  it("keeps the result of a yudisium as the grades gave it, and a wisuda that is still open", () => {
    const approved = data.graduation_registrations.filter(({ status }) => status === "approved");
    expect(approved).toHaveLength(6);
    for (const row of approved) {
      const student = data.students.find(({ id }) => id === row.student_id)!;
      const { passedSks: sks, gpa } = factsOf(student);
      expect(student.status).toBe("graduated");
      expect([row.passed_sks, row.gpa]).toEqual([sks, gpa]);
      expect(row.predicate).toBe(predicateOf({ gpa: gpa!, semesters: row.semesters!, hasFailed: false }));
      expect(Date.parse(row.decided_at!)).toBeLessThan(now.getTime());
      const period = data.graduation_periods.find(({ id }) => id === row.period_id)!;
      expect(row.created_at > period.opens_at && row.decided_at! < period.closes_at).toBe(true);
      const thesis = data.theses.find((item) => item.student_id === student.id)!;
      const defense = data.thesis_defenses.find((item) => item.thesis_id === thesis.id)!;
      expect(defense.ends_at < row.created_at).toBe(true);
    }
    const open = data.graduation_periods.filter(
      (row) => periodState({ opensAt: row.opens_at, closesAt: row.closes_at }, now) === "open",
    );
    expect(open.map(({ semester_id }) => semester_id)).toEqual([data.semesters.find((row) => row.is_active)!.id]);
    const [ceremony] = data.ceremonies;
    expect(Date.parse(ceremony!.registration_closes_at)).toBeGreaterThan(now.getTime());
    expect(new Set(data.ceremony_registrations.map(({ seat_number }) => seat_number)).size).toBe(3);
    expect(data.tracer_responses.length).toBeGreaterThanOrEqual(MIN_TRACER_RESPONSES);
    expect(data.tracer_responses).toHaveLength(data.tracer_receipts.length);
  });

  it("never sends or decides a proof in the future, and leaves some for the demo lecturer", () => {
    const lecturer = lecturerOf(data).id;
    for (const row of data.activity_claims) {
      expect(row.held_on <= today).toBe(true);
      expect(Date.parse(row.decided_at ?? row.created_at)).toBeLessThanOrEqual(now.getTime());
      expect((row.status === "pending") === (row.decided_at === null)).toBe(true);
    }
    const pending = data.activity_claims.filter(({ status }) => status === "pending");
    expect(pending).toHaveLength(3);
    for (const { student_id } of pending)
      expect(data.students.find(({ id }) => id === student_id)!.advisor_id).toBe(lecturer);
  });

  it("gives the final-year demo student and the demo lecturer something to do today", () => {
    const student = studentOf(data, accounts.finalStudent);
    const lecturer = lecturerOf(data).id;
    const thesis = data.theses.find((row) => row.student_id === student.id);
    // The semester has not started, so the thesis is still a choice in the KRS.
    if (period === "krs" || period === "antara") return expect(thesis).toBeUndefined();
    expect(data.thesis_supervisors.some((row) => row.thesis_id === thesis!.id && row.lecturer_id === lecturer)).toBe(
      true,
    );
    if (period === "uas") {
      const defense = data.thesis_defenses.find((row) => row.thesis_id === thesis!.id)!;
      expect(jakartaDate(new Date(defense.starts_at))).toBe(today);
      return expect(defense.result).toBeNull();
    }
    expect(thesis!.status).toBe("guidance");
    const waiting = data.thesis_guidance_logs.filter((row) => row.thesis_id === thesis!.id && row.status === "pending");
    expect(waiting.map((row) => [row.met_on, row.supervisor_id])).toEqual([[today, lecturer]]);
  });

  it("lets the final-year demo student take the thesis", () => {
    const attempts = attemptsOf(data).get(studentOf(data, accounts.finalStudent).id)!;
    expect(passedSks(attempts)).toBeGreaterThanOrEqual(120);
    expect(cumulativeGpa(attempts)).toBeGreaterThanOrEqual(2);
    // It waits for the next ganjil.
    if (period === "antara") return;
    const thesis = [...krsClassesOf(data).values()].find(({ kind }) => kind === "thesis")!;
    expect(krsProblems(thesis, { attempts, chosen: [], limit: 24 })).toEqual([]);
  });

  it("shows the final-year student a course that was failed and passed later", () => {
    const attempts = attemptsOf(data).get(studentOf(data, accounts.finalStudent).id)!;
    const [repeated, ...others] = repeatedCourses(attempts);
    expect(others).toEqual([]);
    expect(repeated!.map(({ points }) => isPassed(points))).toEqual([false, true]);
    expect(blockedCourses(attempts, [])).toEqual([]);
  });

  it("has an advisee of the demo lecturer with a low IPS, and only one", () => {
    const lecturer = data.lecturers.find((row) => row.profile_id === accounts.lecturer)!;
    const attempts = attemptsOf(data);
    const low = data.students.filter(
      (row) => row.advisor_id === lecturer.id && isLowGpa(semesterSummaries(attempts.get(row.id)!).at(-1)?.gpa ?? null),
    );
    expect(low).toHaveLength(1);
  });

  it("has no KRS that breaks a rule", () => {
    const attempts = attemptsOf(data);
    const classes = krsClassesOf(data);
    const holders = new Map<string, number>();
    for (const row of data.krs) {
      const chosen = data.krs_items.filter((item) => item.krs_id === row.id).map((item) => classes.get(item.class_id)!);
      const isShort = active.term === "antara";
      const limit = isShort
        ? SHORT_SEMESTER_SKS
        : sksLimit(previousGpa(attempts.get(row.student_id)!, active.starts_on));
      for (const item of chosen) {
        expect(krsProblems(item, { attempts: attempts.get(row.student_id)!, chosen, limit, isShort })).toEqual([]);
        if (row.status !== "submitted" && row.status !== "approved") continue;
        holders.set(item.id, (holders.get(item.id) ?? 0) + 1);
      }
      const enrolled = currentEnrollments(data).filter(({ student_id }) => student_id === row.student_id);
      expect(enrolled.map(({ class_id }) => class_id).sort()).toEqual(
        row.status === "approved" ? chosen.map(({ id }) => id).sort() : [],
      );
    }
    for (const [id, count] of holders) expect(count).toBeLessThanOrEqual(classes.get(id)!.capacity);
  });

  it("has a queue for one full class while KRS is open, and nobody in it breaks a rule", () => {
    if (period !== "krs") return expect(data.class_waitlist).toEqual([]);
    expect(data.class_waitlist).toHaveLength(2);
    const [classId] = new Set(data.class_waitlist.map(({ class_id }) => class_id));
    const holding = data.krs.filter(({ status }) => status === "submitted" || status === "approved");
    const taken = data.krs_items.filter(
      ({ class_id, krs_id }) => class_id === classId && holding.some(({ id }) => id === krs_id),
    ).length;
    const classes = krsClassesOf(data);
    const wanted = { ...classes.get(classId!)!, taken };
    expect(taken).toBe(wanted.capacity);
    // The demo lecturer can free a seat by sending back a KRS.
    const advisees = data.students.filter((row) => row.advisor_id === lecturerOf(data).id).map((row) => row.id);
    expect(
      holding.some(
        ({ id, status, student_id }) =>
          status === "submitted" &&
          advisees.includes(student_id) &&
          data.krs_items.some(({ krs_id, class_id }) => krs_id === id && class_id === classId),
      ),
    ).toBe(true);
    // Both people in the queue have sent their KRS, and the demo student can still join.
    const student = studentOf(data, accounts.student).id;
    for (const id of [...data.class_waitlist.map(({ student_id }) => student_id), student]) {
      const krs = data.krs.find(({ student_id }) => student_id === id)!;
      expect(krs.status).toBe(id === student ? "draft" : "submitted");
      const attempts = attemptsOf(data).get(id)!;
      const chosen = data.krs_items.filter(({ krs_id }) => krs_id === krs.id).map((row) => classes.get(row.class_id)!);
      const limit = sksLimit(previousGpa(attempts, active.starts_on));
      expect(canWait(krsProblems(wanted, { attempts, chosen, limit }))).toBe(true);
    }
  });

  it("has a plan for the demo student that shows each kind of warning", () => {
    const student = studentOf(data, accounts.student);
    expect(data.course_plans.every(({ student_id }) => student_id === student.id)).toBe(true);
    expect(new Set(data.course_plans.map(({ course_id }) => course_id)).size).toBe(data.course_plans.length);
    const number = active.term === "ganjil" ? 5 : 4;
    const taking = period === "krs" ? [] : currentEnrollments(data).filter((row) => row.student_id === student.id);
    const facts = {
      courses: data.courses
        .filter(({ study_program_id }) => study_program_id === student.study_program_id)
        .map((row) => ({
          id: row.id,
          sks: row.sks,
          isRequired: row.is_required,
          kind: row.kind,
          recommendedSemester: row.recommended_semester,
          requires: data.course_prerequisites.flatMap((p) => (p.course_id === row.id ? [p.required_course_id] : [])),
        })),
      attempts: attemptsOf(data).get(student.id)!,
      current: {
        semester: number,
        courseIds: taking.map(({ class_id }) => data.classes.find(({ id }) => id === class_id)!.course_id),
        isShort: active.term === "antara",
      },
      from: period === "krs" ? number : number + 1,
    };
    const saved = data.course_plans.map((row) => ({
      courseId: row.course_id,
      semester: row.semester,
      expected: row.expected_letter,
    }));
    // Nothing in it is passed or over already.
    expect(currentPlan(saved, facts)).toHaveLength(saved.length);
    const { semesters, missing } = projectPlan(currentPlan(saved, facts), facts);
    const codes = semesters.flatMap(({ courses }) =>
      courses.flatMap(({ problems }) => problems.map(({ code }) => code)),
    );
    expect(new Set(codes)).toEqual(new Set(["not_offered", "prerequisite_missing"]));
    expect(missing).toHaveLength(2);
    for (const { sks, limit } of semesters) expect(sks).toBeLessThanOrEqual(limit);
  });

  it("has KRS in the states that fit the period", () => {
    const statuses = new Set(data.krs.map((row) => row.status));
    if (period !== "krs") return expect([...statuses]).toEqual(["approved"]);
    expect(statuses.size).toBe(4);
    expect(data.krs.find((row) => row.student_id === studentOf(data, accounts.student).id)!.status).toBe("draft");
    const advisees = data.students.filter((row) => row.advisor_id === lecturerOf(data).id).map((row) => row.id);
    const waiting = data.krs.filter((row) => row.status === "submitted" && advisees.includes(row.student_id));
    expect(waiting.length).toBeGreaterThanOrEqual(3);
    for (const row of data.krs.filter(({ submitted_at }) => submitted_at)) {
      expect(Date.parse(row.submitted_at!)).toBeGreaterThan(Date.parse(active.krs_opens_at));
      expect(Date.parse(row.reviewed_at ?? row.submitted_at!)).toBeLessThan(new Date(moment).getTime());
    }
  });

  it("only refers to rows that exist, with unique IDs", () => {
    const everything = Object.values(data).flat() as { id: string }[];
    const ids = new Set(everything.map((row) => row.id));
    expect(ids.size).toBe(everything.length);
    const known = new Set([...ids, ...Object.values(accounts)]);
    for (const row of everything) {
      for (const [key, value] of Object.entries(row)) {
        if (key.endsWith("_id") && value !== null) expect(known.has(value as string), `${key} ${value}`).toBe(true);
      }
    }
  });
});

describe("demo data", () => {
  const data = build(MOMENTS["a weekday"], "normal");

  it("is repeatable, and different for another seed", () => {
    expect(build(MOMENTS["a weekday"], "normal")).toEqual(data);
    expect(build(MOMENTS["a weekday"], "normal", 2)).not.toEqual(data);
  });

  it("uses only fake contacts and links", () => {
    expect(data.profiles.every((row) => row.email.endsWith("@example.com"))).toBe(true);
    expect(new Set(data.profiles.map((row) => row.email)).size).toBe(data.profiles.length);
    const links = data.class_sessions.flatMap((row) => row.meeting_url ?? []);
    expect(links.length).toBeGreaterThan(0);
    expect(links.every((link) => new URL(link).hostname.endsWith(".example.com"))).toBe(true);
  });

  it("has a full class, a nearly full one, and never more students than seats", () => {
    const free = data.classes.map(
      (row) => row.capacity - data.enrollments.filter(({ class_id }) => class_id === row.id).length,
    );
    expect(Math.min(...free)).toBe(0);
    expect(free).toContain(1);
  });

  it("includes students on leave and inactive, who have no classes now", () => {
    for (const status of ["on_leave", "inactive"]) {
      const student = data.students.find((row) => row.status === status)!;
      expect(currentEnrollments(data).some((row) => row.student_id === student.id)).toBe(false);
      expect(data.krs.some((row) => row.student_id === student.id)).toBe(false);
    }
  });

  it("keeps the demo student at 24 SKS or less, including a retake from an earlier semester", () => {
    const student = studentOf(data, accounts.student);
    const taken = currentEnrollments(data)
      .filter((row) => row.student_id === student.id)
      .map((row) => data.classes.find(({ id }) => id === row.class_id)!.course_id)
      .map((id) => data.courses.find((course) => course.id === id)!);
    expect(taken.reduce((sum, course) => sum + course.sks, 0)).toBeLessThanOrEqual(24);
    expect(taken.some((course) => course.recommended_semester < 5)).toBe(true);
  });

  it("shows a moved and a cancelled session to the demo student", () => {
    const sessions = sessionsOfStudent(data, studentOf(data, accounts.student).id);
    const now = new Date(MOMENTS["a weekday"]).toISOString();
    expect(sessions.some((row) => row.status === "cancelled" && row.starts_at > now)).toBe(true);
    expect(sessions.some((row) => row.original_starts_at && row.starts_at > now)).toBe(true);
    expect(
      sessions.every((row) => (row.original_starts_at || row.status === "cancelled" ? row.change_reason : true)),
    ).toBe(true);
  });
});

describe("curriculum", () => {
  it("adds up to 144 SKS for Informatics", () => {
    const total = COURSES.filter(({ code }) => code.startsWith("IF")).reduce((sum, course) => sum + course.sks, 0);
    expect(total).toBe(144);
  });

  it("only requires courses from earlier semesters, and names everything in three languages", () => {
    const semester = new Map(COURSES.map((course) => [course.code, course.semester]));
    for (const course of COURSES) {
      for (const required of course.requires) expect(semester.get(required), required).toBeLessThan(course.semester);
      expect(Object.values(course.name).every(Boolean)).toBe(true);
    }
    expect(semester.size).toBe(COURSES.length);
  });
});

describe.each(cases)("materials and assignments on $name, period $period", ({ moment, period }) => {
  const data = build(moment, period);
  const time = new Date(moment).getTime();
  const student = studentOf(data, accounts.student);
  const classOf = new Map(data.classes.map((row) => [row.id, row]));
  const mine = new Set(
    currentEnrollments(data).flatMap((row) => (row.student_id === student.id ? [row.class_id] : [])),
  );
  const teaches = (classId: string) => classOf.get(classId)!.lecturer_id === lecturerOf(data).id;
  const submissionsOf = (id: string) => data.submissions.filter((row) => row.assignment_id === id);
  const reviewed = new Set(data.submission_reviews.map((row) => row.submission_id));

  it("starts empty in the KRS period, except for announcements and notifications", () => {
    expect(data.announcements.length).toBeGreaterThanOrEqual(2);
    const told = (profile: string) => data.notifications.filter((row) => row.profile_id === profile && !row.read_at);
    expect(told(accounts.lecturer).length).toBeGreaterThan(0);
    if (period === "krs") {
      const learning = [
        data.materials,
        data.material_views,
        data.assignments,
        data.submissions,
        data.submission_reviews,
      ];
      expect(learning.every((rows) => rows.length === 0)).toBe(true);
      expect(told(accounts.lecturer).some((row) => row.message_key === "krs_submitted")).toBe(true);
    } else {
      expect(told(accounts.student).some((row) => row.message_key === "assignment_posted")).toBe(true);
    }
  });

  it("has nothing from the future, and every date in order", () => {
    const sessions = new Map(data.class_sessions.map((row) => [row.id, row]));
    for (const row of data.materials) {
      expect(Date.parse(row.created_at)).toBeLessThan(time);
      if (row.is_published) expect(Date.parse(sessions.get(row.session_id)!.starts_at)).toBeLessThan(time);
    }
    const assignments = new Map(data.assignments.map((row) => [row.id, row]));
    for (const row of data.assignments) {
      expect(Date.parse(row.created_at)).toBeLessThan(time);
      expect(row.due_at > row.created_at).toBe(true);
      if (row.scores_published_at) expect(Date.parse(row.scores_published_at)).toBeLessThan(time);
    }
    for (const row of data.submissions) {
      const { created_at, due_at, allow_late } = assignments.get(row.assignment_id)!;
      expect(Date.parse(row.submitted_at)).toBeLessThanOrEqual(time);
      expect(row.submitted_at > created_at).toBe(true);
      if (!allow_late) expect(row.submitted_at <= due_at).toBe(true);
    }
    for (const row of data.notifications) expect(Date.parse(row.created_at)).toBeLessThanOrEqual(time);
  });

  it("gives the demo accounts work at every stage", () => {
    if (period === "krs") return;
    const dueToday = data.assignments.filter(
      (row) =>
        mine.has(row.class_id) && jakartaDate(new Date(row.due_at)) === today(moment) && Date.parse(row.due_at) >= time,
    );
    expect(dueToday.some((row) => teaches(row.class_id))).toBe(true);
    expect(dueToday.every((row) => submissionsOf(row.id).every(({ student_id }) => student_id !== student.id))).toBe(
      true,
    );

    const toGrade = data.assignments.filter((row) => {
      const waiting = submissionsOf(row.id).filter(({ id }) => !reviewed.has(id));
      return teaches(row.class_id) && Date.parse(row.due_at) < time && !row.scores_published_at && waiting.length > 0;
    });
    expect(toGrade.length).toBeGreaterThan(0);
    const published = data.assignments.filter((row) => row.scores_published_at && mine.has(row.class_id));
    expect(published.length).toBeGreaterThan(0);
    for (const row of published) {
      const own = submissionsOf(row.id).find(({ student_id }) => student_id === student.id);
      expect(own && reviewed.has(own.id)).toBe(true);
    }
  });

  it("only has submissions from students of the class", () => {
    const enrolled = new Set(currentEnrollments(data).map((row) => `${row.class_id}/${row.student_id}`));
    const assignments = new Map(data.assignments.map((row) => [row.id, row.class_id]));
    for (const row of data.submissions) {
      expect(enrolled.has(`${assignments.get(row.assignment_id)}/${row.student_id}`)).toBe(true);
    }
    const pairs = data.submissions.map((row) => `${row.assignment_id}/${row.student_id}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });
});

describe.each(cases)("RPS and rubrics on $name, period $period", ({ moment, period }) => {
  const data = build(moment, period);
  const time = new Date(moment).getTime();
  const lecturer = lecturerOf(data);
  const activeId = data.semesters.find((row) => row.is_active)!.id;
  const regularCourses = new Set(data.courses.filter((row) => row.kind === "regular").map(({ id }) => id));
  const active = data.classes.filter((row) => row.semester_id === activeId && regularCourses.has(row.course_id));

  it("has an RPS for every class, except one to copy to and one draft", () => {
    const planned = new Map(data.class_syllabi.map((row) => [row.class_id, row]));
    const without = active.filter(({ id }) => !planned.has(id));
    expect(without).toHaveLength(1);
    expect(without[0]!.lecturer_id).toBe(lecturer.id);
    const source = active.find((row) => row.course_id === without[0]!.course_id && planned.has(row.id))!;
    expect(source.lecturer_id).toBe(lecturer.id);
    expect(planned.get(source.id)!.published_at).not.toBeNull();

    const drafts = data.class_syllabi.filter((row) => row.published_at === null);
    expect(drafts).toHaveLength(1);
    expect(active.find(({ id }) => id === drafts[0]!.class_id)!.lecturer_id).not.toBe(lecturer.id);
    expect(data.class_syllabi).toHaveLength(active.length - 1);
    expect(data.class_syllabi.every((row) => Date.parse(row.updated_at) <= time)).toBe(true);
  });

  it("plans every lecture of a published RPS, and no exam", () => {
    const sessions = new Map(data.class_sessions.map((row) => [row.id, row]));
    const plans = data.session_plans.map((row) => sessions.get(row.session_id)!);
    expect(plans.every((row) => row.type === "lecture")).toBe(true);
    for (const row of data.class_syllabi.filter(({ published_at }) => published_at)) {
      expect(plans.filter(({ class_id }) => class_id === row.class_id)).toHaveLength(14);
      const lectures = data.class_sessions.filter((item) => item.class_id === row.class_id && item.type === "lecture");
      expect(lectures.every(({ topic }) => topic)).toBe(true);
    }
  });

  it("has a class journal for every lecture that is over, except a few to write", () => {
    const sessions = new Map(data.class_sessions.map((row) => [row.id, row]));
    const written = new Set(data.session_journals.map((row) => row.session_id));
    expect(written.size).toBe(data.session_journals.length);
    for (const row of data.session_journals) {
      const session = sessions.get(row.session_id)!;
      expect([session.type, session.status]).toEqual(["lecture", "scheduled"]);
      expect(Date.parse(session.ends_at)).toBeLessThanOrEqual(Date.parse(row.updated_at));
      expect(Date.parse(row.updated_at)).toBeLessThanOrEqual(time);
      expect(row.taught).not.toMatch(/null|undefined/);
    }
    const missing = data.class_sessions.filter(
      (row) =>
        row.type === "lecture" && row.status === "scheduled" && Date.parse(row.ends_at) <= time && !written.has(row.id),
    );
    const classes = new Map(data.classes.map((row) => [row.id, row.lecturer_id]));
    const own = missing.filter(({ class_id }) => classes.get(class_id) === lecturer.id);
    expect([own.length, missing.length]).toEqual(period === "krs" ? [0, 0] : [1, 4]);
  });

  it("scores work with a rubric as the sum of its points", () => {
    if (period === "krs") {
      expect([data.rubric_criteria, data.rubric_scores].flat()).toEqual([]);
      return;
    }
    const assignments = [...new Set(data.rubric_criteria.map((row) => row.assignment_id))];
    expect(assignments.length).toBeGreaterThanOrEqual(2);
    const criteria = new Map(data.rubric_criteria.map((row) => [row.id, row]));
    const sum = (rows: readonly { points: number }[]) => rows.reduce((total, row) => total + row.points, 0);
    let exceptions = 0;
    for (const id of assignments) {
      expect(sum(data.rubric_criteria.filter((row) => row.assignment_id === id))).toBe(100);
      const work = new Set(data.submissions.filter((row) => row.assignment_id === id).map((row) => row.id));
      for (const review of data.submission_reviews.filter((row) => work.has(row.submission_id))) {
        const points = data.rubric_scores.filter((row) => row.review_id === review.id);
        expect(points.every((row) => criteria.get(row.criterion_id)!.assignment_id === id)).toBe(true);
        expect(points.every((row) => row.points >= 0 && row.points <= criteria.get(row.criterion_id)!.points)).toBe(
          true,
        );
        if (sum(points) !== review.score) exceptions += 1;
      }
    }
    // Only the one member who has another score than their group.
    expect(exceptions).toBe(1);
  });
});

describe("splitScore", () => {
  it.each([0, 1, 37, 62, 99, 100])("splits %i without going over a limit", (score) => {
    const limits = [40, 25, 20, 15];
    const points = splitScore(score, limits);
    expect(points.reduce((sum, value) => sum + value, 0)).toBe(score);
    expect(points.every((value, index) => value >= 0 && value <= limits[index]!)).toBe(true);
  });
});

describe.each(cases)("group projects on $name, period $period", ({ moment, period }) => {
  const data = build(moment, period);
  const time = new Date(moment).getTime();
  const student = studentOf(data, accounts.student);
  const projects = data.assignments.flatMap((row) => (row.group_mode ? [row] : []));
  const membersOf = (group: string) =>
    data.project_group_members.filter((row) => row.group_id === group).map((row) => row.student_id);
  const groupsOf = (assignment: string) => data.project_groups.filter((row) => row.assignment_id === assignment);

  if (period === "krs") {
    it("has none before classes start", () => {
      expect([projects, data.project_groups, data.project_group_members, data.group_tasks].flat()).toEqual([]);
    });
    return;
  }

  it("shows one project at every stage to the demo lecturer and student", () => {
    const mine = new Set(
      currentEnrollments(data).flatMap((row) => (row.student_id === student.id ? [row.class_id] : [])),
    );
    const taught = new Set(data.classes.filter((row) => row.lecturer_id === lecturerOf(data).id).map(({ id }) => id));
    expect(projects).toHaveLength(3);
    expect(projects.every((row) => mine.has(row.class_id) && taught.has(row.class_id))).toBe(true);
    const hasGroup = (id: string) =>
      data.project_group_members.some((row) => row.assignment_id === id && row.student_id === student.id);

    const forming = projects.find((row) => row.groups_close_at && Date.parse(row.groups_close_at) > time)!;
    expect(hasGroup(forming.id)).toBe(false);
    expect(groupsOf(forming.id).some(({ id }) => membersOf(id).length < forming.group_max)).toBe(true);

    const running = projects.find((row) => row.groups_close_at && Date.parse(row.groups_close_at) <= time)!;
    expect(Date.parse(running.due_at)).toBeGreaterThan(time);
    expect(hasGroup(running.id)).toBe(true);
    const own = groupsOf(running.id).find(({ id }) => membersOf(id).includes(student.id))!;
    expect(own.submitted_at).toBeNull();
    const tasks = data.group_tasks.filter((row) => row.group_id === own.id);
    expect(tasks.some((row) => row.done_at) && tasks.some((row) => !row.done_at)).toBe(true);
    expect(groupsOf(running.id).some((row) => row.submitted_at)).toBe(true);

    const graded = projects.find((row) => row.scores_published_at)!;
    expect(Date.parse(graded.scores_published_at!)).toBeLessThan(time);
    expect(hasGroup(graded.id)).toBe(true);
  });

  it("keeps every group within its rules", () => {
    const enrolled = new Set(currentEnrollments(data).map((row) => `${row.class_id}/${row.student_id}`));
    for (const project of projects) {
      const people = data.project_group_members.filter((row) => row.assignment_id === project.id);
      expect(new Set(people.map((row) => row.student_id)).size).toBe(people.length);
      expect(people.every((row) => enrolled.has(`${project.class_id}/${row.student_id}`))).toBe(true);
      const isForming = project.groups_close_at !== null && Date.parse(project.groups_close_at) > time;
      for (const group of groupsOf(project.id)) {
        const members = membersOf(group.id);
        expect(members.length).toBeLessThanOrEqual(project.group_max);
        expect(members.length).toBeGreaterThanOrEqual(isForming ? 1 : project.group_min);
        // One file for everyone.
        const work = data.submissions.filter(
          (row) => row.assignment_id === project.id && members.includes(row.student_id),
        );
        expect(work.map((row) => row.submitted_at)).toEqual(
          group.submitted_at ? members.map(() => group.submitted_at) : [],
        );
        if (group.submitted_by) expect(members).toContain(group.submitted_by);
      }
    }
    for (const task of data.group_tasks) {
      if (task.assignee_id) expect(membersOf(task.group_id)).toContain(task.assignee_id);
      expect(Date.parse(task.created_at)).toBeLessThan(time);
      if (task.done_at) expect(Date.parse(task.done_at)).toBeLessThan(time);
    }
  });
});

describe.each(cases)("discussions and messages on $name, period $period", ({ moment, period }) => {
  const data = build(moment, period);
  const time = new Date(moment).getTime();
  const questions = data.discussion_posts.filter((row) => row.title !== null);
  const answersOf = (id: string) => data.discussion_posts.filter((row) => row.parent_id === id);
  const lastOf = (id: string) => data.messages.filter((row) => row.conversation_id === id).at(-1)!;

  it("lets only the right people write, in order and in the past", () => {
    const profileOf = new Map(data.students.map((row) => [row.id, row.profile_id]));
    const teacherOf = new Map(data.lecturers.map((row) => [row.id, row.profile_id]));
    const inClass = (classId: string) => [
      teacherOf.get(data.classes.find((row) => row.id === classId)!.lecturer_id)!,
      ...data.enrollments.flatMap((row) => (row.class_id === classId ? [profileOf.get(row.student_id)!] : [])),
      ...data.assistant_applications.flatMap((row) =>
        row.status === "approved" &&
        data.assistant_vacancies.some(({ id, class_id }) => id === row.vacancy_id && class_id === classId)
          ? [profileOf.get(row.student_id)!]
          : [],
      ),
    ];
    const inGroup = (groupId: string) =>
      data.project_group_members.flatMap((row) => (row.group_id === groupId ? [profileOf.get(row.student_id)!] : []));
    const posts = new Map(data.discussion_posts.map((row) => [row.id, row]));
    const start = Date.parse(`${activeOf(data).starts_on}T00:00:00+07:00`);
    for (const row of data.discussion_posts) {
      expect(row.class_id ? inClass(row.class_id) : inGroup(row.group_id!)).toContain(row.author_id);
      expect(Date.parse(row.created_at)).toBeLessThan(time);
      if (row.class_id) expect(Date.parse(row.created_at)).toBeGreaterThan(start);
      if (row.parent_id)
        expect(Date.parse(posts.get(row.parent_id)!.created_at)).toBeLessThan(Date.parse(row.created_at));
      if (row.best_answer_id) expect(posts.get(row.best_answer_id)!.parent_id).toBe(row.id);
    }
    for (const talk of data.conversations) {
      expect(talk.first_id < talk.second_id).toBe(true);
      const lines = data.messages.filter((row) => row.conversation_id === talk.id);
      const times = lines.map((row) => Date.parse(row.created_at));
      expect(times).toEqual(times.toSorted((a, b) => a - b));
      expect(times.at(-1)).toBeLessThan(time);
      for (const row of lines) expect([talk.first_id, talk.second_id]).toContain(row.sender_id);
    }
  });

  it("always has an unread message for the lecturer, and a notification for each unread conversation", () => {
    const waiting = data.conversations.flatMap((talk) => {
      const last = lastOf(talk.id);
      const reader = last.sender_id === talk.first_id ? talk.second_id : talk.first_id;
      const readAt = reader === talk.first_id ? talk.first_read_at : talk.second_read_at;
      return Date.parse(readAt!) < Date.parse(last.created_at) ? [`${reader} ${last.sender_id}`] : [];
    });
    expect(waiting.some((pair) => pair.startsWith(accounts.lecturer))).toBe(true);
    expect(waiting.some((pair) => pair.startsWith(accounts.student))).toBe(period !== "krs");
    const told = data.notifications.filter((row) => row.message_key === "message_received");
    expect(told.map((row) => `${row.profile_id} ${row.href.split("/").at(-1)}`).sort()).toEqual(waiting.sort());
  });

  if (period === "krs") {
    it("has no discussions before classes start", () => expect(data.discussion_posts).toEqual([]));
    return;
  }

  it("has a question for every situation, and a thread in the group of the demo student", () => {
    expect(questions).toHaveLength(4);
    expect(questions.some((row) => row.best_answer_id)).toBe(true);
    expect(questions.some((row) => answersOf(row.id).length === 0)).toBe(true);
    const own = questions.find((row) => row.author_id === accounts.student)!;
    expect(own.best_answer_id).toBeNull();
    expect(answersOf(own.id).length).toBeGreaterThan(1);
    const student = studentOf(data, accounts.student).id;
    const groups = new Set(data.discussion_posts.flatMap((row) => (row.group_id ? [row.group_id] : [])));
    expect(data.project_group_members.some((row) => row.student_id === student && groups.has(row.group_id))).toBe(true);
  });
});

describe.each(cases)("attendance on $name, $period", ({ moment, period }) => {
  const data = build(moment, period);
  const now = Date.parse(moment);
  const sessions = new Map(data.class_sessions.map((row) => [row.id, row]));
  const enrolled = new Set(data.enrollments.map((row) => `${row.class_id} ${row.student_id}`));

  it("covers every student in every session that is over, and nothing else", () => {
    const over = data.class_sessions.filter(
      (row) => row.status === "scheduled" && period !== "krs" && Date.parse(row.ends_at) <= now,
    );
    expect(new Set(data.attendance_windows.map((row) => row.session_id))).toEqual(new Set(over.map(({ id }) => id)));
    expect(data.attendance.length === 0).toBe(over.length === 0);
    const expected = over.reduce(
      (sum, session) => sum + data.enrollments.filter((row) => row.class_id === session.class_id).length,
      0,
    );
    expect(data.attendance).toHaveLength(expected);
    expect(new Set(data.attendance.map((row) => `${row.session_id} ${row.student_id}`)).size).toBe(expected);
    for (const row of [...data.attendance, ...data.leave_requests]) {
      expect(enrolled.has(`${sessions.get(row.session_id)!.class_id} ${row.student_id}`)).toBe(true);
    }
  });

  it("agrees with the late limit, the leave requests, and the clock", () => {
    const windows = new Map(data.attendance_windows.map((row) => [row.session_id, row]));
    for (const row of data.attendance) {
      const window = windows.get(row.session_id)!;
      // Someone corrected by hand never checked in.
      if (row.status === "present" && row.method !== "manual") {
        expect(row.checked_in_at! <= window.late_after).toBe(true);
      }
      if (row.status === "late") expect(row.checked_in_at! > window.late_after).toBe(true);
      if (row.checked_in_at) expect(row.checked_in_at < window.closed_at).toBe(true);
      expect(row.method === "qr").toBe(row.checked_in_at !== null);
    }
    const key = (row: { session_id: string; student_id: string }) => `${row.session_id} ${row.student_id}`;
    const approved = data.leave_requests.filter(({ status }) => status === "approved").map(key);
    expect(approved.sort()).toEqual(
      data.attendance
        .filter(({ status }) => status === "excused")
        .map(key)
        .sort(),
    );
    for (const row of data.leave_requests) expect(Date.parse(row.created_at)).toBeLessThanOrEqual(now);
    for (const row of data.notifications) expect(Date.parse(row.created_at)).toBeLessThanOrEqual(now);
  });

  it("gives the demo lecturer a request to decide, and shows the limit", () => {
    if (period === "krs") return expect(data.leave_requests).toEqual([]);
    const lecturer = lecturerOf(data);
    const own = new Set(data.classes.filter((row) => row.lecturer_id === lecturer.id).map(({ id }) => id));
    const pending = data.leave_requests.filter(({ status }) => status === "pending");
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.every((row) => own.has(sessions.get(row.session_id)!.class_id))).toBe(true);

    const absences = new Map<string, number>();
    for (const row of data.attendance) {
      const session = sessions.get(row.session_id)!;
      if (row.status !== "absent" || session.type !== "lecture") continue;
      const key = `${session.class_id} ${row.student_id}`;
      absences.set(key, (absences.get(key) ?? 0) + 1);
    }
    const student = studentOf(data, accounts.student);
    const mine = [...absences].filter(([key]) => key.endsWith(student.id)).map(([, count]) => count);
    expect(Math.max(...mine)).toBe(2);
    expect(Math.max(...absences.values())).toBe(period === "uas" ? 4 : 3);
  });
});

describe.each(cases)("evaluations and changes on $name, $period", ({ moment, period }) => {
  const data = build(moment, period);
  const now = Date.parse(moment);
  const active = activeOf(data);
  const previous = data.semesters[data.semesters.indexOf(active) - 1]!;
  const classes = new Map(data.classes.map((row) => [row.id, row]));
  const enrolled = new Set(data.enrollments.map((row) => `${row.class_id} ${row.student_id}`));

  it("has one receipt for each answer, only from people in a class that can be evaluated", () => {
    const countBy = (rows: { class_id: string }[]) =>
      rows.reduce((found, { class_id }) => found.set(class_id, (found.get(class_id) ?? 0) + 1), new Map());
    expect(countBy(data.evaluation_receipts)).toEqual(countBy(data.evaluation_responses));
    const keys = data.evaluation_receipts.map((row) => `${row.class_id} ${row.student_id}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.every((key) => enrolled.has(key))).toBe(true);
    for (const id of countBy(data.evaluation_responses).keys()) {
      const { semester_id } = classes.get(id)!;
      expect(semester_id === previous.id || (semester_id === active.id && period === "uas")).toBe(true);
    }
  });

  it("keeps answers on the scale, and nothing in them that leads to a student", () => {
    for (const { id, class_id, ...answers } of data.evaluation_responses) {
      expect([id, class_id].every(Boolean)).toBe(true);
      expect(Object.keys(answers).sort()).toEqual(["clarity", "fairness", "preparation", "punctuality", "support"]);
      expect(Object.values(answers).every((value) => [1, 2, 3, 4, 5].includes(value))).toBe(true);
    }
  });

  it("leaves the demo student one class of last semester, and the demo lecturer results to read", () => {
    const student = studentOf(data, accounts.student).id;
    const answered = new Set(
      data.evaluation_receipts.filter(({ student_id }) => student_id === student).map(({ class_id }) => class_id),
    );
    const open = data.enrollments.filter(
      ({ student_id, class_id }) =>
        student_id === student && classes.get(class_id)!.semester_id === previous.id && !answered.has(class_id),
    );
    expect(open).toHaveLength(1);
    const lecturer = lecturerOf(data).id;
    const responses = data.classes
      .filter((row) => row.lecturer_id === lecturer && row.semester_id === previous.id)
      .map(({ id }) => data.evaluation_responses.filter(({ class_id }) => class_id === id).length);
    expect(Math.max(...responses)).toBeGreaterThanOrEqual(MIN_EVALUATION_RESPONSES);
  });

  it("logs changes that agree with the data, and none from the future", () => {
    const attendance = new Map(data.attendance.map((row) => [row.id, row]));
    const grades = new Map(data.grades.map((row) => [row.id, row]));
    const count = (action: string) => data.audit_logs.filter((row) => row.action === action).length;
    expect(count("attendance_corrected")).toBe(period === "krs" ? 0 : 4);
    expect(data.attendance.filter(({ method }) => method === "manual")).toHaveLength(count("attendance_corrected"));
    // One after reopening the class, and one after an appeal.
    expect([count("grades_reopened"), count("grade_changed")]).toEqual([1, 2]);
    for (const row of data.audit_logs) {
      expect(Date.parse(row.created_at)).toBeLessThanOrEqual(now);
      const after = row.after as Record<string, unknown> | null;
      if (row.entity === "attendance") {
        const { status, method, session_id, student_id } = attendance.get(row.entity_id)!;
        expect(after).toEqual({ status, session_id, student_id });
        expect(method).toBe("manual");
      }
      if (row.entity === "grade") expect(after!.uas).toBe(grades.get(row.entity_id)!.uas_score);
      if (row.entity === "class") expect(classes.has(row.entity_id)).toBe(true);
    }
  });
});

describe.each(cases)("letters, appeals, and consultations on $name, $period", ({ moment, period }) => {
  const data = build(moment, period);
  const now = Date.parse(moment);
  const active = activeOf(data);
  const demo = studentOf(data, accounts.student);
  const lecturer = lecturerOf(data);
  const advises = (id: string | null) => data.students.find((row) => row.id === id)?.advisor_id === lecturer.id;

  it("has a request at every step, from people who could send it", () => {
    const steps = data.service_requests.map(({ kind, status }) => `${kind} ${status}`).sort();
    expect(steps).toEqual([
      "active_letter admin",
      "active_letter approved",
      "internship_letter admin",
      "research_letter approved",
      // Nobody asks for cuti in a semester antara.
      ...(period === "antara" ? [] : ["study_leave admin", "study_leave advisor"]),
      "study_leave approved",
    ]);
    for (const row of data.service_requests) {
      const krs = data.krs.find(({ student_id }) => student_id === row.student_id);
      const moments = [row.created_at, row.advisor_decided_at, row.decided_at].flatMap((at) => at ?? []);
      expect(moments).toEqual(moments.toSorted());
      expect(Date.parse(moments.at(-1)!)).toBeLessThanOrEqual(now);
      if (row.kind === "study_leave") expect(krs?.status ?? "none").not.toMatch(/submitted|approved/);
      else if (row.semester_id === active.id) {
        // During a semester antara, being active in the genap before it is enough.
        const isActive = data.student_semesters.some(
          (item) =>
            item.student_id === row.student_id &&
            item.status === "active" &&
            (item.semester_id === active.id || (period === "antara" && item.semester_id === data.semesters.at(-2)!.id)),
        );
        expect(isActive).toBe(true);
      }
      expect(row.code !== null).toBe(row.kind !== "study_leave" && row.status === "approved");
      const isIntroduction = row.kind === "internship_letter" || row.kind === "research_letter";
      expect([row.recipient !== null, row.recipient_city !== null]).toEqual([isIntroduction, isIntroduction]);
      if (row.code) expect(row.code).toMatch(/^[2-9A-HJ-NP-Z]{12}$/);
      if (row.status === "advisor") expect(advises(row.student_id)).toBe(true);
    }
    expect(data.service_requests.find(({ code }) => code)!.student_id).toBe(demo.id);
  });

  it("has an appeal at every step, and leaves the demo student one to try", () => {
    const grades = new Map(data.grades.map((row) => [row.enrollment_id, row]));
    const enrollments = new Map(data.enrollments.map((row) => [row.id, row]));
    const classes = new Map(data.classes.map((row) => [row.id, row]));
    expect(data.grade_appeals.map(({ status }) => status)).toEqual(["lecturer", "admin", "kept", "corrected"]);
    expect(new Set(data.grade_appeals.map((row) => row.enrollment_id)).size).toBe(4);
    for (const row of data.grade_appeals) {
      const enrollment = enrollments.get(row.enrollment_id)!;
      const found = classes.get(enrollment.class_id)!;
      const sent = Date.parse(row.created_at);
      expect(enrollment.student_id).not.toBe(demo.id);
      expect(sent).toBeGreaterThan(Date.parse(found.grades_published_at!));
      expect(sent).toBeLessThan(Date.parse(found.grades_published_at!) + 7 * 24 * 60 * 60 * 1000);
      expect(Date.parse(row.decided_at ?? row.lecturer_decided_at ?? row.created_at)).toBeLessThanOrEqual(now);
      expect(found.lecturer_id === lecturer.id).toBe(row.status !== "corrected");
      // The grade is what the appeal says it is now.
      const grade = grades.get(row.enrollment_id)!;
      const shown = row.status === "corrected" ? row.after! : row.before;
      expect(shown).toEqual({
        assignment: grade.assignment_score,
        uts: grade.uts_score,
        uas: grade.uas_score,
        final: grade.final_score,
        letter: grade.letter,
      });
      if (row.after) {
        expect(row.after.letter).not.toBe(row.before.letter);
        for (const score of [row.before.uas, row.after.uas]) expect(score >= 0 && score <= 100).toBe(true);
      }
    }
    const open = data.enrollments.filter(({ student_id, class_id }) => {
      const published = classes.get(class_id)!.grades_published_at;
      return student_id === demo.id && published && Date.parse(published) > now - 7 * 24 * 60 * 60 * 1000;
    });
    expect(open).toHaveLength(1);
    // Good enough for 24 SKS, and low enough to be worth an appeal.
    expect(["B+", "B", "B-"]).toContain(grades.get(open[0]!.id)!.letter);
  });

  it("has consultations that fit the timetable of both sides", () => {
    const defenses = new Set(
      data.thesis_scores.filter((row) => row.lecturer_id === lecturer.id).map((row) => row.defense_id),
    );
    const span = (row: { starts_at: string; ends_at: string }) => [Date.parse(row.starts_at), Date.parse(row.ends_at)];
    const taken = [
      ...sessionsOfLecturer(data, lecturer.id).filter(({ status }) => status === "scheduled"),
      ...data.thesis_defenses.filter(({ id }) => defenses.has(id)),
    ];
    for (const slot of data.consultation_slots) {
      const [from, to] = span(slot) as [number, number];
      const mine = slot.student_id ? sessionsOfStudent(data, slot.student_id) : [];
      const others = data.consultation_slots.filter((row) => row !== slot);
      for (const row of [...taken, ...mine.filter(({ status }) => status === "scheduled"), ...others]) {
        const [start, end] = span(row) as [number, number];
        expect(start < to && end > from).toBe(false);
      }
      expect(slot.lecturer_id).toBe(lecturer.id);
      expect(slot.mode === "online" ? slot.meeting_url && !slot.room : slot.room).toBeTruthy();
      if (slot.student_id) expect(advises(slot.student_id)).toBe(true);
      if (slot.note) expect(to).toBeLessThan(now);
      if (slot.booked_at) expect(Date.parse(slot.booked_at)).toBeLessThan(now);
    }
    const ahead = data.consultation_slots.filter(({ starts_at }) => Date.parse(starts_at) > now);
    expect(ahead.filter(({ student_id }) => student_id)).toHaveLength(2);
    expect(ahead.filter(({ student_id }) => !student_id)).toHaveLength(5);
    const own = data.consultation_slots.filter(({ student_id }) => student_id === demo.id);
    expect(own.map(({ note }) => Boolean(note))).toEqual([true]);
  });
});

describe("past grades", () => {
  const data = build(MOMENTS["a weekday"], "normal");
  const attempts = attemptsOf(data);

  it("spread out, with a few students who failed something", () => {
    // Those in their first semester have no grades yet.
    const averages = [...attempts.values()]
      .filter((rows) => rows.length > 0)
      .map((rows) => cumulativeGpa(rows)!)
      .sort((a, b) => a - b);
    expect(averages[0]).toBeGreaterThanOrEqual(2);
    expect(averages.at(-1)! - averages[0]!).toBeGreaterThan(0.7);
    const withFailure = [...attempts.values()].filter((rows) => rows.some(({ points }) => points < 2));
    expect(withFailure.length).toBeGreaterThanOrEqual(8);
    expect(withFailure.length).toBeLessThan(20);
  });

  it("match their scores", () => {
    for (const row of data.grades) {
      if (row.final_score === null || row.uts_score === null) continue;
      const expected = row.assignment_score! * 0.3 + row.uts_score * 0.3 + row.uas_score! * 0.4;
      expect(row.final_score).toBeCloseTo(expected, 1);
    }
  });
});

describe("exams", () => {
  const data = Object.fromEntries(PERIODS.map((period) => [period, build(MOMENTS["a weekday"], period)])) as Record<
    Period,
    DemoData
  >;
  const seatsFor = (period: Period, type: "uts" | "uas") => {
    const ids = new Set(data[period].class_sessions.filter((row) => row.type === type).map(({ id }) => id));
    return data[period].exam_seats.filter(({ session_id }) => ids.has(session_id));
  };

  it("give every student in the class a seat of their own", () => {
    for (const [period, type] of [
      ["normal", "uts"],
      ["uts", "uts"],
      ["uas", "uas"],
    ] as const) {
      const seats = seatsFor(period, type);
      const classOf = new Map(data[period].class_sessions.map((row) => [row.id, row.class_id]));
      const expected = currentEnrollments(data[period]).filter(({ class_id }) =>
        data[period].class_sessions.some((row) => row.class_id === class_id),
      );
      expect(new Set(seats.map((row) => `${classOf.get(row.session_id)} ${row.student_id}`)).size).toBe(
        expected.length,
      );
      expect(new Set(seats.map((row) => `${row.session_id} ${row.seat_number}`)).size).toBe(seats.length);
    }
    expect(seatsFor("normal", "uas")).toEqual([]);
    expect(data.krs.exam_seats).toEqual([]);
  });

  it("have UTS scores near the end of the semester, and no final grade yet", () => {
    const open = (period: Period) => {
      const ids = new Set(currentEnrollments(data[period]).map(({ id }) => id));
      return data[period].grades.filter(({ enrollment_id }) => ids.has(enrollment_id));
    };
    for (const period of ["normal", "krs", "uts"] as const) expect(open(period)).toEqual([]);
    expect(open("uas").length).toBeGreaterThan(100);
    expect(open("uas").every((row) => row.uts_score !== null && row.uas_score === null && row.points === null)).toBe(
      true,
    );
  });
});

describe.each(cases)("status, bills, and parents in the $period period on $name", ({ moment, period }) => {
  const data = build(moment, period);
  const now = new Date(moment);
  const active = activeOf(data);
  const itemsOf = (billId: string) => data.bill_items.filter((row) => row.bill_id === billId);
  const billsOf = (studentId: string) =>
    data.bills
      .filter((row) => row.student_id === studentId)
      .map((row) => ({
        ...row,
        semesterId: row.semester_id,
        dueAt: row.due_at,
        paidAt: row.paid_at,
        parts: data.bill_installments
          .filter((part) => part.bill_id === row.id)
          .map((part) => ({ number: part.number, amount: part.amount, dueAt: part.due_at, paidAt: part.paid_at })),
      }));

  it("gives every student a status for each earlier semester, and one now with an approved KRS", () => {
    const keys = data.student_semesters.map((row) => `${row.student_id} ${row.semester_id}`);
    expect(new Set(keys).size).toBe(keys.length);
    const semesters = new Map(data.semesters.map((row) => [row.id, row]));
    for (const student of data.students) {
      const rows = data.student_semesters.filter((row) => row.student_id === student.id);
      const first = data.semesters.filter((row) => Number(row.academic_year.slice(0, 4)) >= student.entry_year);
      const mbkm = data.mbkm.find((row) => row.student_id === student.id && row.semester_id === active.id);
      expect(rows.filter((row) => row.semester_id !== active.id)).toHaveLength(
        first.filter((row) => row.starts_on < active.starts_on).length,
      );
      const current = rows.find((row) => row.semester_id === active.id);
      const isApproved = data.krs.some((row) => row.student_id === student.id && row.status === "approved");
      expect(current?.status === "active").toBe(isApproved || mbkm?.status === "active");
      // A semester antara is not a semester of study, so it says nothing about someone who takes no class in it.
      const last = period === "antara" ? rows.find((row) => row.semester_id === data.semesters.at(-2)!.id) : current;
      if (["on_leave", "inactive"].includes(student.status)) expect(last?.status).toBe(student.status);
      for (const row of rows) expect(semesters.has(row.semester_id)).toBe(true);
    }
    const count = (status: string) => data.student_semesters.filter((row) => row.status === status).length;
    // Before the KRS period closes, someone without a KRS is not Non-Aktif yet.
    expect([count("on_leave"), count("inactive"), count("graduated")]).toEqual([1, period === "krs" ? 1 : 2, 6]);
  });

  it("has bills that add up, with one payment and one number for each that is paid", () => {
    const programs = new Map(data.study_programs.map((row) => [row.id, row]));
    const students = new Map(data.students.map((row) => [row.id, row]));
    const classes = new Map(data.classes.map((row) => [row.id, row]));
    const courses = new Map(data.courses.map((row) => [row.id, row]));
    const keys = data.bills.map((row) => `${row.student_id} ${row.semester_id} ${row.kind}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const bill of data.bills) {
      const items = itemsOf(bill.id);
      const program = programs.get(students.get(bill.student_id)!.study_program_id)!;
      const isHere = (row: { student_id: string; semester_id: string }) =>
        row.student_id === bill.student_id && row.semester_id === bill.semester_id;
      const taken = data.enrollments
        .map((row) => ({ ...classes.get(row.class_id)!, student_id: row.student_id }))
        .filter(isHere);
      const mbkm = data.mbkm.find((row) => isHere(row) && row.supervisor_id !== null);
      const replaced = data.mbkm_courses.filter((row) => row.mbkm_id === mbkm?.id);
      const sks = [...taken, ...replaced].reduce((sum, row) => sum + courses.get(row.course_id)!.sks, 0);
      const fee = bill.kind === "sks" ? sks * program.fee_per_sks : program.registration_fee;
      expect(items.find((row) => row.kind === bill.kind)?.amount).toBe(fee);
      const payments = data.payments.filter((row) => row.bill_id === bill.id);
      const parts = data.bill_installments.filter((row) => row.bill_id === bill.id);
      expect(payments).toHaveLength(bill.paid_at ? 1 : parts.filter((row) => row.paid_at).length);
      expect(bill.created_at <= now.toISOString()).toBe(true);
      if (!bill.paid_at) continue;
      expect(payments[0]).toMatchObject({ amount: billTotal(items), paid_at: bill.paid_at });
      expect(bill.paid_at >= bill.created_at && bill.paid_at <= now.toISOString()).toBe(true);
      const account = data.virtual_accounts.find((row) => row.id === payments[0]!.virtual_account_id)!;
      expect(account.bill_id).toBe(bill.id);
      expect(account.expires_at > bill.paid_at).toBe(true);
    }
    for (const { number } of data.virtual_accounts) expect(number).toMatch(/^0000\d{12}$/);
    for (const values of [
      data.virtual_accounts.map(({ number }) => number),
      data.payments.map((row) => row.receipt_number),
    ]) {
      expect(new Set(values).size).toBe(values.length);
    }
  });

  it("leaves the demo student one bill to pay within a week, and one other student an overdue one", () => {
    const own = billsOf(studentOf(data, accounts.student).id);
    const open = own.filter((bill) => !bill.paidAt);
    expect(open).toHaveLength(1);
    expect(open[0]!.kind).toBe(period === "krs" ? "registration" : "sks");
    expect(billStatus(open[0]!, now)).toBe("unpaid");
    expect(needsAttention(open[0]!, now)).toBe(true);
    const overdue = data.bills.filter(
      (row) => billStatus({ dueAt: row.due_at, paidAt: row.paid_at }, now) === "overdue",
    );
    expect(new Set(overdue.map((row) => row.student_id)).size).toBe(1);
  });

  it("has scholarships within their quota, one at a time, and with the minimum IPK", () => {
    const programs = new Map(data.scholarships.map((row) => [row.id, row]));
    const taken = (id: string) =>
      data.scholarship_applications.filter((row) => row.scholarship_id === id && row.status === "approved").length;
    for (const { id, quota } of programs.values()) expect(taken(id)).toBeLessThanOrEqual(quota);
    // One is full, and for another one two people wait for the last place.
    expect(data.scholarships.filter(({ id, quota }) => taken(id) === quota)).toHaveLength(1);
    const waiting = data.scholarship_applications.filter(({ status }) => status === "submitted");
    expect(waiting).toHaveLength(2);
    expect(programs.get(waiting[0]!.scholarship_id)!.quota - taken(waiting[0]!.scholarship_id)).toBe(1);
    const running = data.scholarship_applications.filter(({ status }) => ["submitted", "approved"].includes(status));
    expect(new Set(running.map((row) => row.student_id)).size).toBe(running.length);
    for (const row of data.scholarship_applications) {
      const program = programs.get(row.scholarship_id)!;
      expect(row.created_at >= program.created_at && row.created_at < program.closes_at).toBe(true);
      expect((row.status === "submitted") === (row.decided_at === null)).toBe(true);
      if (row.decided_at) expect(row.decided_at > row.created_at && row.decided_at <= now.toISOString()).toBe(true);
    }
    // The demo student had one, and can apply for the next one.
    const demo = studentOf(data, accounts.student).id;
    expect(running.some((row) => row.student_id === demo)).toBe(false);
    const best = new Map<string, { sks: number; points: number }>();
    for (const grade of data.grades) {
      const enrollment = data.enrollments.find((row) => row.id === grade.enrollment_id)!;
      if (enrollment.student_id !== demo || grade.points === null) continue;
      const course = data.classes.find((row) => row.id === enrollment.class_id)!.course_id;
      if (grade.points <= (best.get(course)?.points ?? -1)) continue;
      best.set(course, { sks: data.courses.find((row) => row.id === course)!.sks, points: grade.points });
    }
    const total = [...best.values()].reduce((sum, row) => sum + row.sks, 0);
    const gpa = [...best.values()].reduce((sum, row) => sum + row.sks * row.points, 0) / total;
    const blocks = data.scholarships.map((row) =>
      scholarshipBlock(
        {
          percent: row.percent,
          quota: row.quota,
          taken: taken(row.id),
          minimumGpa: row.minimum_gpa,
          closesAt: row.closes_at,
        },
        { gpa, hasOne: false },
        now,
      ),
    );
    expect(blocks.toSorted()).toEqual(
      expect.arrayContaining([null, "gpa_too_low", "scholarship_closed", "scholarship_full"]),
    );
  });

  it("never adds up discounts, and has relief in every state", () => {
    const discounts = data.bill_items.filter(({ kind }) => kind === "discount");
    expect(new Set(discounts.map(({ bill_id }) => bill_id)).size).toBe(discounts.length);
    expect(data.relief_requests.map(({ status }) => status).toSorted()).toEqual(["approved", "rejected", "submitted"]);
    const bills = new Map(data.bills.map((row) => [row.id, row]));
    const withScholarship = new Set(
      data.scholarship_applications.filter(({ status }) => status === "approved").map((row) => row.student_id),
    );
    for (const row of data.relief_requests) {
      const bill = bills.get(row.bill_id)!;
      expect(bill.student_id).toBe(row.student_id);
      expect(bill.paid_at).toBeNull();
      expect(row.created_at > bill.created_at).toBe(true);
      expect(withScholarship.has(row.student_id)).toBe(false);
      const discount = discounts.find(({ bill_id }) => bill_id === row.bill_id);
      expect(discount?.amount ?? null).toBe(row.amount === null ? null : -row.amount);
    }
  });

  it("has one bill in two parts, with the first one paid by the demo parent", () => {
    const parts = data.bill_installments.toSorted((a, b) => a.number - b.number);
    expect(parts.map(({ number }) => number)).toEqual([1, 2]);
    const bill = data.bills.find((row) => row.id === parts[0]!.bill_id)!;
    expect(billTotal(parts)).toBe(billTotal(itemsOf(bill.id)));
    expect(bill).toMatchObject({ paid_at: null, due_at: parts[1]!.due_at });
    expect([parts[0]!.paid_at !== null, parts[1]!.paid_at]).toEqual([true, null]);
    const payment = data.payments.find((row) => row.installment_id === parts[0]!.id);
    expect(payment).toMatchObject({ bill_id: bill.id, amount: parts[0]!.amount, paid_by: accounts.parent });
    expect(data.virtual_accounts.filter((row) => row.bill_id === bill.id && !row.replaced_at)).toEqual([]);
  });

  it("has no KRS from a student who could not send it yet", () => {
    for (const krs of data.krs.filter(({ status }) => status !== "draft")) {
      expect(krsBlock(billsOf(krs.student_id), active, new Date(krs.submitted_at!))).toBeNull();
    }
    const demo = krsBlock(billsOf(studentOf(data, accounts.student).id), active, now);
    expect(demo).toBe(period === "krs" ? "registration_unpaid" : null);
  });

  it("has six events around today, with rows that the database accepts", () => {
    expect(data.events).toHaveLength(6);
    expect(new Set(data.events.map(({ kind }) => kind)).size).toBe(3);
    const registrations = data.event_registrations;
    for (const event of data.events) {
      expect(event.registration_closes_at <= event.starts_at && event.starts_at < event.ends_at).toBe(true);
      const people = registrations.filter((row) => row.event_id === event.id);
      expect(people.length).toBeLessThanOrEqual(event.quota);
      expect(new Set(people.map((row) => row.profile_id)).size).toBe(people.length);
      for (const row of people) {
        expect(row.created_at <= now.toISOString() && row.created_at <= event.registration_closes_at).toBe(true);
        expect(row.checked_in_at === null).toBe(row.certificate_code === null);
        if (row.checked_in_at) expect(row.checked_in_at <= now.toISOString()).toBe(true);
      }
    }
    const codes = registrations.flatMap((row) => row.certificate_code ?? []);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[2-9A-HJ-NP-Z]{12}$/);
  });

  it("lets the demo student try every part of an event", () => {
    const states = data.events.map((row) => {
      const people = data.event_registrations.filter(({ event_id }) => event_id === row.id);
      const mine = people.find(({ profile_id }) => profile_id === accounts.student);
      const event = {
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        registrationClosesAt: row.registration_closes_at,
        quota: row.quota,
        taken: people.length,
      };
      const own = mine ? { checkedInAt: mine.checked_in_at } : null;
      return hasCertificate(event, own, now) ? "certificate" : eventState(event, own, now);
    });
    expect(states.filter((state) => state === "open")).toHaveLength(2);
    expect(states.filter((state) => state === "full")).toHaveLength(1);
    expect(states.filter((state) => state === "certificate")).toHaveLength(1);
    expect(states.filter((state) => state === "registered" || state === "check_in")).toHaveLength(1);
  });

  it("links the demo parent to two children of different years, who share the family name", () => {
    const children = data.parent_links
      .filter((row) => row.parent_profile_id === accounts.parent)
      .map((row) => data.students.find(({ id }) => id === row.student_id)!);
    expect(children).toHaveLength(2);
    expect(children[0]!.profile_id).toBe(accounts.student);
    expect(children[1]!.entry_year).toBeGreaterThan(children[0]!.entry_year);
    expect(data.profiles.find(({ id }) => id === children[1]!.profile_id)?.full_name).toBe("Dinda Pratama");
    expect(data.profiles.filter(({ role }) => role === "parent")).toHaveLength(6);
  });
});

describe.each(cases)("internships on $name, period $period", ({ moment, period }) => {
  const data = build(moment, period);
  const today = jakartaDate(new Date(moment));
  const lecturer = lecturerOf(data).id;
  const logsOf = (id: string) => data.internship_logs.filter((row) => row.internship_id === id);
  const enrollments = new Map(data.enrollments.map((row) => [row.id, row]));
  const classes = new Map(data.classes.map((row) => [row.id, row]));
  const courses = new Map(data.courses.map((row) => [row.id, row]));
  const classOf = (row: { enrollment_id: string }) => classes.get(enrollments.get(row.enrollment_id)!.class_id)!;

  it("have rows that the database accepts", () => {
    for (const row of data.internships) {
      const isWaiting = row.status === "submitted" || row.status === "returned";
      const isFinished = row.status === "finished";
      expect(row.supervisor_id === null).toBe(isWaiting);
      expect(row.report_path !== null).toBe(row.status === "report" || isFinished);
      expect([row.field_score === null, row.supervisor_score === null]).toEqual([!isFinished, !isFinished]);
      expect(row.ends_on > row.starts_on).toBe(true);
      expect(row.student_id).toBe(enrollments.get(row.enrollment_id)!.student_id);
      expect(["internship", "community"]).toContain(courses.get(classOf(row).course_id)!.kind);
      expect(data.grades.some((grade) => grade.enrollment_id === row.enrollment_id)).toBe(isFinished);

      const logs = logsOf(row.id);
      expect(new Set(logs.map(({ worked_on }) => worked_on)).size).toBe(logs.length);
      expect(logs.every((log) => log.worked_on >= row.starts_on && log.worked_on <= row.ends_on)).toBe(true);
      expect(logs.every((log) => log.worked_on < today && Date.parse(log.created_at) <= Date.parse(moment))).toBe(true);
      expect(logs.length > 0).toBe(!isWaiting);
      if (row.report_path) {
        expect(logs.filter(({ status }) => status === "confirmed").length).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it("give the demo lecturer something to do, and cover the steps", () => {
    const own = data.internships.filter((row) => row.supervisor_id === lecturer);
    expect(own.some(({ status }) => status === "report")).toBe(true);
    const steps = new Set(data.internships.map(({ status }) => status));
    // The semester has not started, so only those of last semester are there.
    if (period === "krs" || period === "antara")
      return expect([...steps].sort()).toEqual(["active", "finished", "report"]);
    expect(steps.size).toBe(5);
    expect(own.some((row) => logsOf(row.id).some(({ status }) => status === "pending"))).toBe(true);
    expect(data.internships.some((row) => row.status === "submitted" && classOf(row).lecturer_id === lecturer)).toBe(
      true,
    );
  });

  it("let the final-year demo student fill in a logbook", () => {
    const student = studentOf(data, accounts.finalStudent).id;
    const running = data.internships.filter((row) => row.student_id === student && row.status !== "finished");
    if (period === "krs" || period === "antara") return expect(running).toEqual([]);
    expect(running).toMatchObject([{ status: "active", supervisor_id: lecturer }]);
    expect(courses.get(classOf(running[0]!).course_id)!.kind).toBe("community");
  });

  it("show the demo student what is still needed", () => {
    const attempts = attemptsOf(data).get(studentOf(data, accounts.student).id)!;
    expect(passedSks(attempts)).toBeLessThan(80);
    expect(data.internships.some((row) => row.student_id === studentOf(data, accounts.student).id)).toBe(false);
  });
});

describe.each(cases)("MBKM on $name, period $period", ({ moment, period }) => {
  const data = build(moment, period);
  const active = activeOf(data);
  const lecturer = lecturerOf(data).id;
  const semesters = new Map(data.semesters.map((row) => [row.id, row]));
  const coursesOf = (id: string) =>
    data.mbkm_courses
      .filter(({ mbkm_id }) => mbkm_id === id)
      .map((row) => ({ ...row, course: data.courses.find(({ id }) => id === row.course_id)! }));
  const isRunning = (status: string) => status === "active" || status === "finished";

  it("has rows that the database accepts", () => {
    const open = data.mbkm.filter(({ status }) => status !== "rejected").map(({ student_id }) => student_id);
    expect(new Set(open).size).toBe(open.length);
    for (const row of data.mbkm) {
      const student = data.students.find(({ id }) => id === row.student_id)!;
      const semester = semesters.get(row.semester_id)!;
      const year = Number(semester.academic_year.slice(0, 4));
      expect(studentSemester(student.entry_year, year, semester.term)).toBeGreaterThanOrEqual(MBKM_FROM_SEMESTER);
      expect(row.supervisor_id !== null).toBe(isRunning(row.status));
      expect(row.decided_at !== null).toBe(!["advisor", "admin"].includes(row.status));
      if (row.status === "rejected") expect(row.note).toBeTruthy();
      expect(row.created_at > semester.krs_opens_at && row.created_at < semester.krs_closes_at).toBe(true);
      expect(Date.parse(row.decided_at ?? row.created_at)).toBeLessThanOrEqual(new Date(moment).getTime());

      const replaced = coursesOf(row.id);
      expect(replaced.reduce((sum, { course }) => sum + course.sks, 0)).toBeLessThanOrEqual(MBKM_MAX_SKS);
      const before = attemptsOf(data)
        .get(student.id)!
        .filter((attempt) => attempt.semesterStartsOn < semester.starts_on);
      const all = data.courses.map(({ id, kind }) => ({
        id,
        kind,
        requires: data.course_prerequisites.flatMap((p) => (p.course_id === id ? [p.required_course_id] : [])),
      }));
      const allowed = new Set(mbkmCourses(all, before).map(({ id }) => id));
      expect(replaced.length > 0 && replaced.every(({ course_id }) => allowed.has(course_id))).toBe(true);
      expect(replaced.every(({ points }) => (points !== null) === (row.status === "finished"))).toBe(true);

      // It takes the place of the classes of that semester.
      if (!isRunning(row.status)) continue;
      const taken = data.enrollments
        .filter(({ student_id }) => student_id === student.id)
        .map(({ class_id }) => data.classes.find(({ id }) => id === class_id)!.semester_id);
      expect(taken).not.toContain(row.semester_id);
    }
  });

  it("has something to do for the demo lecturer and the admin", () => {
    const steps = data.mbkm.map(({ status }) => status).sort();
    if (period === "antara") {
      // The ones of the genap before it, which still need their grades.
      expect(steps).toEqual(["active", "active", "active", "finished", "rejected"]);
      expect(data.mbkm.every(({ semester_id }) => semester_id !== active.id)).toBe(true);
    } else {
      expect(steps).toEqual(["active", "admin", "advisor", "finished", "rejected"]);
      const waiting = data.mbkm.find(({ status }) => status === "advisor")!;
      expect(data.students.find(({ id }) => id === waiting.student_id)!.advisor_id).toBe(lecturer);
    }
    expect(data.mbkm.some((row) => row.status === "active" && row.supervisor_id === lecturer)).toBe(true);
  });
});

describe.each(Object.entries(MOMENTS))("a semester antara on %s", (_, moment) => {
  const data = build(moment, "antara");
  const active = activeOf(data);
  const demo = studentOf(data, accounts.student);

  it("has two meetings a week, and all 16 sessions within its eight weeks", () => {
    for (const row of currentClasses(data)) {
      const days = data.class_meetings.filter(({ class_id }) => class_id === row.id).map(({ weekday }) => weekday);
      expect(new Set(days).size).toBe(2);
      const sessions = data.class_sessions.filter(({ class_id }) => class_id === row.id);
      const starts = sessions.map((session) => session.original_starts_at ?? session.starts_at);
      expect(starts).toEqual(starts.toSorted());
      const dates = starts.map((at) => jakartaDate(new Date(at)));
      expect(dates[0]! >= active.starts_on && dates.at(-1)! <= active.ends_on).toBe(true);
      expect(dates.every((date) => days.includes(weekdayOf(date)))).toBe(true);
    }
  });

  it("only has retakes, and never more than 9 SKS", () => {
    const attempts = attemptsOf(data);
    const classes = krsClassesOf(data);
    for (const student of data.students) {
      const own = attempts.get(student.id)!;
      const taking = currentEnrollments(data)
        .filter(({ student_id }) => student_id === student.id)
        .map(({ class_id }) => classes.get(class_id)!);
      expect(taking.reduce((sum, { sks }) => sum + sks, 0)).toBeLessThanOrEqual(SHORT_SEMESTER_SKS);
      for (const item of taking) expect(["must_retake", "can_improve"]).toContain(courseStanding(item, own));
    }
    const standings = currentEnrollments(data)
      .filter(({ student_id }) => student_id === demo.id)
      .map(({ class_id }) => courseStanding(classes.get(class_id)!, attempts.get(demo.id)!));
    expect(standings.sort()).toEqual(["can_improve", "must_retake"]);
  });

  it("has no registration fee, and leaves the demo student an SKS bill", () => {
    const bills = data.bills.filter(({ semester_id }) => semester_id === active.id);
    expect(new Set(bills.map(({ kind }) => kind))).toEqual(new Set(["sks"]));
    expect(bills.filter((row) => row.student_id === demo.id && row.paid_at === null)).toHaveLength(1);
  });

  it("has a wisuda in its own calendar, and only there", () => {
    const days = data.calendar_items.filter((row) => row.kind === "graduation" && row.starts_on > active.starts_on);
    expect(days.map((row) => row.semester_id)).toEqual([active.id]);
    expect(jakartaDate(new Date(data.ceremonies[0]!.starts_at))).toBe(days[0]!.starts_on);
  });
});

describe.each(PERIODS)("the %s period with any random numbers", (period) => {
  // Every reset uses a new seed, so one seed that works says little.
  it("always has what the pages for scholarships and relief show", () => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const data = build(MOMENTS["a weekday"], period, seed * 7919);
      const now = new Date(MOMENTS["a weekday"]).toISOString();
      expect(data.scholarship_applications).toHaveLength(8);
      expect(data.relief_requests).toHaveLength(3);
      for (const row of data.relief_requests) {
        const bill = data.bills.find(({ id }) => id === row.bill_id)!;
        expect(row.created_at > bill.created_at && row.created_at <= now).toBe(true);
        if (row.decided_at) expect(row.decided_at > row.created_at && row.decided_at <= now).toBe(true);
      }
      expect(data.bill_installments).toHaveLength(2);
    }
  });
});

describe.each(cases)("the first year on $name, $period period", ({ moment, period }) => {
  const now = new Date(moment);
  const data = build(moment, period);
  const active = activeOf(data);
  const year = Number(active.academic_year.slice(0, 4));
  const freshman = studentOf(data, accounts.freshman);
  const firstYears = data.students.filter(({ entry_year }) => entry_year === year);
  const ids = new Set(firstYears.map(({ id }) => id));
  const timeOf = (text: string) => Date.parse(text);
  const isArriving = period === "krs" && active.term === "ganjil";
  const first = data.semesters.find((row) => row.academic_year === active.academic_year && row.term === "ganjil")!;

  /** As first_steps in the database. */
  const factsOf = (student: (typeof firstYears)[number]): FirstYearFacts => {
    const isApproved = data.student_semesters.some(
      (row) => row.student_id === student.id && row.semester_id === first.id && row.status === "active",
    );
    const advisor = data.lecturers.find(({ id }) => id === student.advisor_id)!.profile_id;
    const bill = data.bills.find(
      (row) => row.student_id === student.id && row.semester_id === first.id && row.kind === "registration",
    );
    return {
      hasPaid:
        isApproved || Boolean(bill?.paid_at) || data.bill_installments.some((p) => p.bill_id === bill?.id && p.paid_at),
      krs: isApproved
        ? "approved"
        : (data.krs.find((row) => row.student_id === student.id && row.semester_id === first.id)?.status ?? null),
      hasMetAdvisor: data.conversations.some(
        (row) =>
          [row.first_id, row.second_id].includes(advisor) &&
          data.messages.some((m) => m.conversation_id === row.id && m.sender_id === student.profile_id),
      ),
      hasCard: data.card_openings.some((row) => row.student_id === student.id),
      days: data.orientation_days.length,
      attended: data.orientation_attendance.filter((row) => row.student_id === student.id).length,
    };
  };

  it("has the demo account in the newest year, with a KRS that fits the first limit", () => {
    expect(freshman.entry_year).toBe(year);
    const semester = studentSemester(year, year, active.term === "ganjil" ? "ganjil" : "genap");
    expect(semester).toBe(active.term === "ganjil" ? 1 : 2);
    if (semester > 1) return;
    expect(attemptsOf(data).get(freshman.id)).toEqual([]);
    const own = sessionsOfStudent(data, freshman.id);
    expect(own.length).toBe(period === "krs" ? 0 : 7 * 16);
  });

  it("leaves the demo account something to do, and shows others at every stage", () => {
    const open = openSteps(factsOf(freshman));
    expect(open).toEqual(
      isArriving ? ["fee", "krs", "advisor", "card", "orientation"] : ["advisor", "card", "orientation"],
    );
    const counts = firstYears.map((student) => openSteps(factsOf(student)).length);
    expect(new Set(counts).size).toBeGreaterThan(1);
  });

  it("has a day to check in to, which only the demo account still misses", () => {
    const days = data.orientation_days;
    expect(days).toHaveLength(4);
    for (const day of days) {
      expect(day.entry_year).toBe(year);
      expect(timeOf(day.ends_at)).toBeGreaterThan(timeOf(day.starts_at));
      expect(timeOf(day.created_at)).toBeLessThan(timeOf(day.starts_at));
    }
    const states = days.map((day) =>
      dayState(
        { startsAt: day.starts_at, endsAt: day.ends_at },
        data.orientation_attendance.find((row) => row.day_id === day.id && row.student_id === freshman.id)
          ?.checked_in_at ?? null,
        now,
      ),
    );
    expect(states).not.toContain("missed");
    expect(states.filter((state) => state === "attended")).toHaveLength(isArriving ? 2 : 3);
  });

  it("gives a certificate exactly to those who came every day", () => {
    const complete = firstYears.filter((student) => isOrientationDone(factsOf(student))).map(({ id }) => id);
    expect(data.orientation_certificates.map(({ student_id }) => student_id).sort()).toEqual(complete.sort());
    if (isArriving) expect(complete).toEqual([]);
    for (const { code } of data.orientation_certificates) expect(code).toMatch(/^[2-9A-HJ-NP-Z]{12}$/);
    for (const row of data.orientation_attendance) {
      expect(ids.has(row.student_id)).toBe(true);
      expect(timeOf(row.checked_in_at)).toBeLessThanOrEqual(now.getTime());
      const day = data.orientation_days.find(({ id }) => id === row.day_id)!;
      expect(timeOf(row.checked_in_at)).toBeGreaterThanOrEqual(timeOf(day.starts_at) - 60 * 60 * 1000);
    }
  });

  it("puts almost everyone in one group, led by an older student", () => {
    const members = data.orientation_members.map(({ student_id }) => student_id);
    expect(new Set(members).size).toBe(members.length);
    expect(members.every((id) => ids.has(id))).toBe(true);
    expect(members).toHaveLength(firstYears.length - 2);
    const mentors = data.orientation_groups.map(({ mentor_id }) => mentor_id);
    expect(new Set(mentors).size).toBe(mentors.length);
    for (const id of mentors) {
      const mentor = data.students.find((row) => row.id === id)!;
      expect(mentor.entry_year).toBeLessThan(year);
      expect(mentor.status).toBe("active");
    }
    const own = data.orientation_members.find(({ student_id }) => student_id === freshman.id)!;
    expect(data.orientation_groups.find(({ id }) => id === own.group_id)!.mentor_id).toBe(
      studentOf(data, accounts.student).id,
    );
  });

  it("has campus information of both kinds", () => {
    for (const kind of ["place", "question"])
      expect(data.campus_notes.filter((row) => row.kind === kind)).toHaveLength(5);
  });
});

describe.each(cases)("assistants, $name, $period", ({ moment, period }) => {
  const data = build(moment, period);
  const now = new Date(moment);
  const today = jakartaDate(now);
  const active = activeOf(data);
  const courseOf = new Map(data.classes.map((row) => [row.id, data.courses.find(({ id }) => id === row.course_id)!]));
  const semesterOf = new Map(data.semesters.map((row) => [row.id, row]));
  const pastResults = (studentId: string) => {
    const taken = new Map(
      data.enrollments.filter((row) => row.student_id === studentId).map((row) => [row.id, row.class_id]),
    );
    return data.grades.flatMap(({ enrollment_id, points }) => {
      const course = courseOf.get(taken.get(enrollment_id) ?? "");
      return course?.kind === "regular" && points !== null
        ? [{ courseId: course.id, sks: course.sks, points, semesterStartsOn: "" }]
        : [];
    });
  };

  it("has rows that the database accepts", () => {
    for (const row of data.assistant_vacancies) {
      expect([row.unit, row.location, row.shifts].every((value) => (value === null) === (row.class_id !== null))).toBe(
        true,
      );
      const closesOn = jakartaDate(new Date(row.closes_at));
      expect(closesOn <= semesterOf.get(row.semester_id)!.ends_on).toBe(true);
      const taken = data.assistant_applications.filter(
        ({ vacancy_id, status }) => vacancy_id === row.id && ["chosen", "approved"].includes(status),
      );
      expect(taken.length).toBeLessThanOrEqual(row.places);
      expect(Date.parse(row.created_at)).toBeLessThan(now.getTime());
    }
    const approved = data.assistant_applications.filter(({ status }) => status === "approved");
    expect(new Set(approved.map((row) => `${row.student_id} ${row.semester_id}`)).size).toBe(approved.length);
    for (const row of data.assistant_applications) {
      expect(row.code !== null).toBe(row.status === "approved");
      expect(row.decided_at !== null).toBe(["approved", "rejected", "ended"].includes(row.status));
      if (["rejected", "ended"].includes(row.status)) expect(row.note).not.toBeNull();
      expect(Date.parse(row.created_at)).toBeLessThan(Date.parse(row.decided_at ?? now.toISOString()));
      expect(Date.parse(row.decided_at ?? row.created_at)).toBeLessThan(now.getTime());
    }
    expect(new Set(data.assistant_hours.map((row) => `${row.application_id} ${row.worked_on}`)).size).toBe(
      data.assistant_hours.length,
    );
    for (const row of data.assistant_hours) {
      const position = approved.find(({ id }) => id === row.application_id)!;
      expect(row.worked_on >= jakartaDate(new Date(position.decided_at!))).toBe(true);
      expect(row.worked_on <= today && row.worked_on <= semesterOf.get(position.semester_id)!.ends_on).toBe(true);
      expect(row.feedback !== null).toBe(row.status === "returned");
    }
  });

  it("only has people who meet the rules", () => {
    for (const row of data.assistant_applications) {
      const classId = data.assistant_vacancies.find(({ id }) => id === row.vacancy_id)!.class_id;
      const results = pastResults(row.student_id);
      expect(cumulativeGpa(results)).toBeGreaterThanOrEqual(ASSISTANT_MIN_GPA[classId ? "class" : "unit"]);
      if (row.semester_id === active.id) {
        expect(data.students.find(({ id }) => id === row.student_id)!.status).toBe("active");
        if (period !== "antara") {
          expect(data.krs.find((item) => item.student_id === row.student_id)?.status).toBe("approved");
        }
      }
      if (!classId) continue;
      const courseId = courseOf.get(classId)!.id;
      expect(
        Math.max(...results.filter((item) => item.courseId === courseId).map(({ points }) => points)),
      ).toBeGreaterThan(3.2);
      expect(data.enrollments.some((item) => item.class_id === classId && item.student_id === row.student_id)).toBe(
        false,
      );
      const own = new Set(data.enrollments.filter((item) => item.student_id === row.student_id).map((e) => e.class_id));
      const times = (ids: ReadonlySet<string>) =>
        data.class_meetings.filter((item) => ids.has(item.class_id)).map((m) => `${m.weekday} ${m.start_time}`);
      const theirs = new Set(times(new Set([classId])));
      if (row.semester_id === active.id) expect(times(own).filter((time) => theirs.has(time))).toEqual([]);
    }
  });

  it("gives every demo account something to do", () => {
    const vacancies = data.assistant_vacancies.filter(({ semester_id }) => semester_id === active.id);
    const own = vacancies.filter(({ class_id }) =>
      data.classes.some((row) => row.id === class_id && row.lecturer_id === lecturerOf(data).id),
    );
    const statusesOf = (rows: typeof vacancies) =>
      data.assistant_applications
        .filter((row) => rows.some(({ id }) => id === row.vacancy_id))
        .map((row) => row.status);
    expect(statusesOf(own)).toEqual(expect.arrayContaining(["submitted", "chosen"]));
    expect(statusesOf(vacancies.filter(({ class_id }) => class_id === null))).toEqual(
      expect.arrayContaining(["submitted", "approved", "rejected"]),
    );
    // A free place for the demo student, who has no position now but had one last semester.
    const student = studentOf(data, accounts.student);
    const applications = data.assistant_applications.filter((row) => row.student_id === student.id);
    expect(applications.map(({ semester_id }) => semester_id)).not.toContain(active.id);
    expect(applications.map(({ status }) => status)).toEqual(["approved"]);
    expect(
      vacancies.some(
        (row) =>
          row.class_id === null &&
          Date.parse(row.closes_at) > now.getTime() &&
          statusesOf([row]).filter((status) => ["chosen", "approved"].includes(status)).length < row.places,
      ),
    ).toBe(true);

    const helper = studentOf(data, accounts.finalStudent);
    const position = data.assistant_applications.find(
      (row) => row.student_id === helper.id && row.semester_id === active.id,
    );
    expect(position?.status).toBe(period === "krs" ? undefined : "approved");
    if (!position) return;
    const hours = data.assistant_hours.filter((row) => row.application_id === position.id).map(({ status }) => status);
    expect(new Set(hours)).toEqual(new Set(["pending", "returned", "confirmed"]));
    // In the week of the UAS every lecture is over.
    expect(data.materials.filter((row) => row.prepared_by === helper.id && !row.is_published)).toHaveLength(
      period === "uas" ? 0 : 1,
    );
    const drafts = data.submission_reviews.filter((row) => row.drafted_by !== null);
    for (const row of drafts) expect(row.reviewed_by).toBeNull();
    const classId = data.assistant_vacancies.find(({ id }) => id === position.vacancy_id)!.class_id;
    expect(
      data.discussion_posts.some((row) => row.author_id === accounts.finalStudent && row.class_id === classId),
    ).toBe(true);
  });
});
