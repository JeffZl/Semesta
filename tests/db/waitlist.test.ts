import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60_000;
const start = Date.now();
const at = (offset: number) => new Date(start + offset).toISOString();
const tag = randomUUID().slice(0, 8);

const NAMES = ["holder", "one", "two", "three", "advisor", "stranger", "parent", "admin"] as const;
const ROLES = ["student", "student", "student", "student", "lecturer", "lecturer", "parent", "admin"] as const;
type Name = (typeof NAMES)[number];
type Student = "holder" | "one" | "two" | "three";
const STUDENTS = ["holder", "one", "two", "three"] as const;
let users: Record<Name, TestUser>;
const call = (name: Name) => users[name].client;

/** `full` and `full2` have one seat each. `clash` is at the same time as `full`. */
const COURSES = {
  full: { weekday: 1, capacity: 1, sks: 3 },
  full2: { weekday: 2, capacity: 1, sks: 3 },
  clash: { weekday: 1, capacity: 30, sks: 3 },
  free: { weekday: 3, capacity: 30, sks: 3 },
  large1: { weekday: 4, capacity: 30, sks: 6 },
  large2: { weekday: 5, capacity: 30, sks: 6 },
  large3: { weekday: 6, capacity: 30, sks: 6 },
  locked: { weekday: 7, capacity: 1, sks: 3 },
} as const;
type Key = keyof typeof COURSES;
const keys = Object.keys(COURSES) as Key[];
const fresh = () => Object.fromEntries(keys.map((key) => [key, randomUUID()])) as Record<Key, string>;
const course = fresh();
const klass = fresh();
const student = Object.fromEntries(STUDENTS.map((name) => [name, randomUUID()])) as Record<Student, string>;
const id = { faculty: randomUUID(), program: randomUUID(), semester: randomUUID(), advisor: randomUUID() };
let activeBefore: string | undefined;

const codeOf = async (result: PromiseLike<{ error: { message: string } | null }>) =>
  (await result).error?.message ?? null;

