import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
  mine: randomUUID(),
  theirs: randomUUID(),
  teacher: randomUUID(),
  colleague: randomUUID(),
  first: randomUUID(),
  second: randomUUID(),
  third: randomUUID(),
  outsider: randomUUID(),
};

let first: TestUser;
let second: TestUser;
let third: TestUser;
let outsider: TestUser;
let teacher: TestUser;
let colleague: TestUser;
let parent: TestUser;
let admin: TestUser;

beforeAll(async () => {
  const roles = ["student", "student", "student", "student", "lecturer", "lecturer", "parent", "admin"] as const;
  [first, second, third, outsider, teacher, colleague, parent, admin] = (await Promise.all(
    roles.map((role) => createTestUser(role)),
  )) as [TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser];

  const code = `${TEST_CODE}A${tag}`;
  const year = 2100 + Math.floor(Math.random() * 7000);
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
      server.from("courses").insert({
        id: ids.course,
        study_program_id: ids.program,
        code,
        name: { id: "Uji" },
        sks: 3,
        recommended_semester: 1,
      }),
    () =>
      server.from("lecturers").insert([
        { id: ids.teacher, profile_id: teacher.profileId!, nidn: `A${tag}1`, faculty_id: ids.faculty },
        { id: ids.colleague, profile_id: colleague.profileId!, nidn: `A${tag}2`, faculty_id: ids.faculty },
      ]),
    () =>
      server.from("students").insert(
        [
          { id: ids.first, profile_id: first.profileId! },
          { id: ids.second, profile_id: second.profileId! },
          { id: ids.third, profile_id: third.profileId! },
          { id: ids.outsider, profile_id: outsider.profileId! },
        ].map((row, index) => ({
          ...row,
          nim: `A${tag}${index}`,
          study_program_id: ids.program,
          advisor_id: ids.teacher,
          entry_year: 2099,
        })),
      ),
    () =>
      server.from("classes").insert(
        [
          { id: ids.mine, lecturer_id: ids.teacher, section: "A" },
          { id: ids.theirs, lecturer_id: ids.colleague, section: "B" },
        ].map((row) => ({ ...row, course_id: ids.course, semester_id: ids.semester, capacity: 30 })),
      ),
    () =>
      server.from("enrollments").insert([
        { student_id: ids.first, class_id: ids.mine },
        { student_id: ids.second, class_id: ids.mine },
        { student_id: ids.third, class_id: ids.mine },
        { student_id: ids.outsider, class_id: ids.theirs },
      ]),
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw new Error(error.message);
  }
});

afterAll(async () => {
  const people = [first, second, third, outsider, teacher].map(({ profileId }) => profileId!);
  await server.from("notifications").delete().in("profile_id", people);
});

let nextNumber = 0;
/** A 100-minute session that starts this long from now. Each one gets its own number. */
async function newSession(
  startsIn: number,
  { number, isCancelled = false }: { number?: number; isCancelled?: boolean } = {},
) {
  if (!number) {
    nextNumber += 1;
    if (nextNumber === 8) nextNumber += 1;
  }
  const row = {
    id: randomUUID(),
    class_id: ids.mine,
    number: number ?? nextNumber,
    type: number === 8 ? ("uts" as const) : ("lecture" as const),
    starts_at: at(startsIn),
    ends_at: at(startsIn + 100 * MINUTE),
    room: "Ruang Uji",
    status: isCancelled ? ("cancelled" as const) : ("scheduled" as const),
  };
  must(await server.from("class_sessions").insert(row).select("id").single());
  return row.id;
}
const removeSession = (id: string) => server.from("class_sessions").delete().eq("id", id);
/** Runs with a session of its own, so 15 numbers are enough. */
async function withSession<T>(
  startsIn: number,
  run: (id: string) => Promise<T>,
  options?: Parameters<typeof newSession>[1],
) {
  const id = await newSession(startsIn, options);
  try {
    return await run(id);
  } finally {
    await removeSession(id);
    if (!options?.number) nextNumber -= nextNumber === 9 ? 2 : 1;
  }
}

const open = (user: TestUser, session: string) => user.client.rpc("open_attendance", { p_session_id: session });
const close = (user: TestUser, session: string) => user.client.rpc("close_attendance", { p_session_id: session });
const checkIn = (user: TestUser, session: string) =>
  server.rpc("record_check_in", { p_session_id: session, p_profile_id: user.profileId! });
