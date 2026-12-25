import { addDays, atJakarta, isWeekend, jakartaDate, weekdayOf, type IsoDate } from "@/lib/academic/dates";
import {
  academicYearLabel,
  academicYearOfStart,
  SEMESTER_WEEKS,
  semesterStartFor,
  sessionDate,
  studentSemester,
  termOfStart,
  WEEKS_BETWEEN_STARTS,
  type Term,
} from "@/lib/academic/semester";
import { SESSION_COUNT, sessionType } from "@/lib/academic/session-strip";

import { DEMO_ACCOUNTS } from "./accounts";
import { buildAttendance } from "./attendance";
import { holidaysBetween, KRS_OPENS_DAYS_BEFORE, semesterCalendar } from "./calendar";
import { buildChanges } from "./changes";
import { COURSES, FACULTIES, OFFERINGS, PROGRAMS, THESIS_COURSE, type FacultyKey, type ProgramKey } from "./curriculum";
import { buildDiscussions } from "./discussions";
import { buildEvaluations } from "./evaluations";
import { buildEvents } from "./events";
import { buildExams } from "./exams";
import { buildFinance } from "./finance";
import { buildHistory, type Cohort } from "./history";
import { buildGroupProjects } from "./groups";
import { buildLearning, type DemoAccounts, type LearningClass } from "./learning";
import { pickNames } from "./names";
import { PERIOD_WEEK, type Period } from "./periods";
import { createRandom } from "./random";
import { buildRubrics } from "./rubrics";
import { buildSyllabi } from "./syllabi";
import { buildTheses, FINISHED_STORIES, STORIES } from "./theses";
import { createTimetable } from "./timetable";

export type DemoInput = {
  now: Date;
  period: Period;
  seed: number;
  /** Profile IDs of the permanent demo logins. Their student and lecturer rows are made here. */
  accounts: DemoAccounts;
};

const LECTURERS: Record<FacultyKey, number> = { FTI: 6, FEB: 6 };
const ROOMS: Record<FacultyKey, readonly string[]> = {
  FTI: ["Lab Komputer 1", "Lab Komputer 2", "A201", "A202", "A203"],
  FEB: ["B101", "B102", "B103"],
};
/** 80 students in total. */
const COHORT = { main: 20, lower: 7, final: 2, thesis: STORIES.length, SI: 14, MN: 13, AK: 13 };
const SIBLING_NAME = "Dinda Pratama";
const FINAL_YEARS_AGO = 3;
/** They finished every other course, and only the thesis is left. */
const THESIS_YEARS_AGO = 4;
const SATURDAY_OFFSET = 5;
const MAKE_UP_TIME = "09:00";
const TODAY_TIME = "13:00";
/** In the KRS period, for the demo lecturer's other advisees from the demo student's year. */
const KRS_OF_ADVISEES = [
  "submitted",
  "submitted",
  "approved",
  "submitted",
  "rejected",
  "submitted",
  "approved",
  "draft",
  "submitted",
] as const;

const TOPICS = [
  "Kontrak kuliah dan pengantar",
  "Konsep dasar dan istilah",
  "Prinsip utama",
  "Metode dan pendekatan",
  "Latihan terbimbing",
  "Studi kasus pertama",
  "Rangkuman dan persiapan UTS",
  null,
  "Pembahasan UTS dan topik lanjutan",
  "Penerapan di industri",
  "Alat dan teknik",
  "Studi kasus kedua",
  "Kerja kelompok",
  "Presentasi kelompok",
  "Rangkuman dan persiapan UAS",
  null,
] as const;

type SessionRow = {
  id: string;
  class_id: string;
  number: number;
  type: "lecture" | "uts" | "uas";
  topic: string | null;
  starts_at: string;
  ends_at: string;
  mode: "onsite" | "online";
  room: string | null;
  meeting_url: string | null;
  status: "scheduled" | "cancelled";
  original_starts_at: string | null;
  change_reason: string | null;
};

