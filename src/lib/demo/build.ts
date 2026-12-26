import {
  addDays,
  atJakarta,
  isWeekend,
  jakartaDate,
  weekdayOf,
  type IsoDate,
  type Weekday,
} from "@/lib/academic/dates";
import { cumulativeGpa, DEFAULT_WEIGHTS, finalScore, gradeFor } from "@/lib/academic/grades";
import {
  academicYearLabel,
  academicYearOfStart,
  SEMESTER_WEEKS,
  semesterStartFor,
  sessionDate,
  SHORT_WEEKS,
  shortSessionDate,
  studentSemester,
  termOfStart,
  WEEKS_BETWEEN_STARTS,
  type Term,
} from "@/lib/academic/semester";
import { ASSISTANT_MIN_GPA } from "@/lib/academic/assistants";
import { MBKM_MAX_SKS } from "@/lib/academic/mbkm";
import { INTERNSHIP_KINDS, type InternshipKind } from "@/lib/academic/internship";
import { SESSION_COUNT, sessionType } from "@/lib/academic/session-strip";

import { DEMO_ACCOUNTS } from "./accounts";
import { buildAssistants } from "./assistants";
import { buildAttendance } from "./attendance";
import {
  holidaysBetween,
  KRS_OPENS_DAYS_BEFORE,
  semesterCalendar,
  SHORT_KRS_OPENS_DAYS_BEFORE,
  shortCalendar,
} from "./calendar";
import { buildChanges } from "./changes";
import {
  COURSES,
  FACULTIES,
  FIRST_COURSES,
  INTERNSHIP_COURSES,
  OFFERINGS,
  PROGRAMS,
  THESIS_COURSE,
  type FacultyKey,
  type ProgramKey,
} from "./curriculum";
import { buildDiscussions } from "./discussions";
import { buildEvaluations } from "./evaluations";
import { buildEvents } from "./events";
import { buildExams } from "./exams";
import { buildAid } from "./aid";
import { buildFinance } from "./finance";
import { buildFirstYear } from "./first-year";
import { buildHistory, type Cohort } from "./history";
import { buildGraduation } from "./graduation";
import { buildGroupProjects } from "./groups";
import { buildInternships, STORY_COUNT } from "./internships";
import { buildJournals } from "./journals";
import { buildLearning, type DemoAccounts, type LearningClass } from "./learning";
import { buildMbkm } from "./mbkm";
import { pickNames } from "./names";
import { PERIOD_WEEK, type Period } from "./periods";
import { buildPlans } from "./plans";
import { createRandom } from "./random";
import { buildRubrics } from "./rubrics";
import { buildServices } from "./services";
import { buildSyllabi } from "./syllabi";
import { buildTheses, FINISHED_STORIES, GRADUATED_STORIES, STORIES } from "./theses";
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
/** 99 students in total. */
const COHORT = { main: 20, lower: 8, fresh: 10, mobile: 3, final: 2, thesis: STORIES.length, SI: 13, MN: 13, AK: 13 };
const SIBLING_NAME = "Dinda Pratama";
const FINAL_YEARS_AGO = 3;
/** They finished every other course. Only the thesis is left, and for six of them their Kerja Praktik. */
const THESIS_YEARS_AGO = 4;
/** They spend a semester outside the program, semester 5 or 6. */
const MOBILE_YEARS_AGO = 2;
/** The semester in which an older student did theirs, and the one in which another was refused. */
const MBKM_BEFORE = { finished: 6, rejected: 5 };
const REFUSED_COURSES = 3;
/** What a semester antara offers besides the two courses of the demo student. */
const SHORT_COURSES = { IF: "IF205", SI: "SI204", MN: "MN204", AK: "AK203" } as const;
const SHORT_CLASS_SIZE = 8;
const SATURDAY_OFFSET = 5;
const MAKE_UP_TIME = "09:00";
const GRADES_PUBLISHED_DAYS_AGO = 3;
const LOW_UAS = 64;
/** B+, which an Asisten Dosen needs in the course. */
const ASSISTANT_SCORE = 78;
const BETTER_BY = 5;
const CLASS_ASSISTANTS = 3;
const UNIT_ASSISTANTS = 4;
const LEAVE_DECIDED_DAYS_AGO = 10;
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

