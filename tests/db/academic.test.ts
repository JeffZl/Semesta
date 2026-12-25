import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const tag = randomUUID().slice(0, 8);
const name = (text: string) => ({ id: `${text} ${tag}` });
const at = (offset: number) => new Date(Date.now() + offset).toISOString();

let enrolled: TestUser;
let outsider: TestUser;
let teacher: TestUser;
let colleague: TestUser;
let admin: TestUser;
let visitorAdmin: TestUser;

const ids = {
  faculty: randomUUID(),
  program: randomUUID(),
  semester: randomUUID(),
  course: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  enrolled: randomUUID(),
  outsider: randomUUID(),
  classA: randomUUID(),
  classB: randomUUID(),
  past: randomUUID(),
  next: randomUUID(),
  third: randomUUID(),
  other: randomUUID(),
};

const slot = (offset: number) => ({ starts_at: at(offset), ends_at: at(offset + 2 * HOUR) });

beforeAll(async () => {
  [enrolled, outsider, teacher, colleague, admin, visitorAdmin] = await Promise.all([
    createTestUser("student"),
    createTestUser("student"),
    createTestUser("lecturer"),
    createTestUser("lecturer"),
    createTestUser("admin"),
    createTestUser("admin", { isDemoAccount: true }),
  ]);

  const year = 2100 + Math.floor(Math.random() * 7000);
  const steps = [
    () => server.from("faculties").insert({ id: ids.faculty, code: `${TEST_CODE}${tag}`, name: name("Fakultas") }),
    () =>
      server.from("study_programs").insert({
        id: ids.program,
        faculty_id: ids.faculty,
        code: `${TEST_CODE}${tag}`,
        name: name("Prodi"),
        degree: "S1",
        registration_fee: 1,
        fee_per_sks: 1,
      }),
    () =>
      server.from("semesters").insert({
        id: ids.semester,
        academic_year: `${year}/${year + 1}`,
        term: "ganjil",
        starts_on: "2100-01-04",
        ends_on: "2100-05-01",
        krs_opens_at: at(0),
        krs_closes_at: at(DAY),
      }),
    () =>
      server.from("courses").insert({
        id: ids.course,
        study_program_id: ids.program,
        code: `${TEST_CODE}${tag}`,
        name: name("Mata Kuliah"),
        sks: 3,
        recommended_semester: 1,
      }),
    () =>
      server.from("lecturers").insert([
        { id: ids.teacher, profile_id: teacher.profileId!, nidn: `${tag}1`, faculty_id: ids.faculty },
        { id: ids.colleague, profile_id: colleague.profileId!, nidn: `${tag}2`, faculty_id: ids.faculty },
      ]),
    () =>
      server.from("students").insert(
        [
          { id: ids.enrolled, profile_id: enrolled.profileId!, nim: `${tag}1`, advisor_id: ids.teacher },
          { id: ids.outsider, profile_id: outsider.profileId!, nim: `${tag}2`, advisor_id: ids.colleague },
        ].map((row) => ({ ...row, study_program_id: ids.program, entry_year: 2024 })),
      ),
    () =>
      server.from("classes").insert([
        {
          id: ids.classA,
          lecturer_id: ids.teacher,
          section: "A",
          course_id: ids.course,
          semester_id: ids.semester,
          capacity: 5,
        },
        {
          id: ids.classB,
          lecturer_id: ids.colleague,
          section: "B",
          course_id: ids.course,
          semester_id: ids.semester,
          capacity: 5,
        },
      ]),
    () =>
      server.from("class_sessions").insert(
        [
          { id: ids.past, class_id: ids.classA, number: 1, room: `R1 ${tag}`, ...slot(-DAY) },
          {
            id: ids.next,
            class_id: ids.classA,
            number: 2,

            mode: "online" as const,
            room: null,
            meeting_url: "https://meet.example.com/secret",
            ...slot(2 * DAY),
          },
          { id: ids.third, class_id: ids.classA, number: 3, room: `R1 ${tag}`, ...slot(9 * DAY) },
          { id: ids.other, class_id: ids.classB, number: 1, room: `R2 ${tag}`, ...slot(3 * DAY) },
        ].map((row) => ({ type: "lecture" as const, mode: "onsite" as const, meeting_url: null, ...row })),
      ),
    () => server.from("enrollments").insert({ student_id: ids.enrolled, class_id: ids.classA }),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

describe("reading", () => {
  it("shows session details and meeting links only to people in the class and admins", async () => {
    const read = (user: TestUser) => user.client.from("class_sessions").select("meeting_url").eq("id", ids.next);
    for (const user of [enrolled, teacher, admin]) {
      expect(must(await read(user))).toEqual([{ meeting_url: "https://meet.example.com/secret" }]);
    }
    for (const user of [outsider, colleague]) expect(must(await read(user))).toEqual([]);
  });

  it("shows a student's record only to them, their advisor, and admins", async () => {
    const read = (user: TestUser) => user.client.from("students").select("nim").eq("id", ids.enrolled);
    for (const user of [enrolled, teacher, admin]) expect(must(await read(user))).toHaveLength(1);
    for (const user of [outsider, colleague]) expect(must(await read(user))).toEqual([]);
  });

  it("gives classmates names and study programs without NIM, and the lecturer all three", async () => {
    const read = (user: TestUser) => user.client.rpc("class_people", { p_class_id: ids.classA });
    expect(must(await read(enrolled))).toEqual([
      { student_id: ids.enrolled, full_name: "Test student", nim: null, program: name("Prodi") },
    ]);
    expect(must(await read(teacher))[0]?.nim).toBe(`${tag}1`);
    expect(must(await read(admin))[0]?.nim).toBe(`${tag}1`);
    expect((await read(outsider)).error?.message).toBe("not_allowed");
    expect((await read(colleague)).error?.message).toBe("not_allowed");
  });

  it("shows lecturers' names to everyone, but not their email", async () => {
    const directory = await outsider.client.from("lecturer_directory").select("*").eq("id", ids.teacher);
    expect(must(directory)).toEqual([{ id: ids.teacher, faculty_id: ids.faculty, full_name: "Test lecturer" }]);
    expect(must(await outsider.client.from("profiles").select("email").eq("id", teacher.profileId!))).toEqual([]);
  });
});

describe("managing the structure", () => {
  it("is refused for students and lecturers", async () => {
    for (const user of [enrolled, teacher]) {
      const added = await user.client.from("faculties").insert({ code: `${TEST_CODE}X${tag}`, name: name("X") });
      expect(added.error?.code).toBe(DENIED);
      const changed = await user.client.from("classes").update({ capacity: 99 }).eq("id", ids.classA).select("id");
      expect(changed.data ?? []).toEqual([]);
      const removed = await user.client.from("enrollments").delete().eq("class_id", ids.classA).select("id");
      expect(removed.data ?? []).toEqual([]);
    }
    expect(must(await server.from("classes").select("capacity").eq("id", ids.classA).single()).capacity).toBe(5);
    expect(must(await server.from("enrollments").select("id").eq("class_id", ids.classA))).toHaveLength(1);
  });

  it("is allowed for admins, except for the protected columns", async () => {
    const changed = await admin.client.from("classes").update({ capacity: 6 }).eq("id", ids.classA).select("capacity");
    expect(must(changed)).toEqual([{ capacity: 6 }]);

    const demo = await admin.client.from("faculties").update({ is_demo: true }).eq("id", ids.faculty);
    const active = await admin.client.from("semesters").update({ is_active: true }).eq("id", ids.semester);
    const published = await admin.client
      .from("classes")
      .update({ grades_published_at: at(0) })
      .eq("id", ids.classA);
    const moved = await admin.client
      .from("class_sessions")
      .update({ starts_at: at(DAY) })
      .eq("id", ids.next);
    for (const { error } of [demo, active, published, moved]) expect(error?.code).toBe(DENIED);
  });

  it("marks what a shared demo account adds, and protects real rows from it", async () => {
    const added = await visitorAdmin.client
      .from("faculties")
      .insert({ code: `${TEST_CODE}V${tag}`, name: name("Pengunjung") })
      .select("is_demo");
    expect(must(added)).toEqual([{ is_demo: true }]);

    const changed = await visitorAdmin.client
      .from("faculties")
      .update({ code: `${TEST_CODE}Z${tag}` })
      .eq("id", ids.faculty);
    expect(changed.error?.message).toBe("demo_row_protected");
    const removed = await visitorAdmin.client.from("class_sessions").delete().eq("id", ids.past);
    expect(removed.error?.message).toBe("demo_row_protected");
  });
});

describe("moving and cancelling a session", () => {
  const move = (user: TestUser, change: Record<string, unknown> = {}) =>
    user.client.rpc("reschedule_session", {
      p_session_id: ids.next,
      p_starts_at: at(4 * DAY),
      p_ends_at: at(4 * DAY + 2 * HOUR),
      p_mode: "onsite",
      p_room: `R3 ${tag}`,
      p_meeting_url: "",
      p_reason: "Dosen rapat",
      ...change,
    });

  it("is refused for students and other lecturers", async () => {
    for (const user of [enrolled, outsider, colleague]) {
      expect((await move(user)).error?.message).toBe("not_allowed");
      const cancelled = await user.client.rpc("cancel_session", { p_session_id: ids.next, p_reason: "x" });
      expect(cancelled.error?.message).toBe("not_allowed");
    }
  });

  it("explains exactly what is wrong", async () => {
    const wrong: [string, Record<string, unknown>][] = [
      ["session_over", { p_session_id: ids.past }],
      ["invalid_time", { p_starts_at: at(-HOUR), p_ends_at: at(HOUR) }],
      ["invalid_time", { p_ends_at: at(4 * DAY - HOUR) }],
      ["reason_required", { p_reason: "  " }],
      ["room_required", { p_room: "" }],
      ["meeting_url_required", { p_mode: "online", p_meeting_url: "http://insecure.example.com" }],
      ["lecturer_busy", { p_starts_at: at(9 * DAY + HOUR), p_ends_at: at(9 * DAY + 3 * HOUR) }],
      ["room_busy", { p_starts_at: at(3 * DAY + HOUR), p_ends_at: at(3 * DAY + 3 * HOUR), p_room: `r2 ${tag} ` }],
    ];
    for (const [message, change] of wrong) expect((await move(teacher, change)).error?.message, message).toBe(message);
  });

  it("keeps the original time and tells only enrolled students", async () => {
    const before = must(await server.from("class_sessions").select("starts_at").eq("id", ids.next).single());
    expect((await move(teacher)).error).toBeNull();
    expect((await move(teacher, { p_starts_at: at(5 * DAY), p_ends_at: at(5 * DAY + HOUR) })).error).toBeNull();

    const after = must(await enrolled.client.from("class_sessions").select("*").eq("id", ids.next).single());
    expect(after).toMatchObject({
      original_starts_at: before.starts_at,
      mode: "onsite",
      meeting_url: null,
      room: `R3 ${tag}`,
    });

    const messages = must(await enrolled.client.from("notifications").select("*"));
    expect(messages.map((row) => row.message_key)).toEqual(["session_rescheduled", "session_rescheduled"]);
    expect(messages[0]!.params).toMatchObject({
      number: 2,
      section: "A",
      reason: "Dosen rapat",
      course: name("Mata Kuliah"),
    });
    expect(must(await outsider.client.from("notifications").select("id"))).toEqual([]);
  });

  it("cancels once, and a cancelled session can be scheduled again", async () => {
    const cancel = () => teacher.client.rpc("cancel_session", { p_session_id: ids.next, p_reason: "Sakit" });
    expect((await cancel()).error).toBeNull();
    expect((await cancel()).error).toBeNull();
    const messages = must(
      await enrolled.client.from("notifications").select("id").eq("message_key", "session_cancelled"),
    );
    expect(messages).toHaveLength(1);

    expect((await move(teacher)).error).toBeNull();
    const again = must(await server.from("class_sessions").select("status").eq("id", ids.next).single());
    expect(again.status).toBe("scheduled");
  });

  it("lets people only mark their own notifications as read", async () => {
    const [message] = must(await enrolled.client.from("notifications").select("id").limit(1));
    const read = await enrolled.client
      .from("notifications")
      .update({ read_at: at(0) })
      .eq("id", message!.id)
      .select("id");
    expect(must(read)).toHaveLength(1);
    const edited = await enrolled.client.from("notifications").update({ message_key: "x" }).eq("id", message!.id);
    expect(edited.error?.code).toBe(DENIED);
    const others = await outsider.client
      .from("notifications")
      .update({ read_at: at(0) })
      .eq("id", message!.id)
      .select("id");
    expect(must(others)).toEqual([]);
  });
});
