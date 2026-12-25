import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
// The generated types do not know that these may be null.
const NONE = null as unknown as string;

const id = {
  faculty: randomUUID(),
  program: randomUUID(),
  semester: randomUUID(),
  course: randomUUID(),
  mine: randomUUID(),
  theirs: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
};
/** Seven students of the class. The first four can log in. */
const students = Array.from({ length: 7 }, () => randomUUID());
const outsiderId = randomUUID();

let people: TestUser[];
let outsider: TestUser;
let teacher: TestUser;
let colleague: TestUser;
let parent: TestUser;
let admin: TestUser;

beforeAll(async () => {
  const roles = ["student", "student", "student", "student", "student", "lecturer", "lecturer", "parent", "admin"];
  const users = await Promise.all(roles.map((role) => createTestUser(role as "student")));
  people = users.slice(0, 4);
  [outsider, teacher, colleague, parent, admin] = users.slice(4) as [TestUser, TestUser, TestUser, TestUser, TestUser];

  const code = `${TEST_CODE}P${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const silent = students.slice(4).map((student) => ({ student, profile: randomUUID() }));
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
      server.from("courses").insert({
        id: id.course,
        study_program_id: id.program,
        code,
        name: { id: "Uji" },
        sks: 3,
        recommended_semester: 1,
      }),
    () =>
      server.from("profiles").insert(
        silent.map(({ profile }, index) => ({
          id: profile,
          role: "student" as const,
          full_name: `Test ${index}`,
          email: `test-db-${profile}@example.com`,
        })),
      ),
    () =>
      server.from("lecturers").insert([
        { id: id.teacher, profile_id: teacher.profileId!, nidn: `P${tag}1`, faculty_id: id.faculty },
        { id: id.colleague, profile_id: colleague.profileId!, nidn: `P${tag}2`, faculty_id: id.faculty },
      ]),
    () =>
      server.from("students").insert(
        [
          ...people.map((user, index) => ({ id: students[index]!, profile_id: user.profileId! })),
          ...silent.map(({ student, profile }) => ({ id: student, profile_id: profile })),
          { id: outsiderId, profile_id: outsider.profileId! },
        ].map((row, index) => ({
          ...row,
          nim: `P${tag}${index}`,
          study_program_id: id.program,
          advisor_id: id.teacher,
          entry_year: 2099,
        })),
      ),
    () =>
      server.from("classes").insert(
        [
          { id: id.mine, lecturer_id: id.teacher, section: "A" },
          { id: id.theirs, lecturer_id: id.colleague, section: "B" },
        ].map((row) => ({ ...row, course_id: id.course, semester_id: id.semester, capacity: 30 })),
      ),
    () =>
      server
        .from("enrollments")
        .insert([
          ...students.map((student_id) => ({ student_id, class_id: id.mine })),
          { student_id: outsiderId, class_id: id.theirs },
        ]),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

const save = (change: Record<string, unknown> = {}, user = teacher) =>
  user.client.rpc("save_assignment", {
    p_assignment_id: NONE,
    p_class_id: id.mine,
    p_session_id: NONE,
    p_title: "Proyek",
    p_instructions: "",
    p_due_at: at(2 * HOUR),
    p_allow_late: false,
    p_upload_id: NONE,
    p_remove_attachment: false,
    p_group_mode: "students",
    p_group_min: 2,
    p_group_max: 3,
    p_groups_close_at: at(HOUR),
    ...change,
  });
const project = async (change: Record<string, unknown> = {}) => must(await save(change))[0]!.assignment_id;
const change = (assignment: string, values: { due_at?: string; groups_close_at?: string }) =>
  server
    .from("assignments")
    .update(values)
    .eq("id", assignment)
    .then(({ error }) => expect(error).toBeNull());
const create = (user: TestUser, assignment: string) => user.client.rpc("create_group", { p_assignment_id: assignment });
const join = (user: TestUser, group: string) => user.client.rpc("join_group", { p_group_id: group });
const leave = (user: TestUser, assignment: string) => user.client.rpc("leave_group", { p_assignment_id: assignment });
const place = (assignment: string, student: string, group: string | null, isNew = false, user = teacher) =>
  user.client.rpc("place_in_group", {
    p_assignment_id: assignment,
    p_student_id: student,
    p_group_id: group ?? NONE,
    p_is_new: isNew,
  });
const start = (user: TestUser, assignment: string) =>
  user.client.rpc("start_upload", { p_bucket: "submissions", p_target_id: assignment, p_extension: "pdf" });
/** An uploaded and checked file. Call the result to hand it in. */
const upload = async (user: TestUser, assignment: string) => {
  const { upload_id, path } = must(await start(user, assignment))[0]!;
  must(await server.rpc("confirm_upload", { p_upload_id: upload_id }).then(({ error }) => ({ data: true, error })));
  return async () => {
    const result = await user.client.rpc("submit_assignment", { p_assignment_id: assignment, p_upload_id: upload_id });
    return { ...result, path };
  };
};
const handIn = async (user: TestUser, assignment: string) => (await upload(user, assignment))();
const membersOf = async (group: string) =>
  must(await server.from("project_group_members").select("student_id").eq("group_id", group))
    .map((row) => row.student_id)
    .toSorted();
const sizesOf = async (assignment: string) => {
  const rows = must(await server.from("project_group_members").select("group_id").eq("assignment_id", assignment));
  const counts = new Map<string, number>();
  for (const { group_id } of rows) counts.set(group_id, (counts.get(group_id) ?? 0) + 1);
  return [...counts.values()].toSorted((a, b) => a - b);
};
const workOf = async (assignment: string) =>
  must(
    await server
      .from("submissions")
      .select("id, student_id, file_path, submitted_at, submission_reviews(score, feedback)")
      .eq("assignment_id", assignment),
  );
const message = ({ error }: { error: { message: string } | null }) => error?.message;

describe("the group settings of an assignment", () => {
  it("must make sense", async () => {
    for (const [wrong, code] of [
      [{ p_group_min: 1 }, "group_size_invalid"],
      [{ p_group_min: 4 }, "group_size_invalid"],
      [{ p_group_max: 11 }, "group_size_invalid"],
      [{ p_groups_close_at: null }, "groups_close_required"],
      [{ p_groups_close_at: at(-HOUR) }, "groups_close_past"],
      [{ p_groups_close_at: at(3 * HOUR) }, "groups_close_late"],
    ] as const) {
      expect(message(await save(wrong)), code).toBe(code);
    }
    expect(message(await save({}, colleague))).toBe("not_allowed");
  });

  it("cannot change the kind of work once there are groups, or shrink below a group", async () => {
    const assignment = await project();
    const group = must(await create(people[0]!, assignment));
    for (const user of [people[1]!, people[2]!]) expect((await join(user, group)).error).toBeNull();
    const individual = { p_group_mode: null, p_group_min: null, p_group_max: null, p_groups_close_at: null };
    expect(message(await save({ p_assignment_id: assignment, ...individual }))).toBe("group_change_late");
    expect(message(await save({ p_assignment_id: assignment, p_group_max: 2 }))).toBe("group_size_in_use");
    expect((await save({ p_assignment_id: assignment, p_group_max: 4 })).error).toBeNull();
  });
});

describe("forming groups", () => {
  it("gives the last place to only one of two students", async () => {
    const assignment = await project({ p_group_max: 2 });
    const group = must(await create(people[0]!, assignment));
    const results = await Promise.all([join(people[1]!, group), join(people[2]!, group)]);
    expect(results.map(message).toSorted()).toEqual(["group_full", undefined]);
    expect(await membersOf(group)).toHaveLength(2);
  });

  it("keeps one group per student, even when asked twice at once", async () => {
    const assignment = await project();
    const results = await Promise.all([create(people[0]!, assignment), create(people[0]!, assignment)]);
    expect(results.map(message).toSorted()).toEqual(["already_in_group", undefined]);
    expect(await sizesOf(assignment)).toEqual([1]);
  });

  it("lets students leave, and removes an empty group", async () => {
    const assignment = await project();
    must(await create(people[0]!, assignment));
    expect((await leave(people[0]!, assignment)).error).toBeNull();
    expect(must(await server.from("project_groups").select("id").eq("assignment_id", assignment))).toEqual([]);
    must(await create(people[1]!, assignment));
    const [group] = must(await server.from("project_groups").select("number").eq("assignment_id", assignment));
    expect(group!.number).toBe(1);
  });

  it("ends at the forming deadline, but not for the lecturer", async () => {
    const assignment = await project();
    const group = must(await create(people[0]!, assignment));
    await change(assignment, { groups_close_at: at(-HOUR) });
    expect(message(await create(people[1]!, assignment))).toBe("groups_closed");
    expect(message(await join(people[1]!, group))).toBe("groups_closed");
    expect(message(await leave(people[0]!, assignment))).toBe("groups_closed");
    expect((await place(assignment, students[1]!, group)).error).toBeNull();
    expect(await membersOf(group)).toEqual([students[0]!, students[1]!].toSorted());
    const told = must(
      await server
        .from("notifications")
        .select("params, href")
        .eq("profile_id", people[1]!.profileId!)
        .eq("message_key", "group_placed"),
    );
    expect(told).toContainEqual({
      params: { title: "Proyek", number: 1 },
      href: `/student/classes/${id.mine}/assignments/${assignment}`,
    });
  });

  it("belongs to the lecturer when they arrange the groups", async () => {
    const assignment = await project({ p_group_mode: "lecturer", p_groups_close_at: null });
    expect(message(await create(people[0]!, assignment))).toBe("not_allowed");
    expect((await place(assignment, students[0]!, null, true)).error).toBeNull();
    expect(message(await leave(people[0]!, assignment))).toBe("not_allowed");
  });

  it("is closed to outsiders, other lecturers, parents, and admins", async () => {
    const assignment = await project();
    const group = must(await create(people[0]!, assignment));
    for (const user of [outsider, colleague, parent, admin]) {
      expect(message(await create(user, assignment))).toBe("not_allowed");
      expect(message(await join(user, group))).toBe("not_allowed");
      expect(message(await place(assignment, students[0]!, null, false, user))).toBe("not_allowed");
      expect(message(await user.client.rpc("fill_groups", { p_assignment_id: assignment }))).toBe("not_allowed");
    }
    // Neither may a student arrange others, nor a lecturer add someone from another class.
    expect(message(await place(assignment, students[1]!, group, false, people[0]))).toBe("not_allowed");
    expect(message(await place(assignment, outsiderId, group))).toBe("not_allowed");
  });
});

describe("the lecturer places everyone who is left", () => {
  const fill = async (assignment: string) =>
    must(await teacher.client.rpc("fill_groups", { p_assignment_id: assignment }));

  it("never above the largest size, and never below the smallest when that is possible", async () => {
    const small = await project();
    expect(await fill(small)).toBe(7);
    expect(await sizesOf(small)).toEqual([2, 2, 3]);
    expect(await fill(small)).toBe(0);

    const large = await project({ p_group_min: 3, p_group_max: 4 });
    const group = must(await create(people[0]!, large));
    expect(await fill(large)).toBe(6);
    expect(await sizesOf(large)).toEqual([3, 4]);
    expect((await membersOf(group)).length).toBeGreaterThanOrEqual(3);
  });

  it("does not add anyone to a group that has handed in", async () => {
    const assignment = await project({ p_group_min: 2, p_group_max: 10 });
    const group = must(await create(people[0]!, assignment));
    expect((await handIn(people[0]!, assignment)).error).toBeNull();
    await fill(assignment);
    expect(await membersOf(group)).toEqual([students[0]!]);
  });
});

describe("work of a group", () => {
  it("needs a group, counts for every member, and is fixed afterwards", async () => {
    const assignment = await project();
    expect(message(await start(people[3]!, assignment))).toBe("group_required");
    const group = must(await create(people[0]!, assignment));
    expect((await join(people[1]!, group)).error).toBeNull();

    const first = await handIn(people[0]!, assignment);
    const second = await handIn(people[1]!, assignment);
    // The file from before is no longer used, whoever sent it.
    expect(second.data).toBe(first.path);
    const work = await workOf(assignment);
    expect(work.map((row) => row.student_id).toSorted()).toEqual([students[0]!, students[1]!].toSorted());
    expect(new Set(work.map((row) => `${row.file_path} ${row.submitted_at}`)).size).toBe(1);
    expect(work[0]!.file_path).toBe(second.path);
    const told = must(
      await server
        .from("notifications")
        .select("params")
        .eq("profile_id", people[1]!.profileId!)
        .eq("message_key", "group_submitted"),
    );
    expect(told).toContainEqual({ params: { title: "Proyek", student: "Test student" } });

    expect(message(await leave(people[0]!, assignment))).toBe("group_submitted");
    expect(message(await join(people[2]!, group))).toBe("group_submitted");
    expect(message(await place(assignment, students[0]!, null))).toBe("group_submitted");
    // Someone the lecturer adds later shares the work.
    expect((await place(assignment, students[2]!, group)).error).toBeNull();
    const shared = (await workOf(assignment)).find((row) => row.student_id === students[2]);
    expect(shared?.file_path).toBe(second.path);
    expect(message(await place(assignment, students[3]!, group))).toBe("group_full");
  });

  it("accepts only one late file, even from two members at once", async () => {
    const assignment = await project({ p_allow_late: true });
    const group = must(await create(people[0]!, assignment));
    expect((await join(people[1]!, group)).error).toBeNull();
    await change(assignment, { groups_close_at: at(-2 * HOUR), due_at: at(-HOUR) });
    // Both files are ready first, so the two really arrive at the same moment.
    const files = await Promise.all([upload(people[0]!, assignment), upload(people[1]!, assignment)]);
    const results = await Promise.all(files.map((submit) => submit()));
    expect(results.map(message).toSorted()).toEqual(["already_final", undefined]);
    expect(await workOf(assignment)).toHaveLength(2);
  });

  it("stays hidden from other groups and everyone outside", async () => {
    const assignment = await project();
    const group = must(await create(people[0]!, assignment));
    must(await create(people[1]!, assignment));
    expect((await handIn(people[0]!, assignment)).error).toBeNull();
    const add = await people[0]!.client.rpc("save_group_task", {
      p_group_id: group,
      p_task_id: NONE,
      p_title: "Rahasia",
      p_assignee_id: students[0]!,
    });
    expect(add.error).toBeNull();

    const seen = async (user: TestUser) => ({
      work: must(await user.client.from("submissions").select("id").eq("assignment_id", assignment)).length,
      tasks: must(await user.client.from("group_tasks").select("id").eq("group_id", group)).length,
    });
    expect(await seen(people[0]!)).toEqual({ work: 1, tasks: 1 });
    expect(await seen(teacher)).toEqual({ work: 1, tasks: 1 });
    expect(await seen(admin)).toEqual({ work: 1, tasks: 1 });
    for (const user of [people[1]!, outsider, colleague, parent])
      expect(await seen(user)).toEqual({ work: 0, tasks: 0 });

    const groupsFor = (user: TestUser) => user.client.rpc("project_groups_of", { p_assignment_id: assignment });
    const other = must(await groupsFor(people[1]!)).find((row) => row.group_id === group)!;
    expect(other).toMatchObject({ is_mine: false, has_submitted: true, submitted_at: null, submitted_by_name: null });
    expect(other.members).toEqual([{ id: students[0], name: "Test student" }]);
    const own = must(await groupsFor(people[0]!)).find((row) => row.group_id === group)!;
    expect(own).toMatchObject({ is_mine: true, submitted_by_name: "Test student" });
    for (const user of [outsider, colleague, parent]) expect(message(await groupsFor(user))).toBe("not_allowed");
    // The table with the file paths is not open to anyone.
    expect((await people[0]!.client.from("project_groups").select("id")).error?.code).toBe(DENIED);
  });

  it("gets one score, with exceptions, that stays hidden until it is published", async () => {
    const assignment = await project();
    const group = must(await create(people[0]!, assignment));
    expect((await join(people[1]!, group)).error).toBeNull();
    const review = (user: TestUser, score: number, scores: Record<string, unknown> = {}) =>
      user.client.rpc("review_group", {
        p_group_id: group,
        p_score: score,
        p_feedback: "Rapi",
        p_scores: scores as Record<string, number>,
      });
    expect(message(await review(teacher, 80))).toBe("not_found");
    expect((await handIn(people[0]!, assignment)).error).toBeNull();
    for (const user of [colleague, people[0]!, admin]) expect(message(await review(user, 80))).toBe("not_allowed");
    expect(message(await review(teacher, 101))).toBe("invalid_score");
    expect(message(await review(teacher, 80, { [students[1]!]: 101 }))).toBe("invalid_score");
    expect(message(await review(teacher, 80, { [students[1]!]: "70" }))).toBe("not_found");
    expect(message(await review(teacher, 80, { [students[3]!]: 70 }))).toBe("not_found");

    expect((await review(teacher, 80, { [students[1]!]: 70 })).error).toBeNull();
    const scores = new Map((await workOf(assignment)).map((row) => [row.student_id, row.submission_reviews?.score]));
    expect([scores.get(students[0]!), scores.get(students[1]!)]).toEqual([80, 70]);
    const readable = async (user: TestUser) => must(await user.client.from("submission_reviews").select("score"));
    expect(await readable(people[1]!)).toEqual([]);

    await change(assignment, { groups_close_at: at(-2 * HOUR), due_at: at(-HOUR) });
    expect((await teacher.client.rpc("publish_scores", { p_assignment_id: assignment })).error).toBeNull();
    // Each member reads only their own.
    expect(await readable(people[1]!)).toEqual([{ score: 70 }]);
    expect(message(await place(assignment, students[3]!, group))).toBe("already_final");
  });
});

describe("the to-do list", () => {
  it("is changed only by members, for members", async () => {
    const assignment = await project();
    const group = must(await create(people[0]!, assignment));
    expect((await join(people[1]!, group)).error).toBeNull();
    const saveTask = (user: TestUser, title = "Tulis", assignee: string | null = null, task: string | null = null) =>
      user.client.rpc("save_group_task", {
        p_group_id: group,
        p_task_id: task ?? NONE,
        p_title: title,
        p_assignee_id: assignee ?? NONE,
      });
    for (const user of [people[2]!, outsider, teacher, colleague, parent, admin]) {
      expect(message(await saveTask(user))).toBe("not_allowed");
    }
    expect(message(await saveTask(people[0]!, " "))).toBe("title_required");
    expect(message(await saveTask(people[0]!, "Tulis", students[2]))).toBe("not_found");
    expect((await saveTask(people[0]!, "Tulis", students[1])).error).toBeNull();

    const read = async () => must(await server.from("group_tasks").select("*").eq("group_id", group));
    const [task] = await read();
    const done = (user: TestUser, value: boolean) =>
      user.client.rpc("set_group_task_done", { p_task_id: task!.id, p_is_done: value });
    expect(message(await done(teacher, true))).toBe("not_allowed");
    expect((await done(people[1]!, true)).error).toBeNull();
    expect((await read())[0]!.done_at).not.toBeNull();
    expect((await done(people[0]!, false)).error).toBeNull();
    expect((await read())[0]!.done_at).toBeNull();

    // Whoever leaves gives their tasks back.
    expect((await leave(people[1]!, assignment)).error).toBeNull();
    expect((await read())[0]!.assignee_id).toBeNull();
    expect(message(await people[1]!.client.rpc("delete_group_task", { p_task_id: task!.id }))).toBe("not_allowed");
    expect((await people[0]!.client.rpc("delete_group_task", { p_task_id: task!.id })).error).toBeNull();
    expect(await read()).toEqual([]);
    const direct = await people[0]!.client.from("group_tasks").insert({ group_id: group, title: "Langsung" });
    expect(direct.error?.code).toBe(DENIED);
  });

  it("holds at most 50 tasks", async () => {
    const assignment = await project();
    const group = must(await create(people[0]!, assignment));
    const rows = Array.from({ length: 50 }, (_, index) => ({ group_id: group, title: `Tugas ${index}` }));
    expect((await server.from("group_tasks").insert(rows)).error).toBeNull();
    const result = await people[0]!.client.rpc("save_group_task", {
      p_group_id: group,
      p_task_id: NONE,
      p_title: "Satu lagi",
      p_assignee_id: NONE,
    });
    expect(message(result)).toBe("task_limit");
  });
});
