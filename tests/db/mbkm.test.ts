import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { gradeFor } from "@/lib/academic/grades";
import { SHORT_SEMESTER_SKS } from "@/lib/academic/krs";
import { MBKM_MAX_SKS } from "@/lib/academic/mbkm";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60_000;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);

const LECTURERS = ["advisor", "supervisor", "stranger"] as const;
/** `goer` does the MBKM, `young` is in semester 4, and `low` had an IPS below 1.50. */
const STUDENTS = ["goer", "young", "low", "outsider"] as const;
type Person = (typeof LECTURERS)[number] | (typeof STUDENTS)[number] | "parent" | "admin";
const people = {} as Record<Person, TestUser>;
const call = (who: Person) => people[who].client;
const ids = {
  faculty: randomUUID(),
  program: randomUUID(),
  ...(Object.fromEntries([...LECTURERS, ...STUDENTS].map((key) => [key, randomUUID()])) as Record<
    (typeof LECTURERS)[number] | (typeof STUDENTS)[number],
    string
  >),
};
const semesters = { past: randomUUID(), genap: randomUUID(), antara: randomUUID(), next: randomUUID() };
type SemesterKey = keyof typeof semesters;

/** `past` is the score that goer has. Together they give an IPS of 2.17, so 18 SKS. */
const COURSES: Record<string, { sks: number; past?: number; needs?: string; kind?: "thesis" }> = {
  failed: { sks: 3, past: 45 },
  improve: { sks: 3, past: 58 },
  again: { sks: 3, past: 58 },
  fourth: { sks: 3, past: 50 },
  passed: { sks: 6, past: 82 },
  blocked: { sks: 3, needs: "failed" },
  large1: { sks: 6 },
  large2: { sks: 6 },
  large3: { sks: 6 },
  small: { sks: 2 },
  tiny: { sks: 1 },
  thesis: { sks: 6, kind: "thesis" },
};
const keys = Object.keys(COURSES);
const newIds = () => Object.fromEntries(keys.map((key) => [key, randomUUID()]));
const course = newIds();
const classOf = Object.fromEntries(Object.keys(semesters).map((key) => [key, newIds()])) as Record<
  SemesterKey,
  Record<string, string>
>;
let activeBefore: string | undefined;

const codeOf = async (answer: PromiseLike<{ error: { message: string } | null }>) =>
  (await answer).error?.message ?? null;
async function run(steps: (() => PromiseLike<{ error: { message: string } | null }>)[]) {
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
}
const activate = (key: SemesterKey) =>
  run([
    () => server.from("semesters").update({ is_active: false }).in("id", Object.values(semesters)),
    () => server.from("semesters").update({ is_active: true }).eq("id", semesters[key]),
  ]);
const pay = (student: string, semester: string) =>
  run([
    () =>
      server
        .from("bills")
        .insert({ student_id: student, semester_id: semester, kind: "registration", due_at: at(HOUR), paid_at: at(0) }),
  ]);
/** Chooses these classes and sends the KRS. The error of the first step that fails, or null. */
const sendKrs = async (who: Person, semester: SemesterKey, courses: readonly string[]) => {
  const draft = await call(who).rpc("save_krs_draft", { p_class_ids: courses.map((key) => classOf[semester][key]!) });
  return draft.error?.message ?? codeOf(call(who).rpc("submit_krs", { p_krs_id: draft.data! }));
};
/** Grades the enrollment that this makes. */
const grade = async (student: string, semester: SemesterKey, key: string, score: number) => {
  const enrollment = randomUUID();
  const { letter, points } = gradeFor(score);
  await run([
    () => server.from("enrollments").insert({ id: enrollment, student_id: student, class_id: classOf[semester][key]! }),
    () => server.from("grades").insert({ enrollment_id: enrollment, final_score: score, letter, points }),
  ]);
};