type Status = "present" | "late" | "excused" | "absent";
const correct = (user: TestUser, session: string, student: string, status: Status, reason = "") =>
  user.client.rpc("correct_attendance", {
    p_session_id: session,
    p_student_id: student,
    p_status: status,
    p_reason: reason,
  });
const statuses = async (session: string) => {
  const rows = must(await server.from("attendance").select("student_id, status, method").eq("session_id", session));
  return Object.fromEntries(rows.map((row) => [row.student_id, `${row.status} ${row.method}`]));
};
async function letter(user: TestUser, session: string) {
  const { data, error } = await user.client.rpc("start_upload", {
    p_bucket: "leave-letters",
    p_target_id: session,
    p_extension: "pdf",
  });
  if (error) return { error, id: NONE };
  await server.rpc("confirm_upload", { p_upload_id: data[0]!.upload_id });
  return { error: null, id: data[0]!.upload_id };
}
const ask = async (user: TestUser, session: string, reason = "Sakit") =>
  user.client.rpc("request_leave", {
    p_session_id: session,
    p_reason: reason,
    p_upload_id: (await letter(user, session)).id,
  });
const decide = (user: TestUser, request: string, decision: "approved" | "rejected", note = "") =>
  user.client.rpc("review_leave", { p_request_id: request, p_decision: decision, p_note: note });

describe("taking attendance", () => {
  it("is only for the lecturer of the class, from 15 minutes before the start until the end", async () => {
    await withSession(-5 * MINUTE, async (session) => {
      for (const user of [first, colleague, parent, admin]) {
        expect((await open(user, session)).error?.message).toBe("not_allowed");
        expect((await close(user, session)).error?.message).toBe("not_allowed");
      }
      expect((await open(teacher, session)).error).toBeNull();
    });
    await withSession(16 * MINUTE, async (session) =>
      expect((await open(teacher, session)).error?.message).toBe("too_early"),
    );
    await withSession(14 * MINUTE, async (session) => expect((await open(teacher, session)).error).toBeNull());
    await withSession(-101 * MINUTE, async (session) =>
      expect((await open(teacher, session)).error?.message).toBe("session_over"),
    );
    await withSession(
      -5 * MINUTE,
      async (session) => expect((await open(teacher, session)).error?.message).toBe("session_cancelled"),
      { isCancelled: true },
    );
  });

  it("marks students present, late after 15 minutes, and the rest absent when it closes", async () => {
    await withSession(-5 * MINUTE, async (session) => {
      expect((await checkIn(first, session)).error?.message).toBe("not_open");
      await open(teacher, session);
      expect(must(await checkIn(first, session))[0]).toMatchObject({ status: "present", is_new: true });
      await server
        .from("attendance_windows")
        .update({ late_after: at(-MINUTE) })
        .eq("session_id", session);
      expect(must(await checkIn(second, session))[0]).toMatchObject({ status: "late", is_new: true });
      // Again changes nothing, also when it is late by now.
      const again = must(await checkIn(first, session))[0]!;
      expect(again).toMatchObject({ status: "present", is_new: false });

      expect((await close(teacher, session)).error).toBeNull();
      expect(await statuses(session)).toEqual({
        [ids.first]: "present qr",
        [ids.second]: "late qr",
        [ids.third]: "absent closing",
      });
      expect((await checkIn(third, session)).error?.message).toBe("closed");

      // Closed by mistake: opening again takes back only those absences.
      expect((await open(teacher, session)).error).toBeNull();
      expect(Object.keys(await statuses(session)).sort()).toEqual([ids.first, ids.second].sort());
      expect(must(await checkIn(third, session))[0]!.status).toBe("late");
    });
  });

  it("gives everyone 15 minutes when the lecturer opens late", async () => {
    await withSession(-40 * MINUTE, async (session) => {
      await open(teacher, session);
      expect(must(await checkIn(first, session))[0]!.status).toBe("present");
    });
  });

  it("refuses students of other classes, and works once for many requests at the same time", async () => {
    await withSession(-5 * MINUTE, async (session) => {
      await open(teacher, session);
      expect((await checkIn(outsider, session)).error?.message).toBe("not_enrolled");
      expect((await checkIn(teacher, session)).error?.message).toBe("not_enrolled");
      const results = await Promise.all(Array.from({ length: 6 }, () => checkIn(first, session)));
      expect(results.filter(({ data }) => data?.[0]?.is_new)).toHaveLength(1);
      expect(results.every(({ data }) => data?.[0]?.status === "present")).toBe(true);
    });
    expect((await checkIn(first, randomUUID())).error?.message).toBe("invalid_code");
  });

  it("cannot be skipped by calling the database directly", async () => {
    await withSession(-5 * MINUTE, async (session) => {
      await open(teacher, session);
      for (const client of [first.client, teacher.client, admin.client, visitor()]) {
        const direct = await client.rpc("record_check_in", { p_session_id: session, p_profile_id: first.profileId! });
        expect(direct.error?.code).toBe(DENIED);
        const row = {
          session_id: session,
          student_id: ids.first,
          status: "present" as const,
          method: "manual" as const,
        };
        expect((await client.from("attendance").insert(row)).error?.code).toBe(DENIED);
        expect((await client.from("attendance_windows").delete().eq("session_id", session)).error?.code).toBe(DENIED);
      }
      expect(await statuses(session)).toEqual({});
    });
  });

  it("keeps a session with attendance where it is", async () => {
    await withSession(-5 * MINUTE, async (session) => {
      await open(teacher, session);
      const cancelled = await teacher.client.rpc("cancel_session", { p_session_id: session, p_reason: "Uji" });
      expect(cancelled.error?.message).toBe("attendance_started");
      const topic = await server.from("class_sessions").update({ topic: "Topik baru" }).eq("id", session);
      expect(topic.error).toBeNull();
    });
  });
});