beforeAll(async () => {
  const made = await Promise.all(ROLES.map((role) => createTestUser(role)));
  users = Object.fromEntries(NAMES.map((name, index) => [name, made[index]!])) as typeof users;
  activeBefore = must(await server.from("semesters").select("id").eq("is_active", true))[0]?.id;
  if (activeBefore) await server.from("semesters").update({ is_active: false }).eq("id", activeBefore);

  const code = `${TEST_CODE}W${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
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
        starts_on: "2100-07-05",
        ends_on: "2100-11-01",
        krs_opens_at: at(-HOUR),
        krs_closes_at: at(HOUR),
        is_active: true,
      }),
    () =>
      server.from("courses").insert(
        keys.map((key) => ({
          id: course[key],
          study_program_id: id.program,
          code: `${code}-${key}`,
          name: { id: key },
          sks: COURSES[key].sks,
          recommended_semester: 1,
        })),
      ),
    () => server.from("course_prerequisites").insert({ course_id: course.locked, required_course_id: course.free }),
    () =>
      server
        .from("lecturers")
        .insert({ id: id.advisor, profile_id: users.advisor.profileId!, nidn: `W${tag}`, faculty_id: id.faculty }),
    () =>
      server.from("students").insert(
        STUDENTS.map((name, index) => ({
          id: student[name],
          profile_id: users[name].profileId!,
          nim: `W${tag}${index}`,
          study_program_id: id.program,
          advisor_id: id.advisor,
          entry_year: 2100,
        })),
      ),
    () =>
      server
        .from("parent_links")
        .insert({ parent_profile_id: users.parent.profileId!, student_id: student.one, relationship: "mother" }),
    () =>
      server.from("classes").insert(
        keys.map((key) => ({
          id: klass[key],
          course_id: course[key],
          semester_id: id.semester,
          lecturer_id: id.advisor,
          section: "A",
          capacity: COURSES[key].capacity,
        })),
      ),
    () =>
      server.from("class_meetings").insert(
        keys.map((key) => ({
          class_id: klass[key],
          weekday: COURSES[key].weekday,
          start_time: "08:00",
          end_time: "10:00",
          room: "R",
        })),
      ),
    () =>
      server.from("bills").insert(
        STUDENTS.map((name) => ({
          student_id: student[name],
          semester_id: id.semester,
          kind: "registration" as const,
          due_at: at(HOUR),
          paid_at: at(-HOUR),
        })),
      ),
  ];
  for (const step of steps) must({ ...(await step()), data: true });
});

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).eq("id", id.semester);
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
});

beforeEach(async () => {
  const all = Object.values(student);
  const profiles = [...STUDENTS, "advisor" as const].map((name) => users[name].profileId!);
  await server.from("class_waitlist").delete().in("student_id", all);
  const krs = must(await server.from("krs").select("id").in("student_id", all)).map((row) => row.id);
  await server.from("krs_items").delete().in("krs_id", krs);
  await server.from("krs").delete().in("id", krs);
  await server.from("enrollments").delete().in("class_id", Object.values(klass));
  await Promise.all([
    server.from("bills").delete().in("student_id", all).eq("kind", "sks"),
    server.from("course_plans").delete().in("student_id", all),
    server.from("notifications").delete().in("profile_id", profiles),
    server.from("classes").update({ capacity: 1 }).in("id", [klass.full, klass.full2, klass.locked]),
    server
      .from("semesters")
      .update({ krs_closes_at: at(HOUR) })
      .eq("id", id.semester),
  ]);
});

const draft = async (name: Student, ...chosen: Key[]) =>
  must(await call(name).rpc("save_krs_draft", { p_class_ids: chosen.map((key) => klass[key]) }));
const submit = async (name: Student, ...chosen: Key[]) => {
  const krsId = await draft(name, ...chosen);
  must({ ...(await call(name).rpc("submit_krs", { p_krs_id: krsId })), data: true });
  return krsId;
};
const join = (name: Student, key: Key) => codeOf(call(name).rpc("join_waitlist", { p_class_id: klass[key] }));
const review = (krsId: string, decision: "approved" | "rejected") =>
  call("advisor").rpc("review_krs", { p_krs_id: krsId, p_decision: decision, p_note: "Catatan" });
/** The classes in someone's KRS, by their short names. */
const krsOf = async (name: Student) => {
  const rows = must(
    await server.from("krs_items").select("class_id, krs!inner(student_id)").eq("krs.student_id", student[name]),
  );
  return keys.filter((key) => rows.some((row) => row.class_id === klass[key]));
};
const queueOf = async (key: Key) => {
  const rows = must(
    await server.from("class_waitlist").select("student_id").eq("class_id", klass[key]).order("joined_at"),
  );
  return rows.map((row) => STUDENTS.find((name) => student[name] === row.student_id));
};
const setCapacity = (capacity: number, key: Key = "full") =>
  codeOf(
    call("admin").rpc("update_class", {
      p_class_id: klass[key],
      p_lecturer_id: id.advisor,
      p_section: "A",
      p_capacity: capacity,
    }),
  );

describe("join_waitlist", () => {
  it("is only for a full class that the student could take", async () => {
    expect(await join("one", "full")).toBe("class_has_seats");
    await submit("holder", "full");
    await draft("one", "clash");
    expect(await join("one", "full")).toBe("clash");
    await draft("one", "large1", "large2", "large3");
    expect(await join("one", "full")).toBe("over_limit");
    await draft("one", "full");
    expect(await join("one", "full")).toBe("same_course");
    must({
      ...(await server.from("enrollments").insert({ student_id: student.holder, class_id: klass.locked })),
      data: true,
    });
    expect(await join("one", "locked")).toBe("prerequisite_missing");

    await draft("one", "free");
    expect(await join("one", "full")).toBeNull();
    // Again changes nothing.
    expect(await join("one", "full")).toBeNull();
    expect(await queueOf("full")).toEqual(["one"]);
  });

  it("is closed outside the KRS period, after an approval, and for everyone who is not a student", async () => {
    await submit("holder", "full");
    for (const name of ["advisor", "admin", "parent"] as const) {
      expect(await codeOf(call(name).rpc("join_waitlist", { p_class_id: klass.full }))).toBe("not_allowed");
    }
    must({ ...(await review(await submit("one", "free"), "approved")), data: true });
    expect(await join("one", "full")).toBe("queue_over");
    await server
      .from("semesters")
      .update({ krs_closes_at: at(-1000) })
      .eq("id", id.semester);
    expect(await join("two", "full")).toBe("krs_closed");
  });
});

describe("a free seat", () => {
  it("goes to the first in the queue, into a KRS that is submitted", async () => {
    const taken = await submit("holder", "full");
    const names = ["one", "two", "three"] as const;
    for (const name of names) await submit(name, "free");
    for (const name of names) expect(await join(name, "full")).toBeNull();

    must({ ...(await review(taken, "rejected")), data: true });
    expect(await krsOf("one")).toEqual(["full", "free"]);
    expect(await krsOf("two")).toEqual(["free"]);
    expect(await queueOf("full")).toEqual(["two", "three"]);
    const told = must(
      await server.from("notifications").select("message_key").eq("profile_id", users.one.profileId!),
    ).map((row) => row.message_key);
    expect(told).toContain("waitlist_seat");
    // The one who lost the seat finds the class full.
    const again = await call("holder").rpc("submit_krs", { p_krs_id: taken });
    expect(again.error?.message).toBe("class_full");
  });

  it("skips a draft and whoever no longer meets the rules, and they keep their place", async () => {
    const taken = await submit("holder", "full");
    await draft("one", "free");
    await draft("two", "free");
    await submit("three", "free");
    for (const name of ["one", "two", "three"] as const) expect(await join(name, "full")).toBeNull();
    // Now something else is at that time.
    await submit("two", "clash");

    must({ ...(await review(taken, "rejected")), data: true });
    expect(await krsOf("one")).toEqual(["free"]);
    expect(await krsOf("two")).toEqual(["clash"]);
    expect(await krsOf("three")).toEqual(["full", "free"]);
    expect(await queueOf("full")).toEqual(["one", "two"]);
  });

  it("respects the SKS limit", async () => {
    const taken = await submit("holder", "full");
    await draft("one", "free");
    expect(await join("one", "full")).toBeNull();
    // 18 SKS and 3 more is over the 20 of a first semester.
    await submit("one", "large1", "large2", "large3");
    must({ ...(await review(taken, "rejected")), data: true });
    expect(await krsOf("one")).not.toContain("full");
    expect(await queueOf("full")).toEqual(["one"]);
  });

  it("is given at once when a student in the queue submits and the seat is still free", async () => {
    const taken = await submit("holder", "full");
    await draft("one", "free");
    expect(await join("one", "full")).toBeNull();
    must({ ...(await review(taken, "rejected")), data: true });
    expect(await krsOf("one")).toEqual(["free"]);
    await submit("one", "free");
    expect(await krsOf("one")).toEqual(["full", "free"]);
    expect(await queueOf("full")).toEqual([]);
  });

  it("goes to exactly one student when seats come free at the same moment", async () => {
    const full = await submit("holder", "full");
    const full2 = await submit("three", "full2");
    for (const name of ["one", "two"] as const) await submit(name, "free");
    for (const name of ["one", "two"] as const) {
      expect(await join(name, "full")).toBeNull();
      expect(await join(name, "full2")).toBeNull();
    }
    const results = await Promise.all([review(full, "rejected"), review(full2, "rejected")]);
    expect(results.map(({ error }) => error)).toEqual([null, null]);
    // First in both queues, so both seats are theirs.
    expect(await krsOf("one")).toEqual(["full", "full2", "free"]);
    expect(await krsOf("two")).toEqual(["free"]);
  });

  it("is never taken twice while others submit", async () => {
    const taken = await submit("holder", "full");
    await submit("one", "free");
    expect(await join("one", "full")).toBeNull();
    const two = await draft("two", "full");
    const [, late] = await Promise.all([review(taken, "rejected"), call("two").rpc("submit_krs", { p_krs_id: two })]);
    expect(late.error?.message).toBe("class_full");
    expect(await krsOf("one")).toContain("full");
  });

  it("also comes from more seats, one for each person", async () => {
    await submit("holder", "full");
    for (const name of ["one", "two", "three"] as const) await submit(name, "free");
    for (const name of ["one", "two", "three"] as const) expect(await join(name, "full")).toBeNull();
    expect(await setCapacity(3)).toBeNull();
    expect(await queueOf("full")).toEqual(["three"]);
    expect(await krsOf("two")).toContain("full");
    expect(await krsOf("three")).not.toContain("full");
  });

  it("is not given after the KRS period", async () => {
    await submit("holder", "full");
    await submit("one", "free");
    expect(await join("one", "full")).toBeNull();
    await server
      .from("semesters")
      .update({ krs_closes_at: at(-1000) })
      .eq("id", id.semester);
    expect(await setCapacity(5)).toBeNull();
    expect(await krsOf("one")).toEqual(["free"]);
    expect(must(await call("one").rpc("student_waitlist", { p_student_id: student.one }))).toEqual([]);
  });
});

describe("the end of a queue", () => {
  it("comes with leaving, choosing the class, or an approval", async () => {
    const taken = await submit("holder", "full");
    for (const name of ["one", "two"] as const) {
      await draft(name, "free");
      expect(await join(name, "full")).toBeNull();
    }
    must({ ...(await call("one").rpc("leave_waitlist", { p_class_id: klass.full })), data: true });
    expect(await queueOf("full")).toEqual(["two"]);
    must({ ...(await review(taken, "rejected")), data: true });
    // Nobody in the queue has submitted, so the seat is open to everyone.
    await submit("two", "full");
    expect(await queueOf("full")).toEqual([]);

    const approved = await submit("three", "free");
    expect(await join("three", "full")).toBeNull();
    must({ ...(await review(approved, "approved")), data: true });
    expect(await queueOf("full")).toEqual([]);
  });
});

describe("who may see a queue", () => {
  it("shows the own place, and to others only how many are waiting", async () => {
    await submit("holder", "full");
    for (const name of ["one", "two"] as const) {
      await draft(name, "free");
      expect(await join(name, "full")).toBeNull();
    }
    const places = async (name: Name, whose: Student) =>
      must(await call(name).rpc("student_waitlist", { p_student_id: student[whose] })).map(({ place }) => place);
    expect(await places("two", "two")).toEqual([2]);
    expect(await places("advisor", "two")).toEqual([2]);
    expect(await places("admin", "two")).toEqual([2]);
    for (const name of ["one", "stranger", "parent"] as const) expect(await places(name, "two")).toEqual([]);
    expect(await places("parent", "one")).toEqual([]);

    const totals = async (name: Name) =>
      must(await call(name).rpc("waitlist_totals", { p_semester_id: id.semester })).map(({ waiting }) => waiting);
    expect(await totals("three")).toEqual([2]);
    expect(await totals("parent")).toEqual([]);
  });

  it("keeps the table and the internal functions closed", async () => {
    for (const name of ["one", "advisor", "admin"] as const) {
      expect((await call(name).from("class_waitlist").select("id")).error?.code).toBe(DENIED);
      expect((await call(name).rpc("fill_seats", { p_class_id: klass.full })).error?.code).toBe(DENIED);
      expect((await call(name).rpc("lock_seats", { p_semester_id: id.semester })).error?.code).toBe(DENIED);
    }
    expect((await visitor().rpc("join_waitlist", { p_class_id: klass.full })).error?.code).toBe(DENIED);
  });
});

describe("the plan until graduation", () => {
  type Item = { course_id: string; semester: number; expected: string | null };
  const save = (name: Name, items: Item[]) => codeOf(call(name).rpc("save_course_plan", { p_items: items }));
  const item = (key: Key, semester: number, expected: string | null = null): Item => ({
    course_id: course[key],
    semester,
    expected,
  });

  it("is replaced as a whole and never touches a KRS or a grade", async () => {
    await draft("one", "free");
    const before = [await krsOf("one"), await gradesOf("one")];
    expect(await save("one", [item("full", 2, "A"), item("clash", 3)])).toBeNull();
    expect(await save("one", [item("full", 4, "E")])).toBeNull();
    const rows = must(await call("one").from("course_plans").select("course_id, semester, expected_letter"));
    expect(rows).toEqual([{ course_id: course.full, semester: 4, expected_letter: "E" }]);
    expect([await krsOf("one"), await gradesOf("one")]).toEqual(before);
    expect(must(await server.rpc("seats_taken", { p_class_id: klass.full }))).toBe(0);
  });
  const gradesOf = async (name: Student) =>
    must(
      await server
        .from("grades")
        .select("id, enrollments!inner(student_id)")
        .eq("enrollments.student_id", student[name]),
    );

  it("refuses what cannot be a plan", async () => {
    expect(await save("one", [item("full", 0)])).toBe("plan_invalid");
    expect(await save("one", [item("full", 15)])).toBe("plan_invalid");
    expect(await save("one", [item("full", 2, "Z")])).toBe("plan_invalid");
    expect(await save("one", [item("full", 2), item("full", 4)])).toBe("plan_invalid");
    expect(await save("one", [{ course_id: randomUUID(), semester: 2, expected: null }])).toBe("plan_invalid");
    for (const name of ["advisor", "admin", "parent"] as const) expect(await save(name, [])).toBe("not_allowed");
  });

  it("can be read by the student and the dosen wali only, and written by nobody directly", async () => {
    expect(await save("one", [item("full", 2)])).toBeNull();
    const seen = async (name: Name) =>
      must(await call(name).from("course_plans").select("id").eq("student_id", student.one)).length;
    expect(await seen("one")).toBe(1);
    expect(await seen("advisor")).toBe(1);
    for (const name of ["two", "stranger", "parent", "admin"] as const) expect(await seen(name)).toBe(0);
    const row = { student_id: student.one, course_id: course.free, semester: 2 };
    expect((await call("one").from("course_plans").insert(row)).error?.code).toBe(DENIED);
  });
});