beforeAll(async () => {
  const roles = [
    ...LECTURERS.map((name) => [name, "lecturer"] as const),
    ...STUDENTS.map((name) => [name, "student"] as const),
    ["parent", "parent"] as const,
    ["admin", "admin"] as const,
  ];
  await Promise.all(
    roles.map(async ([name, role]) => {
      people[name] = await createTestUser(role);
    }),
  );
  activeBefore = must(await server.from("semesters").select("id").eq("is_active", true))[0]?.id;
  if (activeBefore) await server.from("semesters").update({ is_active: false }).eq("id", activeBefore);

  const code = `${TEST_CODE}M${tag}`;
  const year = 2105 + Math.floor(Math.random() * 90);
  const name = { id: "Uji" };
  const window = { krs_opens_at: at(-HOUR), krs_closes_at: at(24 * HOUR), is_active: false };
  // They have started long ago, so grades can be entered. All of them start on a Monday.
  const plan = [
    { id: semesters.past, first: year, term: "ganjil", starts_on: "1990-01-01", ends_on: "1990-05-06" },
    { id: semesters.genap, first: year, term: "genap", starts_on: "1990-07-02", ends_on: "1990-11-04" },
    { id: semesters.antara, first: year, term: "antara", starts_on: "1990-11-05", ends_on: "1990-12-30" },
    { id: semesters.next, first: year + 1, term: "ganjil", starts_on: "1990-12-31", ends_on: "1991-05-05" },
  ] as const;
  await run([
    () => server.from("faculties").insert({ id: ids.faculty, code, name }),
    () =>
      server.from("study_programs").insert({
        id: ids.program,
        faculty_id: ids.faculty,
        code,
        name,
        degree: "S1",
        registration_fee: 1,
        fee_per_sks: 10,
      }),
    () =>
      server
        .from("semesters")
        .insert(plan.map(({ first, ...row }) => ({ ...window, ...row, academic_year: `${first}/${first + 1}` }))),
    () =>
      server.from("courses").insert(
        keys.map((key) => ({
          id: course[key]!,
          study_program_id: ids.program,
          code: `${code}-${key}`,
          name: { id: key },
          sks: COURSES[key]!.sks,
          recommended_semester: 1,
          kind: COURSES[key]!.kind ?? ("regular" as const),
        })),
      ),
    () =>
      server
        .from("course_prerequisites")
        .insert({ course_id: course.blocked!, required_course_id: course[COURSES.blocked!.needs!]! }),
    () =>
      server.from("lecturers").insert(
        LECTURERS.map((key, index) => ({
          id: ids[key],
          profile_id: people[key].profileId!,
          nidn: `M${tag}${index}`,
          faculty_id: ids.faculty,
        })),
      ),
    () =>
      server.from("students").insert(
        STUDENTS.map((key, index) => ({
          id: ids[key],
          profile_id: people[key].profileId!,
          advisor_id: ids.advisor,
          nim: `M${tag}${index}`,
          study_program_id: ids.program,
          // In genap semester 6, and for young semester 4.
          entry_year: key === "young" ? year - 1 : year - 2,
        })),
      ),
    () =>
      server.from("parent_links").insert({
        parent_profile_id: people.parent.profileId!,
        student_id: ids.goer,
        relationship: "guardian",
      }),
    () =>
      server.from("classes").insert(
        (Object.keys(semesters) as SemesterKey[]).flatMap((semester) =>
          keys.map((key) => ({
            id: classOf[semester][key]!,
            course_id: course[key]!,
            semester_id: semesters[semester],
            lecturer_id: ids.stranger,
            section: "A",
            capacity: 30,
            grades_published_at: semester === "past" ? at(-HOUR) : null,
          })),
        ),
      ),
    // One after another, so nothing clashes.
    () =>
      server.from("class_meetings").insert(
        (Object.keys(semesters) as SemesterKey[]).flatMap((semester) =>
          keys
            .filter((key) => !COURSES[key]!.kind)
            .map((key, index) => ({
              class_id: classOf[semester][key]!,
              weekday: 1 + Math.floor(index / 5),
              start_time: `${String(7 + (index % 5) * 2).padStart(2, "0")}:00`,
              end_time: `${String(9 + (index % 5) * 2).padStart(2, "0")}:00`,
              room: "R",
            })),
        ),
      ),
  ]);
  for (const key of keys) {
    if (COURSES[key]!.past !== undefined) await grade(ids.goer, "past", key, COURSES[key]!.past!);
  }
  await grade(ids.low, "past", "failed", 45);
  await activate("genap");
}, 60_000);

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).in("id", Object.values(semesters));
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
});

const apply = (who: Person, courses: readonly string[], change: Record<string, unknown> = {}) =>
  call(who).rpc("submit_mbkm", {
    p_kind: "exchange",
    p_place: "Universitas Uji",
    p_location: "Kota Uji",
    p_plan: "Belajar",
    p_course_ids: courses.map((key) => course[key]!),
    ...change,
  });
