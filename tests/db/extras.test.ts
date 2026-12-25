import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

// Course evaluation, search, and the change history.

const DENIED = "42501";
const DAY = 24 * 60 * 60_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const tag = randomUUID().slice(0, 8);
const code = `${TEST_CODE}X${tag}`;

const ids = {
  faculty: randomUUID(),
  program: randomUUID(),
  course: randomUUID(),
  thesis: randomUUID(),
  oldSemester: randomUUID(),
  /** Last semester, with published grades. */
  finished: randomUUID(),
  /** This semester: the last lecture is over, or still to come. */
  ended: randomUUID(),
  running: randomUUID(),
  old: randomUUID(),
  thesisClass: randomUUID(),
  session: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  student: randomUUID(),
  classmate: randomUUID(),
  outsider: randomUUID(),
  visitor: randomUUID(),
};
/** Names that nobody else has, so a search finds only these. */
const names = {
  student: `Sinta ${tag}`,
  classmate: `Bagas ${tag}`,
  outsider: `Wulan ${tag}`,
  demoStudent: `Tamu ${tag}`,
  teacher: `Dr. Ratna ${tag}`,
};

let student: TestUser;
let classmate: TestUser;
let outsider: TestUser;
let demoStudent: TestUser;
let teacher: TestUser;
let colleague: TestUser;
let parent: TestUser;
let admin: TestUser;

const GOOD = { p_preparation: 5, p_clarity: 4, p_punctuality: 5, p_fairness: 4, p_support: 3 };
const submit = (user: TestUser, classId: string, answers: Partial<Record<keyof typeof GOOD, number | null>> = {}) =>
  user.client.rpc("submit_evaluation", { p_class_id: classId, ...GOOD, ...answers } as typeof GOOD & {
    p_class_id: string;
  });
const openFor = async (user: TestUser) =>
  must(await user.client.rpc("my_open_evaluations"))
    .map((row) => row.class_id)
    .sort();
const resultOf = async (user: TestUser, classId: string) =>
  must(await user.client.rpc("evaluation_results")).find((row) => row.class_id === classId);
const search = async (user: TestUser, query: string) => must(await user.client.rpc("search_app", { p_query: query }));
const history = (user: TestUser, kind = "all", query = "", page = 1) =>
  user.client.rpc("change_history", { p_kind: kind, p_query: query, p_page: page });