/** The rows of a whole fake university around `now`. Pure: the same input always gives the same rows. */
export function buildDemoData({ now, period, seed, accounts }: DemoInput) {
  const random = createRandom(seed);
  const today = jakartaDate(now);
  const currentWeek = PERIOD_WEEK[period];
  const startsOn = semesterStartFor(today, currentWeek);
  const term = termOfStart(startsOn);
  const academicYear = academicYearOfStart(startsOn);

  // Semesters and calendar -------------------------------------------------------------------------

  /** The semester this many semesters after the current one. Negative numbers are in the past. */
  const semesterRow = (offset: number) => {
    const start = addDays(startsOn, offset * WEEKS_BETWEEN_STARTS * 7);
    const position = academicYear * 2 + (term === "genap" ? 1 : 0) + offset;
    const semesterTerm: Term = position % 2 === 0 ? "ganjil" : "genap";
    return {
      id: random.id(),
      academic_year: academicYearLabel(Math.floor(position / 2)),
      term: semesterTerm,
      starts_on: start,
      ends_on: addDays(start, SEMESTER_WEEKS * 7 - 1),
      krs_opens_at: atJakarta(addDays(start, -KRS_OPENS_DAYS_BEFORE), "00:00").toISOString(),
      krs_closes_at: atJakarta(start, "00:00").toISOString(),
      is_active: offset === 0,
    };
  };
  // From the first semester of the oldest students to the end of this academic year.
  const finalSemester = studentSemester(academicYear - FINAL_YEARS_AGO, academicYear, term);
  const pastCount = studentSemester(academicYear - THESIS_YEARS_AGO, academicYear, term) - 1;
  const semesters = Array.from({ length: pastCount + (term === "ganjil" ? 2 : 1) }, (_, index) =>
    semesterRow(index - pastCount),
  );
  const activeSemester = semesters[pastCount]!;

  const calendar_items = semesters.flatMap((semester, index) => {
    const next = semesters[index + 1];
    const from = index === 0 ? addDays(semester.starts_on, -21) : addDays(semester.starts_on, -20);
    const to = addDays(next ? next.starts_on : addDays(semester.starts_on, WEEKS_BETWEEN_STARTS * 7), -21);
    return [...semesterCalendar(semester.starts_on), ...holidaysBetween(from, to)].map((item) => ({
      id: random.id(),
      semester_id: semester.id,
      title: item.title,
      kind: item.kind,
      starts_on: item.startsOn,
      ends_on: item.endsOn,
    }));
  });

  // Faculties, programs, courses -------------------------------------------------------------------

  const faculties = FACULTIES.map(({ code, name }) => ({ id: random.id(), code, name }));
  const facultyId = idsBy(faculties, (row) => row.code);

  const study_programs = PROGRAMS.map((program) => ({
    id: random.id(),
    faculty_id: facultyId(program.faculty),
    code: program.code,
    name: program.name,
    degree: "S1",
    registration_fee: program.registrationFee,
    fee_per_sks: program.feePerSks,
  }));
  const programId = idsBy(study_programs, (row) => row.code);

  const courses = COURSES.map((course) => ({
    id: random.id(),
    study_program_id: programId(course.code.slice(0, 2)),
    code: course.code,
    name: course.name,
    sks: course.sks,
    recommended_semester: course.semester,
    is_required: true,
    kind: course.kind,
  }));
  const courseId = idsBy(courses, (row) => row.code);
  const course_prerequisites = COURSES.flatMap((course) =>
    course.requires.map((required) => ({
      id: random.id(),
      course_id: courseId(course.code),
      required_course_id: courseId(required),
    })),
  );

  // People -----------------------------------------------------------------------------------------

  const lecturerCount = LECTURERS.FTI + LECTURERS.FEB;
  const studentCount = Object.values(COHORT).reduce((sum, count) => sum + count, 0);
  const names = pickNames(random, lecturerCount + studentCount);
  const nextName = () => names.pop()!;

  const profiles: {
    id: string;
    auth_user_id: null;
    role: "student" | "lecturer" | "parent";
    full_name: string;
    email: string;
    avatar_url: null;
    is_owner: false;
    is_demo_account: false;
  }[] = [];
  const addProfile = (role: "student" | "lecturer" | "parent", fullName: string, emailName: string) => {
    const id = random.id();
    profiles.push({
      id,
      auth_user_id: null,
      role,
      full_name: fullName,
      email: `${emailName}@example.com`,
      avatar_url: null,
      is_owner: false,
      is_demo_account: false,
    });
    return id;
  };

  const lecturers = (Object.keys(LECTURERS) as FacultyKey[]).flatMap((faculty, facultyIndex) =>
    Array.from({ length: LECTURERS[faculty] }, (_, index) => {
      const nidn = `04${String(facultyIndex + 1).padStart(2, "0")}${String(index + 1).padStart(6, "0")}`;
      const isDemoLecturer = faculty === "FTI" && index === 0;
      const name = index % 3 === 0 ? `Dr. ${nextName()}` : `${nextName()}, ${faculty === "FTI" ? "M.Kom." : "M.M."}`;
      return {
        id: random.id(),
        profile_id: isDemoLecturer ? accounts.lecturer : addProfile("lecturer", name, nidn),
        nidn,
        faculty_id: facultyId(faculty),
      };
    }),
  );
  const facultyLecturers = (faculty: FacultyKey) => lecturers.filter((row) => row.faculty_id === facultyId(faculty));
  const [demoLecturer, colleague, ...otherFti] = facultyLecturers("FTI") as [
    (typeof lecturers)[number],
    (typeof lecturers)[number],
    ...typeof lecturers,
  ];

  const sequence = new Map<string, number>();
  const makeStudents = (
    program: ProgramKey,
    count: number,
    entryYear: number,
    advisors: typeof lecturers,
    permanentProfile?: string,
  ) =>
    Array.from({ length: count }, (_, index) => {
      const prefix = `${String(entryYear).slice(2)}${PROGRAMS.findIndex(({ code }) => code === program) + 1}`;
      const number = (sequence.get(prefix) ?? 0) + 1;
      sequence.set(prefix, number);
      const nim = `${prefix}${String(number).padStart(4, "0")}`;
      return {
        id: random.id(),
        profile_id: index === 0 && permanentProfile ? permanentProfile : addProfile("student", nextName(), nim),
        nim,
        study_program_id: programId(program),
        advisor_id: advisors[Math.floor((index * advisors.length) / count)]!.id,
        entry_year: entryYear,
        status: "active" as "active" | "on_leave" | "inactive" | "graduated",
      };
    });

  const offering = OFFERINGS[term];
  const entryYearFor = (semester: number) => academicYear - Math.ceil(semester / 2) + 1;
  const mainEntry = entryYearFor(offering.mainSemester);
  const lowerEntry = entryYearFor(offering.lowerSemester);

  // The demo lecturer comes first, so the demo student is one of their advisees.
  const cohorts = {
    main: makeStudents("IF", COHORT.main, mainEntry, [demoLecturer, colleague], accounts.student),
    lower: makeStudents("IF", COHORT.lower, lowerEntry, [otherFti[0]!]),
    final: makeStudents("IF", COHORT.final, academicYear - FINAL_YEARS_AGO, [demoLecturer], accounts.finalStudent),
    thesis: makeStudents("IF", COHORT.thesis, academicYear - THESIS_YEARS_AGO, [demoLecturer, colleague]),
    SI: makeStudents("SI", COHORT.SI, lowerEntry, otherFti.slice(1)),
    MN: makeStudents("MN", COHORT.MN, lowerEntry, facultyLecturers("FEB").slice(0, 3)),
    AK: makeStudents("AK", COHORT.AK, lowerEntry, facultyLecturers("FEB").slice(3)),
  };
  cohorts.SI.at(-1)!.status = "on_leave";
  cohorts.MN.at(-1)!.status = "inactive";
  cohorts.thesis.at(-1)!.status = "graduated";
  const students = Object.values(cohorts).flat();
  // The demo parent has two children here. The younger one gets the family name.
  const sibling = cohorts.lower[0]!;
  profiles.find(({ id }) => id === sibling.profile_id)!.full_name = SIBLING_NAME;
  const debtor = cohorts.SI[0]!;
  const demoStudent = cohorts.main[0]!;
  // An advisee of the demo lecturer with an IPS below 2.00, who may take only 15 SKS now.
  const struggling = cohorts.main[6]!;

  // Classes and their weekly times -----------------------------------------------------------------

  // The main class falls on today's weekday, so the demo accounts always have something today.
  // On a weekend it is a Thursday class with this week's session moved to today.
  const mainDay = (isWeekend(today) ? 4 : weekdayOf(today)) as 1 | 2 | 3 | 4 | 5;
  const dayOrder = random.shuffle([1, 2, 3, 4, 5] as const);
  const place = createTimetable();

  const classes: {
    id: string;
    course_id: string;
    semester_id: string;
    lecturer_id: string;
    section: string;
    capacity: number;
    weight_assignment: number;
    weight_uts: number;
    weight_uas: number;
    grades_published_at: string | null;
  }[] = [];
  const class_meetings: {
    id: string;
    class_id: string;
    weekday: number;
    start_time: string;
    end_time: string;
    room: string;
  }[] = [];
  const class_sessions: SessionRow[] = [];
  const enrollments: { id: string; student_id: string; class_id: string }[] = [];
  /** The classes each active student takes this semester. */
  const choices = new Map<string, string[]>();
  const learningClasses: LearningClass[] = [];

  type ClassPlan = {
    code: string;
    section?: string;
    lecturer: (typeof lecturers)[number];
    students: typeof students;
    audiences: readonly string[];
    capacity?: number;
    fixed?: { weekday: 1 | 2 | 3 | 4 | 5; slot: 0 | 1 | 2 | 3 };
    isOnline?: boolean;
  };

  const addClass = (plan: ClassPlan) => {
    const course = COURSES.find(({ code }) => code === plan.code)!;
    const enrolled = plan.students.filter(({ status }) => status === "active");
    const id = random.id();
    classes.push({
      id,
      course_id: courseId(plan.code),
      semester_id: activeSemester.id,
      lecturer_id: plan.lecturer.id,
      section: plan.section ?? "A",
      capacity: plan.capacity ?? 30,
      weight_assignment: 30,
      weight_uts: 30,
      weight_uas: 40,
      grades_published_at: null,
    });
    for (const student of enrolled) choices.set(student.id, [...(choices.get(student.id) ?? []), id]);
    if (course.kind === "thesis") return id;
    learningClasses.push({
      id,
      name: course.name,
      section: plan.section ?? "A",
      lecturerId: plan.lecturer.id,
      studentIds: enrolled.map((student) => student.id),
      hasSubmissions: plan.audiences.includes("main"),
    });

    const faculty = PROGRAMS.find(({ code }) => code === plan.code.slice(0, 2))!.faculty;
    const { weekday, startTime, endTime, room } = place(
      {
        audiences: plan.audiences,
        lecturer: plan.lecturer.id,
        rooms: ROOMS[faculty],
        sks: course.sks,
        fixed: plan.fixed,
      },
      dayOrder,
    );
    class_meetings.push({ id: random.id(), class_id: id, weekday, start_time: startTime, end_time: endTime, room });

    for (let number = 1; number <= SESSION_COUNT; number += 1) {
      const date = sessionDate(startsOn, weekday, number);
      const type = sessionType(number);
      // Exams are always on campus.
      const isOnline = type === "lecture" && (plan.isOnline ?? (number === 4 || number === 11));
      class_sessions.push({
        id: random.id(),
        class_id: id,
        number,
        type,
        topic: TOPICS[number - 1] ?? null,
        starts_at: atJakarta(date, startTime).toISOString(),
        ends_at: atJakarta(date, endTime).toISOString(),
        mode: isOnline ? "online" : "onsite",
        room: isOnline ? null : room,
        meeting_url: isOnline
          ? `https://meet.example.com/${plan.code.toLowerCase()}-${plan.section ?? "a"}`.toLowerCase()
          : null,
        status: "scheduled",
        original_starts_at: null,
        change_reason: null,
      });
    }
    return id;
  };

  const [twiceTaught, second, third, ...rest] = offering.main;
  const half = COHORT.main / 2;
  const mainClass = addClass({
    code: twiceTaught,
    lecturer: demoLecturer,
    students: cohorts.main.slice(0, half),
    audiences: ["main"],
    fixed: { weekday: mainDay, slot: 2 },
  });
  const otherSection = addClass({
    code: twiceTaught,
    section: "B",
    lecturer: demoLecturer,
    students: cohorts.main.slice(half),
    audiences: ["main"],
    fixed: { weekday: mainDay, slot: 0 },
    // Full, so the demo student has to take section A.
    capacity: half,
  });
  // At the same time as the main class, so the demo student meets a clash when improving their C.
  addClass({
    code: offering.improvable,
    lecturer: colleague,
    students: cohorts.lower,
    audiences: ["lower"],
    fixed: { weekday: mainDay, slot: 2 },
  });
  const secondClass = addClass({
    code: second,
    lecturer: demoLecturer,
    students: cohorts.main,
    audiences: ["main"],
  });
  // Online, and on the same day as the main class, so the Join button can be seen.
  const onlineClass = addClass({
    code: third,
    lecturer: colleague,
    students: cohorts.main,
    audiences: ["main"],
    fixed: { weekday: mainDay, slot: 3 },
    capacity: COHORT.main + 1,
    isOnline: true,
  });
  const restClasses = rest.map((code, index) =>
    addClass({
      code,
      lecturer: otherFti[index % 2]!,
      students: index === 0 ? cohorts.main.filter((student) => student !== struggling) : cohorts.main,
      audiences: ["main"],
    }),
  );
  offering.lower.forEach((code, index) => {
    if (code === offering.improvable) return;
    const isRetake = code === offering.retake;
    addClass({
      code,
      lecturer: [colleague, ...otherFti.slice(0, 2)][index % 3]!,
      students: isRetake ? [demoStudent, ...cohorts.lower] : cohorts.lower,
      audiences: isRetake ? ["lower", "main"] : ["lower"],
    });
  });
  const teaching: Record<"SI" | "MN" | "AK", typeof lecturers> = {
    SI: otherFti.slice(2),
    MN: facultyLecturers("FEB").slice(0, 3),
    AK: facultyLecturers("FEB").slice(3),
  };
  offering.others.forEach((code, index) => {
    const program = code.slice(0, 2) as "SI" | "MN" | "AK";
    const team = teaching[program];
    addClass({ code, lecturer: team[index % team.length]!, students: cohorts[program], audiences: [program] });
  });
  // The demo lecturer is the coordinator, so visitors can try that duty too.
  const thesisClass = addClass({
    code: THESIS_COURSE,
    lecturer: demoLecturer,
    students: [...cohorts.final, ...cohorts.thesis.slice(0, -FINISHED_STORIES)],
    audiences: ["final"],
  });

  // Earlier semesters ------------------------------------------------------------------------------

  const cohort = (
    key: keyof typeof cohorts,
    semester: number,
    current: readonly string[],
    failures: number,
  ): Cohort => ({
    program: key === "SI" || key === "MN" || key === "AK" ? key : "IF",
    semester,
    studentIds: cohorts[key].map(({ id }) => id),
    current,
    failures,
  });
  const othersOf = (program: ProgramKey) => offering.others.filter((code) => code.startsWith(program));
  const history = buildHistory({
    random,
    cohorts: [
      cohort("main", offering.mainSemester, offering.main, 2),
      cohort("lower", offering.lowerSemester, offering.lower, 1),
      cohort("final", finalSemester, [THESIS_COURSE], 0),
      cohort("thesis", pastCount + 1, [THESIS_COURSE], 0),
      cohort("SI", offering.lowerSemester, othersOf("SI"), 2),
      cohort("MN", offering.lowerSemester, othersOf("MN"), 2),
      cohort("AK", offering.lowerSemester, othersOf("AK"), 2),
    ],
    semesterBefore: (count) => {
      const semester = semesters[pastCount - count]!;
      return {
        id: semester.id,
        startsOn: semester.starts_on,
        gradesPublishedAt: atJakarta(addDays(semester.starts_on, (SEMESTER_WEEKS + 1) * 7), "10:00").toISOString(),
      };
    },
    courseId,
    lecturerIds: {
      IF: facultyLecturers("FTI").map(({ id }) => id),
      SI: teaching.SI.map(({ id }) => id),
      MN: teaching.MN.map(({ id }) => id),
      AK: teaching.AK.map(({ id }) => id),
    },
    demoStudent: { id: demoStudent.id, failed: offering.retake, improvable: offering.improvable },
    retaker: {
      id: cohorts.final[0]!.id,
      code: "IF304",
      semestersLater: finalSemester - offering.mainSemester,
    },
    strugglingId: struggling.id,
  });
  classes.push(...history.classes);
  enrollments.push(...history.enrollments);

  // Last semester's thesis class. Whoever did not finish takes it again now.
  const previousThesisClass = random.id();
  classes.push({
    ...classes.find(({ id }) => id === thesisClass)!,
    id: previousThesisClass,
    semester_id: semesters[pastCount - 1]!.id,
  });
  for (const student of cohorts.thesis) {
    enrollments.push({ id: random.id(), student_id: student.id, class_id: previousThesisClass });
  }

  // KRS --------------------------------------------------------------------------------------------

  type KrsStatus = "draft" | "submitted" | "approved" | "rejected";
  /** During the KRS period every status can be seen, and the demo lecturer has work waiting. */
  const krsStatusOf = (student: (typeof students)[number]): KrsStatus | null => {
    if (period !== "krs") return "approved";
    const position = cohorts.main.indexOf(student);
    if (student === demoStudent || student === debtor || cohorts.final.includes(student)) return "draft";
    // These fill section B of the main class.
    if (position >= half) return position % 2 === 0 ? "approved" : "submitted";
    if (position >= 1) return KRS_OF_ADVISEES[position - 1]!;
    // One of them has not taken the thesis again yet.
    if (cohorts.thesis.includes(student)) return student === cohorts.thesis[0] ? "draft" : "approved";
    const chance = random.next();
    return chance < 0.5 ? "approved" : chance < 0.75 ? "submitted" : chance < 0.85 ? "draft" : null;
  };

  const krs: {
    id: string;
    student_id: string;
    semester_id: string;
    status: KrsStatus;
    submitted_at: string | null;
    reviewed_by: string | null;
    reviewed_at: string | null;
    note: string | null;
  }[] = [];
  const krs_items: { id: string; krs_id: string; class_id: string }[] = [];
  const HOUR = 60 * 60 * 1000;
  const krsCloses = Date.parse(activeSemester.krs_closes_at);
  for (const student of students) {
    const chosen = choices.get(student.id);
    const status = chosen && krsStatusOf(student);
    if (!chosen || !status) continue;
    const id = random.id();
    const isReviewed = status === "approved" || status === "rejected";
    // Sent a few days ago, but never before the KRS period opened.
    const submittedAt = Math.min(now.getTime(), krsCloses) - (30 + Math.floor(random.next() * 100)) * HOUR;
    krs.push({
      id,
      student_id: student.id,
      semester_id: activeSemester.id,
      status,
      submitted_at: status === "draft" ? null : new Date(submittedAt).toISOString(),
      reviewed_by: isReviewed ? student.advisor_id : null,
      reviewed_at: isReviewed ? new Date(submittedAt + 20 * HOUR).toISOString() : null,
      note: status === "rejected" ? "SKS masih terlalu sedikit. Tambah satu atau dua kelas lagi." : null,
    });
    // The demo student and the rejected one have only started choosing.
    const isUnfinished = period === "krs" && (student === demoStudent || status === "rejected");
    for (const classId of isUnfinished ? chosen.slice(0, 3) : chosen) {
      krs_items.push({ id: random.id(), krs_id: id, class_id: classId });
    }
    if (status === "approved") {
      for (const classId of chosen) enrollments.push({ id: random.id(), student_id: student.id, class_id: classId });
    }
  }

  // Changes to single sessions ---------------------------------------------------------------------

  const findSession = (classId: string, number: number) =>
    class_sessions.find((session) => session.class_id === classId && session.number === number);
  const move = (session: SessionRow, date: IsoDate, time: string, reason: string) => {
    const start = atJakarta(date, time);
    const length = Date.parse(session.ends_at) - Date.parse(session.starts_at);
    session.original_starts_at = session.starts_at;
    session.starts_at = start.toISOString();
    session.ends_at = new Date(start.getTime() + length).toISOString();
    session.change_reason = reason;
  };
  const saturdayOf = (weekNumber: number) => addDays(startsOn, (weekNumber - 1) * 7 + SATURDAY_OFFSET);

  if (period !== "krs") {
    if (isWeekend(today)) {
      move(findSession(mainClass, currentWeek)!, today, TODAY_TIME, "Kelas pengganti");
    }
    move(findSession(restClasses[0]!, 3)!, saturdayOf(3), MAKE_UP_TIME, "Dosen mengikuti seminar nasional");

    const nextWeek = findSession(onlineClass, currentWeek + 1);
    if (nextWeek?.type === "lecture") {
      nextWeek.status = "cancelled";
      nextWeek.change_reason = "Dosen berhalangan hadir";
    }
    const later = [currentWeek + 2, currentWeek + 3]
      .map((number) => findSession(restClasses[1]!, number))
      .find((session) => session?.type === "lecture");
    if (later) move(later, saturdayOf(later.number), MAKE_UP_TIME, "Ruangan dipakai untuk acara fakultas");
  }

  const nameOf = new Map(profiles.map((row) => [row.id, row.full_name]));
  const demoName = (profileId: string) =>
    nameOf.get(profileId) ?? DEMO_ACCOUNTS.find(({ key }) => accounts[key] === profileId)!.fullName;
  const learning = buildLearning({
    random,
    now,
    period,
    classes: learningClasses,
    sessions: class_sessions,
    mainClassId: mainClass,
    demoStudentId: demoStudent.id,
    demoLecturerId: demoLecturer.id,
    programId: demoStudent.study_program_id,
    accounts,
    waitingKrs: krs
      .filter((row) => row.status === "submitted")
      .flatMap((row) => {
        const student = students.find(({ id }) => id === row.student_id)!;
        if (student.advisor_id !== demoLecturer.id) return [];
        const sks = krs_items
          .filter(({ krs_id }) => krs_id === row.id)
          .map(({ class_id }) => classes.find(({ id }) => id === class_id)!.course_id)
          .reduce((sum, id) => sum + courses.find((item) => item.id === id)!.sks, 0);
        return [
          { studentId: student.id, name: nameOf.get(student.profile_id) ?? "", sks, submittedAt: row.submitted_at! },
        ];
      }),
  });

  const profileOf = new Map(students.map((row) => [row.id, row.profile_id]));
  const attendance = buildAttendance({
    random,
    now,
    period,
    classes: learningClasses,
    sessions: class_sessions,
    mainClassId: mainClass,
    demoStudentId: demoStudent.id,
    demoLecturerId: demoLecturer.id,
    accounts,
    studentName: (studentId) => nameOf.get(profileOf.get(studentId) ?? "") ?? "",
  });

  const finalStudentName = DEMO_ACCOUNTS.find(({ key }) => key === "finalStudent")!.fullName;
  const theses = buildTheses({
    random,
    now,
    period,
    startsOn,
    previousStartsOn: semesters[pastCount - 1]!.starts_on,
    starters: period === "krs" ? [] : cohorts.final,
    others: cohorts.thesis,
    demoLecturer,
    lecturers: facultyLecturers("FTI"),
    sessions: class_sessions,
    classes,
    enrollments: [previousThesisClass, thesisClass].flatMap((id) =>
      enrollments.filter(({ class_id }) => class_id === id),
    ),
    nameOf: (profileId) => nameOf.get(profileId) ?? finalStudentName,
  });

  const exams = buildExams({
    random,
    now,
    period,
    classes: learningClasses,
    sessions: class_sessions,
    enrollments,
    demoStudentId: demoStudent.id,
    demoLecturerId: demoLecturer.id,
  });

  const finance = buildFinance({
    random,
    now,
    period,
    accounts,
    semesters,
    activeSemester,
    programs: study_programs,
    courses,
    classes,
    sessions: class_sessions,
    enrollments,
    attendance: attendance.attendance,
    krs,
    students,
    demoStudent,
    finalStudent: cohorts.final[0]!,
    sibling,
    debtor,
    // They have nothing left to take.
    waiting: cohorts.thesis.at(-FINISHED_STORIES)!,
    nameOf: demoName,
    addParent: (fullName, emailName) => addProfile("parent", fullName, emailName),
  });

  const events = buildEvents({
    random,
    now,
    accounts,
    people: [...students, ...lecturers].map((row) => row.profile_id).filter((id) => nameOf.has(id)),
  });

  const thesisCourse = courseId(THESIS_COURSE);
  const regularClassesOf = (semesterId: string) =>
    classes.filter((row) => row.semester_id === semesterId && row.course_id !== thesisCourse);
  const pastClasses = regularClassesOf(semesters[pastCount - 1]!.id);
  const currentClasses = regularClassesOf(activeSemester.id);
  const evaluations = buildEvaluations({
    random,
    now,
    classes: [...pastClasses, ...currentClasses],
    sessions: class_sessions,
    enrollments,
    demoStudentId: demoStudent.id,
    finalStudentId: cohorts.final[0]!.id,
    demoLecturerId: demoLecturer.id,
  });
  const changes = buildChanges({
    random,
    now,
    accounts,
    demoLecturerId: demoLecturer.id,
    demoStudentId: demoStudent.id,
    lecturers,
    pastClasses,
    currentClasses,
    sessions: class_sessions,
    enrollments,
    grades: history.grades,
    attendance: attendance.attendance,
  });
  const projects = buildGroupProjects({
    random,
    now,
    period,
    mainClass: learningClasses.find(({ id }) => id === mainClass)!,
    secondClass: learningClasses.find(({ id }) => id === secondClass)!,
    sessions: class_sessions,
    demoStudentId: demoStudent.id,
    demoStudentProfileId: accounts.student,
  });
  const running = projects.assignments.find((row) => row.group_mode === "students" && row.class_id === mainClass);
  const talks = buildDiscussions({
    random,
    now,
    period,
    mainClass: learningClasses.find(({ id }) => id === mainClass)!,
    classmates: learningClasses
      .find(({ id }) => id === mainClass)!
      .studentIds.filter((id) => id !== demoStudent.id)
      .map((id) => profileOf.get(id)!),
    groups: projects.project_groups
      .filter((row) => row.assignment_id === running?.id)
      .map((row) => ({
        id: row.id,
        assignmentId: row.assignment_id,
        number: row.number,
        title: running!.title,
        members: projects.project_group_members
          .filter(({ group_id }) => group_id === row.id)
          .map(({ student_id }) => profileOf.get(student_id)!),
      })),
    accounts,
    nameOf: demoName,
  });

  const syllabi = buildSyllabi({
    random,
    now,
    writtenAt: new Date(Date.parse(activeSemester.krs_opens_at) - 7 * 24 * 60 * 60 * 1000),
    classes: learningClasses,
    sessions: class_sessions,
    emptyClassId: otherSection,
    draftClassId: learningClasses.find(
      ({ lecturerId }) => lecturerId !== demoLecturer.id && lecturerId !== colleague.id,
    )!.id,
  });
  const submissions = [...learning.submissions, ...projects.submissions];
  const submission_reviews = [...learning.submission_reviews, ...projects.submission_reviews];
  const rubrics = buildRubrics({
    random,
    written: learning.assignments.filter((row) => row.class_id === mainClass && row.title.startsWith("Tugas 2")),
    projects: projects.assignments.filter((row) => row.class_id === mainClass),
    submissions,
    reviews: submission_reviews,
    members: projects.project_group_members,
  });

  return {
    faculties,
    study_programs,
    profiles,
    lecturers,
    students,
    semesters,
    calendar_items,
    courses,
    course_prerequisites,
    classes,
    class_meetings,
    class_sessions,
    ...syllabi,
    enrollments,
    grades: [...history.grades, ...exams.grades, ...theses.grades],
    exam_seats: exams.exam_seats,
    krs,
    krs_items,
    ...learning,
    assignments: [
      ...learning.assignments.map((row) => ({
        ...row,
        group_mode: null,
        group_min: null,
        group_max: null,
        groups_close_at: null,
      })),
      ...projects.assignments,
    ],
    submissions,
    submission_reviews,
    ...rubrics,
    project_groups: projects.project_groups,
    project_group_members: projects.project_group_members,
    group_tasks: projects.group_tasks,
    discussion_posts: talks.discussion_posts,
    conversations: talks.conversations,
    messages: talks.messages,
    ...attendance,
    ...changes,
    ...evaluations,
    theses: theses.theses,
    thesis_enrollments: theses.thesis_enrollments,
    thesis_supervisors: theses.thesis_supervisors,
    thesis_guidance_logs: theses.thesis_guidance_logs,
    thesis_defenses: theses.thesis_defenses,
    thesis_scores: theses.thesis_scores,
    student_semesters: finance.student_semesters,
    bills: finance.bills,
    bill_items: finance.bill_items,
    virtual_accounts: finance.virtual_accounts,
    payments: finance.payments,
    parent_links: finance.parent_links,
    ...events,
    notifications: [
      ...learning.notifications,
      ...attendance.notifications,
      ...theses.notifications,
      ...finance.notifications,
      ...projects.notifications,
      ...talks.notifications,
    ],
  };
}

export type DemoData = ReturnType<typeof buildDemoData>;

function idsBy<Row extends { id: string }>(rows: readonly Row[], key: (row: Row) => string) {
  const ids = new Map(rows.map((row) => [key(row), row.id]));
  return (value: string): string => {
    const id = ids.get(value);
    if (!id) throw new Error(`Unknown demo reference: ${value}`);
    return id;
  };
}