const review = (who: Person, mbkmId: string, isApproved: boolean, note = "", supervisor?: string) =>
  call(who).rpc("review_mbkm", {
    p_mbkm_id: mbkmId,
    p_is_approved: isApproved,
    p_note: note,
    ...(supervisor && { p_supervisor_id: supervisor }),
  });
const overview = async (who: Person) => must(await call(who).rpc("mbkm_overview", { p_student_id: ids.goer }));
const block = async (who: Person) => (await call(who).rpc("my_mbkm_block")).data;
/** Exactly 20 SKS. */
const FULL = ["large1", "large2", "large3", "small"];

describe("applying for MBKM", () => {
  it("needs semester 5, a paid registration fee, and an open KRS without one of their own", async () => {
    expect(await block("young")).toBe("too_early");
    expect(await block("goer")).toBe("registration_unpaid");
    expect(await codeOf(apply("goer", FULL))).toBe("registration_unpaid");
    await pay(ids.goer, semesters.genap);
    expect(await block("goer")).toBeNull();

    await pay(ids.outsider, semesters.genap);
    expect(await sendKrs("outsider", "genap", ["large1"])).toBeNull();
    expect(await block("outsider")).toBe("has_krs");

    await run([
      () =>
        server
          .from("semesters")
          .update({ krs_closes_at: at(-1000) })
          .eq("id", semesters.genap),
    ]);
    expect(await block("goer")).toBe("krs_closed");
    await run([
      () =>
        server
          .from("semesters")
          .update({ krs_closes_at: at(24 * HOUR) })
          .eq("id", semesters.genap),
    ]);
  });

  it("only takes regular courses that the student may take now, and at most 20 SKS", async () => {
    expect(await codeOf(apply("goer", []))).toBe("courses_required");
    expect(await codeOf(apply("goer", ["thesis"]))).toBe("course_not_allowed");
    expect(await codeOf(apply("goer", ["passed"]))).toBe("already_passed");
    const { error } = await apply("goer", ["blocked"]);
    expect([error?.message, error?.details]).toEqual(["prerequisite_missing", course.blocked]);
    expect(await codeOf(apply("goer", [...FULL, "tiny"]))).toBe("over_limit");
    expect(FULL.reduce((sum, key) => sum + COURSES[key]!.sks, 0)).toBe(MBKM_MAX_SKS);
    expect(await codeOf(apply("goer", FULL, { p_kind: "holiday" }))).toBe("kind_required");
    expect(await codeOf(apply("goer", FULL, { p_place: "  " }))).toBe("place_required");
    expect(await codeOf(apply("advisor", FULL))).toBe("not_allowed");
  });

  it("can be withdrawn until it is decided, and there is only one, also with a double click", async () => {
    const both = await Promise.all([apply("goer", FULL), apply("goer", FULL)]);
    expect(both.map(({ error }) => error?.message ?? null).sort()).toEqual(["has_mbkm", null].sort());
    const id = both.find(({ data }) => data)!.data!;
    expect(await codeOf(call("outsider").rpc("withdraw_mbkm", { p_mbkm_id: id }))).toBe("not_allowed");
    expect(await codeOf(call("goer").rpc("withdraw_mbkm", { p_mbkm_id: id }))).toBeNull();
    expect(await overview("goer")).toEqual([]);
  });
});

