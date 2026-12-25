import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
// The generated types do not know that these may be null.
const NONE = null as unknown as string;
const NO_SCORE = null as unknown as number;

const id = {
  faculty: randomUUID(),
  program: randomUUID(),
  semester: randomUUID(),
  course: randomUUID(),
  otherCourse: randomUUID(),
  mine: randomUUID(),
  second: randomUUID(),
  theirs: randomUUID(),
  elsewhere: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  member: randomUUID(),
  mate: randomUUID(),
  outsider: randomUUID(),
};
let member: TestUser;
let mate: TestUser;
let outsider: TestUser;
let teacher: TestUser;
let colleague: TestUser;
let parent: TestUser;
let admin: TestUser;

beforeAll(async () => {
  const roles = ["student", "student", "student", "lecturer", "lecturer", "parent", "admin"] as const;
  const users = await Promise.all(roles.map((role) => createTestUser(role)));
  [member, mate, outsider, teacher, colleague, parent, admin] = users as [
    TestUser,
    TestUser,
    TestUser,
    TestUser,
    TestUser,
    TestUser,
    TestUser,
  ];
  const code = `${TEST_CODE}Y${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const classes = [
    { id: id.mine, course_id: id.course, lecturer_id: id.teacher, section: "A" },
    { id: id.second, course_id: id.course, lecturer_id: id.teacher, section: "B" },
    { id: id.theirs, course_id: id.course, lecturer_id: id.colleague, section: "C" },
    { id: id.elsewhere, course_id: id.otherCourse, lecturer_id: id.teacher, section: "A" },
  ];
  const steps = [
    () => server.from("faculties").insert({ id: id.faculty, code, name: { id: "Fakultas" } }),
    () =>
      server.from("study_programs").insert({
        id: id.program,
        faculty_id: id.faculty,
        code,
        name: { id: "Prodi" },
        degree: "S1",
        registration_fee: 1,
        fee_per_sks: 1,
      }),
    () =>
      server.from("semesters").insert({
        id: id.semester,
        academic_year: `${year}/${year + 1}`,
        term: "ganjil",
        starts_on: "2100-01-04",
        ends_on: "2100-05-01",
        krs_opens_at: at(0),
        krs_closes_at: at(HOUR),
        is_active: false,
      }),
    () =>
      server.from("courses").insert(
        [id.course, id.otherCourse].map((course, index) => ({
          id: course,
          study_program_id: id.program,
          code: `${code}${index}`,
          name: { id: "Uji" },
          sks: 3,
          recommended_semester: 1,
        })),
      ),
    () =>
      server.from("lecturers").insert([
        { id: id.teacher, profile_id: teacher.profileId!, nidn: `Y${tag}1`, faculty_id: id.faculty },
        { id: id.colleague, profile_id: colleague.profileId!, nidn: `Y${tag}2`, faculty_id: id.faculty },
      ]),
    () =>
      server.from("students").insert(
        [
          { id: id.member, profile_id: member.profileId! },
          { id: id.mate, profile_id: mate.profileId! },
          { id: id.outsider, profile_id: outsider.profileId! },
        ].map((row, index) => ({
          ...row,
          nim: `Y${tag}${index}`,
          study_program_id: id.program,
          advisor_id: id.teacher,
          entry_year: 2099,
        })),
      ),
    () =>
      server
        .from("parent_links")
        .insert({ parent_profile_id: parent.profileId!, student_id: id.member, relationship: "mother" }),
    () => server.from("classes").insert(classes.map((row) => ({ ...row, semester_id: id.semester, capacity: 30 }))),
    () =>
      server.from("class_sessions").insert(
        classes.flatMap((row) =>
          Array.from({ length: 16 }, (_, index) => ({
            class_id: row.id,
            number: index + 1,
            type: index === 7 ? ("uts" as const) : index === 15 ? ("uas" as const) : ("lecture" as const),
            topic: row.id === id.second && index === 0 ? "Sudah ada" : null,
            starts_at: at((index + 1) * 7 * DAY),
            ends_at: at((index + 1) * 7 * DAY + HOUR),
            room: "R",
          })),
        ),
      ),
    () =>
      server.from("enrollments").insert([id.member, id.mate].map((student_id) => ({ student_id, class_id: id.mine }))),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

const message = ({ error }: { error: { message: string } | null }) => error?.message;
const LECTURES = Array.from({ length: 16 }, (_, index) => index + 1).filter((number) => number !== 8 && number !== 16);
const plan = (change: { topic?: string } = {}) =>
  LECTURES.map((number) => ({
    number,
    topic: `Topik ${number}`,
    goal: `Tujuan ${number}`,
    activity: "Diskusi",
    ...change,
  }));
const saveSyllabus = (change: Record<string, unknown> = {}, user = teacher) =>
  user.client.rpc("save_syllabus", {
    p_class_id: id.mine,
    p_description: " Tentang basis data ",
    p_outcomes: ["Merancang tabel", "  ", " Menulis kueri "],
    p_readings: ["Buku ajar"],
    p_sessions: plan(),
    p_is_published: false,
    ...change,
  });
const read = async (user: TestUser, classId = id.mine) =>
  must(await user.client.rpc("class_syllabus", { p_class_id: classId }));
const topicsOf = async (classId: string) =>
  must(await server.from("class_sessions").select("number, topic").eq("class_id", classId).order("number")).map(
    ({ topic }) => topic,
  );

describe("the RPS of a class", () => {
  it("is written by the lecturer of the class only, and a draft is hidden from everyone else", async () => {
    for (const user of [colleague, member, parent, admin]) {
      expect(message(await saveSyllabus({}, user))).toBe("not_allowed");
    }
    // A draft may be unfinished.
    expect((await saveSyllabus({ p_description: "", p_outcomes: [], p_sessions: [] })).error).toBeNull();
    expect((await saveSyllabus()).error).toBeNull();
    for (const user of [member, outsider, colleague, parent]) {
      expect(await read(user)).toEqual([]);
      expect(must(await user.client.from("class_syllabi").select("id").eq("class_id", id.mine))).toEqual([]);
    }
    for (const user of [teacher, admin]) expect(await read(user)).toHaveLength(1);
    expect(must(await member.client.from("notifications").select("message_key"))).toEqual([]);
  });

  it("must be complete before it is published", async () => {
    for (const missing of [{ p_description: " " }, { p_outcomes: [" "] }, { p_sessions: plan({ topic: " " }) }]) {
      expect(message(await saveSyllabus({ ...missing, p_is_published: true }))).toBe("syllabus_incomplete");
    }
    // A refused save changes nothing.
    expect((await topicsOf(id.mine))[0]).toBe("Topik 1");
    expect(message(await saveSyllabus({ p_outcomes: Array.from({ length: 11 }, () => "x") }))).toBe("too_many_lines");
    expect(message(await saveSyllabus({ p_outcomes: ["x".repeat(501)] }))).toBe("too_long");
    expect(message(await saveSyllabus({ p_sessions: plan({ topic: "x".repeat(201) }) }))).toBe("too_long");
    for (const number of [8, 16, 17, null]) {
      expect(message(await saveSyllabus({ p_sessions: [{ number, topic: "x" }] }))).toBe("not_found");
    }
  });

  it("is open to every student and lecturer once published, but not to parents", async () => {
    expect((await saveSyllabus({ p_is_published: true })).error).toBeNull();
    for (const user of [member, outsider, colleague, admin]) {
      const [row] = await read(user);
      expect(row).toMatchObject({
        description: "Tentang basis data",
        outcomes: ["Merancang tabel", "Menulis kueri"],
        readings: ["Buku ajar"],
        is_published: true,
      });
      const sessions = row!.sessions as { number: number; topic: string; goal: string }[];
      expect(sessions).toHaveLength(16);
      expect(sessions[1]).toMatchObject({ number: 2, topic: "Topik 2", goal: "Tujuan 2" });
      expect(JSON.stringify(row)).not.toContain("meeting_url");
    }
    expect(await read(parent)).toEqual([]);
    expect(must(await parent.client.from("class_syllabi").select("id"))).toEqual([]);
    // The plans are only readable through the function, and nothing is writable.
    for (const user of [member, teacher, admin]) {
      expect((await user.client.from("session_plans").select("id")).error?.code).toBe(DENIED);
      const change = await user.client.from("class_syllabi").update({ description: "x" }).eq("class_id", id.mine);
      expect(change.error?.code).toBe(DENIED);
    }
    // Everyone in the class hears about it, once.
    expect((await saveSyllabus({ p_is_published: true })).error).toBeNull();
    const told = must(await member.client.from("notifications").select("message_key, href"));
    expect(told).toEqual([{ message_key: "syllabus_published", href: `/student/classes/${id.mine}?tab=syllabus` }]);
    expect(must(await outsider.client.from("notifications").select("id"))).toEqual([]);
  });

  it("can be copied within a course, without touching topics that are there", async () => {
    const copy = (to: string, from: string, user = teacher) =>
      user.client.rpc("copy_syllabus", { p_class_id: to, p_from_class_id: from });
    expect(message(await copy(id.second, id.mine, colleague))).toBe("not_allowed");
    expect(message(await copy(id.elsewhere, id.mine))).toBe("not_found");
    expect(message(await copy(id.second, id.theirs))).toBe("not_found");
    // A colleague may use a published one.
    expect((await copy(id.theirs, id.mine, colleague)).error).toBeNull();
    // That one is a draft now, so the teacher cannot use it.
    expect(message(await copy(id.second, id.theirs))).toBe("not_found");

    expect((await copy(id.second, id.mine)).error).toBeNull();
    const [row] = await read(teacher, id.second);
    expect(row).toMatchObject({ is_published: false, outcomes: ["Merancang tabel", "Menulis kueri"] });
    expect((row!.sessions as { goal: string }[])[2]!.goal).toBe("Tujuan 3");
    const topics = await topicsOf(id.second);
    expect(topics.slice(0, 2)).toEqual(["Sudah ada", "Topik 2"]);
    expect(topics[7]).toBeNull();
    expect(message(await copy(id.second, id.mine))).toBe("syllabus_exists");
  });

  it("cannot change once the final grades are published", async () => {
    const publish = (value: string | null) =>
      server
        .from("classes")
        .update({ grades_published_at: value })
        .eq("id", id.second)
        .then(({ error }) => expect(error).toBeNull());
    await publish(at(0));
    expect(message(await saveSyllabus({ p_class_id: id.second }))).toBe("syllabus_final");
    await publish(null);
  });
});

const criteria = (...points: unknown[]) =>
  points.map((value, index) => ({ title: `Kriteria ${index + 1}`, description: "", points: value }));
const saveRubric = (assignment: string, rows: unknown, user = teacher) =>
  user.client.rpc("save_rubric", { p_assignment_id: assignment, p_criteria: rows as [] });
const addAssignment = async (change: Record<string, unknown> = {}) =>
  must(
    await server
      .from("assignments")
      .insert({ class_id: id.mine, title: "Tugas", due_at: at(-HOUR), ...change })
      .select("id")
      .single(),
  ).id;
const handIn = async (assignment: string, student: string) =>
  must(
    await server
      .from("submissions")
      .insert({ assignment_id: assignment, student_id: student, file_path: "seed/tugas-contoh.pdf" })
      .select("id")
      .single(),
  ).id;
const rubricOf = async (assignment: string, user = teacher) =>
  must(await user.client.from("rubric_criteria").select("id, points").eq("assignment_id", assignment).order("number"));
const review = (submission: string, points: unknown, score: number | null = null, user = teacher) =>
  user.client.rpc("review_submission", {
    p_submission_id: submission,
    p_score: score ?? NO_SCORE,
    p_feedback: "",
    ...(points === undefined ? {} : { p_points: points as Record<string, number> }),
  });
const scoreOf = async (submission: string) =>
  (await server.from("submission_reviews").select("score").eq("submission_id", submission).maybeSingle()).data?.score;

describe("a rubric", () => {
  it("has 2 to 8 named criteria with 100 points, from the lecturer of the class", async () => {
    const assignment = await addAssignment();
    for (const user of [colleague, member, admin, parent]) {
      expect(message(await saveRubric(assignment, criteria(60, 40), user))).toBe("not_allowed");
    }
    for (const [rows, code] of [
      [criteria(100), "rubric_count"],
      [criteria(20, 10, 10, 10, 10, 10, 10, 10, 10), "rubric_count"],
      [{}, "rubric_count"],
      [criteria(60, 39), "rubric_total"],
      [criteria(100, 0), "rubric_total"],
      [criteria(60.5, 39.5), "rubric_total"],
      [criteria(150, -50), "rubric_total"],
      [criteria(100, null), "rubric_total"],
      [[{ title: " ", points: 50 }, ...criteria(50)], "criterion_required"],
      [[{ title: "x".repeat(101), points: 50 }, ...criteria(50)], "too_long"],
    ] as const) {
      expect(message(await saveRubric(assignment, rows)), JSON.stringify(rows)).toBe(code);
    }
    expect((await saveRubric(assignment, criteria(60, 40))).error).toBeNull();
    expect((await saveRubric(assignment, criteria(30, 30, 40))).error).toBeNull();
    // The class sees it before handing in. Nobody else does.
    expect((await rubricOf(assignment, member)).map(({ points }) => points)).toEqual([30, 30, 40]);
    for (const user of [outsider, colleague, parent]) expect(await rubricOf(assignment, user)).toEqual([]);
    expect((await member.client.from("rubric_criteria").delete().eq("assignment_id", assignment)).error?.code).toBe(
      DENIED,
    );
    expect((await saveRubric(assignment, [])).error).toBeNull();
    expect(await rubricOf(assignment)).toEqual([]);
  });

  it("makes the score the sum of its points, whatever score is sent along", async () => {
    const assignment = await addAssignment();
    expect((await saveRubric(assignment, criteria(60, 40))).error).toBeNull();
    const [first, second] = (await rubricOf(assignment)).map((row) => row.id) as [string, string];
    const work = await handIn(assignment, id.member);
    for (const wrong of [
      undefined,
      {},
      { [first]: 50 },
      { [first]: 61, [second]: 10 },
      { [first]: -1, [second]: 10 },
      { [first]: "50", [second]: 10 },
      { [first]: 50, [second]: 10, [randomUUID()]: 5 },
    ]) {
      expect(message(await review(work, wrong, 99)), JSON.stringify(wrong)).toBe("invalid_points");
    }
    expect(await scoreOf(work)).toBeUndefined();
    expect((await review(work, { [first]: 50.25, [second]: 30.5 }, 99)).error).toBeNull();
    expect(await scoreOf(work)).toBe(80.75);
    expect((await review(work, { [first]: 60, [second]: 40 })).error).toBeNull();
    expect(await scoreOf(work)).toBe(100);
    for (const rows of [criteria(50, 50), []]) {
      expect(message(await saveRubric(assignment, rows))).toBe("rubric_in_use");
    }
    expect(message(await review(work, { [first]: 1, [second]: 1 }, null, colleague))).toBe("not_allowed");
  });

  it("keeps plain scores for work without one", async () => {
    const work = await handIn(await addAssignment(), id.member);
    expect(message(await review(work, undefined))).toBe("invalid_score");
    expect(message(await review(work, { [randomUUID()]: 5 }, 80))).toBe("not_found");
    expect((await review(work, undefined, 80)).error).toBeNull();
    expect(await scoreOf(work)).toBe(80);
  });

  it("hides points until they are published, and then shows only your own", async () => {
    const assignment = await addAssignment();
    expect((await saveRubric(assignment, criteria(60, 40))).error).toBeNull();
    const ids = (await rubricOf(assignment)).map((row) => row.id);
    const points = (a: number, b: number) => ({ [ids[0]!]: a, [ids[1]!]: b });
    const works = [await handIn(assignment, id.member), await handIn(assignment, id.mate)];
    expect((await review(works[0]!, points(40, 30))).error).toBeNull();
    expect((await review(works[1]!, points(10, 20))).error).toBeNull();
    const seen = async (user: TestUser) =>
      must(await user.client.from("rubric_scores").select("points").in("criterion_id", ids))
        .map((row) => row.points)
        .toSorted((a, b) => a - b);
    expect(await seen(teacher)).toEqual([10, 20, 30, 40]);
    expect(await seen(admin)).toEqual([10, 20, 30, 40]);
    for (const user of [member, mate, outsider, colleague, parent]) expect(await seen(user)).toEqual([]);
    expect((await teacher.client.rpc("publish_scores", { p_assignment_id: assignment })).error).toBeNull();
    expect(await seen(member)).toEqual([30, 40]);
    expect(await seen(mate)).toEqual([10, 20]);
    for (const user of [outsider, colleague, parent]) expect(await seen(user)).toEqual([]);
    expect(message(await saveRubric(assignment, []))).toBe("rubric_in_use");
  });

  it("cannot change at the same moment as the first score", async () => {
    const assignment = await addAssignment();
    expect((await saveRubric(assignment, criteria(60, 40))).error).toBeNull();
    const ids = (await rubricOf(assignment)).map((row) => row.id);
    const work = await handIn(assignment, id.member);
    const [scored, changed] = await Promise.all([
      review(work, { [ids[0]!]: 10, [ids[1]!]: 10 }),
      saveRubric(assignment, criteria(50, 50)),
    ]);
    // One of them wins, and the other one is told.
    expect([message(scored), message(changed)].filter(Boolean)).toHaveLength(1);
    expect(["invalid_points", "rubric_in_use"]).toContain(message(scored) ?? message(changed));
  });

  it("gives one result to a group, with another score for one person", async () => {
    const assignment = await addAssignment({ group_mode: "lecturer", group_min: 2, group_max: 4 });
    expect((await saveRubric(assignment, criteria(60, 40))).error).toBeNull();
    const ids = (await rubricOf(assignment)).map((row) => row.id);
    const place = (student: string, group: string | null) =>
      teacher.client.rpc("place_in_group", {
        p_assignment_id: assignment,
        p_student_id: student,
        p_group_id: group ?? NONE,
        p_is_new: group === null,
      });
    expect((await place(id.member, null)).error).toBeNull();
    const group = must(await server.from("project_groups").select("id").eq("assignment_id", assignment).single()).id;
    expect((await place(id.mate, group)).error).toBeNull();
    const works = [await handIn(assignment, id.member), await handIn(assignment, id.mate)];
    const { error } = await server
      .from("project_groups")
      .update({ file_path: "seed/tugas-contoh.pdf", submitted_at: at(-HOUR), submitted_by: id.member })
      .eq("id", group);
    expect(error).toBeNull();
    const score = (points?: Record<string, number>) =>
      teacher.client.rpc("review_group", {
        p_group_id: group,
        p_score: 99,
        p_feedback: "",
        p_scores: { [id.mate]: 55 },
        ...(points ? { p_points: points } : {}),
      });
    expect(message(await score())).toBe("invalid_points");
    expect((await score({ [ids[0]!]: 45, [ids[1]!]: 30 })).error).toBeNull();
    expect(await Promise.all(works.map(scoreOf))).toEqual([75, 55]);
    const points = must(await server.from("rubric_scores").select("points").in("criterion_id", ids));
    expect(points.map((row) => row.points).toSorted((a, b) => a - b)).toEqual([30, 30, 45, 45]);
  });
});
