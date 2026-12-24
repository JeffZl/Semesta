import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE, TEST_EMAIL } from "./cleanup";
import { createTestUser, must, server, type TestUser } from "./helpers";

const tag = randomUUID().slice(0, 8);
const ids = {
  faculty: randomUUID(),
  program: randomUUID(),
  semester: randomUUID(),
  course: randomUUID(),
  thesis: randomUUID(),
  first: randomUUID(),
  second: randomUUID(),
};
/** Far away from the demo data, so no test clashes with it. A Monday. */
const STARTS_ON = "2100-01-04";

let admin: TestUser;
let visitorAdmin: TestUser;
let student: TestUser;
let lecturers: TestUser[];

beforeAll(async () => {
  [admin, visitorAdmin, student, ...lecturers] = (await Promise.all([
    createTestUser("admin"),
    createTestUser("admin", { isDemoAccount: true }),
    createTestUser("student"),
    createTestUser("lecturer"),
    createTestUser("lecturer"),
  ])) as [TestUser, TestUser, TestUser, TestUser, TestUser];

  const year = 2100 + Math.floor(Math.random() * 7000);
  const code = `${TEST_CODE}A${tag}`;
  const course = { study_program_id: ids.program, sks: 3, recommended_semester: 1 };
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
        id: ids.semester,
        academic_year: `${year}/${year + 1}`,
        term: "genap",
        starts_on: STARTS_ON,
        ends_on: "2100-05-09",
        krs_opens_at: "2099-12-20T17:00:00Z",
        krs_closes_at: "2100-01-03T17:00:00Z",
      }),
    () =>
      server.from("courses").insert([
        { ...course, id: ids.course, code: `${code}-1`, name: { id: "Mata Kuliah" }, kind: "regular" as const },
        { ...course, id: ids.thesis, code: `${code}-2`, name: { id: "Skripsi" }, kind: "thesis" as const },
      ]),
    () =>
      server.from("lecturers").insert([
        { id: ids.first, profile_id: lecturers[0]!.profileId!, nidn: `A${tag}1`, faculty_id: ids.faculty },
        { id: ids.second, profile_id: lecturers[1]!.profileId!, nidn: `A${tag}2`, faculty_id: ids.faculty },
      ]),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

const create = (user: TestUser, change: Record<string, unknown> = {}) =>
  user.client.rpc("create_class", {
    p_course_id: ids.course,
    p_semester_id: ids.semester,
    p_lecturer_id: ids.first,
    p_section: "A",
    p_capacity: 2,
    p_weekday: 3,
    p_start_time: "13:00",
    p_end_time: "15:30",
    p_room: `T1 ${tag}`,
    ...change,
  });

describe("classes", () => {
  let classId: string;

  it("are made with 16 weekly sessions on the right day", async () => {
    classId = must(await create(admin));
    const sessions = must(
      await server
        .from("class_sessions")
        .select("number, type, starts_at, ends_at")
        .eq("class_id", classId)
        .order("number"),
    );
    expect(sessions).toHaveLength(16);
    expect(sessions.filter(({ type }) => type !== "lecture").map(({ number }) => number)).toEqual([8, 16]);
    expect(Date.parse(sessions[0]!.starts_at)).toBe(Date.parse("2100-01-06T13:00:00+07:00"));
    expect(Date.parse(sessions[15]!.ends_at)).toBe(Date.parse("2100-04-21T15:30:00+07:00"));
  });

  it("are refused with the exact reason, and leave nothing behind", async () => {
    const wrong: [string, Record<string, unknown>][] = [
      ["lecturer_busy", { p_start_time: "15:00", p_end_time: "16:00", p_room: `T2 ${tag}` }],
      ["room_busy", { p_lecturer_id: ids.second, p_room: ` t1 ${tag}` }],
      ["invalid_time", { p_end_time: "12:00" }],
      ["room_required", { p_room: " " }],
      ["not_found", { p_course_id: randomUUID() }],
    ];
    for (const [message, change] of wrong) {
      expect((await create(admin, { p_section: "B", ...change })).error?.message, message).toBe(message);
    }
    expect((await create(admin, { p_weekday: 4 })).error?.code).toBe("23505");
    expect(must(await server.from("classes").select("id").eq("semester_id", ids.semester))).toHaveLength(1);
  });

  it("have no weekly time for a thesis", async () => {
    const thesis = must(await create(admin, { p_course_id: ids.thesis, p_weekday: null, p_room: null }));
    expect(must(await server.from("class_sessions").select("id").eq("class_id", thesis))).toEqual([]);
  });

  it("cannot get a busy lecturer or fewer seats than students", async () => {
    const other = must(await create(admin, { p_section: "B", p_lecturer_id: ids.second, p_room: `T2 ${tag}` }));
    const update = (change: Record<string, unknown>) =>
      admin.client.rpc("update_class", {
        p_class_id: other,
        p_lecturer_id: ids.second,
        p_section: "C",
        p_capacity: 1,
        ...change,
      });
    expect((await update({ p_lecturer_id: ids.first })).error?.message).toBe("lecturer_busy");
    expect((await update({})).error).toBeNull();

    const person = { p_role: "student" as const, p_study_program_id: ids.program, p_entry_year: 2099 };
    for (const [index, target] of [other, classId].entries()) {
      const profile = must(
        await admin.client.rpc("save_person", {
          ...person,
          p_full_name: `Uji ${index}`,
          p_number: `${TEST_EMAIL}${tag}s${index}`,
        }),
      );
      const row = must(await server.from("students").select("id").eq("profile_id", profile).single());
      must(await server.from("enrollments").insert({ student_id: row.id, class_id: target }).select("id"));
    }
    expect((await update({ p_capacity: 0 })).error?.message).toBe("capacity_too_small");
  });

  it("can be deleted only without students", async () => {
    expect((await admin.client.rpc("delete_class", { p_class_id: classId })).error?.message).toBe("in_use");
    must(await server.from("enrollments").delete().eq("class_id", classId).select("id"));
    expect((await admin.client.rpc("delete_class", { p_class_id: classId })).error).toBeNull();
    expect(must(await server.from("class_sessions").select("id").eq("class_id", classId))).toEqual([]);
  });
});