describe("corrections", () => {
  it("are logged, and admins must give a reason", async () => {
    await withSession(-3 * 60 * MINUTE, async (session) => {
      expect((await correct(teacher, session, ids.first, "present")).error).toBeNull();
      expect((await correct(teacher, session, ids.first, "present")).error).toBeNull();
      expect((await correct(admin, session, ids.first, "absent")).error?.message).toBe("reason_required");
      expect((await correct(admin, session, ids.first, "absent", "Salah catat")).error).toBeNull();
      for (const user of [first, colleague, parent]) {
        expect((await correct(user, session, ids.first, "present", "x")).error?.message).toBe("not_allowed");
      }
      expect((await correct(teacher, session, ids.outsider, "present")).error?.message).toBe("not_allowed");

      const row = must(await server.from("attendance").select("id").eq("session_id", session).single());
      const logs = must(await admin.client.from("audit_logs").select("*").eq("entity_id", row.id).order("created_at"));
      expect(logs.map((log) => [log.actor_id, log.before, log.reason])).toEqual([
        [teacher.profileId, null, null],
        [admin.profileId, { status: "present", method: "manual" }, "Salah catat"],
      ]);
      for (const user of [first, teacher, parent]) {
        expect(must(await user.client.from("audit_logs").select("id"))).toEqual([]);
      }

      // A list filled in by hand can be finished by closing it.
      expect((await close(teacher, session)).error).toBeNull();
      expect(await statuses(session)).toEqual({
        [ids.first]: "absent manual",
        [ids.second]: "absent closing",
        [ids.third]: "absent closing",
      });
    });
  });

  it("stop for the lecturer when grades are published, and wait for the session", async () => {
    await withSession(60 * MINUTE, async (session) =>
      expect((await correct(teacher, session, ids.first, "present")).error?.message).toBe("too_early"),
    );
    await withSession(-5 * MINUTE, async (session) => {
      await server
        .from("classes")
        .update({ grades_published_at: at(0) })
        .eq("id", ids.mine);
      expect((await correct(teacher, session, ids.first, "present")).error?.message).toBe("grades_published");
      expect((await correct(admin, session, ids.first, "present", "Banding")).error).toBeNull();
      await server.from("classes").update({ grades_published_at: null }).eq("id", ids.mine);
    });
  });
});

describe("reading attendance", () => {
  it("shows students only their own", async () => {
    await withSession(-5 * MINUTE, async (session) => {
      await open(teacher, session);
      await checkIn(first, session);
      await checkIn(second, session);
      const read = async (user: TestUser) =>
        must(await user.client.from("attendance").select("student_id").eq("session_id", session)).map(
          (row) => row.student_id,
        );
      expect(await read(first)).toEqual([ids.first]);
      for (const user of [third, outsider, colleague, parent]) expect(await read(user)).toEqual([]);
      for (const user of [teacher, admin]) expect(await read(user)).toHaveLength(2);
      const windows = async (user: TestUser) =>
        must(await user.client.from("attendance_windows").select("id").eq("session_id", session)).length;
      expect(await Promise.all([first, teacher, admin, outsider, parent].map(windows))).toEqual([1, 1, 1, 0, 0]);
    });
  });
});