describe("the decisions and the grades", () => {
  let mbkmId: string;

  it("go to the dosen wali first, and a no needs a note", async () => {
    mbkmId = must(await apply("goer", FULL));
    // It takes the place of the KRS from the moment it is sent.
    expect(await sendKrs("goer", "genap", ["failed"])).toBe("has_mbkm");
    expect(await codeOf(review("admin", mbkmId, true, "", ids.supervisor))).toBe("not_your_turn");
    expect(await codeOf(review("stranger", mbkmId, true))).toBe("not_allowed");
    expect(await codeOf(review("goer", mbkmId, true))).toBe("not_allowed");
    expect(await codeOf(review("advisor", mbkmId, false, " "))).toBe("note_required");
    expect(await codeOf(review("advisor", mbkmId, false, "Terlalu umum"))).toBeNull();
    expect((await overview("goer")).map(({ status, note }) => [status, note])).toEqual([["rejected", "Terlalu umum"]]);

    // After a no there can be another one.
    mbkmId = must(await apply("goer", FULL));
    expect(await codeOf(review("advisor", mbkmId, true, "Bagus"))).toBeNull();
    expect(await codeOf(review("advisor", mbkmId, true))).toBe("not_your_turn");
  });

  it("make the student active with one SKS bill once the admin has chosen a supervisor", async () => {
    expect(await codeOf(review("admin", mbkmId, true))).toBe("supervisor_required");
    expect(await codeOf(review("admin", mbkmId, true, "", ids.supervisor))).toBeNull();
    expect(await codeOf(review("admin", mbkmId, true, "", ids.supervisor))).toBe("already_decided");
    expect(await codeOf(call("goer").rpc("withdraw_mbkm", { p_mbkm_id: mbkmId }))).toBe("already_decided");

    const status = must(await server.from("student_semesters").select("status").eq("student_id", ids.goer));
    expect(status).toEqual([{ status: "active" }]);
    const bills = must(
      await server.from("bills").select("bill_items(quantity, amount)").eq("student_id", ids.goer).eq("kind", "sks"),
    );
    expect(bills).toEqual([{ bill_items: [{ quantity: MBKM_MAX_SKS, amount: MBKM_MAX_SKS * 10 }] }]);
    expect(await sendKrs("goer", "genap", ["failed"])).toBe("has_mbkm");
  });

  it("can only be read by the student, the dosen wali, the supervisor, and admins", async () => {
    for (const who of ["goer", "advisor", "supervisor", "admin"] as const) {
      const rows = await overview(who);
      expect(rows.find(({ id }) => id === mbkmId)).toMatchObject({ status: "active", sks: MBKM_MAX_SKS });
    }
    for (const who of ["parent", "stranger", "outsider"] as const) expect(await overview(who)).toEqual([]);
    for (const table of ["mbkm", "mbkm_courses"] as const) {
      expect((await call("goer").from(table).select("id")).error?.code).toBe(DENIED);
      expect((await call("admin").from(table).select("id")).error?.code).toBe(DENIED);
    }
  });

  it("come from the supervisor only, for every course, and become normal results", async () => {
    const scores = Object.fromEntries(FULL.map((key, index) => [course[key]!, 90 - index * 10]));
    const send = (who: Person, given: Record<string, number>) =>
      codeOf(call(who).rpc("grade_mbkm", { p_mbkm_id: mbkmId, p_scores: given }));
    expect(await send("advisor", scores)).toBe("not_allowed");
    expect(await send("admin", scores)).toBe("not_allowed");
    expect(await send("supervisor", { [course.large1!]: 90 })).toBe("invalid_score");
    expect(await send("supervisor", { ...scores, [course.small!]: 101 })).toBe("invalid_score");
    expect(await send("supervisor", scores)).toBeNull();
    expect(await send("supervisor", scores)).toBe("wrong_step");

    const record = async (who: Person) =>
      must(await call(who).rpc("student_record", { p_student_id: ids.goer }))
        .filter((row) => row.semester_id === semesters.genap)
        .map((row) => [row.course_id, row.letter, Number(row.points)]);
    const expected = FULL.map((key, index) => {
      const { letter, points } = gradeFor(90 - index * 10);
      return [course[key]!, letter, points];
    });
    expect((await record("goer")).sort()).toEqual(expected.sort());
    // Parents see the grades, but not the application.
    expect((await record("parent")).sort()).toEqual(expected.sort());
    expect(must(await server.from("audit_logs").select("action").eq("entity_id", mbkmId))).toEqual([
      { action: "mbkm_graded" },
    ]);
  });
});

