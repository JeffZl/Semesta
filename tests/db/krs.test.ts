import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { gradeFor } from "@/lib/academic/grades";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60 * 1000;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();
const tag = randomUUID().slice(0, 8);

const id = {
  faculty: randomUUID(),
  program: randomUUID(),
  past: randomUUID(),
  now: randomUUID(),
  advisor: randomUUID(),
  other: randomUUID(),
  first: randomUUID(),
  second: randomUUID(),
};

/** Each course has one class now. Those with a past score were taken before by the first student. */
const COURSES = {
  base: { sks: 3, past: 72 },
  failed: { sks: 3, past: 45 },
  improve: { sks: 3, past: 61 },
  passed: { sks: 3, past: 90 },
  next: { sks: 3, needs: "base", weekday: 1 },
  blocked: { sks: 3, needs: "failed", weekday: 2 },
  clash: { sks: 3, weekday: 1 },
  last: { sks: 3, weekday: 3, capacity: 1 },
  large1: { sks: 6, weekday: 4 },
  large2: { sks: 6, weekday: 5 },
  large3: { sks: 6, weekday: 6 },
  thesis: { sks: 6 },
} as const satisfies Record<
  string,
  { sks: number; past?: number; needs?: string; weekday?: number; capacity?: number }
>;
type Key = keyof typeof COURSES;
type Course = { sks: number; past?: number; needs?: Key; weekday?: number; capacity?: number };
const all = Object.entries(COURSES) as [Key, Course][];
const mapIds = () => Object.fromEntries(all.map(([key]) => [key, randomUUID()])) as Record<Key, string>;
const course = mapIds();
const klass = mapIds();
const pastClass = mapIds();

let first: TestUser;
let second: TestUser;
let advisor: TestUser;
let stranger: TestUser;
let admin: TestUser;
let activeBefore: string | undefined;

async function insertAll(steps: (() => PromiseLike<{ error: { message: string } | null }>)[]) {
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
}

beforeAll(async () => {
  [first, second, advisor, stranger, admin] = (await Promise.all([
    createTestUser("student"),
    createTestUser("student"),
    createTestUser("lecturer"),
    createTestUser("lecturer"),
    createTestUser("admin"),
  ])) as [TestUser, TestUser, TestUser, TestUser, TestUser];

  activeBefore = must(await server.from("semesters").select("id").eq("is_active", true))[0]?.id;
  if (activeBefore) await server.from("semesters").update({ is_active: false }).eq("id", activeBefore);

  const year = 2100 + Math.floor(Math.random() * 7000);
  const code = `${TEST_CODE}K${tag}`;
  const semester = { academic_year: `${year}/${year + 1}`, krs_opens_at: at(-HOUR), krs_closes_at: at(HOUR) };
  const graded = all.filter(([, { past }]) => past !== undefined);
  const enrollment = mapIds();

  await insertAll([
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
      server.from("semesters").insert([
        { ...semester, id: id.past, term: "ganjil", starts_on: "2100-01-04", ends_on: "2100-05-01", is_active: false },
        { ...semester, id: id.now, term: "genap", starts_on: "2100-07-05", ends_on: "2100-11-01", is_active: true },
      ]),
    () =>
      server.from("courses").insert(
        all.map(([key, { sks }]) => ({
          id: course[key],
          study_program_id: id.program,
          code: `${code}-${key}`,
          name: { id: key },
          sks,
          recommended_semester: 1,
          kind: key === "thesis" ? ("thesis" as const) : ("regular" as const),
        })),
      ),
    () =>
      server
        .from("course_prerequisites")
        .insert(
          all.flatMap(([key, { needs }]) =>
            needs ? [{ course_id: course[key], required_course_id: course[needs] }] : [],
          ),
        ),
    () =>
      server.from("lecturers").insert([
        { id: id.advisor, profile_id: advisor.profileId!, nidn: `K${tag}1`, faculty_id: id.faculty },
        { id: id.other, profile_id: stranger.profileId!, nidn: `K${tag}2`, faculty_id: id.faculty },
      ]),
    () =>
      server.from("students").insert(
        [
          { id: id.first, profile_id: first.profileId!, nim: `K${tag}1` },
          { id: id.second, profile_id: second.profileId!, nim: `K${tag}2` },
        ].map((row) => ({ ...row, study_program_id: id.program, advisor_id: id.advisor, entry_year: 2099 })),
      ),
    () =>
      server.from("classes").insert([
        ...all.map(([key, { capacity }]) => ({
          id: klass[key],
          course_id: course[key],
          semester_id: id.now,
          lecturer_id: id.other,
          section: "A",
          capacity: capacity ?? 30,
          grades_published_at: null,
        })),
        ...graded.map(([key]) => ({
          id: pastClass[key],
          course_id: course[key],
          semester_id: id.past,
          lecturer_id: id.other,
          section: "A",
          capacity: 30,
          grades_published_at: at(-HOUR),
        })),
      ]),
    () =>
      server.from("class_meetings").insert(
        all
          .filter(([key]) => key !== "thesis")
          .map(([key, { weekday }], index) => ({
            class_id: klass[key],
            weekday: weekday ?? 7,
            // Only "next" and "clash" overlap. Classes without a day follow each other on Sunday.
            start_time: weekday ? "08:00" : `${String(8 + index * 2).padStart(2, "0")}:00`,
            end_time: weekday ? "10:00" : `${String(10 + index * 2).padStart(2, "0")}:00`,
            room: "R",
          })),
      ),
    () =>
      server
        .from("enrollments")
        .insert(graded.map(([key]) => ({ id: enrollment[key], student_id: id.first, class_id: pastClass[key] }))),
    () =>
      server.from("grades").insert(
        graded.map(([key, { past }]) => {
          const { letter, points } = gradeFor(past!);
          return { enrollment_id: enrollment[key], final_score: past!, letter, points };
        }),
      ),
    // Without the registration fee nobody can submit. tests/db/finance.test.ts covers that.
    () =>
      server.from("bills").insert(
        [id.first, id.second].map((student) => ({
          student_id: student,
          semester_id: id.now,
          kind: "registration" as const,
          due_at: at(HOUR),
          paid_at: at(-HOUR),
        })),
      ),
  ]);
});

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).eq("id", id.now);
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
});

