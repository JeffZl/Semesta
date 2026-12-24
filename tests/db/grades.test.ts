import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { GRADE_SCALE, gradeFor } from "@/lib/academic/grades";
import type { Json } from "@/lib/supabase/database.types";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);
const NONE = null as unknown as string;

const ids = {
  faculty: randomUUID(),
  program: randomUUID(),
  semester: randomUUID(),
  course: randomUUID(),
  thesis: randomUUID(),
  mine: randomUUID(),
  second: randomUUID(),
  theirs: randomUUID(),
  thesisClass: randomUUID(),
  uts: randomUUID(),
  uas: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  /** Always there. */
  good: randomUUID(),
  /** Absent four times, so no UAS. */
  absent: randomUUID(),
  outsider: randomUUID(),
};

let good: TestUser;
let absent: TestUser;
let outsider: TestUser;
let teacher: TestUser;
let colleague: TestUser;
let parent: TestUser;
let admin: TestUser;

beforeAll(async () => {
  const roles = ["student", "student", "student", "lecturer", "lecturer", "parent", "admin"] as const;
  [good, absent, outsider, teacher, colleague, parent, admin] = (await Promise.all(
    roles.map((role) => createTestUser(role)),
  )) as [TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser];

  const code = `${TEST_CODE}G${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const lectures = Array.from({ length: 5 }, (_, index) => ({
    id: randomUUID(),
    class_id: ids.mine,
    number: index + 1,
    type: "lecture" as const,
    starts_at: at(-(20 - index) * DAY),
    ends_at: at(-(20 - index) * DAY + 100 * MINUTE),
    room: "Ruang Uji",
  }));
  const assignments = [1, 2, 3].map((number) => ({
    id: randomUUID(),
    class_id: ids.mine,
    title: `Tugas ${number}`,
    instructions: "Uji",
    due_at: at(-number * DAY),
    allow_late: false,
    scores_published_at: number === 3 ? null : at(-MINUTE),
  }));
  const submissions = assignments.map(({ id }) => ({
    id: randomUUID(),
    assignment_id: id,
    student_id: ids.good,
    file_path: "seed/tugas-contoh.pdf",
    submitted_at: at(-10 * DAY),
  }));
  const material = randomUUID();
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
        term: "ganjil",
        starts_on: "2100-01-04",
        ends_on: "2100-05-01",
        krs_opens_at: at(0),
        krs_closes_at: at(DAY),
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
          name: { id: "Uji" },
          sks: 3,
          recommended_semester: 1,
        })),
      ),
    () =>
      server.from("lecturers").insert([
        { id: ids.teacher, profile_id: teacher.profileId!, nidn: `G${tag}1`, faculty_id: ids.faculty },
        { id: ids.colleague, profile_id: colleague.profileId!, nidn: `G${tag}2`, faculty_id: ids.faculty },
      ]),
    () =>
      server.from("students").insert(
        [
          { id: ids.good, profile_id: good.profileId!, advisor_id: ids.teacher },
          { id: ids.absent, profile_id: absent.profileId!, advisor_id: ids.teacher },
          { id: ids.outsider, profile_id: outsider.profileId!, advisor_id: ids.colleague },
        ].map((row, index) => ({
          ...row,
          nim: `G${tag}${index}`,
          study_program_id: ids.program,
          entry_year: 2099,
        })),
      ),
    () =>
      server.from("classes").insert(
        [
          { id: ids.mine, course_id: ids.course, lecturer_id: ids.teacher, section: "A" },
          { id: ids.second, course_id: ids.course, lecturer_id: ids.teacher, section: "B" },
          { id: ids.theirs, course_id: ids.course, lecturer_id: ids.colleague, section: "C" },
          { id: ids.thesisClass, course_id: ids.thesis, lecturer_id: ids.teacher, section: "A" },
        ].map((row) => ({ ...row, semester_id: ids.semester, capacity: 30 })),
      ),
    () =>
      server.from("enrollments").insert([
        { student_id: ids.good, class_id: ids.mine },
        { student_id: ids.absent, class_id: ids.mine },
        { student_id: ids.outsider, class_id: ids.theirs },
        { student_id: ids.outsider, class_id: ids.thesisClass },
      ]),
    () =>
      server.from("class_sessions").insert([
        ...lectures,
        {
          id: ids.uts,
          class_id: ids.mine,
          number: 8,
          type: "uts",
          starts_at: at(DAY),
          ends_at: at(DAY + 100 * MINUTE),
          room: "Ruang Uji",
        },
        {
          id: ids.uas,
          class_id: ids.mine,
          number: 16,
          type: "uas",
          starts_at: at(-5 * MINUTE),
          ends_at: at(95 * MINUTE),
          room: "Ruang Uji",
        },
      ]),
    () =>
      server.from("attendance_windows").insert(
        lectures.map(({ id, starts_at, ends_at }) => ({
          session_id: id,
          opened_at: starts_at,
          late_after: ends_at,
          closed_at: ends_at,
        })),
      ),
    () =>
      server.from("attendance").insert(
        lectures.flatMap(({ id, starts_at }, index) => [
          {
            session_id: id,
            student_id: ids.good,
            status: (["present", "late", "excused", "present", "present"] as const)[index]!,
            checked_in_at: starts_at,
            method: "manual" as const,
          },
          {
            session_id: id,
            student_id: ids.absent,
            status: index < 4 ? ("absent" as const) : ("present" as const),
            checked_in_at: null,
            method: "manual" as const,
          },
        ]),
      ),
    () => server.from("assignments").insert(assignments),
    () => server.from("submissions").insert(submissions),
    () =>
      server.from("submission_reviews").insert(
        submissions.map(({ id }, index) => ({
          submission_id: id,
          score: [60, 40, 100][index]!,
          feedback: "Uji",
          reviewed_by: ids.teacher,
        })),
      ),
    () =>
      server.from("materials").insert([
        {
          id: material,
          session_id: lectures[0]!.id,
          title: "Slide",
          url: "https://example.com",
          file_path: null,
          is_published: true,
        },
      ]),
    () => server.from("material_views").insert({ material_id: material, student_id: ids.good }),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

afterAll(async () => {
  const people = [good, absent, outsider, teacher, colleague].map(({ profileId }) => profileId!);
  await server.from("notifications").delete().in("profile_id", people);
});

type Parts = { student_id: string; assignment: number | null; uts: number | null; uas: number | null };
const row = (student_id: string, assignment: number | null, uts: number | null, uas: number | null): Parts => ({
  student_id,
  assignment,
  uts,
  uas,
});
const save = (user: TestUser, scores: Parts[], classId = ids.mine) =>
  user.client.rpc("save_grades", { p_class_id: classId, p_scores: scores });
const weights = (user: TestUser, assignment: number, uts: number, uas: number, classId = ids.mine) =>
  user.client.rpc("set_class_weights", { p_class_id: classId, p_assignment: assignment, p_uts: uts, p_uas: uas });
const publish = (user: TestUser, classId = ids.mine) => user.client.rpc("publish_grades", { p_class_id: classId });
const reopen = (user: TestUser, reason: string) =>
  user.client.rpc("reopen_grades", { p_class_id: ids.mine, p_reason: reason });
const codeOf = async (answer: PromiseLike<{ error: { message: string } | null }>) =>
  (await answer).error?.message ?? null;
const notified = async (user: TestUser, key: string) =>
  must(
    await server.from("notifications").select("params, href").eq("profile_id", user.profileId!).eq("message_key", key),
  );

it("uses the same grade scale as the app", async () => {
  const scores = GRADE_SCALE.flatMap(({ from }) => (from === 0 ? [0] : [from, from - 0.01])).concat(100);
  for (const score of scores) {
    const [found] = must(await server.rpc("grade_for", { p_score: score }));
    const { letter, points } = gradeFor(score);
    expect({ letter: found!.letter, points: Number(found!.points) }, String(score)).toEqual({ letter, points });
  }
});

describe("exam seats", () => {
  const assign = (user: TestUser, type: "uts" | "uas" | "lecture") =>
    user.client.rpc("assign_exam_seats", { p_semester_id: ids.semester, p_type: type });

  it("are given out by admins only, once, and never twice the same", async () => {
    for (const user of [good, teacher, parent]) expect(await codeOf(assign(user, "uts"))).toBe("not_allowed");
    expect(await codeOf(assign(admin, "lecture"))).toBe("not_allowed");
    expect(must(await assign(admin, "uts"))).toBe(2);
    expect((await assign(admin, "uts")).data).toBe(0);
    const seats = must(await server.from("exam_seats").select("seat_number").eq("session_id", ids.uts));
    expect(seats.map(({ seat_number }) => seat_number).sort()).toEqual([1, 2]);
    expect(await notified(good, "exam_seats")).toEqual([{ params: { type: "uts" }, href: "/student/exams" }]);
  });

  it("are visible to the student, the lecturer, and admins", async () => {
    const seen = async (user: TestUser) =>
      must(await user.client.from("exam_seats").select("student_id").eq("session_id", ids.uts)).length;
    expect(await Promise.all([good, teacher, admin, outsider, colleague, parent].map(seen))).toEqual([
      1, 2, 2, 0, 0, 0,
    ]);
    const forged = await good.client
      .from("exam_seats")
      .insert({ session_id: ids.uas, student_id: ids.good, seat_number: 9 });
    expect(forged.error?.code).toBe(DENIED);
  });
});

it("refuses a check-in for the UAS after more than 3 absences", async () => {
  must(
    await server
      .from("attendance_windows")
      .insert({ session_id: ids.uas, opened_at: at(-MINUTE), late_after: at(10 * MINUTE) })
      .select("id")
      .single(),
  );
  const checkIn = (user: TestUser) =>
    server.rpc("record_check_in", { p_session_id: ids.uas, p_profile_id: user.profileId! });
  expect(await codeOf(checkIn(absent))).toBe("uas_blocked");
  expect((await checkIn(good)).data?.[0]).toMatchObject({ status: "present", is_new: true });
});

describe("class analytics", () => {
  const ask = (user: TestUser, classId = ids.mine) => user.client.rpc("class_analytics", { p_class_id: classId });

  it("are only for the lecturer of the class and admins", async () => {
    for (const user of [good, absent, outsider, colleague, parent]) {
      expect(await codeOf(ask(user))).toBe("not_allowed");
    }
    expect((await visitor().rpc("class_analytics", { p_class_id: ids.mine })).error?.code).toBe(DENIED);
    expect((await ask(admin)).error).toBeNull();
    expect((await good.client.rpc("class_totals", { p_class_id: ids.mine })).error?.code).toBe(DENIED);
  });

  it("count what happened in the class", async () => {
    const data = must(await ask(teacher)) as Record<string, Json>;
    // Without the leave, one student attended 4 of 4 lectures and the other 1 of 5.
    expect(data.totals).toEqual({
      students: 2,
      attended: 5,
      expected: 9,
      onTime: 3,
      toHandIn: 6,
      averageScore: 50,
      scoreCount: 2,
    });
    const byId = new Map((data.students as { id: string }[]).map((student) => [student.id, student]));
    expect(byId.get(ids.good)).toMatchObject({ absences: 0, missing: 0, averageScore: 50, scoreCount: 2 });
    expect(byId.get(ids.absent)).toMatchObject({ absences: 4, missing: 3, averageScore: null, scoreCount: 0 });
    expect(data.sessions).toHaveLength(5);
    expect((data.sessions as Json[])[0]).toEqual({
      number: 1,
      type: "lecture",
      present: 1,
      late: 0,
      excused: 0,
      absent: 1,
    });
    expect(data.assignments).toHaveLength(3);
    // Counts only, so nobody can see who did not open it.
    expect(data.materials).toEqual([{ title: "Slide", number: 1, opened: 1 }]);
    expect((data.sections as { section: string }[]).map(({ section }) => section)).toEqual(["B"]);
  });

  it("let the lecturer send one message a day to a student", async () => {
    const send = (user: TestUser, student: string, note = "Temui saya") =>
      user.client.rpc("remind_student", { p_class_id: ids.mine, p_student_id: student, p_note: note });
    for (const user of [good, colleague, admin]) expect(await codeOf(send(user, ids.absent))).toBe("not_allowed");
    expect(await codeOf(send(teacher, ids.outsider))).toBe("not_allowed");
    expect(await codeOf(send(teacher, ids.absent, " "))).toBe("note_required");
    expect(await codeOf(send(teacher, ids.absent))).toBeNull();
    expect(await codeOf(send(teacher, ids.absent))).toBe("already_sent");
    expect(await notified(absent, "lecturer_message")).toMatchObject([{ params: { note: "Temui saya" } }]);
  });
});

describe("final grades", () => {
  const own = async (user: TestUser) =>
    must(await user.client.from("grades").select("letter, enrollments!inner(class_id)")).length;

  it("have weights that total 100, set by the lecturer", async () => {
    for (const user of [good, colleague, admin]) expect(await codeOf(weights(user, 20, 30, 50))).toBe("not_allowed");
    for (const wrong of [
      [30, 30, 30],
      [-10, 50, 60],
      [100, 100, -100],
    ] as const) {
      expect(await codeOf(weights(teacher, wrong[0], wrong[1], wrong[2]))).toBe("weights_not_100");
    }
    expect(await codeOf(weights(teacher, NONE as unknown as number, 50, 50))).toBe("weights_not_100");
    expect(await codeOf(weights(teacher, 20, 30, 50, ids.thesisClass))).toBe("not_allowed");
    expect(await codeOf(weights(teacher, 20, 30, 50))).toBeNull();
  });

  it("are entered by the lecturer, only for their own students and from 0 to 100", async () => {
    for (const user of [good, colleague, admin, parent]) {
      expect(await codeOf(save(user, [row(ids.good, 80, 80, 80)]))).toBe("not_allowed");
    }
    expect(await codeOf(save(teacher, [row(ids.outsider, 80, 80, 80)]))).toBe("not_allowed");
    for (const score of [-1, 100.01]) {
      expect(await codeOf(save(teacher, [row(ids.good, 80, score, 80)]))).toBe("invalid_score");
    }
    // One wrong row saves nothing.
    expect(
      must(await server.from("grades").select("id, enrollments!inner(class_id)").eq("enrollments.class_id", ids.mine)),
    ).toEqual([]);
    const forged = await teacher.client.from("grades").update({ letter: "A", points: 4 }).neq("id", ids.mine);
    expect(forged.error?.code).toBe(DENIED);
    expect(await codeOf(save(teacher, [row(ids.good, 90, 80, null), row(ids.absent, 70, 60, 95)]))).toBeNull();
  });

  it("cannot be published while a score is missing, and stay hidden until then", async () => {
    expect(await codeOf(publish(colleague))).toBe("not_allowed");
    expect(await codeOf(publish(admin))).toBe("not_allowed");
    expect(await codeOf(publish(teacher))).toBe("grades_incomplete");
    expect(await codeOf(publish(teacher, ids.second))).toBe("nothing_to_publish");
    expect(await codeOf(save(teacher, [row(ids.good, 90, 80, 85)]))).toBeNull();
    expect(await own(good)).toBe(0);
    expect(must(await good.client.rpc("student_record", { p_student_id: ids.good }))).toEqual([]);
  });

  it("are calculated and locked on publishing, with a UAS of 0 after more than 3 absences", async () => {
    expect(await codeOf(publish(teacher))).toBeNull();
    const rows = must(
      await server
        .from("grades")
        .select("uas_score, final_score, letter, points, enrollments!inner(student_id, class_id)")
        .eq("enrollments.class_id", ids.mine),
    );
    const of = (student: string) => rows.find((found) => found.enrollments.student_id === student);
    // 90 x 20% + 80 x 30% + 85 x 50%
    expect(of(ids.good)).toMatchObject({ final_score: 84.5, letter: "A-", points: 3.7 });
    // 70 x 20% + 60 x 30%, although 95 was entered for the UAS.
    expect(of(ids.absent)).toMatchObject({ uas_score: 0, final_score: 32, letter: "E", points: 0 });

    expect(await codeOf(save(teacher, [row(ids.good, 100, 100, 100)]))).toBe("grades_published");
    expect(await codeOf(weights(teacher, 30, 30, 40))).toBe("grades_published");
    expect(
      await codeOf(admin.client.from("classes").update({ weight_uts: 40, weight_uas: 40 }).eq("id", ids.mine)),
    ).toBe("grades_published");
    expect(await notified(good, "grades_published")).toHaveLength(1);
  });

  it("are then visible to the student, their advisor, and admins", async () => {
    expect(await Promise.all([good, outsider, colleague, parent].map(own))).toEqual([1, 0, 0, 0]);
    const record = (user: TestUser) => user.client.rpc("student_record", { p_student_id: ids.good });
    const identity = (user: TestUser) => user.client.rpc("student_identity", { p_student_id: ids.good });
    for (const user of [good, teacher, admin]) {
      expect(must(await record(user))).toMatchObject([{ letter: "A-" }]);
      expect(must(await identity(user))).toMatchObject([{ nim: `G${tag}0`, entry_year: 2099 }]);
    }
    for (const user of [absent, outsider, colleague, parent]) {
      expect(await codeOf(record(user))).toBe("not_allowed");
      expect(await codeOf(identity(user))).toBe("not_allowed");
    }
    const advised = must(await teacher.client.rpc("advisee_results"));
    expect(advised.map(({ student_id }) => student_id).sort()).toEqual([ids.good, ids.absent].sort());
    expect(advised.find(({ student_id }) => student_id === ids.absent)!.results).toMatchObject([
      { courseId: ids.course, sks: 3, points: 0 },
    ]);
    expect(must(await good.client.rpc("advisee_results"))).toEqual([]);
  });

  it("are reopened only by an admin with a reason, and changes after that are logged", async () => {
    for (const user of [teacher, good]) expect(await codeOf(reopen(user, "Salah hitung"))).toBe("not_allowed");
    expect(await codeOf(reopen(admin, "  "))).toBe("reason_required");
    expect(await codeOf(reopen(admin, "Salah hitung"))).toBeNull();
    expect(await own(good)).toBe(0);
    expect(await notified(teacher, "grades_reopened")).toMatchObject([{ params: { reason: "Salah hitung" } }]);

    expect(await codeOf(save(teacher, [row(ids.good, 90, 80, 90), row(ids.absent, 70, 60, 0)]))).toBeNull();
    expect(await codeOf(publish(teacher))).toBeNull();
    const seen = must(await good.client.from("grades").select("letter, final_score"));
    expect(seen).toEqual([{ letter: "A", final_score: 87 }]);

    const logs = must(
      await server
        .from("audit_logs")
        .select("action, reason, before, after")
        .in("actor_id", [teacher.profileId!, admin.profileId!])
        .order("created_at"),
    );
    expect(logs.map(({ action }) => action)).toEqual([
      "grades_published",
      "grades_reopened",
      "grade_changed",
      "grades_published",
    ]);
    expect(logs[1]!.reason).toBe("Salah hitung");
    expect(logs[2]).toMatchObject({ before: { uas: 85 }, after: { uas: 90 } });
  });
});