beforeAll(async () => {
  [student, classmate, outsider, demoStudent, teacher, colleague, parent, admin] = await Promise.all([
    createTestUser("student"),
    createTestUser("student"),
    createTestUser("student"),
    createTestUser("student", { isDemoAccount: true }),
    createTestUser("lecturer"),
    createTestUser("lecturer"),
    createTestUser("parent"),
    createTestUser("admin"),
  ]);
  const named = { student, classmate, outsider, demoStudent, teacher };
  await Promise.all(
    Object.entries(named).map(async ([key, user]) =>
      must(
        await server
          .from("profiles")
          .update({ full_name: names[key as keyof typeof names] })
          .eq("id", user.profileId!)
          .select("id"),
      ),
    ),
  );

  // The classes are in the real order of semesters: the active one, the one before it, and one long ago.
  const semesters = must(await server.from("semesters").select("id, starts_on, is_active").order("starts_on"));
  const active = semesters.findIndex((row) => row.is_active);
  const [previous, current] = [semesters[active - 1]!, semesters[active]!];
  const year = 1901 + Math.floor(Math.random() * 90);

  const steps = [
    () => server.from("faculties").insert({ id: ids.faculty, code, name: { id: "Fakultas" } }),
    () =>
      server.from("study_programs").insert({
        id: ids.program,
        faculty_id: ids.faculty,
        code,
        name: { id: "Prodi" },
        degree: "S1",
        registration_fee: 1,
        fee_per_sks: 1,
      }),
    () =>
      server.from("semesters").insert({
        id: ids.oldSemester,
        academic_year: `${year}/${year + 1}`,
        term: "ganjil",
        starts_on: `${year}-08-05`,
        ends_on: `${year}-12-20`,
        krs_opens_at: `${year}-07-20T00:00:00Z`,
        krs_closes_at: `${year}-08-01T00:00:00Z`,
        is_active: false,
      }),
    () =>
      server.from("courses").insert(
        [
          { id: ids.course, code, kind: "regular" as const },
          { id: ids.thesis, code: `${code}T`, kind: "thesis" as const },
        ].map((row) => ({
          ...row,
          study_program_id: ids.program,
          name: { id: `Uji ${tag}`, en: `Testing ${tag}`, zh: `测试${tag}` },
          sks: 3,
          recommended_semester: 1,
        })),
      ),
    () =>
      server.from("lecturers").insert([
        { id: ids.teacher, profile_id: teacher.profileId!, nidn: `X${tag}1`, faculty_id: ids.faculty },
        { id: ids.colleague, profile_id: colleague.profileId!, nidn: `X${tag}2`, faculty_id: ids.faculty },
      ]),
    () =>
      server.from("students").insert(
        [
          { id: ids.student, profile_id: student.profileId!, advisor_id: ids.teacher },
          { id: ids.classmate, profile_id: classmate.profileId!, advisor_id: ids.colleague },
          { id: ids.outsider, profile_id: outsider.profileId!, advisor_id: ids.colleague },
          { id: ids.visitor, profile_id: demoStudent.profileId!, advisor_id: ids.colleague },
        ].map((row, index) => ({
          ...row,
          nim: `X${tag}${index}`,
          study_program_id: ids.program,
          entry_year: 2020,
        })),
      ),
    () =>
      server.from("classes").insert(
        [
          { id: ids.finished, semester_id: previous.id, section: "A", grades_published_at: at(-30) },
          { id: ids.ended, semester_id: current.id, section: "A" },
          { id: ids.running, semester_id: current.id, section: "B" },
          { id: ids.old, semester_id: ids.oldSemester, section: "A", grades_published_at: at(-900) },
          { id: ids.thesisClass, semester_id: previous.id, section: "T", course_id: ids.thesis },
        ].map((row) => ({ course_id: ids.course, lecturer_id: ids.teacher, capacity: 30, ...row })),
      ),
    () =>
      server.from("enrollments").insert([
        ...[ids.finished, ids.ended, ids.running, ids.old, ids.thesisClass].map((class_id) => ({
          student_id: ids.student,
          class_id,
        })),
        ...[ids.finished, ids.ended].map((class_id) => ({ student_id: ids.classmate, class_id })),
        { student_id: ids.visitor, class_id: ids.finished },
      ]),
    () =>
      server.from("class_sessions").insert([
        {
          id: ids.session,
          status: "scheduled",
          class_id: ids.ended,
          number: 15,
          type: "lecture",
          starts_at: at(-2),
          ends_at: at(-1.9),
          room: "Ruang Uji",
        },
        // Cancelled, so it does not keep the evaluation waiting.
        {
          id: randomUUID(),
          class_id: ids.ended,
          number: 14,
          type: "lecture",
          starts_at: at(3),
          ends_at: at(3.1),
          room: "Ruang Uji",
          status: "cancelled",
        },
        {
          id: randomUUID(),
          status: "scheduled",
          class_id: ids.running,
          number: 1,
          type: "lecture",
          starts_at: at(-9),
          ends_at: at(-8.9),
          room: "Ruang Uji",
        },
        {
          id: randomUUID(),
          status: "scheduled",
          class_id: ids.running,
          number: 15,
          type: "lecture",
          starts_at: at(9),
          ends_at: at(9.1),
          room: "Ruang Uji",
        },
      ]),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

describe("evaluating a class", () => {
  it("opens after the last lecture or the grades, and only for this semester and the one before", async () => {
    expect(await openFor(student)).toEqual([ids.finished, ids.ended].sort());
    for (const user of [outsider, teacher, parent, admin]) expect(await openFor(user)).toEqual([]);
    for (const classId of [ids.running, ids.old, ids.thesisClass]) {
      expect((await submit(student, classId)).error?.message).toBe("evaluation_closed");
    }
  });

  it("takes only complete answers, from students of the class", async () => {
    for (const answers of [{ p_clarity: null }, { p_support: 0 }, { p_fairness: 6 }]) {
      expect((await submit(student, ids.finished, answers)).error?.message).toBe("evaluation_incomplete");
    }
    for (const user of [outsider, teacher, parent, admin]) {
      expect((await submit(user, ids.finished)).error?.message).toBe("not_allowed");
    }
    expect((await submit({ ...student, client: visitor() }, ids.finished)).error?.code).toBe(DENIED);
  });

  it("counts one evaluation per student, also when two arrive together", async () => {
    const results = await Promise.all([submit(student, ids.finished), submit(student, ids.finished)]);
    expect(results.map(({ error }) => error?.message ?? "ok").sort()).toEqual(["evaluation_answered", "ok"]);
    expect(await openFor(student)).toEqual([ids.ended]);
    const saved = must(await server.from("evaluation_responses").select("*").eq("class_id", ids.finished));
    expect(saved).toHaveLength(1);
    expect(must(await server.from("evaluation_receipts").select("id").eq("class_id", ids.finished))).toHaveLength(1);
  });

  it("keeps nothing with the answers that leads to a student or a moment", async () => {
    const [saved] = must(await server.from("evaluation_responses").select("*").eq("class_id", ids.finished));
    expect(Object.keys(saved!).sort()).toEqual([
      "clarity",
      "class_id",
      "fairness",
      "id",
      "is_demo",
      "preparation",
      "punctuality",
      "support",
    ]);
  });

  it("marks what a shared demo account sends, so Reset removes it", async () => {
    expect((await submit(demoStudent, ids.finished)).error).toBeNull();
    for (const table of ["evaluation_receipts", "evaluation_responses"] as const) {
      const marked = must(await server.from(table).select("id").eq("class_id", ids.finished).eq("is_demo", true));
      expect(marked).toHaveLength(1);
    }
  });

  it("hides both tables from everyone who signs in, even admins", async () => {
    for (const { client } of [student, teacher, admin]) {
      const results = await Promise.all([
        client.from("evaluation_receipts").select("id"),
        client.from("evaluation_responses").select("id"),
        client.from("evaluation_responses").insert({
          class_id: ids.finished,
          preparation: 1,
          clarity: 1,
          punctuality: 1,
          fairness: 1,
          support: 1,
        }),
        client.from("evaluation_receipts").delete().eq("class_id", ids.finished),
        client.rpc("evaluation_is_open" as "my_open_evaluations", { p_class_id: ids.finished } as never),
      ]);
      expect(results.map(({ error }) => error?.code)).toEqual(results.map(() => DENIED));
    }
  });
});

describe("reading the results", () => {
  const answer = (value: number) => ({
    preparation: value,
    clarity: value,
    punctuality: value,
    fairness: value,
    support: value,
  });

  it("shows how many answered, but no average below five answers", async () => {
    // Two so far, and two more make four.
    must(
      await server
        .from("evaluation_responses")
        .insert([1, 1].map((value) => ({ class_id: ids.finished, ...answer(value) })))
        .select("id"),
    );
    for (const user of [teacher, admin]) {
      expect(await resultOf(user, ids.finished)).toMatchObject({
        responses: 4,
        students: 3,
        preparation: null,
        support: null,
      });
    }
  });

  it("shows averages from the fifth answer, to the lecturer of the class and admins only", async () => {
    must(
      await server
        .from("evaluation_responses")
        .insert({ class_id: ids.finished, ...answer(1) })
        .select("id"),
    );
    // Twice the good answers, and three times a 1.
    for (const user of [teacher, admin]) {
      expect(await resultOf(user, ids.finished)).toMatchObject({
        responses: 5,
        preparation: 2.6,
        clarity: 2.2,
        support: 1.8,
      });
    }
    for (const user of [colleague, student, parent]) expect(await resultOf(user, ids.finished)).toBeUndefined();
  });

  it("waits for the grades, however many answered", async () => {
    must(
      await server
        .from("evaluation_responses")
        .insert([5, 5, 5, 5, 5, 5].map((value) => ({ class_id: ids.ended, ...answer(value) })))
        .select("id"),
    );
    const result = await resultOf(teacher, ids.ended);
    expect(result).toMatchObject({ responses: 6, is_published: false, preparation: null, fairness: null });
  });
});

describe("searching", () => {
  it("finds a class by its code, by its name in any language, and by its lecturer", async () => {
    for (const query of [code.toLowerCase(), `testing ${tag}`, `测试${tag}`, `ratna ${tag}`]) {
      const found = (await search(student, query)).filter(({ kind }) => kind === "class");
      expect(
        found.map((row) => row.id),
        query,
      ).toEqual(expect.arrayContaining([ids.ended, ids.running, ids.finished]));
    }
    // This semester first.
    const [first] = await search(student, code);
    expect([ids.ended, ids.running]).toContain(first!.id);
  });

  it("gives students the names of their classmates, and nothing more", async () => {
    const found = await search(student, `bagas ${tag}`);
    expect(found).toMatchObject([
      { kind: "classmate", id: ids.classmate, name: names.classmate, number: null, class_id: ids.ended },
    ]);
    expect(await search(student, names.outsider)).toEqual([]);
    // Looking for a number finds nobody, so it does not confirm whose it is.
    expect(await search(student, `X${tag}1`)).toEqual([]);
    expect(await search(outsider, tag)).toEqual([]);
  });

  it("gives lecturers their own students, with the number", async () => {
    const found = (await search(teacher, tag)).filter(({ kind }) => kind !== "class");
    expect(found.map(({ kind, name, number }) => ({ kind, name, number }))).toEqual([
      { kind: "classmate", name: names.classmate, number: `X${tag}1` },
      { kind: "advisee", name: names.student, number: `X${tag}0` },
    ]);
    const others = await search(colleague, tag);
    expect(others.every(({ kind }) => kind === "advisee")).toBe(true);
    expect(others.map(({ name }) => name).sort()).toEqual([names.classmate, names.outsider, names.demoStudent].sort());
  });

  it("gives admins everyone, and parents and visitors nothing", async () => {
    const found = await search(admin, tag);
    expect(found.filter(({ kind }) => kind === "student")).toHaveLength(4);
    expect(found.filter(({ kind }) => kind === "lecturer").map(({ id }) => id)).toEqual(
      expect.arrayContaining([ids.teacher]),
    );
    expect(found.filter(({ kind }) => kind === "class")).toHaveLength(5);
    expect(await search(parent, tag)).toEqual([]);
    expect((await visitor().rpc("search_app", { p_query: tag })).error?.code).toBe(DENIED);
  });

  it("needs two letters, and reads % and _ as they are", async () => {
    for (const query of ["", " a ", "%%", "__", "x".repeat(101)]) expect(await search(admin, query)).toEqual([]);
  });
});

describe("the change history", () => {
  it("names the student, the class, and the person behind each change", async () => {
    const correct = (user: TestUser, status: "present" | "late", reason: string) =>
      user.client.rpc("correct_attendance", {
        p_session_id: ids.session,
        p_student_id: ids.student,
        p_status: status,
        p_reason: reason,
      });
    expect((await correct(teacher, "present", "")).error).toBeNull();
    expect((await correct(admin, "late", "Bukti baru")).error).toBeNull();
    const { error } = await admin.client.rpc("reopen_grades", { p_class_id: ids.finished, p_reason: "Salah input" });
    expect(error).toBeNull();

    const all = must(await history(admin, "all", tag));
    expect(all.map(({ action }) => action)).toEqual([
      "grades_reopened",
      "attendance_corrected",
      "attendance_corrected",
    ]);
    expect(all[0]).toMatchObject({ reason: "Salah input", class_id: ids.finished, student_name: null, total: 3 });
    expect(all[1]).toMatchObject({
      student_name: names.student,
      class_id: ids.ended,
      session_number: 15,
      reason: "Bukti baru",
      before: { status: "present" },
      after: { status: "late" },
    });
    expect(all[2]).toMatchObject({ actor_name: names.teacher, before: null, reason: null });
  });

  it("filters by kind and by a name, and goes on past the last page without an error", async () => {
    expect(must(await history(admin, "grades", tag))).toHaveLength(1);
    expect(must(await history(admin, "attendance", names.student))).toHaveLength(2);
    expect(must(await history(admin, "attendance", names.outsider))).toEqual([]);
    expect(must(await history(admin, "all", tag, 2))).toEqual([]);
    expect(must(await history(admin, "wrong", tag))).toEqual([]);
  });

  it("is only for admins", async () => {
    for (const user of [student, teacher, parent]) {
      expect((await history(user)).error?.message).toBe("not_allowed");
    }
    expect((await visitor().rpc("change_history", { p_kind: "all", p_query: "", p_page: 1 })).error?.code).toBe(DENIED);
  });
});
