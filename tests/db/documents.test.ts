import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { TEST_CODE } from "./cleanup";
import { createTestUser, must, server, visitor, type TestUser } from "./helpers";

const DENIED = "42501";
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const start = Date.now();
const at = (offset: number) => new Date(start + offset).toISOString();
const tag = randomUUID().slice(0, 8);

const id = {
  faculty: randomUUID(),
  program: randomUUID(),
  semester: randomUUID(),
  open: randomUUID(),
  final: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  child: randomUUID(),
  mate: randomUUID(),
};
/** Sessions of the open class, and one of a class whose grades are published. */
const session = {
  past: randomUUID(),
  running: randomUUID(),
  future: randomUUID(),
  cancelled: randomUUID(),
  exam: randomUUID(),
  final: randomUUID(),
};
const NAMES = ["child", "mate", "teacher", "colleague", "parent", "admin"] as const;
const ROLES = ["student", "student", "lecturer", "lecturer", "parent", "admin"] as const;
type Name = (typeof NAMES)[number];
let users: Record<Name, TestUser>;
const call = (name: Name) => users[name].client;
const codeOf = async (result: PromiseLike<{ error: { message: string } | null }>) =>
  (await result).error?.message ?? null;
let activeBefore: string | undefined;

beforeAll(async () => {
  const made = await Promise.all(ROLES.map((role) => createTestUser(role)));
  users = Object.fromEntries(NAMES.map((name, index) => [name, made[index]!])) as typeof users;
  activeBefore = must(await server.from("semesters").select("id").eq("is_active", true))[0]?.id;
  if (activeBefore) await server.from("semesters").update({ is_active: false }).eq("id", activeBefore);

  const code = `${TEST_CODE}J${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
  const courses = [randomUUID(), randomUUID()];
  const lecture = {
    class_id: id.open,
    type: "lecture" as const,
    room: "R",
    topic: "Topik RPS",
    status: "scheduled" as "scheduled" | "cancelled",
  };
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
        krs_opens_at: at(-HOUR),
        krs_closes_at: at(HOUR),
        is_active: true,
      }),
    () =>
      server.from("courses").insert(
        courses.map((course, index) => ({
          id: course,
          study_program_id: id.program,
          code: `${code}-${index}`,
          name: { id: "Uji" },
          sks: 3,
          recommended_semester: 1,
        })),
      ),
    () =>
      server.from("lecturers").insert([
        { id: id.teacher, profile_id: users.teacher.profileId!, nidn: `J${tag}1`, faculty_id: id.faculty },
        { id: id.colleague, profile_id: users.colleague.profileId!, nidn: `J${tag}2`, faculty_id: id.faculty },
      ]),
    () =>
      server.from("students").insert(
        (["child", "mate"] as const).map((name, index) => ({
          id: id[name],
          profile_id: users[name].profileId!,
          nim: `J${tag}${index}`,
          study_program_id: id.program,
          advisor_id: id.teacher,
          entry_year: 2099,
        })),
      ),
    () =>
      server
        .from("parent_links")
        .insert({ parent_profile_id: users.parent.profileId!, student_id: id.child, relationship: "mother" }),
    () =>
      server.from("classes").insert(
        [
          { id: id.open, course_id: courses[0]!, grades_published_at: null },
          { id: id.final, course_id: courses[1]!, grades_published_at: at(-DAY) },
        ].map((row) => ({ ...row, semester_id: id.semester, lecturer_id: id.teacher, section: "A", capacity: 9 })),
      ),
    () =>
      server.from("class_sessions").insert([
        { ...lecture, id: session.past, number: 1, starts_at: at(-3 * DAY), ends_at: at(-3 * DAY + HOUR) },
        { ...lecture, id: session.running, number: 2, starts_at: at(-HOUR / 2), ends_at: at(HOUR) },
        { ...lecture, id: session.future, number: 3, starts_at: at(3 * DAY), ends_at: at(3 * DAY + HOUR) },
        {
          ...lecture,
          id: session.cancelled,
          number: 4,
          starts_at: at(-2 * DAY),
          ends_at: at(-2 * DAY + HOUR),
          status: "cancelled",
        },
        {
          ...lecture,
          id: session.exam,
          number: 8,
          type: "uts" as const,
          starts_at: at(-DAY),
          ends_at: at(-DAY + HOUR),
        },
        {
          ...lecture,
          id: session.final,
          class_id: id.final,
          number: 1,
          starts_at: at(-9 * DAY),
          ends_at: at(-9 * DAY + HOUR),
        },
      ]),
    () => server.from("enrollments").insert({ student_id: id.child, class_id: id.open }),
    () =>
      server
        .from("student_semesters")
        .insert({ student_id: id.child, semester_id: id.semester, status: "active" as const }),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
}, 60_000);

afterAll(async () => {
  await server.from("semesters").update({ is_active: false }).eq("id", id.semester);
  if (activeBefore) await server.from("semesters").update({ is_active: true }).eq("id", activeBefore);
});

describe("class journal", () => {
  const save = (name: Name, sessionId: string, taught = "Materi selesai", note = "") =>
    codeOf(call(name).rpc("save_journal", { p_session_id: sessionId, p_taught: taught, p_note: note }));

  it("is written only by the lecturer of the class", async () => {
    for (const name of ["colleague", "child", "mate", "parent", "admin"] as const) {
      expect(await save(name, session.past), name).toBe("not_allowed");
      const direct = await call(name).from("session_journals").insert({ session_id: session.past, taught: "Langsung" });
      expect(direct.error?.code, name).toBe(DENIED);
    }
    expect(
      (await visitor().rpc("save_journal", { p_session_id: session.past, p_taught: "x", p_note: "" })).error?.code,
    ).toBe(DENIED);
    expect(must(await server.from("session_journals").select("id").eq("session_id", session.past))).toEqual([]);

    expect(await save("teacher", session.past, "  Bab satu  ", "  ")).toBeNull();
    expect(await save("teacher", session.past, "Bab satu dan dua", "Proyektor mati")).toBeNull();
    expect(must(await server.from("session_journals").select("taught, note").eq("session_id", session.past))).toEqual([
      { taught: "Bab satu dan dua", note: "Proyektor mati" },
    ]);
    // The lecturer cannot go around the function either.
    const direct = await call("teacher")
      .from("session_journals")
      .update({ taught: "x" })
      .eq("session_id", session.past);
    expect(direct.error?.code).toBe(DENIED);
  });

  it("is for lectures that have started, until the final grades", async () => {
    expect(await save("teacher", session.running)).toBeNull();
    expect(await save("teacher", session.future)).toBe("journal_too_early");
    expect(await save("teacher", session.cancelled)).toBe("not_allowed");
    expect(await save("teacher", session.exam)).toBe("not_allowed");
    expect(await save("teacher", session.final)).toBe("journal_final");
    expect(await save("teacher", randomUUID())).toBe("not_allowed");
    expect(await save("teacher", session.past, " \n ")).toBe("body_required");
    expect(await save("teacher", session.past, "x".repeat(2001))).toBe("too_long");
    expect(await save("teacher", session.past, "x", "x".repeat(1001))).toBe("too_long");
  });

  it("is read only by that lecturer and admins", async () => {
    const read = async (name: Name) =>
      must(await call(name).from("session_journals").select("session_id").eq("session_id", session.past)).length;
    for (const name of ["child", "mate", "parent", "colleague"] as const) expect(await read(name), name).toBe(0);
    for (const name of ["teacher", "admin"] as const) expect(await read(name), name).toBe(1);
  });
});

describe("introduction letters", () => {
  const ask = (name: Name, kind: string, recipient?: string, city?: string) =>
    call(name).rpc("request_service", {
      p_kind: kind,
      p_reason: "Pengambilan data",
      p_recipient: recipient,
      p_recipient_city: city,
    });
  const review = (name: Name, request: string, isApproved = true) =>
    codeOf(call(name).rpc("review_request", { p_request_id: request, p_is_approved: isApproved, p_note: "" }));

  it("need an address, and an active student", async () => {
    for (const kind of ["internship_letter", "research_letter"]) {
      expect(await codeOf(ask("child", kind)), kind).toBe("recipient_required");
      expect(await codeOf(ask("child", kind, "PT Contoh", " ")), kind).toBe("recipient_required");
      expect(await codeOf(ask("child", kind, "x".repeat(201), "Bandung")), kind).toBe("too_long");
      expect(await codeOf(ask("mate", kind, "PT Contoh", "Bandung")), kind).toBe("not_active");
      expect(await codeOf(ask("teacher", kind, "PT Contoh", "Bandung")), kind).toBe("not_allowed");
    }
    expect(await codeOf(ask("child", "other_letter", "PT Contoh", "Bandung"))).toBe("not_allowed");
  });

  it("are decided by an admin, and can be checked with their code", async () => {
    const internship = must(await ask("child", "internship_letter", " PT Contoh ", "Bandung"));
    const research = must(await ask("child", "research_letter", "Klinik Contoh", "Bogor"));
    expect(await codeOf(ask("child", "research_letter", "Klinik Lain", "Bogor"))).toBe("already_waiting");
    for (const name of ["child", "mate", "teacher", "parent"] as const) {
      expect(await review(name, internship), name).toBe("not_allowed");
    }
    for (const name of ["mate", "teacher", "parent"] as const) {
      expect(must(await call(name).rpc("request_list")), name).toEqual([]);
    }
    expect(await review("admin", internship)).toBeNull();
    expect(await review("admin", research, false)).toBe("note_required");
    expect(await review("admin", research)).toBeNull();

    const letters = must(await call("child").rpc("request_list"));
    const issued = letters.find(({ kind }) => kind === "internship_letter")!;
    expect(issued).toMatchObject({
      status: "approved",
      recipient: "PT Contoh",
      recipient_city: "Bandung",
      code: expect.stringMatching(/^[2-9A-HJ-NP-Z]{12}$/),
    });
    expect(must(await server.rpc("verify_letter", { p_code: issued.code }))).toEqual([
      expect.objectContaining({ kind: "internship_letter", recipient: "PT Contoh" }),
    ]);
    expect((await call("child").rpc("verify_letter", { p_code: issued.code })).error?.code).toBe(DENIED);
    const told = must(
      await server
        .from("notifications")
        .select("message_key, params")
        .eq("profile_id", users.child.profileId!)
        .eq("message_key", "letter_ready"),
    );
    expect(told.map(({ params }) => (params as { kind: string }).kind).sort()).toEqual([
      "internship_letter",
      "research_letter",
    ]);
  });

  it("keep an address out of the other requests", async () => {
    const request = must(await ask("child", "active_letter", "PT Contoh", "Bandung"));
    const [row] = must(await server.from("service_requests").select("recipient, recipient_city").eq("id", request));
    expect(row).toEqual({ recipient: null, recipient_city: null });
  });
});