beforeEach(async () => {
  const krs = must(await server.from("krs").select("id").in("student_id", [id.first, id.second])).map((row) => row.id);
  await server.from("krs_items").delete().in("krs_id", krs);
  await server.from("krs").delete().in("id", krs);
  await server.from("enrollments").delete().in("class_id", Object.values(klass));
  await server.from("bills").delete().in("student_id", [id.first, id.second]).eq("kind", "sks");
  await server
    .from("notifications")
    .delete()
    .in("profile_id", [first.profileId!, second.profileId!, advisor.profileId!]);
});

const draft = async (user: TestUser, ...keys: Key[]) =>
  must(await user.client.rpc("save_krs_draft", { p_class_ids: keys.map((key) => klass[key]) }));
const submit = (user: TestUser, krsId: string) => user.client.rpc("submit_krs", { p_krs_id: krsId });
const review = (user: TestUser, krsId: string, decision: "approved" | "rejected", note = "") =>
  user.client.rpc("review_krs", { p_krs_id: krsId, p_decision: decision, p_note: note });
const statusOf = async (krsId: string) =>
  must(await server.from("krs").select("status, note").eq("id", krsId).single());

describe("the last seat", () => {
  it("goes to only one of two students who submit at the same time", async () => {
    for (let round = 0; round < 3; round += 1) {
      const ids = [await draft(first, "last"), await draft(second, "last")] as const;
      const results = await Promise.all([submit(first, ids[0]), submit(second, ids[1])]);
      const messages = results.map(({ error }) => error?.message ?? "ok").sort();
      expect(messages).toEqual(["class_full", "ok"]);

      const statuses = await Promise.all(ids.map(statusOf));
      expect(statuses.filter(({ status }) => status === "submitted")).toHaveLength(1);
      const winner = ids[statuses.findIndex(({ status }) => status === "submitted")]!;
      expect((await review(advisor, winner, "rejected", "Ulangi")).error).toBeNull();
    }
  });

  it("is free again after a rejection, and stays taken after an approval", async () => {
    const [mine, theirs] = [await draft(first, "last"), await draft(second, "last")];
    expect((await submit(first, mine)).error).toBeNull();
    expect((await submit(second, theirs)).error?.message).toBe("class_full");
    expect((await review(advisor, mine, "rejected", "Ganti kelas")).error).toBeNull();
    expect((await submit(second, theirs)).error).toBeNull();
    expect((await review(advisor, theirs, "approved")).error).toBeNull();
    expect((await submit(first, mine)).error?.message).toBe("class_full");
  });
});