describe("people", () => {
  const save = (user: TestUser, change: Record<string, unknown> = {}) =>
    user.client.rpc("save_person", {
      p_role: "lecturer",
      p_full_name: "Dosen Uji",
      p_number: `${TEST_EMAIL}${tag}L`,
      p_faculty_id: ids.faculty,
      ...change,
    });

  it("are added without a login, changed, and removed", async () => {
    const id = must(await save(admin));
    const added = must(await server.from("profiles").select("auth_user_id, email, is_demo").eq("id", id).single());
    expect(added).toEqual({ auth_user_id: null, email: `${TEST_EMAIL}${tag}l@example.com`, is_demo: false });
    expect((await save(admin)).error?.code).toBe("23505");

    must(await save(admin, { p_profile_id: id, p_full_name: "Dosen Baru" }));
    expect(must(await server.from("profiles").select("full_name").eq("id", id).single()).full_name).toBe("Dosen Baru");
    expect((await admin.client.rpc("delete_person", { p_profile_id: id })).error).toBeNull();
    expect(must(await server.from("lecturers").select("id").eq("profile_id", id))).toEqual([]);
  });

  it("with a login, or who teach a class, stay", async () => {
    for (const id of [lecturers[1]!.profileId!, admin.profileId!]) {
      expect((await admin.client.rpc("delete_person", { p_profile_id: id })).error?.message).toBe("in_use");
    }
  });

  it("from a shared demo account are demo rows, and it cannot rename real people", async () => {
    const id = must(await save(visitorAdmin, { p_number: `${TEST_EMAIL}${tag}V` }));
    expect(must(await server.from("profiles").select("is_demo").eq("id", id).single()).is_demo).toBe(true);
    expect(must(await server.from("lecturers").select("is_demo").eq("profile_id", id).single()).is_demo).toBe(true);

    const rename = await save(visitorAdmin, { p_profile_id: lecturers[0]!.profileId, p_full_name: "Diganti" });
    expect(rename.error?.message).toBe("demo_row_protected");
  });
});

describe("who may call the admin functions", () => {
  it("nobody but admins", async () => {
    for (const user of [student, lecturers[0]!]) {
      const calls = [
        create(user),
        user.client.rpc("activate_semester", { p_semester_id: ids.semester }),
        user.client.rpc("delete_class", { p_class_id: randomUUID() }),
        user.client.rpc("delete_person", { p_profile_id: randomUUID() }),
        user.client.rpc("update_class", {
          p_class_id: randomUUID(),
          p_lecturer_id: ids.first,
          p_section: "A",
          p_capacity: 1,
        }),
        user.client.rpc("save_person", { p_role: "lecturer", p_full_name: "X", p_number: "X" }),
      ];
      for (const { error } of await Promise.all(calls)) expect(error?.message).toBe("not_allowed");
    }
  });

  it("lets nobody create an admin", async () => {
    const attempt = await admin.client.rpc("save_person", { p_role: "admin", p_full_name: "X", p_number: "X" });
    expect(attempt.error?.message).toBe("not_allowed");
  });
});