describe("a semester antara", () => {
  beforeAll(() => activate("antara"));

  it("has no registration fee, no cuti, no Non-Aktif, and no MBKM", async () => {
    const admin = call("admin");
    const semester = { p_semester_id: semesters.antara };
    expect(await codeOf(admin.rpc("issue_registration_bills", { ...semester, p_study_program_id: ids.program }))).toBe(
      "short_semester",
    );
    expect(await codeOf(admin.rpc("close_krs_period", semester))).toBe("short_semester");
    for (const status of ["on_leave", "inactive"] as const) {
      const set = admin.rpc("set_student_status", { p_student_id: ids.young, p_status: status, p_reason: "Uji" });
      expect(await codeOf(set)).toBe("short_semester");
    }
    expect(await codeOf(call("young").rpc("request_service", { p_kind: "study_leave", p_reason: "Uji" }))).toBe(
      "short_semester",
    );
    expect(await block("low")).toBe("krs_closed");
  });

  it("gives a class two meetings a week and 16 sessions in eight weeks", async () => {
    const create = (change: Record<string, unknown>) =>
      call("admin").rpc("create_class", {
        p_course_id: course.failed!,
        p_semester_id: semesters.antara,
        p_lecturer_id: ids.supervisor,
        p_section: "B",
        p_capacity: 30,
        p_weekday: 4,
        p_start_time: "13:00",
        p_end_time: "15:30",
        p_room: `T ${tag}`,
        ...change,
      });
    expect(await codeOf(create({}))).toBe("second_day_required");
    expect(await codeOf(create({ p_second_weekday: 4 }))).toBe("second_day_required");
    const thesis = { p_course_id: course.thesis!, p_weekday: null, p_start_time: null, p_end_time: null, p_room: null };
    expect(await codeOf(create(thesis))).toBe("short_semester");

    const classId = must(await create({ p_second_weekday: 2 }));
    const meetings = must(await server.from("class_meetings").select("weekday").eq("class_id", classId));
    expect(meetings.map(({ weekday }) => weekday).sort()).toEqual([2, 4]);
    const sessions = must(
      await server.from("class_sessions").select("number, type, starts_at").eq("class_id", classId).order("number"),
    );
    const dates = sessions.map(({ starts_at }) =>
      new Date(Date.parse(starts_at) + 7 * HOUR).toISOString().slice(0, 10),
    );
    expect(sessions).toHaveLength(16);
    expect([dates[0], dates[1], dates[2], dates[15]]).toEqual(["1990-11-06", "1990-11-08", "1990-11-13", "1990-12-27"]);
    expect(sessions.flatMap(({ number, type }) => (type === "lecture" ? [] : [[number, type]]))).toEqual([
      [8, "uts"],
      [16, "uas"],
    ]);
  });

  it("is only for retakes, up to 9 SKS, and needs no registration fee", async () => {
    // large1 is passed by now, and nobody can take a course for the first time.
    expect(await sendKrs("goer", "antara", ["tiny"])).toBe("retake_only");
    expect(await sendKrs("goer", "antara", ["failed", "improve", "again", "fourth"])).toBe("over_limit");
    const chosen = ["failed", "improve", "again"];
    expect(chosen.reduce((sum, key) => sum + COURSES[key]!.sks, 0)).toBe(SHORT_SEMESTER_SKS);
    expect(await sendKrs("goer", "antara", chosen)).toBeNull();

    const krs = must(
      await server.from("krs").select("id").eq("student_id", ids.goer).eq("semester_id", semesters.antara).single(),
    );
    expect(
      await codeOf(call("advisor").rpc("review_krs", { p_krs_id: krs.id, p_decision: "approved", p_note: "" })),
    ).toBeNull();
    const bills = must(
      await server.from("bills").select("kind").eq("student_id", ids.goer).eq("semester_id", semesters.antara),
    );
    expect(bills).toEqual([{ kind: "sks" }]);
  });

  it("does not change the next SKS limit, and is no semester without courses", async () => {
    // An A now, after an IPS of 1.00. The limit stays 12 SKS.
    await grade(ids.low, "antara", "failed", 95);
    await run([
      () =>
        server
          .from("classes")
          .update({ grades_published_at: at(-HOUR) })
          .eq("id", classOf.antara.failed!),
    ]);
    const history = must(await call("low").rpc("status_history", { p_student_id: ids.low }));
    expect(history.some((row) => row.term === "antara")).toBe(false);

    await activate("next");
    await pay(ids.low, semesters.next);
    expect(await sendKrs("low", "next", ["large1", "large2", "tiny"])).toBe("over_limit");
    expect(await sendKrs("low", "next", ["large1", "large2"])).toBeNull();
    // The better grade of the semester antara counts for the prerequisite.
    const own = must(await call("low").rpc("student_record", { p_student_id: ids.low }));
    expect(own.map(({ letter }) => letter).sort()).toEqual(["A", "D"]);
  });
});