describe("submit_krs", () => {
  it.each<[string, Key[]]>([
    ["already_passed", ["passed"]],
    ["prerequisite_missing", ["blocked"]],
    ["clash", ["next", "clash"]],
    ["over_limit", ["next", "large1", "large2", "large3", "last"]],
    ["thesis_requirements", ["thesis"]],
    ["krs_empty", []],
  ])("refuses with %s", async (code, keys) => {
    const krsId = await draft(first, ...keys);
    const { error } = await submit(first, krsId);
    // 24 SKS would fit a limit of 24, but the first student's IPS of 2.50 allows 21.
    expect(error?.message).toBe(code);
    expect((await statusOf(krsId)).status).toBe("draft");
  });

  it("names the class that has the problem", async () => {
    const krsId = await draft(first, "next", "blocked");
    expect((await submit(first, krsId)).error?.details).toBe(klass.blocked);
  });

  it("allows a failed course, a C+, and a course whose prerequisite is passed", async () => {
    const krsId = await draft(first, "failed", "improve", "next");
    expect((await submit(first, krsId)).error).toBeNull();
    const told = must(await advisor.client.from("notifications").select("message_key, params, href"));
    expect(told).toEqual([
      {
        message_key: "krs_submitted",
        params: { student: "Test student", sks: 9 },
        href: `/lecturer/guidance/${id.first}`,
      },
    ]);
    expect((await submit(first, krsId)).error?.message).toBe("already_submitted");
    const change = await first.client.rpc("save_krs_draft", { p_class_ids: [] });
    expect(change.error?.message).toBe("already_submitted");
  });

  it("uses the previous IPS for the limit, and 20 without one", async () => {
    const limit = async (student: string) =>
      must(await server.rpc("sks_limit", { p_student_id: student, p_semester_id: id.now }));
    expect(await limit(id.first)).toBe(21);
    expect(await limit(id.second)).toBe(20);
  });

  it("works only while KRS is open", async () => {
    const krsId = await draft(first, "next");
    await server
      .from("semesters")
      .update({ krs_opens_at: at(-2 * HOUR), krs_closes_at: at(-HOUR) })
      .eq("id", id.now);
    try {
      expect((await submit(first, krsId)).error?.message).toBe("krs_closed");
      const change = await first.client.rpc("save_krs_draft", { p_class_ids: [klass.next] });
      expect(change.error?.message).toBe("krs_closed");
    } finally {
      await server
        .from("semesters")
        .update({ krs_opens_at: at(-HOUR), krs_closes_at: at(HOUR) })
        .eq("id", id.now);
    }
  });

  it("refuses classes that are not offered now, and someone else's KRS", async () => {
    const old = await first.client.rpc("save_krs_draft", { p_class_ids: [pastClass.base] });
    expect(old.error?.message).toBe("class_not_offered");
    const krsId = await draft(first, "next");
    expect((await submit(second, krsId)).error?.message).toBe("not_allowed");
    expect((await submit(advisor, krsId)).error?.message).toBe("not_allowed");
  });
});