/** In the KRS period, when these of their other advisees wait for a seat, by when they joined. */
const QUEUED_HOURS_AGO = [20, 6] as const;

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
  const isShort = period === "antara";
  // A semester antara comes after a genap that is over, so everyone is about to start the ganjil after it. The cohorts
  // are those of that ganjil.
  const term = isShort ? "ganjil" : termOfStart(startsOn);
  const academicYear = isShort ? Number(addDays(startsOn, SHORT_WEEKS * 7).slice(0, 4)) : academicYearOfStart(startsOn);

  // Semesters and calendar -------------------------------------------------------------------------

  /** The semester this many semesters after the current one. Negative numbers are in the past. */
  const semesterRow = (offset: number) => {
    const isShortOne = isShort && offset === 0;
    // The genap before a semester antara ends when that one starts.
    const weeks =
      isShort && offset < 0 ? (offset + 1) * WEEKS_BETWEEN_STARTS - SEMESTER_WEEKS : offset * WEEKS_BETWEEN_STARTS;
    const start = addDays(startsOn, weeks * 7);
    const position = academicYear * 2 + (term === "genap" ? 1 : 0) + offset - (isShortOne ? 1 : 0);
    const semesterTerm: Term = isShortOne ? "antara" : position % 2 === 0 ? "ganjil" : "genap";
    const krsDays = isShortOne ? SHORT_KRS_OPENS_DAYS_BEFORE : KRS_OPENS_DAYS_BEFORE;
    return {
      id: random.id(),
      academic_year: academicYearLabel(Math.floor(position / 2)),
      term: semesterTerm,
      starts_on: start,
      ends_on: addDays(start, (isShortOne ? SHORT_WEEKS : SEMESTER_WEEKS) * 7 - 1),
      krs_opens_at: atJakarta(addDays(start, -krsDays), "00:00").toISOString(),
      krs_closes_at: atJakarta(start, "00:00").toISOString(),
      is_active: offset === 0,
    };
  };
  // From the first semester of the oldest students to the end of this academic year.
  const finalSemester = studentSemester(academicYear - FINAL_YEARS_AGO, academicYear, term);
  const pastCount = studentSemester(academicYear - THESIS_YEARS_AGO, academicYear, term) - 1;
  const semesters = Array.from({ length: pastCount + (term === "ganjil" && !isShort ? 2 : 1) }, (_, index) =>
    semesterRow(index - pastCount),
  );
  const activeSemester = semesters[pastCount]!;

  const calendar_items = semesters.flatMap((semester, index) => {
    const next = semesters[index + 1];
    const from = index === 0 ? addDays(semester.starts_on, -21) : addDays(semester.starts_on, -20);
    const to = addDays(next ? next.starts_on : addDays(semester.starts_on, WEEKS_BETWEEN_STARTS * 7), -21);
    const isBeforeShort = next?.term === "antara";
    const plan =
      semester.term === "antara"
        ? shortCalendar(semester.starts_on)
        : // The wisuda after this genap is in the calendar of the semester antara.
          semesterCalendar(semester.starts_on).filter(({ kind }) => !(isBeforeShort && kind === "graduation"));
    return [...plan, ...holidaysBetween(from, to)].map((item) => ({
      id: random.id(),
      semester_id: semester.id,
      title: item.title,
      kind: item.kind,
      starts_on: item.startsOn,
      ends_on: item.endsOn,
    }));
  });

  const ceremonyDay = calendar_items.find(
    (row) => row.semester_id === activeSemester.id && row.kind === "graduation",
  )!.starts_on;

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
    /** A demo account in this place. */
    permanent?: { at: number; profileId: string },
  ) =>
    Array.from({ length: count }, (_, index) => {
      const prefix = `${String(entryYear).slice(2)}${PROGRAMS.findIndex(({ code }) => code === program) + 1}`;
      const number = (sequence.get(prefix) ?? 0) + 1;
      sequence.set(prefix, number);
      const nim = `${prefix}${String(number).padStart(4, "0")}`;
      return {
        id: random.id(),
        profile_id: index === permanent?.at ? permanent.profileId : addProfile("student", nextName(), nim),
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
  // In a genap, and in the semester antara after it, the lower year are the newest students themselves.
  const isFirstSemester = term === "ganjil" && !isShort;
  const freshSemester = isFirstSemester ? 1 : offering.lowerSemester;

  // The demo lecturer comes first, so the demo student is one of their advisees.
  const cohorts = {
    main: makeStudents("IF", COHORT.main, mainEntry, [demoLecturer, colleague], {
      at: 0,
      profileId: accounts.student,
    }),
    lower: makeStudents("IF", COHORT.lower, lowerEntry, [otherFti[0]!]),
    fresh: makeStudents("IF", COHORT.fresh, entryYearFor(freshSemester), [otherFti[0]!], {
      at: 0,
      profileId: accounts.freshman,
    }),
    // The first one is an advisee of the demo lecturer, who has to decide.
    mobile: makeStudents("IF", COHORT.mobile, academicYear - MOBILE_YEARS_AGO - (isShort ? 1 : 0), [
      demoLecturer,
      colleague,
      colleague,
    ]),
    final: makeStudents("IF", COHORT.final, academicYear - FINAL_YEARS_AGO, [demoLecturer], {
      at: 0,
      profileId: accounts.finalStudent,
    }),
    thesis: makeStudents("IF", COHORT.thesis, academicYear - THESIS_YEARS_AGO, [demoLecturer, colleague], {
      at: COHORT.thesis - GRADUATED_STORIES - 1,
      profileId: accounts.graduate,
    }),
    SI: makeStudents("SI", COHORT.SI, lowerEntry, otherFti.slice(1)),
    MN: makeStudents("MN", COHORT.MN, lowerEntry, facultyLecturers("FEB").slice(0, 3)),
    AK: makeStudents("AK", COHORT.AK, lowerEntry, facultyLecturers("FEB").slice(3)),
  };
  const freshman = cohorts.fresh[0]!;
  freshman.advisor_id = demoLecturer.id;
  // Without a KRS, and an advisee of the demo lecturer, who has to decide on their cuti.
  const leaver = cohorts.lower.at(-1)!;
  leaver.advisor_id = demoLecturer.id;
  // Nobody is Non-Aktif before the KRS period closes.
  if (period !== "krs") leaver.status = "inactive";
  cohorts.SI.at(-1)!.status = "on_leave";
  cohorts.MN.at(-1)!.status = "inactive";
  const waiting = cohorts.thesis.slice(-FINISHED_STORIES, -GRADUATED_STORIES);
  const graduates = cohorts.thesis.slice(-GRADUATED_STORIES);
  for (const graduate of graduates) graduate.status = "graduated";
  // An advisee of the demo lecturer, so visitors can see their progress from both sides.
  waiting.at(-1)!.advisor_id = demoLecturer.id;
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

  const addClassRow = (plan: Pick<ClassPlan, "code" | "section" | "lecturer" | "capacity">, semesterId: string) => {
    const id = random.id();
    classes.push({
      id,
      course_id: courseId(plan.code),
      semester_id: semesterId,
      lecturer_id: plan.lecturer.id,
      section: plan.section ?? "A",
      capacity: plan.capacity ?? 30,
      weight_assignment: 30,
      weight_uts: 30,
      weight_uas: 40,
      grades_published_at: null,
    });
    return id;
  };
  const addClass = (plan: ClassPlan) => {
    const course = COURSES.find(({ code }) => code === plan.code)!;
    const enrolled = plan.students.filter(({ status }) => status === "active");
    const id = addClassRow(plan, activeSemester.id);
    for (const student of enrolled) choices.set(student.id, [...(choices.get(student.id) ?? []), id]);
    if (course.kind !== "regular") return id;
    learningClasses.push({
      id,
      name: course.name,
      section: plan.section ?? "A",
      lecturerId: plan.lecturer.id,
      studentIds: enrolled.map((student) => student.id),
      hasSubmissions: plan.audiences.includes("main") || enrolled.includes(freshman),
    });

    const faculty = PROGRAMS.find(({ code }) => code === plan.code.slice(0, 2))!.faculty;
    const { weekdays, startTime, endTime, room } = place(
      {
        audiences: plan.audiences,
        lecturer: plan.lecturer.id,
        rooms: ROOMS[faculty],
        sks: course.sks,
        fixed: plan.fixed,
        isTwice: isShort,
      },
      dayOrder,
    );
    for (const weekday of weekdays) {
      class_meetings.push({ id: random.id(), class_id: id, weekday, start_time: startTime, end_time: endTime, room });
    }

    for (let number = 1; number <= SESSION_COUNT; number += 1) {
      const [first, second = first] = weekdays as [Weekday, Weekday?];
      const date = isShort ? shortSessionDate(startsOn, [first, second], number) : sessionDate(startsOn, first, number);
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

  const teaching: Record<"SI" | "MN" | "AK", typeof lecturers> = {
    SI: otherFti.slice(2),
    MN: facultyLecturers("FEB").slice(0, 3),
    AK: facultyLecturers("FEB").slice(3),
  };
  const half = COHORT.main / 2;

  /** The regular classes of a ganjil or genap. */
  const addRegularClasses = () => {
    const lowerYear = isFirstSemester ? cohorts.lower : [...cohorts.lower, ...cohorts.fresh];
    const [twiceTaught, second, third, ...rest] = offering.main;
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
      students: lowerYear,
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
        students: isRetake ? [demoStudent, ...lowerYear] : lowerYear,
        audiences: isRetake ? ["lower", "main"] : ["lower"],
      });
    });
    offering.others.forEach((code, index) => {
      const program = code.slice(0, 2) as "SI" | "MN" | "AK";
      const team = teaching[program];
      addClass({ code, lecturer: team[index % team.length]!, students: cohorts[program], audiences: [program] });
    });
    if (isFirstSemester) {
      FIRST_COURSES.forEach((code, index) =>
        addClass({
          code,
          lecturer: otherFti[index % otherFti.length]!,
          students: cohorts.fresh,
          audiences: ["fresh"],
        }),
      );
    }
    return { mainClass, otherSection, secondClass, onlineClass, restClasses };
  };

  // Everyone in a semester antara failed the course or barely passed it.
  const shortGroups = {
    main: cohorts.main.slice(0, half),
    otherSection: cohorts.main.slice(half, half + 5),
    second: [demoStudent, ...cohorts.main.slice(4, 17)],
    IF: cohorts.lower,
    SI: cohorts.SI.slice(1, 1 + SHORT_CLASS_SIZE),
    MN: cohorts.MN.slice(0, SHORT_CLASS_SIZE),
    AK: cohorts.AK.slice(0, SHORT_CLASS_SIZE),
  };
  /** The classes of a semester antara, twice a week. The demo student takes the first and the third one. */
  const addShortClasses = () => {
    const mainClass = addClass({
      code: offering.retake,
      lecturer: demoLecturer,
      students: shortGroups.main,
      audiences: ["main"],
      fixed: { weekday: mainDay, slot: 2 },
    });
    const otherSection = addClass({
      code: offering.retake,
      section: "B",
      lecturer: demoLecturer,
      students: shortGroups.otherSection,
      audiences: ["main"],
      fixed: { weekday: mainDay, slot: 0 },
    });
    const secondClass = addClass({
      code: offering.improvable,
      lecturer: demoLecturer,
      students: shortGroups.second,
      audiences: ["main"],
      fixed: { weekday: mainDay, slot: 3 },
      isOnline: true,
    });
    const restClasses = (["IF", "SI", "MN", "AK"] as const).map((program) =>
      addClass({
        code: SHORT_COURSES[program],
        lecturer: program === "IF" ? otherFti[0]! : teaching[program][0]!,
        students: shortGroups[program],
        audiences: [program === "IF" ? "lower" : program],
      }),
    );
    return { mainClass, otherSection, secondClass, onlineClass: secondClass, restClasses };
  };
  const improvers = new Map(
    isShort
      ? [
          [offering.retake, [...shortGroups.main, ...shortGroups.otherSection]] as const,
          [offering.improvable, shortGroups.second] as const,
          ...(["IF", "SI", "MN", "AK"] as const).map(
            (program) => [SHORT_COURSES[program], shortGroups[program]] as const,
          ),
        ].map(([code, people]): [string, Set<string>] => [code, new Set(people.map(({ id }) => id))])
      : [],
  );
  const { mainClass, otherSection, secondClass, onlineClass, restClasses } = isShort
    ? addShortClasses()
    : addRegularClasses();
  // The demo lecturer is the coordinator, so visitors can try that duty too.
  const thesisPlan = { code: THESIS_COURSE, lecturer: demoLecturer };
  // A semester antara has no thesis and no internships.
  const thesisClass = isShort
    ? null
    : addClass({
        ...thesisPlan,
        students: [...cohorts.final, ...cohorts.thesis.slice(0, -FINISHED_STORIES)],
        audiences: ["final"],
      });

  // The final-year demo student takes KKN now, and four older students a late Kerja Praktik. Two more took it last
  // semester and are not done. The demo lecturer coordinates Kerja Praktik, and a colleague KKN.
  const lateFrom = 1 + STORY_COUNT.internship;
  const interns = cohorts.thesis.slice(1, lateFrom);
  const lateInterns = cohorts.thesis.slice(lateFrom, lateFrom + STORY_COUNT.late);
  const coordinators = { internship: demoLecturer, community: colleague };
  const addInternshipClass = (kind: InternshipKind, people: typeof students) =>
    isShort
      ? null
      : addClass({
          code: INTERNSHIP_COURSES[kind],
          lecturer: coordinators[kind],
          students: people,
          audiences: ["final"],
        });
  const internshipClasses = {
    internship: addInternshipClass("internship", interns),
    community: addInternshipClass("community", cohorts.final),
  };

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
  const othersOf = (program: ProgramKey) => (isShort ? [] : offering.others.filter((code) => code.startsWith(program)));
  const mobileSemester = studentSemester(cohorts.mobile[0]!.entry_year, academicYear, term);
  const history = buildHistory({
    random,
    cohorts: [
      cohort("main", offering.mainSemester, isShort ? [] : offering.main, 2),
      cohort("lower", offering.lowerSemester, isShort ? [] : offering.lower, 1),
      cohort("fresh", freshSemester, isShort ? [] : isFirstSemester ? FIRST_COURSES : offering.lower, 0),
      cohort("mobile", mobileSemester, [], 0),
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
        gradesPublishedAt: atJakarta(addDays(semester.starts_on, (SEMESTER_WEEKS - 1) * 7), "10:00").toISOString(),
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
    improvers,
    strugglingId: struggling.id,
  });
  const semesterOfClass = new Map(history.classes.map((row) => [row.id, row.semester_id]));
  /** Takes the classes of a student in one semester out of the history, and returns what they were. */
  const takeOut = (student: (typeof students)[number], semesterId: string) => {
    const isTheirs = (row: (typeof history.enrollments)[number]) =>
      row.student_id === student.id && semesterOfClass.get(row.class_id) === semesterId;
    const taken = history.enrollments.filter(isTheirs).map(({ id, class_id }) => ({
      courseId: history.classes.find((row) => row.id === class_id)!.course_id,
      grade: history.grades.find(({ enrollment_id }) => enrollment_id === id)!,
    }));
    const ids = new Set(history.enrollments.filter(isTheirs).map(({ id }) => id));
    history.enrollments = history.enrollments.filter(({ id }) => !ids.has(id));
    history.grades = history.grades.filter(({ enrollment_id }) => !ids.has(enrollment_id));
    return taken;
  };
  const previousSemester = semesters[pastCount - 1]!;
  // Before a semester antara, they were on Cuti or Non-Aktif in the genap.
  if (isShort) {
    for (const student of students.filter(({ status }) => status === "on_leave" || status === "inactive")) {
      takeOut(student, previousSemester.id);
    }
  }

  // MBKM -------------------------------------------------------------------------------------------

  const olderSemester = (semester: number) => semesters[semester - 1]!;
  const regularOf = (semester: number, limit: number) => {
    let sks = 0;
    return COURSES.filter((row) => row.code.startsWith("IF") && row.kind === "regular" && row.semester === semester)
      .filter((row) => (sks + row.sks > limit ? false : ((sks += row.sks), true)))
      .map((row) => ({ courseId: courseId(row.code), score: null, letter: null, points: null }));
  };
  const [finisher, refused] = interns as [(typeof students)[number], (typeof students)[number]];
  const mbkm = buildMbkm({
    random,
    now,
    current: cohorts.mobile.map((student) => {
      if (isShort) takeOut(student, previousSemester.id);
      return {
        student,
        semester: isShort ? previousSemester : activeSemester,
        courses: regularOf(isShort ? mobileSemester - 1 : mobileSemester, MBKM_MAX_SKS),
      };
    }),
    areApproved: isShort,
    finished: {
      student: finisher,
      semester: olderSemester(MBKM_BEFORE.finished),
      courses: takeOut(finisher, olderSemester(MBKM_BEFORE.finished).id).map(({ courseId, grade }) => ({
        courseId,
        score: grade.final_score,
        letter: grade.letter,
        points: grade.points,
      })),
    },
    rejected: {
      student: refused,
      semester: olderSemester(MBKM_BEFORE.rejected),
      courses: regularOf(MBKM_BEFORE.rejected, MBKM_MAX_SKS).slice(0, REFUSED_COURSES),
    },
    demoLecturer,
    colleague,
    nameOf: (profileId) => profiles.find(({ id }) => id === profileId)!.full_name,
  });

  // Published again a few days ago, after a correction. Its grades can still be appealed.
  const recentClass = history.classes.find(
    (row) =>
      row.semester_id === semesters[pastCount - 1]!.id &&
      row.lecturer_id === demoLecturer.id &&
      history.enrollments.some(({ class_id, student_id }) => class_id === row.id && student_id === demoStudent.id),
  )!;
  recentClass.grades_published_at = atJakarta(addDays(today, -GRADES_PUBLISHED_DAYS_AGO), "10:00").toISOString();
  // A UAS score that stands out below the others, so there is a reason to appeal.
  const ownRecent = history.enrollments.find(
    ({ class_id, student_id }) => class_id === recentClass.id && student_id === demoStudent.id,
  )!;
  const ownGrade = history.grades.find((row) => row.enrollment_id === ownRecent.id)!;
  ownGrade.uas_score = Math.min(ownGrade.uas_score, LOW_UAS);
  const lowered = finalScore(
    { assignment: ownGrade.assignment_score, uts: ownGrade.uts_score, uas: ownGrade.uas_score },
    DEFAULT_WEIGHTS,
  )!;
  const { letter, points } = gradeFor(lowered);
  Object.assign(ownGrade, { final_score: lowered, letter, points });

  // Assistants -------------------------------------------------------------------------------------

  const courseOfPast = new Map(history.classes.map((row) => [row.id, courses.find(({ id }) => id === row.course_id)!]));
  const resultsOf = (studentId: string) =>
    history.enrollments
      .filter(({ student_id }) => student_id === studentId)
      .map((row) => ({
        course: courseOfPast.get(row.class_id)!,
        classId: row.class_id,
        grade: history.grades.find(({ enrollment_id }) => enrollment_id === row.id)!,
      }));
  /** Of the finished semesters. */
  const gpaOf = (studentId: string) =>
    cumulativeGpa(
      resultsOf(studentId).map(({ course, grade }) => ({
        courseId: course.id,
        sks: course.sks,
        points: grade.points,
        semesterStartsOn: "",
      })),
    );
  const improve = (grade: (typeof history.grades)[number], by: number) => {
    const better = (score: number) => Math.min(100, score + by);
    const scores = {
      assignment: better(grade.assignment_score),
      uts: better(grade.uts_score),
      uas: better(grade.uas_score),
    };
    const final_score = finalScore(scores, DEFAULT_WEIGHTS)!;
    Object.assign(grade, {
      assignment_score: scores.assignment,
      uts_score: scores.uts,
      uas_score: scores.uas,
      final_score,
      ...gradeFor(final_score),
    });
  };
  /** Someone who helps with a course was good at it, and has the IPK for it. */
  const qualify = (student: (typeof students)[number], wanted: string) => {
    const { grade } = resultsOf(student.id).findLast(({ course }) => course.id === wanted)!;
    if (grade.final_score < ASSISTANT_SCORE) improve(grade, Math.ceil(ASSISTANT_SCORE - grade.final_score));
    while ((gpaOf(student.id) ?? 0) < ASSISTANT_MIN_GPA.class) {
      const passed = resultsOf(student.id).filter((row) => row.grade.points >= 2);
      improve(
        passed.reduce((low, row) => (row.grade.final_score < low.grade.final_score ? row : low)).grade,
        BETTER_BY,
      );
    }
  };
  const courseIdOf = (classId: string) => classes.find(({ id }) => id === classId)!.course_id;
  const finalStudent = cohorts.final[0]!;
  // Their thesis leaves the week free. One of them did an MBKM, so that one has other results.
  const classAssistants = cohorts.thesis
    .slice(1, -FINISHED_STORIES)
    .filter((student) => student !== finisher)
    .toSorted((a, b) => (gpaOf(b.id) ?? 0) - (gpaOf(a.id) ?? 0))
    .slice(0, CLASS_ASSISTANTS);
  for (const [student, classId] of [
    [finalStudent, mainClass],
    [classAssistants[0]!, mainClass],
    [classAssistants[1]!, otherSection],
    [classAssistants[2]!, restClasses[0]!],
  ] as const) {
    qualify(student, courseIdOf(classId));
  }
  // A class of last semester with a course that they passed earlier.
  const helpedBefore = history.classes.find(
    (row) =>
      row.semester_id === previousSemester.id &&
      row.lecturer_id !== demoLecturer.id &&
      resultsOf(finalStudent.id).some(({ course }) => course.id === row.course_id) &&
      resultsOf(finalStudent.id).every(({ classId }) => classId !== row.id),
  )!;
  qualify(finalStudent, helpedBefore.course_id);
  classes.push(...history.classes);
  enrollments.push(...history.enrollments);

  // Last semester's thesis class. Whoever did not finish takes it again now.
  const previousThesisClass = addClassRow(thesisPlan, previousSemester.id);
  for (const student of cohorts.thesis) {
    enrollments.push({ id: random.id(), student_id: student.id, class_id: previousThesisClass });
  }

  // Internships of earlier semesters, in one class for each course and semester.
  const planned = (kind: InternshipKind) => COURSES.find(({ code }) => code === INTERNSHIP_COURSES[kind])!.semester;
  const pastInternshipClass = new Map<string, string>();
  const takeInternship = (kind: InternshipKind, student: (typeof students)[number], semester: { id: string }) => {
    const key = `${kind} ${semester.id}`;
    let classId = pastInternshipClass.get(key);
    if (!classId) {
      const isLast = semester === previousSemester;
      const lecturer = isLast ? coordinators[kind] : otherFti[0]!;
      classId = addClassRow({ code: INTERNSHIP_COURSES[kind], lecturer }, semester.id);
      pastInternshipClass.set(key, classId);
    }
    const enrollmentId = random.id();
    enrollments.push({ id: enrollmentId, student_id: student.id, class_id: classId });
    return enrollmentId;
  };
  type TakenBefore = { kind: InternshipKind; student: (typeof students)[number]; semester: (typeof semesters)[number] };
  const finishedInternships = [
    { people: cohorts.final, kinds: ["internship"] as const, now: finalSemester },
    { people: cohorts.thesis, kinds: INTERNSHIP_KINDS, now: pastCount + 1 },
  ].flatMap((group) =>
    group.people.flatMap((student) =>
      group.kinds
        .filter((kind) => kind === "community" || ![...interns, ...lateInterns].includes(student))
        .map((kind): TakenBefore => ({ kind, student, semester: semesters[pastCount - group.now + planned(kind)]! })),
    ),
  );
  const lateInternships = lateInterns.map((student): TakenBefore => ({
    kind: "internship",
    student,
    semester: semesters[pastCount - 1]!,
  }));
  const [takenLate, takenBefore] = [lateInternships, finishedInternships].map((list) =>
    list.map(({ kind, student, semester }) => ({
      kind,
      student,
      enrollmentId: takeInternship(kind, student, semester),
      semesterStartsOn: semester.starts_on,
    })),
  );

  // KRS --------------------------------------------------------------------------------------------

  type KrsStatus = "draft" | "submitted" | "approved" | "rejected";
  /** During the KRS period every status can be seen, and the demo lecturer has work waiting. */
  const krsStatusOf = (student: (typeof students)[number]): KrsStatus | null => {
    if (period !== "krs") return "approved";
    if (student === leaver) return null;
    const position = cohorts.main.indexOf(student);
    if ([demoStudent, freshman, debtor].includes(student) || cohorts.final.includes(student)) return "draft";
    // These fill section B of the main class.
    if (position >= half) return position % 2 === 0 ? "approved" : "submitted";
    if (position >= 1) return KRS_OF_ADVISEES[position - 1]!;
    // One of them has not taken the thesis again yet.
    if (cohorts.thesis.includes(student)) return student === cohorts.thesis[0] ? "draft" : "approved";
    const chance = random.next();
    return chance < 0.5 ? "approved" : chance < 0.75 ? "submitted" : chance < 0.85 ? "draft" : null;
  };

  // In the KRS period one class of the demo student's program is full, with two people in its queue. Their KRS is
  // submitted, so the next free seat goes to one of them.
  const fullClass = restClasses.at(-1)!;
  const queued = period === "krs" ? cohorts.main.slice(1, 1 + QUEUED_HOURS_AGO.length) : [];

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
    const chosen = choices.get(student.id)?.filter((classId) => classId !== fullClass || !queued.includes(student));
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
    // The demo student, the new one, and the rejected one have only started choosing.
    const isUnfinished = period === "krs" && (student === demoStudent || student === freshman || status === "rejected");
    for (const classId of isUnfinished ? chosen.slice(0, 3) : chosen) {
      krs_items.push({ id: random.id(), krs_id: id, class_id: classId });
    }
    if (status === "approved") {
      for (const classId of chosen) enrollments.push({ id: random.id(), student_id: student.id, class_id: classId });
    }
  }

  if (period === "krs") {
    const holders = new Set(krs.filter((row) => ["submitted", "approved"].includes(row.status)).map(({ id }) => id));
    classes.find(({ id }) => id === fullClass)!.capacity = krs_items.filter(
      (row) => row.class_id === fullClass && holders.has(row.krs_id),
    ).length;
  }

  // Changes to single sessions ---------------------------------------------------------------------

  const findSession = (classId: string, number: number) =>
    class_sessions.find((session) => session.class_id === classId && session.number === number);
  const findSessionById = (id: string) => class_sessions.find((session) => session.id === id)!;
  const move = (session: SessionRow, date: IsoDate, time: string, reason: string) => {
    const start = atJakarta(date, time);
    const length = Date.parse(session.ends_at) - Date.parse(session.starts_at);
    session.original_starts_at = session.starts_at;
    session.starts_at = start.toISOString();
    session.ends_at = new Date(start.getTime() + length).toISOString();
    session.change_reason = reason;
  };
  const weekOf = (number: number) => (isShort ? Math.ceil(number / 2) : number);
  const saturdayOf = (weekNumber: number) => addDays(startsOn, (weekNumber - 1) * 7 + SATURDAY_OFFSET);

  if (period !== "krs") {
    if (isWeekend(today)) {
      // On a weekend the class of Thursday is today, which is the second one of the week in a semester antara.
      move(findSession(mainClass, isShort ? currentWeek * 2 : currentWeek)!, today, TODAY_TIME, "Kelas pengganti");
    }
    move(findSession(restClasses[0]!, 3)!, saturdayOf(weekOf(3)), MAKE_UP_TIME, "Dosen mengikuti seminar nasional");

    const nextWeek = findSession(onlineClass, isShort ? currentWeek * 2 + 1 : currentWeek + 1);
    if (nextWeek?.type === "lecture") {
      nextWeek.status = "cancelled";
      nextWeek.change_reason = "Dosen berhalangan hadir";
    }
    const later = (isShort ? [currentWeek * 2 + 3] : [currentWeek + 2, currentWeek + 3])
      .map((number) => findSession(isShort ? mainClass : restClasses[1]!, number))
      .find((session) => session?.type === "lecture");
    if (later) move(later, saturdayOf(weekOf(later.number)), MAKE_UP_TIME, "Ruangan dipakai untuk acara fakultas");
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
    freshmanId: freshman.id,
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

  const theses = buildTheses({
    random,
    now,
    period,
    startsOn,
    previousStartsOn: semesters[pastCount - 1]!.starts_on,
    starters: period === "krs" || isShort ? [] : cohorts.final,
    others: cohorts.thesis,
    demoLecturer,
    lecturers: facultyLecturers("FTI"),
    sessions: class_sessions,
    classes,
    enrollments: [previousThesisClass, thesisClass].flatMap((id) =>
      enrollments.filter(({ class_id }) => class_id === id),
    ),
    nameOf: demoName,
  });

  const takenNow = (kind: InternshipKind, people: typeof students) =>
    people.flatMap((student) => {
      const taken = enrollments.find(
        ({ class_id, student_id }) => class_id === internshipClasses[kind] && student_id === student.id,
      );
      return taken ? [{ kind, student, enrollmentId: taken.id, semesterStartsOn: startsOn }] : [];
    });
  const courseNameOf = (code: string) => COURSES.find((course) => course.code === code)!.name;
  const internships = buildInternships({
    random,
    now,
    period,
    community: takenNow("community", cohorts.final),
    internship: takenNow("internship", interns),
    late: takenLate!,
    finished: takenBefore!,
    demoLecturer,
    coordinators,
    lecturers: facultyLecturers("FTI"),
    courseNames: {
      internship: courseNameOf(INTERNSHIP_COURSES.internship),
      community: courseNameOf(INTERNSHIP_COURSES.community),
    },
    nameOf: demoName,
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
    freshman,
    finalStudent: cohorts.final[0]!,
    sibling,
    debtor,
    // They have nothing left to take.
    waiting,
    mbkms: mbkm.mbkm
      .filter(({ semester_id }) => semester_id === activeSemester.id)
      .map((row) => ({
        ...row,
        sks: mbkm.mbkm_courses
          .filter(({ mbkm_id }) => mbkm_id === row.id)
          .reduce((sum, { course_id }) => sum + courses.find(({ id }) => id === course_id)!.sks, 0),
      })),
    nameOf: demoName,
    addParent: (fullName, emailName) => addProfile("parent", fullName, emailName),
  });

  const aid = buildAid({
    random,
    now,
    startsOn,
    previousStartsOn: semesters[pastCount - 1]!.starts_on,
    demoStudent,
    finalStudent: cohorts.final[0]!,
    others: students.filter(
      (student) =>
        student.status === "active" &&
        ![
          demoStudent,
          cohorts.final[0],
          sibling,
          debtor,
          finisher,
          ...cohorts.fresh,
          ...cohorts.mobile,
          ...waiting,
        ].some((row) => row?.id === student.id),
    ),
    gpaOf,
    bills: finance.bills,
    billItems: finance.bill_items,
    splitBillIds: new Set(finance.bill_installments.map(({ bill_id }) => bill_id)),
  });

  const events = buildEvents({
    random,
    now,
    accounts,
    people: [...students, ...lecturers].map((row) => row.profile_id).filter((id) => nameOf.has(id)),
  });

  const regularCourses = new Set(courses.filter(({ kind }) => kind === "regular").map(({ id }) => id));
  const regularClassesOf = (semesterId: string) =>
    classes.filter((row) => row.semester_id === semesterId && regularCourses.has(row.course_id));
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

  const services = buildServices({
    random,
    now,
    period,
    accounts,
    demoLecturerId: demoLecturer.id,
    demoStudent,
    // The final-year student has no approved KRS yet in the KRS period.
    letterStudent: period === "krs" ? cohorts.main[half]! : cohorts.final[0]!,
    intern: interns[0]!,
    internPlace: internships.internships.find(({ student_id }) => student_id === interns[0]!.id) ?? {
      place: "PT Contoh Data Nusantara",
      location: "Jakarta",
    },
    researcher: period === "krs" || isShort ? interns[1]! : cohorts.final[0]!,
    leaver,
    waitingLeaver: cohorts.MN.at(-1)!,
    onLeave: cohorts.SI.at(-1)!,
    advisees: [cohorts.main[1]!, struggling, cohorts.main[2]!],
    activeSemesterId: activeSemester.id,
    leave: {
      semesterId: (isShort ? previousSemester : activeSemester).id,
      decidedAt: isShort
        ? atJakarta(addDays(previousSemester.starts_on, -4), "10:00")
        : new Date(now.getTime() - LEAVE_DECIDED_DAYS_AGO * 24 * HOUR),
    },
    previousSemester,
    recentClass: {
      ...recentClass,
      course: courses.find(({ id }) => id === recentClass.course_id)!.name,
    },
    otherClasses: pastClasses.flatMap(({ id, lecturer_id, grades_published_at }) =>
      grades_published_at && lecturer_id !== demoLecturer.id ? [{ id, grades_published_at }] : [],
    ),
    enrollments,
    grades: history.grades,
    usedGradeIds: new Set(changes.audit_logs.map(({ entity_id }) => entity_id)),
    sessions: class_sessions,
    lecturerClassIds: new Set(classes.filter(({ lecturer_id }) => lecturer_id === demoLecturer.id).map(({ id }) => id)),
    defenses: theses.thesis_defenses.filter(({ id }) =>
      theses.thesis_scores.some((row) => row.defense_id === id && row.lecturer_id === demoLecturer.id),
    ),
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
  const journals = buildJournals({
    random,
    now,
    sessions: class_sessions,
    mainClassId: mainClass,
    lateClassId: restClasses[0]!,
  });
  const plans = buildPlans({
    random,
    studentId: demoStudent.id,
    semester: isShort ? offering.mainSemester - 1 : offering.mainSemester,
    current: isShort ? [offering.retake, offering.improvable] : [...offering.main, offering.retake],
    taken: history.enrollments
      .filter(({ student_id }) => student_id === demoStudent.id)
      .map(({ class_id }) => history.classes.find(({ id }) => id === class_id)!.course_id)
      .map((id) => courses.find((row) => row.id === id)!.code),
    courseId,
  });
  const class_waitlist = queued.map((student, index) => ({
    id: random.id(),
    class_id: fullClass,
    student_id: student.id,
    joined_at: new Date(now.getTime() - QUEUED_HOURS_AGO[index]! * HOUR).toISOString(),
  }));
  const grades = [...history.grades, ...exams.grades, ...theses.grades, ...internships.grades];
  const graduation = buildGraduation({
    random,
    now,
    activeSemester,
    previousSemester: semesters[pastCount - 1]!,
    ceremonyDay,
    semestersOfStudy: pastCount,
    demoStudent,
    finalStudent: cohorts.final[0]!,
    classmate: cohorts.main[1]!,
    almost: cohorts.thesis.at(-FINISHED_STORIES - 1)!,
    waiting,
    graduates,
    demoLecturer,
    courses,
    classes,
    enrollments,
    grades,
    nameOf: demoName,
  });
  const describe = (row: { id: string; section: string; course_id: string }) => ({
    id: row.id,
    name: courses.find(({ id }) => id === row.course_id)!.name,
    section: row.section,
  });
  const describeClass = (classId: string) => describe(classes.find(({ id }) => id === classId)!);
  const approvedKrs = new Set(krs.filter(({ status }) => status === "approved").map(({ student_id }) => student_id));
  const helpers = buildAssistants({
    random,
    now,
    accounts,
    isKrs: period === "krs",
    semester: activeSemester,
    previousSemester,
    mainClass: describeClass(mainClass),
    otherSection: describeClass(otherSection),
    closedClass: describeClass(restClasses[0]!),
    pastClass: describe(helpedBefore),
    demoStudent,
    finalStudent,
    forClasses: classAssistants,
    forUnits: [...cohorts.SI, ...cohorts.MN, ...cohorts.AK]
      .filter(
        (student) =>
          student !== debtor &&
          student.status === "active" &&
          (isShort || approvedKrs.has(student.id)) &&
          (gpaOf(student.id) ?? 0) >= ASSISTANT_MIN_GPA.unit,
      )
      .slice(0, UNIT_ASSISTANTS),
    nameOf: demoName,
  });
  // What the assistant prepared for the demo lecturer: the slides of the next lecture, and a few scores.
  const materials = learning.materials.map((row) => ({
    ...row,
    prepared_by:
      helpers.isHelping && !row.is_published && findSessionById(row.session_id).class_id === mainClass
        ? finalStudent.id
        : null,
  }));
  const openWork = new Set(
    learning.assignments
      .filter((row) => row.class_id === mainClass && row.scores_published_at === null)
      .map(({ id }) => id),
  );
  const draftedIds = helpers.isHelping
    ? learning.submissions.filter(({ assignment_id }) => openWork.has(assignment_id)).map(({ id }) => id)
    : [];
  const entryYear = Number(activeSemester.academic_year.slice(0, 4));
  const firstYear = buildFirstYear({
    random,
    now,
    accounts,
    entryYear,
    firstYears: [freshman, ...students.filter((row) => row.entry_year === entryYear && row !== freshman)],
    mentors: cohorts.main,
    firstStartsOn: semesters.find((row) => row.term === "ganjil" && row.academic_year === activeSemester.academic_year)!
      .starts_on,
    isArriving: period === "krs" && isFirstSemester,
    profileOfLecturer: (id) => lecturers.find((row) => row.id === id)!.profile_id,
  });
  const submissions = [...learning.submissions, ...projects.submissions];
  const submission_reviews = [...learning.submission_reviews, ...projects.submission_reviews].map((row) => {
    const isDraft = draftedIds.includes(row.submission_id);
    return {
      ...row,
      reviewed_by: isDraft ? null : row.reviewed_by,
      drafted_by: isDraft ? finalStudent.id : null,
    };
  });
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
    ...journals,
    enrollments,
    grades,
    exam_seats: exams.exam_seats,
    krs,
    krs_items,
    class_waitlist,
    ...plans,
    ...learning,
    materials,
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
    conversations: [...talks.conversations, ...firstYear.conversations],
    messages: [...talks.messages, ...firstYear.messages],
    ...attendance,
    ...changes,
    audit_logs: [...changes.audit_logs, ...services.audit_logs],
    service_requests: services.service_requests,
    grade_appeals: services.grade_appeals,
    consultation_slots: services.consultation_slots,
    ...evaluations,
    theses: theses.theses,
    thesis_enrollments: theses.thesis_enrollments,
    thesis_supervisors: theses.thesis_supervisors,
    thesis_guidance_logs: theses.thesis_guidance_logs,
    thesis_defenses: theses.thesis_defenses,
    thesis_scores: theses.thesis_scores,
    internships: internships.internships,
    internship_logs: internships.internship_logs,
    mbkm: mbkm.mbkm,
    mbkm_courses: mbkm.mbkm_courses,
    student_semesters: finance.student_semesters,
    bills: finance.bills,
    bill_items: [...finance.bill_items, ...aid.bill_items],
    bill_installments: finance.bill_installments,
    virtual_accounts: finance.virtual_accounts,
    payments: finance.payments,
    scholarships: aid.scholarships,
    scholarship_applications: aid.scholarship_applications,
    relief_requests: aid.relief_requests,
    parent_links: finance.parent_links,
    ...events,
    ...graduation,
    orientation_days: firstYear.orientation_days,
    orientation_groups: firstYear.orientation_groups,
    orientation_members: firstYear.orientation_members,
    orientation_attendance: firstYear.orientation_attendance,
    orientation_certificates: firstYear.orientation_certificates,
    card_openings: firstYear.card_openings,
    campus_notes: firstYear.campus_notes,
    assistant_vacancies: helpers.assistant_vacancies,
    assistant_applications: helpers.assistant_applications,
    assistant_hours: helpers.assistant_hours,
    notifications: [
      ...learning.notifications,
      ...attendance.notifications,
      ...theses.notifications,
      ...internships.notifications,
      ...mbkm.notifications,
      ...finance.notifications,
      ...projects.notifications,
      ...talks.notifications,
      ...services.notifications,
      ...graduation.notifications,
      ...firstYear.notifications,
      ...helpers.notifications,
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