describe("leave", () => {
  it("is excused after approval, and does not count as an absence", async () => {
    await withSession(-3 * 60 * MINUTE, async (session) => {
      await close(teacher, session);
      const request = must(await ask(first, session));
      expect((await ask(first, session)).error?.message).toBe("leave_exists");
      for (const user of [first, colleague, admin, parent]) {
        expect((await decide(user, request, "approved")).error?.message).toBe("not_allowed");
      }
      expect((await decide(teacher, request, "approved")).error).toBeNull();
      expect((await decide(teacher, request, "rejected", "x")).error?.message).toBe("already_reviewed");
      expect((await statuses(session))[ids.first]).toBe("excused leave");

      const messages = async (user: TestUser) =>
        must(await server.from("notifications").select("message_key").eq("profile_id", user.profileId!)).map(
          (row) => row.message_key,
        );
      expect(await messages(teacher)).toContain("leave_requested");
      expect(await messages(first)).toContain("leave_approved");
    });
  });

  it("needs a reason and a checked letter, and a note when it is rejected", async () => {
    await withSession(DAY, async (session) => {
      expect((await ask(first, session, "  ")).error?.message).toBe("reason_required");
      const unchecked = must(
        await first.client.rpc("start_upload", {
          p_bucket: "leave-letters",
          p_target_id: session,
          p_extension: "png",
        }),
      )[0]!.upload_id;
      const early = { p_session_id: session, p_reason: "Sakit", p_upload_id: unchecked };
      expect((await first.client.rpc("request_leave", early)).error?.message).toBe("upload_missing");
      const word = { p_bucket: "leave-letters", p_target_id: session, p_extension: "docx" };
      expect((await first.client.rpc("start_upload", word)).error?.message).toBe("file_type");

      const request = must(await ask(first, session));
      expect((await decide(teacher, request, "rejected", " ")).error?.message).toBe("note_required");
      expect((await decide(teacher, request, "rejected", "Surat tidak jelas")).error).toBeNull();
      expect(await statuses(session)).toEqual({});
      // After a rejection the student can ask again.
      expect((await ask(first, session)).error).toBeNull();
    });
  });

  it("is only for lectures the student has not attended, up to 7 days afterwards", async () => {
    await withSession(DAY, async (session) => {
      for (const user of [outsider, teacher, parent])
        expect((await letter(user, session)).error?.message).toBe("not_allowed");
    });
    await withSession(-7 * DAY, async (session) => expect((await letter(first, session)).error).toBeNull());
    await withSession(-8 * DAY, async (session) =>
      expect((await letter(first, session)).error?.message).toBe("leave_too_late"),
    );
    await withSession(
      DAY,
      async (session) => expect((await letter(first, session)).error?.message).toBe("not_allowed"),
      {
        number: 8,
      },
    );
    await withSession(-5 * MINUTE, async (session) => {
      const request = must(await ask(first, session));
      await open(teacher, session);
      await checkIn(first, session);
      expect((await decide(teacher, request, "approved")).error?.message).toBe("already_present");
      expect((await letter(first, session)).error?.message).toBe("already_present");
      expect((await statuses(session))[ids.first]).toBe("present qr");
    });
  });

  it("turns into present when the student comes anyway", async () => {
    await withSession(-5 * MINUTE, async (session) => {
      await decide(teacher, must(await ask(first, session)), "approved");
      await open(teacher, session);
      expect(must(await checkIn(first, session))[0]).toMatchObject({ status: "present", is_new: true });
    });
  });

  it("is read only by the student, the lecturer of the class, and admins", async () => {
    await withSession(DAY, async (session) => {
      const request = must(await ask(first, session));
      const read = async (user: TestUser) =>
        must(await user.client.from("leave_requests").select("id").eq("id", request)).length;
      expect(await Promise.all([first, teacher, admin].map(read))).toEqual([1, 1, 1]);
      expect(await Promise.all([second, outsider, colleague, parent].map(read))).toEqual([0, 0, 0, 0]);
    });
  });
});