describe("review_krs", () => {
  it("is for the advisor only", async () => {
    const krsId = await draft(first, "next");
    expect((await review(advisor, krsId, "approved")).error?.message).toBe("not_submitted");
    must(await submit(first, krsId).then(({ error }) => ({ data: true, error })));
    for (const user of [first, second, stranger, admin]) {
      expect((await review(user, krsId, "approved")).error?.message).toBe("not_allowed");
    }
    expect((await statusOf(krsId)).status).toBe("submitted");
  });

  it("enrolls the student on approval", async () => {
    const krsId = await draft(first, "next", "failed");
    await submit(first, krsId);
    expect((await review(advisor, krsId, "approved")).error).toBeNull();
    const enrolled = must(
      await server
        .from("enrollments")
        .select("class_id")
        .eq("student_id", id.first)
        .in("class_id", Object.values(klass)),
    );
    expect(enrolled.map((row) => row.class_id).sort()).toEqual([klass.next, klass.failed].sort());
    expect(must(await first.client.from("notifications").select("message_key").order("message_key"))).toEqual([
      { message_key: "bill_issued" },
      { message_key: "krs_approved" },
    ]);
    expect((await review(advisor, krsId, "rejected", "x")).error?.message).toBe("not_submitted");
  });

  it("needs a note to reject, and the student can then change it", async () => {
    const krsId = await draft(first, "next");
    await submit(first, krsId);
    expect((await review(advisor, krsId, "rejected", "  ")).error?.message).toBe("note_required");
    expect((await review(advisor, krsId, "rejected", "Ambil kelas lain")).error).toBeNull();
    expect(await statusOf(krsId)).toEqual({ status: "rejected", note: "Ambil kelas lain" });
    expect(await draft(first, "failed")).toBe(krsId);
    expect((await submit(first, krsId)).error).toBeNull();
  });
});

describe("who sees what", () => {
  it("shows a KRS to the student, the advisor, and admins only", async () => {
    const krsId = await draft(first, "next");
    const read = async (user: TestUser) => [
      must(await user.client.from("krs").select("id").eq("id", krsId)).length,
      must(await user.client.from("krs_items").select("id").eq("krs_id", krsId)).length,
    ];
    for (const user of [first, advisor, admin]) expect(await read(user)).toEqual([1, 1]);
    for (const user of [second, stranger]) expect(await read(user)).toEqual([0, 0]);
  });

  it("shows results to the student, the advisor, and admins only", async () => {
    const read = (user: TestUser) => user.client.rpc("student_record", { p_student_id: id.first });
    for (const user of [first, advisor, admin]) expect(must(await read(user))).toHaveLength(4);
    for (const user of [second, stranger]) expect((await read(user)).error?.message).toBe("not_allowed");
    expect(must(await stranger.client.rpc("my_advisees"))).toEqual([]);
    expect(
      must(await advisor.client.rpc("my_advisees"))
        .map((row) => row.student_id)
        .sort(),
    ).toEqual([id.first, id.second].sort());
  });

  it("hides grades until they are published", async () => {
    const count = async (user: TestUser) => must(await user.client.from("grades").select("id")).length;
    expect(await count(first)).toBe(4);
    expect(await count(second)).toBe(0);
    await server.from("classes").update({ grades_published_at: null }).eq("id", pastClass.base);
    try {
      expect(await count(first)).toBe(3);
      expect(await count(stranger)).toBe(4);
      expect(must(await first.client.rpc("student_record", { p_student_id: id.first }))).toHaveLength(3);
    } finally {
      await server
        .from("classes")
        .update({ grades_published_at: at(-HOUR) })
        .eq("id", pastClass.base);
    }
  });

  it("lets nobody write grades or KRS directly, or read the internal functions", async () => {
    const krsId = await draft(first, "next");
    for (const user of [first, advisor, admin]) {
      const attempts = await Promise.all([
        user.client.from("krs").update({ status: "approved" }).eq("id", krsId),
        user.client.from("krs_items").delete().eq("krs_id", krsId),
        user.client.from("grades").update({ points: 4, letter: "A" }).eq("letter", "E"),
        user.client.rpc("course_results", { p_student_id: id.first }),
        user.client.rpc("seats_taken", { p_class_id: klass.last }),
        user.client.rpc("sks_limit", { p_student_id: id.first, p_semester_id: id.now }),
      ]);
      expect(attempts.map(({ error }) => error?.code)).toEqual(attempts.map(() => DENIED));
    }
  });

  it("counts seats without a student's own", async () => {
    const krsId = await draft(first, "last");
    await submit(first, krsId);
    const seats = async (user: TestUser) =>
      must(await user.client.rpc("class_seats", { p_semester_id: id.now })).find((row) => row.class_id === klass.last)
        ?.taken;
    expect(await seats(first)).toBe(0);
    expect(await seats(second)).toBe(1);
  });
});
